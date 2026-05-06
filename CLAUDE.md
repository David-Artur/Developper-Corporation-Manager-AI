# Developper Corporation Manager AI

CRM-система для строительных компаний. Язык общения: **русский**.

## Стек

| Слой | Технология |
|------|-----------|
| Фреймворк | Next.js 14 (App Router) |
| Язык | TypeScript (strict) |
| Стили | Tailwind CSS |
| БД / Auth | Supabase (PostgreSQL + RLS) |
| AI | Anthropic SDK (`@anthropic-ai/sdk`) |
| PWA | next-pwa (manifest + apple-touch-icon) |
| Изображения | sharp, heic-convert |
| Среда | Node.js 18.x |

## Структура проекта

```
app/
  api/                    — Route Handlers (серверные)
    create-employee-account/
    delete-employee-account/
    preview-image/
    reset-employee-password/
    signed-url/
    transcribe-scan/
    transcribe/
  auth/page.tsx           — вход и регистрация
  cabinet/page.tsx        — личный кабинет
  company/[id]/           — страницы компании
    page.tsx
    documents/page.tsx
    employees/page.tsx
  dashboard/page.tsx      — рабочий стол
  layout.tsx              — корневой layout с PWA meta
  globals.css             — глобальные стили (тёмная тема)
components/               — переиспользуемые компоненты
  CompanyModal.tsx
  DocumentCard.tsx
  EmployeeCard.tsx
  EmployeeModal.tsx
lib/
  supabase.ts             — браузерный клиент (createBrowserClient)
  supabase-admin.ts       — серверный admin-клиент
supabase/
  migrations.sql          — SQL-миграции
public/
  manifest.json           — PWA манифест
  icons/                  — иконки 192x192 и 512x512
```

## Правила кода

### TypeScript
- Строгая типизация, никаких `any`
- Интерфейсы — PascalCase: `Company`, `Employee`, `Document`
- Серверные компоненты по умолчанию; `"use client"` только при наличии стейта или браузерных API

### Компоненты
- Один компонент — один файл в `components/`
- Именование файлов: `PascalCase.tsx`
- Пропсы описывать отдельным `interface Props` перед компонентом

### Supabase
- Браузерные компоненты → `createClient()` из `lib/supabase.ts`
- Route Handlers и серверные операции → `lib/supabase-admin.ts`
- Все таблицы обязаны иметь RLS политики
- Новые таблицы и изменения схемы добавлять в `supabase/migrations.sql`

### API Routes
- Каждый маршрут в своей папке: `app/api/action-name/route.ts`
- Возвращать `NextResponse.json()` с явным HTTP-статусом
- Валидировать входные данные до обращения к БД

### Стили
- Только Tailwind CSS, никаких отдельных CSS-файлов кроме `globals.css`
- Тёмная тема: фон `slate-900` (#0f172a), карточки `slate-800`
- Акцент: `blue-600`
- Скругления: `rounded-xl` / `rounded-2xl`
- Адаптивный дизайн — desktop и mobile

### Общие правила
- Комментарии только если логика неочевидна
- Никаких `console.log` в коде
- Публичные переменные окружения: `NEXT_PUBLIC_*`; серверные: без префикса

## База данных

**Таблицы:**
- `companies` — компании пользователя (`owner_id → auth.users`)

**Правила:**
- UUID как primary key (`gen_random_uuid()`)
- `created_at timestamptz default now()` в каждой таблице
- RLS: пользователь работает только со своими данными

## Переменные окружения (`.env.local`)

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

## Модули

- [x] Авторизация
- [x] Компании
- [x] Сотрудники
- [x] Документы (с AI-транскрибацией)
- [ ] Объекты (строительные проекты)
- [ ] Заявки
- [ ] Задачи
- [ ] Сметы
- [ ] Отчёты

## Команды

```bash
npm run dev    # dev-сервер на порту 3000
npm run build  # продакшн-сборка
npm run lint   # линтер
```

## История проекта
- Создан: 2026-05-03
- Среда: DigitalOcean сервер, папка `/root/Developper-Corporation-Manager-AI`
