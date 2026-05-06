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
