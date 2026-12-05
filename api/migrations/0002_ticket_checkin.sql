-- Ticket code behind the QR (random, 10 hex chars; existing rows get their own) and who of the group came in.
-- checkins: {"<name>": "<time>"}. One shared QR per registration, so each name is ticked at the door.
alter table registrations
  add column ticket text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  add column checkins jsonb not null default '{}';
