import { afterAll, describe, expect, test } from "bun:test";

// Validation tests never reach Postgres or Redis. The live tests change quota, rows and rate-limit keys, so they
// only run on an explicit opt-in against a migrated, disposable database (never the shared server):
//   NATAL_LIVE_TESTS=1 DATABASE_HOST=127.0.0.1 DATABASE_DB=scc ... bun test
// Without it every connection points nowhere, even though Bun loads api/.env (which names the real server).
const live = process.env.NATAL_LIVE_TESTS === "1";
Object.assign(process.env, {
  NODE_ENV: "test",
  ADMIN_PASSWORD: "test-admin-password-123",
  ...(!live && { DATABASE_HOST: "127.0.0.1", DATABASE_PORT: "1", DATABASE_DB: "test", DATABASE_USER: "test", REDIS_HOST: "127.0.0.1", REDIS_PORT: "1" }),
});

const { app } = await import("./app");
const { redis, sql } = await import("./services");

// app.request() has no socket, so every test request counts against the "unknown" IP;
// reset just those counters so the suite can run back to back without hitting 429.
const resetLimits = () => redis.del("natal:rl:lookup:unknown", "natal:rl:write:unknown", "natal:rl:admin:unknown", "natal:rl:miss:089999000001");
if (live) {
  await redis.connect();
  await resetLimits();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
const post = (path: string, body: unknown) =>
  app.request(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const json = async (res: Response | Promise<Response>): Promise<Json> => (await res).json();

describe("validation", () => {
  test("rejects a bad phone, email, empty or too many names", async () => {
    const ok = { phone: "081234567890", email: "a@b.co", names: ["Budi"], serviceId: 1 };
    for (const bad of [
      { ...ok, phone: "0212345" },
      { ...ok, email: "nope" },
      { ...ok, names: [] },
      { ...ok, names: ["A1", "B2", "C3", "D4", "E5"] },
      { ...ok, serviceId: "1" },
    ]) {
      const res = await post("/register", bad);
      expect(res.status).toBe(400);
      expect((await json(res)).error).toBeString();
    }
  });

  test("rejects a non-JSON body", async () => {
    const res = await app.request("/lookup", { method: "POST", body: "phone=0812" });
    expect(res.status).toBe(400);
  });
});

describe.skipIf(!live)("admin and quota race", () => {
  const phones = ["089999000011", "089999000012", "089999000013"];
  const cleanup = () => sql`delete from registrations where phone in ${sql(phones)}`;
  afterAll(async () => {
    await cleanup();
  });

  test("admin list needs the password and returns full emails", async () => {
    await cleanup();
    await post("/register", { phone: phones[0], email: "admin.check@email.com", names: ["Admin Check"], serviceId: 2 });
    expect((await app.request("/admin/registrations")).status).toBe(401);
    expect((await app.request("/admin/registrations", { headers: { authorization: "Bearer wrong" } })).status).toBe(401);
    const res = await app.request("/admin/registrations", { headers: { authorization: "Bearer test-admin-password-123" } });
    expect(res.status).toBe(200);
    const row = (await json(res)).find((r: Json) => r.phone === phones[0]);
    expect(row.email).toBe("admin.check@email.com");
    expect(row.createdAt).toBeString();
  });

  test("check-in ticks and unticks names, needs the password, keeps the first time", async () => {
    await cleanup();
    await post("/register", { phone: phones[1], email: "door@email.com", names: ["Opa Budi", "Oma Ani", "Cucu"], serviceId: 2 });
    const auth = { authorization: "Bearer test-admin-password-123", "content-type": "application/json" };
    const checkin = (b: object, headers: Record<string, string> = auth) =>
      app.request("/admin/checkin", { method: "POST", headers, body: JSON.stringify(b) });
    expect((await checkin({ phone: phones[1], names: ["Opa Budi"], present: true }, { "content-type": "application/json" })).status).toBe(401);
    const first = (await json(checkin({ phone: phones[1], names: ["Opa Budi"], present: true }))).checkins;
    expect(Object.keys(first)).toEqual(["Opa Budi"]);
    const all = (await json(checkin({ phone: phones[1], names: ["Opa Budi", "Oma Ani", "Cucu"], present: true }))).checkins;
    expect(Object.keys(all).sort()).toEqual(["Cucu", "Oma Ani", "Opa Budi"]);
    expect(all["Opa Budi"]).toBe(first["Opa Budi"]);
    const undone = (await json(checkin({ phone: phones[1], names: ["Cucu"], present: false }))).checkins;
    expect(Object.keys(undone).sort()).toEqual(["Oma Ani", "Opa Budi"]);
    // A name not on this registration is never stored.
    expect(Object.keys((await json(checkin({ phone: phones[1], names: ["Orang Lain"], present: true }))).checkins).sort()).toEqual(["Oma Ani", "Opa Budi"]);
    // An edit keeps the ticks of names still listed; a renamed person is no longer ticked.
    expect((await post("/update", { phone: phones[1], email: "door@email.com", names: ["Opa Budi", "Oma Ani S."], serviceId: 2 })).status).toBe(200);
    expect(Object.keys((await json(checkin({ phone: phones[1], names: ["Opa Budi"], present: true }))).checkins)).toEqual(["Opa Budi"]);
    expect((await post("/register", { phone: phones[2], email: "dup@email.com", names: ["Budi", "BUDI"], serviceId: 2 })).status).toBe(400);
    expect((await checkin({ phone: "089999000099", names: ["X"], present: true })).status).toBe(404);
    const list = await json(app.request("/admin/registrations", { headers: auth }));
    const row = list.find((r: Json) => r.phone === phones[1]);
    expect(row.ticket).toMatch(/^[0-9A-F]{10}$/);
    expect(Object.keys(row.checkins)).toEqual(["Opa Budi"]);
  });

  test("concurrent registrations never exceed the quota", async () => {
    await cleanup();
    const [{ cap, used }] = await sql`
      select capacity as cap, (select coalesce(sum(jsonb_array_length(names)), 0)::int from registrations where service_id = 1) as used
      from services where id = 1`;
    await sql`update services set capacity = ${used + 3} where id = 1`; // room for 3 seats
    try {
      const results = await Promise.all(
        phones.map((phone) => post("/register", { phone, email: "race@email.com", names: ["Satu Orang", "Dua Orang"], serviceId: 1 })),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]); // 2 seats each: only one fits
    } finally {
      await sql`update services set capacity = ${cap} where id = 1`;
    }
  });
});

describe.skipIf(!live)("registration flow", () => {
  const phone = "089999000001";
  const cleanup = () => sql`delete from registrations where phone = ${phone}`;
  afterAll(async () => {
    await cleanup();
  });

  test("register, lookup, duplicate, update, quota, cancel", async () => {
    await cleanup();
    const before = await json(app.request("/services"));
    const s1 = before.find((s: { id: number }) => s.id === 1);

    let res = await post("/register", { phone: "+62 899-9900-0001", email: "Budi@Email.com", names: ["Budi", "Maria"], serviceId: 1 });
    expect(res.status).toBe(201);
    const created = (await json(res)).registration;
    expect(created).toEqual({
      phone, email: "budi@email.com", names: ["Budi", "Maria"], service: { id: 1, name: "Ibadah Pertama", time: "16.00" }, ticket: expect.stringMatching(/^[0-9A-F]{10}$/),
    });
    const after = await json(app.request("/services"));
    expect(after.find((s: { id: number }) => s.id === 1).remaining).toBe(s1.remaining - 2);

    res = await post("/lookup", { phone });
    const open = (await json(res)).registration;
    expect(open.email).toBe("b***@e***.com");
    expect(open.ticket).toBe(created.ticket); // the QR comes with the phone alone

    res = await post("/register", { phone, email: "x@y.co", names: ["Xena"], serviceId: 2 });
    expect(res.status).toBe(409);
    expect((await json(res)).registration.names).toEqual(["Budi", "Maria"]);

    // Edit and cancel need the email it was registered with (any case); the phone alone is not enough.
    const key = "BUDI@email.com";
    expect((await post("/lookup", { phone, email: "other@email.com" })).status).toBe(403);
    const unlocked = (await json(post("/lookup", { phone, email: key }))).registration;
    expect(unlocked.email).toBe("budi@email.com");
    expect(unlocked.ticket).toBe(created.ticket);
    expect((await post("/update", { phone, names: ["Budi"], serviceId: 2 })).status).toBe(403);
    expect((await post("/update", { phone, email: "other@email.com", names: ["Budi"], serviceId: 2 })).status).toBe(403);
    expect((await post("/cancel", { phone })).status).toBe(403);
    expect((await post("/cancel", { phone, email: "other@email.com" })).status).toBe(403);
    // Guessing is capped per phone (any IP): only wrong emails count, also when fired in parallel; after 10 even the
    // right one waits an hour.
    expect((await post("/lookup", { phone, email: key })).status).toBe(200); // a right one is given back
    const burst = await Promise.all(Array.from({ length: 12 }, (_, i) => post("/lookup", { phone, email: `guess${i}@email.com` })));
    expect(burst.filter((r) => r.status === 403).length).toBe(5); // 5 misses above + 5 = 10
    expect(burst.filter((r) => r.status === 429).length).toBe(7);
    expect((await post("/lookup", { phone, email: key })).status).toBe(429);
    expect((await post("/cancel", { phone, email: key })).status).toBe(429);
    await redis.del(`natal:rl:miss:${phone}`);

    res = await post("/update", { phone, email: key, names: ["Budi"], serviceId: 2 });
    expect(res.status).toBe(200);
    const updated = (await json(res)).registration;
    expect(updated.service.id).toBe(2);
    expect(updated.email).toBe("budi@email.com"); // email kept

    // Quota: shrink service 1 to what is taken by others, then try to move there.
    const [{ cap }] = await sql`select capacity as cap from services where id = 1`;
    await sql`update services set capacity = 0 where id = 1`;
    try {
      res = await post("/update", { phone, email: key, names: ["Budi"], serviceId: 1 });
      expect(res.status).toBe(409);
    } finally {
      await sql`update services set capacity = ${cap} where id = 1`;
    }

    // Capacity lowered below what's taken (service 2 now over quota): staying put with no more seats still saves,
    // taking an extra seat does not.
    const [{ cap: cap2 }] = await sql`select capacity as cap from services where id = 2`;
    await sql`update services set capacity = 0 where id = 2`;
    try {
      expect((await post("/update", { phone, email: key, names: ["Budi Santoso"], serviceId: 2 })).status).toBe(200);
      expect((await post("/update", { phone, email: key, names: ["Budi", "Ani"], serviceId: 2 })).status).toBe(409);
    } finally {
      await sql`update services set capacity = ${cap2} where id = 2`;
    }

    // A new email replaces the key.
    expect((await post("/update", { phone, email: key, newEmail: "baru@email.com", names: ["Budi"], serviceId: 2 })).status).toBe(200);
    expect((await post("/cancel", { phone, email: key })).status).toBe(403);
    expect((await post("/cancel", { phone, email: "baru@email.com" })).status).toBe(200);
    expect((await post("/lookup", { phone })).status).toBe(404);
    expect((await post("/cancel", { phone, email: "baru@email.com" })).status).toBe(404);
  });

  test("without an email: the phone alone shows the QR, edits and cancels", async () => {
    const p2 = "089999000002";
    await sql`delete from registrations where phone = ${p2}`;
    try {
      let res = await post("/register", { phone: p2, names: ["Opa Budi"], serviceId: 1 });
      expect(res.status).toBe(201);
      const created = (await json(res)).registration;
      expect(created.email).toBeUndefined();
      expect((await json(post("/lookup", { phone: p2 }))).registration).toEqual(created);
      res = await post("/update", { phone: p2, names: ["Opa Budi", "Oma Ani"], serviceId: 2 });
      expect(res.status).toBe(200);
      expect((await json(res)).registration.names).toEqual(["Opa Budi", "Oma Ani"]);
      // Adding an email later makes it the key.
      expect((await post("/update", { phone: p2, newEmail: "opa@email.com", names: ["Opa Budi"], serviceId: 2 })).status).toBe(200);
      expect((await post("/cancel", { phone: p2 })).status).toBe(403);
      expect((await post("/cancel", { phone: p2, email: "opa@email.com" })).status).toBe(200);
    } finally {
      await sql`delete from registrations where phone = ${p2}`;
      await redis.del(`natal:rl:miss:${p2}`);
    }
  });
});

describe.skipIf(!live)("races under load", () => {
  const phones = Array.from({ length: 20 }, (_, i) => `0899990001${String(i).padStart(2, "0")}`);
  const cleanup = () => sql`delete from registrations where phone in ${sql(phones)}`;
  const seats = async (id: number) =>
    (await sql`select coalesce(sum(jsonb_array_length(names)), 0)::int as n from registrations where service_id = ${id}`)[0].n as number;
  /** Runs `fn` with service `id` set to `room` free seats, then restores its capacity. */
  async function withRoom(id: number, room: number, fn: () => Promise<void>) {
    const [{ cap }] = await sql`select capacity as cap from services where id = ${id}`;
    await sql`update services set capacity = ${(await seats(id)) + room} where id = ${id}`;
    try {
      await fn();
    } finally {
      await sql`update services set capacity = ${cap} where id = ${id}`;
    }
  }
  const group = (n: number) => ["Andi", "Budi", "Citra", "Dewi"].slice(0, n);
  afterAll(async () => {
    await cleanup();
  });

  test("20 people racing for 10 seats: exactly fills, never overbooks", async () => {
    await cleanup();
    await resetLimits();
    await withRoom(1, 10, async () => {
      const before = await seats(1);
      const res = await Promise.all(
        phones.map((phone, i) => post("/register", { phone, email: "race@email.com", names: group((i % 4) + 1), serviceId: 1 })),
      );
      const codes = res.map((r) => r.status);
      expect(codes.every((c) => c === 201 || c === 409)).toBe(true);
      const taken = (await seats(1)) - before;
      expect(taken).toBeLessThanOrEqual(10);
      expect(taken).toBeGreaterThanOrEqual(7); // a 1-4 seat group only bounces when <4 seats are left
      const s1 = (await json(app.request("/services"))).find((s: Json) => s.id === 1);
      expect(s1.remaining).toBe(10 - taken);
    });
  });

  test("same phone registered 5 times at once: one wins, the rest see it", async () => {
    await cleanup();
    await resetLimits();
    const res = await Promise.all(
      Array.from({ length: 5 }, () => post("/register", { phone: phones[0], email: "dup@email.com", names: ["Budi"], serviceId: 2 })),
    );
    expect(res.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect((await sql`select count(*)::int as n from registrations where phone = ${phones[0]}`)[0].n).toBe(1);
  });

  test("two edits racing for the last 2 seats: one moves, one is told it is full", async () => {
    await cleanup();
    await resetLimits();
    for (const phone of phones.slice(0, 2)) await post("/register", { phone, email: "mv@email.com", names: group(2), serviceId: 2 });
    await withRoom(1, 2, async () => {
      const res = await Promise.all(phones.slice(0, 2).map((phone) => post("/update", { phone, email: "mv@email.com", names: group(2), serviceId: 1 })));
      expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
      const s1 = (await json(app.request("/services"))).find((s: Json) => s.id === 1);
      expect(s1.remaining).toBe(0);
    });
  });

  test("edit and cancel of the same number at once never errors", async () => {
    await cleanup();
    for (let round = 0; round < 20; round++) {
      await resetLimits();
      await post("/register", { phone: phones[3], email: "ec@email.com", names: ["Budi"], serviceId: 2 });
      const res = await Promise.all([
        post("/update", { phone: phones[3], email: "ec@email.com", names: ["Budi", "Citra"], serviceId: 1 }),
        post("/cancel", { phone: phones[3], email: "ec@email.com" }),
      ]);
      for (const r of res) expect([200, 404]).toContain(r.status);
      await cleanup();
    }
  });
});
