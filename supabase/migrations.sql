-- Шифрование паролей сотрудников (2026-05-05)
-- password_plain переименован в password_encrypted, данные обнулены
-- Шифрование/дешифрование: AES-256-GCM в lib/crypto.ts, ключ EMPLOYEE_PASSWORD_KEY в .env.local
-- ALTER TABLE public.employees RENAME COLUMN password_plain TO password_encrypted;
-- UPDATE public.employees SET password_encrypted = NULL;

-- Таблица компаний
create table if not exists public.companies (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  description text check (char_length(description) <= 100),
  owner_id uuid references auth.users(id) on delete cascade not null,
  created_at timestamptz default now() not null
);

-- Row Level Security
alter table public.companies enable row level security;

-- Пользователь видит только свои компании
create policy "owner select" on public.companies
  for select using (auth.uid() = owner_id);

-- Пользователь создаёт компании только для себя
create policy "owner insert" on public.companies
  for insert with check (auth.uid() = owner_id);

-- Пользователь редактирует только свои компании
create policy "owner update" on public.companies
  for update using (auth.uid() = owner_id);

-- Пользователь удаляет только свои компании
create policy "owner delete" on public.companies
  for delete using (auth.uid() = owner_id);

-- =============================================
-- MIGRATION: profiles + user_code + invitations
-- =============================================

-- Таблица профилей
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  user_code text unique not null default '',
  created_at timestamptz default now() not null
);

alter table public.profiles enable row level security;

create policy "profiles_select_all" on public.profiles
  for select using (true);

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

-- Функция генерации user_code (8 uppercase chars)
create or replace function generate_user_code() returns text as $$
declare
  code text;
  taken boolean;
begin
  loop
    code := upper(substring(md5(random()::text || clock_timestamp()::text) from 1 for 8));
    select exists(select 1 from public.profiles where user_code = code) into taken;
    exit when not taken;
  end loop;
  return code;
end;
$$ language plpgsql;

-- Триггер: создаёт профиль при регистрации
create or replace function handle_new_user() returns trigger as $$
begin
  insert into public.profiles (id, full_name, user_code)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    generate_user_code()
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Таблица приглашений в компании
create table if not exists public.company_invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  company_name text not null,
  invited_by uuid not null references auth.users(id),
  invited_by_name text,
  invited_user_id uuid references auth.users(id),
  invited_email text,
  token text unique not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz default now() not null,
  expires_at timestamptz default now() + interval '7 days' not null
);

alter table public.company_invitations enable row level security;

create policy "invitations_select" on public.company_invitations
  for select using (auth.uid() = invited_user_id or auth.uid() = invited_by);

create policy "invitations_insert" on public.company_invitations
  for insert with check (auth.uid() = invited_by);

create policy "invitations_update" on public.company_invitations
  for update using (auth.uid() = invited_user_id or auth.uid() = invited_by);
