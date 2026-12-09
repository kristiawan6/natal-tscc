import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { createHash, timingSafeEqual } from "node:crypto";
import type { SQL } from "bun";
import { z } from "zod";
import { DUPLICATE, hasDuplicate, isEmail, maskEmail, MAX_NAMES, normalizePhone, type Registration, type Service } from "../../lib/rules";
import { env } from "./env";
import { clientIp, fail } from "./http";
import { allow, refund, sql } from "./services";

// Every route takes the phone number in the JSON body, never in the URL, so it stays out of access logs.

const phone = z.string().transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid. Contoh: 081234567890." });
  return p ?? z.NEVER;
});
const email = z.string().trim().refine(isEmail, "Alamat email tidak valid.").transform((v) => v.toLowerCase());
const names = z
  .array(z.string().trim().min(2, "Nama jemaat minimal 2 huruf.").max(80, "Nama jemaat maksimal 80 huruf."))
  .min(1, "Isi minimal 1 nama jemaat.")
  .max(MAX_NAMES, `Maksimal ${MAX_NAMES} nama jemaat.`)
  .refine((n) => !hasDuplicate(n), DUPLICATE);
const serviceId = z.number().int().positive();

// The phone number finds a registration and shows its QR. Email is optional; if the registration has one, it is the key
// to change or cancel it. ponytail: without an email, the phone alone edits or cancels (no OTP; phone isn't verified anyway).
const lookupBody = z.object({ phone, email: email.optional() }); // with email: checks it (before edit/cancel)
const registerBody = z.object({ phone, email: email.optional(), names, serviceId });
const updateBody = z.object({ phone, email: email.optional(), newEmail: email.optional(), names, serviceId });
const cancelBody = z.object({ phone, email: email.optional() });
/** The registration's own email is the key when it has one; then `given` must match it. */
const wrongKey = (own: string | null, given?: string) => !!own && own !== given;
const WRONG_EMAIL = "Email tidak sesuai dengan pendaftaran nomor HP ini.";
// The email is the key and names plus a hint are public, so guesses are capped per phone, whatever the IP.
// Each check takes a slot atomically before comparing (parallel guesses can't slip past the count) and a right
// email gives it back, so only wrong ones add up. ponytail: a stranger can lock a number's edits for the hour on
// purpose (viewing still works); per-IP keys would reopen guessing from many IPs.
const LOCKED = "Terlalu banyak email salah untuk nomor HP ini. Coba lagi dalam 1 jam.";
const guess = (p: string) => allow(`miss:${p}`, 10, 60 * 60);
const right = (p: string) => refund(`miss:${p}`);

type Row = { phone: string; email: string | null; names: string[]; service_id: number; name: string; time: string; ticket: string };

/** `full` (the email was just given or checked): the real email, otherwise masked. The ticket (QR) always comes along. */
const toRegistration = (r: Row, full = false): Registration => ({
  phone: r.phone,
  ...(r.email && { email: full ? r.email : maskEmail(r.email) }),
  names: r.names,
  service: { id: r.service_id, name: r.name, time: r.time },
  ticket: r.ticket,
});

async function find(db: SQL, p: string): Promise<Row | undefined> {
  const [row] = await db`
    select r.phone, r.email, r.names, r.ticket, s.id as service_id, s.name, s.time
    from registrations r join services s on s.id = r.service_id
    where r.phone = ${p}`;
  return row;
}

/**
 * Locks the services, then reports whether `seats` still fit in the service, not counting
 * `phone`'s own current seats (so an edit can keep or shrink its group). null = no such service.
 * ponytail: one lock over all (two) services serializes every write; per-service locks if there are ever many.
 */
async function fits(tx: SQL, id: number, seats: number, p: string): Promise<boolean | null> {
  await tx`select id from services order by id for update`;
  const [s] = await tx`
    select s.capacity - coalesce((
      select sum(jsonb_array_length(names)) from registrations where service_id = s.id and phone <> ${p}
    ), 0)::int as remaining
    from services s where s.id = ${id}`;
  return s ? s.remaining >= seats : null;
}

const FULL = "Kuota ibadah yang dipilih tidak cukup. Silakan pilih jam ibadah lain.";

/** Body parsed with `schema`, or a 400 response with the first validation message. */
async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.output<T> | Response> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : fail(c, 400, parsed.error.issues[0]?.message ?? "Data tidak valid.");
}

// ponytail: per-IP limits are generous because a whole congregation may register from the church Wi-Fi (one IP).
const limited = async (c: Context, kind: "lookup" | "write") =>
  !(await allow(`${kind}:${clientIp(c)}`, kind === "lookup" ? 60 : 30, 10 * 60));
const SLOW_DOWN = "Terlalu banyak percobaan. Coba lagi dalam beberapa menit.";

export const app = new Hono();

if (env.NODE_ENV !== "test") app.use(logger());
app.use(secureHeaders());

app.get("/health", (c) => c.json({ ok: true }));

app.get("/services", async (c) => {
  const rows: Service[] = await sql`
    select s.id, s.name, s.time, s.capacity,
      greatest(s.capacity - coalesce(sum(jsonb_array_length(r.names)), 0), 0)::int as remaining
    from services s left join registrations r on r.service_id = s.id
    group by s.id order by s.id`;
  c.header("Cache-Control", "no-store");
  return c.json(rows);
});

app.post("/lookup", async (c) => {
  const b = await body(c, lookupBody);
  if (b instanceof Response) return b;
  if (await limited(c, "lookup")) return fail(c, 429, SLOW_DOWN);
  const row = await find(sql, b.phone);
  if (!row) return fail(c, 404, "Pendaftaran tidak ditemukan.");
  if (b.email) {
    if (!(await guess(b.phone))) return fail(c, 429, LOCKED);
    if (b.email !== row.email) return fail(c, 403, WRONG_EMAIL); // also when it has none: nothing to unlock
    await right(b.phone);
  }
  return c.json({ registration: toRegistration(row, !!b.email) });
});

app.post("/register", async (c) => {
  const b = await body(c, registerBody);
  if (b instanceof Response) return b;
  if (await limited(c, "write")) return fail(c, 429, SLOW_DOWN);
  const out = await sql.begin(async (tx) => {
    const ok = await fits(tx, b.serviceId, b.names.length, b.phone);
    const existing = await find(tx, b.phone);
    if (existing) return { existing: toRegistration(existing) };
    if (!ok) return { ok };
    await tx`insert into registrations (phone, email, names, service_id)
      values (${b.phone}, ${b.email ?? null}, ${b.names}::jsonb, ${b.serviceId})`;
    return { row: (await find(tx, b.phone))! };
  });
  if ("existing" in out) {
    return fail(c, 409, "Nomor HP ini sudah terdaftar.", { registration: out.existing });
  }
  if ("ok" in out) return fail(c, out.ok === null ? 400 : 409, out.ok === null ? "Jam ibadah tidak valid." : FULL);
  return c.json({ registration: toRegistration(out.row, true) }, 201);
});

app.post("/update", async (c) => {
  const b = await body(c, updateBody);
  if (b instanceof Response) return b;
  if (await limited(c, "write")) return fail(c, 429, SLOW_DOWN);
  if (!(await guess(b.phone))) return fail(c, 429, LOCKED);
  const out = await sql.begin(async (tx) => {
    const ok = await fits(tx, b.serviceId, b.names.length, b.phone);
    const cur = await find(tx, b.phone);
    if (!cur) return { missing: true as const };
    if (wrongKey(cur.email, b.email)) return { wrong: true as const };
    // Phone-only callers can't add a key: else a stranger with the number could lock its owner out.
    if (!cur.email && b.newEmail) return { noKey: true as const };
    // Same service with no more seats than now is always allowed, even if capacity was lowered below what's taken.
    const shrinking = cur.service_id === b.serviceId && b.names.length <= cur.names.length;
    if (ok === null || (!ok && !shrinking)) return { ok };
    await tx`update registrations set
        names = ${b.names}::jsonb, service_id = ${b.serviceId},
        email = coalesce(${b.newEmail ?? null}, email), updated_at = now(),
        -- check-ins of names still on the list stay; a renamed or removed person is no longer ticked
        checkins = (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(checkins) e(k, v) where ${b.names}::jsonb ? k)
      where phone = ${b.phone}`;
    return { row: (await find(tx, b.phone))! };
  });
  if ("wrong" in out) return fail(c, 403, WRONG_EMAIL);
  await right(b.phone);
  if ("missing" in out) return fail(c, 404, "Pendaftaran tidak ditemukan.");
  if ("noKey" in out) return fail(c, 400, "Email hanya bisa diisi saat mendaftar.");
  if ("ok" in out) return fail(c, out.ok === null ? 400 : 409, out.ok === null ? "Jam ibadah tidak valid." : FULL);
  return c.json({ registration: toRegistration(out.row, true) });
});

app.post("/cancel", async (c) => {
  const b = await body(c, cancelBody);
  if (b instanceof Response) return b;
  if (await limited(c, "write")) return fail(c, 429, SLOW_DOWN);
  if (!(await guess(b.phone))) return fail(c, 429, LOCKED);
  const out = await sql.begin(async (tx) => {
    // Same lock as register/update, so a cancel can't land in the middle of an edit of the same number.
    await tx`select id from services order by id for update`;
    const cur = await find(tx, b.phone);
    if (!cur) return 404;
    if (wrongKey(cur.email, b.email)) return 403;
    await tx`delete from registrations where phone = ${b.phone}`;
    return 200;
  });
  if (out === 403) return fail(c, 403, WRONG_EMAIL);
  await right(b.phone);
  return out === 200 ? c.json({ ok: true }) : fail(c, 404, "Pendaftaran tidak ditemukan.");
});

// ─── Admin: list for the committee, check-in at the door for ushers (same password).
const digest = (v: string) => createHash("sha256").update(v).digest();
const isAdmin = (c: Context) => {
  const given = (c.req.header("authorization") ?? "").replace(/^Bearer /, "");
  // Hashing first gives equal lengths, so the comparison is constant-time.
  return !!env.ADMIN_PASSWORD && timingSafeEqual(digest(given), digest(env.ADMIN_PASSWORD));
};
/**
 * null when the request carries the admin password, else the error response. Only wrong passwords count against the
 * IP (each request takes a slot, a right one gives it back): ushers share the venue's IP and scan all evening.
 * ponytail: after 30 wrong ones even the right password waits (else a lockout tells a guesser nothing), so someone
 * on the ushers' network could block them for 15 min on purpose; ushers on mobile data have their own IPs.
 */
async function denied(c: Context): Promise<Response | null> {
  if (!env.ADMIN_PASSWORD) return fail(c, 404, "Admin belum diaktifkan (ADMIN_PASSWORD kosong).");
  const key = `admin:${clientIp(c)}`;
  if (!(await allow(key, 30, 15 * 60))) return fail(c, 429, SLOW_DOWN);
  if (!isAdmin(c)) return fail(c, 401, "Password admin salah.");
  await refund(key);
  return null;
}

app.get("/admin/registrations", async (c) => {
  const no = await denied(c);
  if (no) return no;
  const rows = await sql`
    select r.phone, r.email, r.names, r.ticket, r.checkins, s.id as service_id, s.name, s.time, r.created_at, r.updated_at
    from registrations r join services s on s.id = r.service_id
    order by s.id, r.created_at`;
  c.header("Cache-Control", "no-store");
  return c.json(rows.map((r: Row & { checkins: Record<string, string>; created_at: Date; updated_at: Date }) => ({
    ...toRegistration(r, true), checkins: r.checkins, createdAt: r.created_at, updatedAt: r.updated_at,
  })));
});

// Ticks (present) or unticks names of one registration. Atomic per statement, so ushers at two doors can't lose a tick.
const checkinBody = z.object({ phone, names: z.array(z.string().min(1).max(80)).min(1).max(MAX_NAMES), present: z.boolean() });
app.post("/admin/checkin", async (c) => {
  const no = await denied(c);
  if (no) return no;
  const b = await body(c, checkinBody);
  if (b instanceof Response) return b;
  const now = Object.fromEntries(b.names.map((n) => [n, new Date().toISOString()]));
  const [row] = b.present
    ? await sql`update registrations set checkins = (
          select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(${now}::jsonb) e(k, v) where names ? k -- only this registration's names
        ) || checkins where phone = ${b.phone} returning checkins` // first tick's time kept
    : await sql`update registrations set checkins = checkins - array(select jsonb_array_elements_text(${b.names}::jsonb))
        where phone = ${b.phone} returning checkins`;
  if (!row) return fail(c, 404, "Pendaftaran tidak ditemukan.");
  return c.json({ checkins: row.checkins });
});

app.notFound((c) => c.json({ error: "Tidak ditemukan." }, 404));
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  console.error(err);
  return c.json({ error: "Terjadi kesalahan di server. Coba lagi sebentar lagi." }, 500);
});
