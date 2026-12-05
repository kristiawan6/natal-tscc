-- Christmas services and their seat quota. Change capacity/time here (or with UPDATE) before opening registration.
create table services (
  id smallint primary key,
  name text not null,
  time text not null, -- shown as-is, e.g. "16.00"
  capacity int not null check (capacity >= 0)
);

insert into services (id, name, time, capacity) values
  (1, 'Ibadah Pertama', '16.00', 700),
  (2, 'Ibadah Kedua', '20.00', 700);

-- One registration per phone number; each name takes one seat.
create table registrations (
  phone text primary key,
  email text not null,
  names jsonb not null check (jsonb_array_length(names) between 1 and 4),
  service_id smallint not null references services (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index registrations_service_idx on registrations (service_id);
