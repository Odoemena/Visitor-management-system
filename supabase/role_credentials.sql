create extension if not exists pgcrypto;

create table if not exists public.role_credentials (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('admin', 'frontdesk', 'visitor')),
  email text not null unique,
  password_hash text not null,
  created_at timestamptz default now()
);

create unique index if not exists role_credentials_role_key
  on public.role_credentials (role);

alter table public.role_credentials enable row level security;

create or replace function public.verify_role_login(
  p_email text,
  p_password text
)
returns table (
  email text,
  role text
)
language sql
security definer
set search_path = public, extensions
as $$
  select email, role
  from public.role_credentials
  where email = p_email
    and password_hash = extensions.crypt(p_password, password_hash)
  limit 1;
$$;

insert into public.role_credentials (role, email, password_hash)
values
  ('admin', 'dutchchibuzor@gmail.com', extensions.crypt('1234567', extensions.gen_salt('bf'))),
  ('frontdesk', 'frontdesk@gmail.com', extensions.crypt('1234567', extensions.gen_salt('bf'))),
  ('visitor', 'visitor#gmail.com', extensions.crypt('1234567', extensions.gen_salt('bf')))
on conflict (role)
do update set
  email = excluded.email,
  password_hash = excluded.password_hash;
