-- Account directory for myHealth.
-- The Next.js server writes these tables with the Supabase service role
-- after it has verified the Firebase ID token. There are no client policies:
-- a browser cannot read another account's row.

create table if not exists public.profiles (
  firebase_uid text primary key,
  email text not null unique,
  display_name text not null,
  role text not null check (role in ('patient', 'clinician')),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinician_panels (
  firebase_uid text primary key references public.profiles (firebase_uid),
  panel jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.patient_records (
  firebase_uid text primary key references public.profiles (firebase_uid),
  display_name text not null,
  record jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.clinician_panels enable row level security;
alter table public.patient_records enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.clinician_panels from anon, authenticated;
revoke all on table public.patient_records from anon, authenticated;
