# Pendaftaran Ibadah Natal Rayon 1i (nataltscc.gbiscc.org)

Registration for the joint Christmas services of TSCC (Tamini Square City Church) and SCC (Soho City Church), Rayon 1i. Church names, addresses and socials: `lib/event.ts`. Same stack and env layout as `scc-cms`:

| | Stack | Folder |
| --- | --- | --- |
| Website | Next.js 15 (App Router), TypeScript, Tailwind v4 | repo root |
| API | Hono on Bun, Postgres (`Bun.SQL`), Redis (`Bun.RedisClient`, rate limits) | `api/` |

```
app/registration.tsx every screen (home, phone, data jemaat, confirm, success, detail, edit, cancel)
components/ui.tsx   header, footer, night scene, buttons
lib/popup.ts        SweetAlert2 confirm/success/error popups + gold-star confetti (toasts: goey-toast)
app/admin/page.tsx  admin: list, search, totals, Excel + PDF (lib/export.ts)
lib/event.ts        event date, church info                  lib/rules.ts  validation shared by site + API
lib/art.ts          picks up public/art/* (see docs/design-prompts.md)
api/src/app.ts      routes                                   api/migrations/  schema + services/quota
```

## Run

```bash
bun install
cp .env.example .env.local          # API_URL (dev proxy target)
cp api/.env.example api/.env        # Postgres/Redis: scc-cms's own database "scc", REDIS_DB=1
bun run db:migrate                  # creates schema "natal" and its tables inside the scc database
bun run dev:api                     # API on :3001
bun dev                             # site on http://localhost:3000 (proxies /api/* to the API)
bun test                            # validation tests; NATAL_LIVE_TESTS=1 + a local disposable DB for the live/race tests
bun run build
```

## Change event data

| What | Where |
| --- | --- |
| Date | `lib/event.ts` |
| Flyer | put `public/art/flyer.png` (or `.jpg`) and rebuild |
| Hero / village art, WhatsApp preview | generate with `docs/design-prompts.md`, put the files where it says, rebuild |
| Service names, times, quota (default 700 each) | `api/migrations/0001_init.sql` before first deploy; afterwards SQL: `update natal.services set capacity = 650 where id = 1;` |

Each name counts as one seat. One registration per phone number (1–4 names, one email). Anyone with the number can see the registration; changing or cancelling it needs its email too. Wrong emails are capped at 10 per phone per hour (any IP), then that number is locked for the hour.

## API

All `POST` routes take JSON and keep the phone number in the body (never the URL/logs).

| Route | |
| --- | --- |
| `GET /services` | services with `remaining` seats |
| `POST /lookup {phone, email?}` | registration (names, time; email masked) or 404. With `email`: checks it (403 if wrong), used before edit/cancel. 60/10 min per IP |
| `POST /register {phone,email,names,serviceId}` | 201, 409 with the existing registration, or 409 quota full. 30 writes/10 min per IP |
| `POST /update {phone,email,names,serviceId,newEmail?}` | change names/time/email; `email` must be the one it was registered with (403 otherwise) |
| `POST /cancel {phone,email}` | delete, frees the seats; same email check |
| `GET /admin/registrations` | `Authorization: Bearer <ADMIN_PASSWORD>`; full list incl. emails. 404 when `ADMIN_PASSWORD` is empty |

One database with scc-cms: everything natal lives in the `scc` database under schema `natal` (`natal.services`, `natal.registrations`, `natal._migrations`). The API connects with `search_path=natal` (`api/src/env.ts`), so it never sees or touches scc's `public` tables and the two `_migrations` tables don't collide. After the event: `drop schema natal cascade;`.

Quota is enforced in a transaction that locks the services rows; register, update and cancel all take that lock, so two people can't take the last seat and an edit can't race a cancel. `api/src/app.test.ts` "races under load" checks this against a live database.

## Admin

`/admin` (not indexed): log in with `ADMIN_PASSWORD` (api/.env locally, deploy/.env on the server).
Totals per service, search by name/phone/email, filter by time. Downloads follow the current search/filter: Excel (.xlsx, one row per person) and PDF (A4 landscape, names grouped per registration).
The password lives in the tab only (sessionStorage); closing the tab logs out.

Raw SQL export, if ever needed (any machine with psql; connection values from deploy/.env):

```bash
PGPASSWORD=... psql -h <DATABASE_HOST> -U <DATABASE_USER> -d scc --csv -c "select s.time, s.name as ibadah, r.phone, r.email, n.name as jemaat, r.created_at
  from natal.registrations r join natal.services s on s.id = r.service_id, jsonb_array_elements_text(r.names) as n(name)
  order by s.id, r.created_at" > natal.csv
```

## Production (same server as gbiscc.org)

Uses scc-cms's Postgres (database `scc`, schema `natal`), Redis and Caddy; this repo only adds `natal-web` and `natal-api` on scc's network.

1. DNS (Cloudflare): `A` record `nataltscc` → the server IP, Proxied.
2. Postgres: nothing to create. The API's migrations make schema `natal` in scc's database on start
   (the DB user needs CREATE on database scc; check: `select has_database_privilege('scc', 'CREATE');`).
3. Caddy: append `deploy/Caddyfile.snippet` to scc's `deploy/Caddyfile`, then from the scc repo:
   `docker compose -f deploy/docker-compose.yml --env-file deploy/.env exec caddy caddy reload --config /etc/caddy/Caddyfile`
4. `deploy/.env`: from `deploy/.env.example`, with scc-cms's Postgres/Redis values and a new `ADMIN_PASSWORD`.
5. Start (from this repo): `docker compose -f deploy/docker-compose.yml up -d --build`
   Migrations run when the API starts.
6. Update: `git pull`, then step 5 again.
