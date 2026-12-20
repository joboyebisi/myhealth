-- Signed care plans, one row per Google account.
-- The app writes with the Supabase service role. Patients do not query this table directly.

create table if not exists public.patient_records (
  firebase_uid text primary key,
  display_name text not null,
  record jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.patient_records enable row level security;
