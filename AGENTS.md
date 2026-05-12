# AGENTS.md

> Инструкция для AI-агентов (Claude Code, Cursor, GitHub Copilot, Codex и др.), работающих с этим репозиторием.
> Формат соответствует открытому стандарту [agents.md](https://agents.md).

---

## 1. Обзор проекта

**Developper Corporation Manager AI (DCM)** — B2B CRM-система для строительных компаний.

- **Назначение:** управление компаниями, сотрудниками, документами и стройпроектами с AI-распознаванием бумаг.
- **Тип приложения:** Web (Next.js 14 App Router) + PWA.
- **Язык интерфейса и общения с пользователем:** русский.
- **Деплой:** DigitalOcean (IP `167.71.125.204`, порт `3000`).
- **Репозиторий:** https://github.com/David-Artur/Developper-Corporation-Manager-AI
- **Владелец:** David (`davidarturiva@gmail.com`).

---

## 2. Технологический стек

| Слой | Технология | Версия |
|------|-----------|--------|
| Фреймворк | Next.js (App Router) | 14.2.35 |
| Язык | TypeScript (strict) | 5.x |
| UI | React | 18.x |
| Стили | Tailwind CSS | 3.4.x |
| БД + Auth | Supabase (PostgreSQL + RLS) | 2.105.x |
| Хранилище файлов | Supabase Storage | bucket `workspace`, `scans` |
| AI | Anthropic SDK (`@anthropic-ai/sdk`) | модель `claude-sonnet-4-6` |
| PWA | next-pwa | 5.6.x |
| Обработка изображений | sharp, heic-convert | — |
| Среда выполнения | Node.js | 18.x |

---

## 3. Структура репозитория

```
.
├── app/                          # Next.js App Router
│   ├── api/                      # Route Handlers (server-side)
│   │   ├── create-employee-account/
│   │   ├── delete-employee-account/
│   │   ├── employee-forgot-password/
│   │   ├── employee-login-info/
│   │   ├── employee-password/
│   │   ├── invitation-respond/
│   │   ├── invitations/
│   │   ├── invite/
│   │   ├── invite-info/
│   │   ├── link-invitations/
│   │   ├── my-documents/
│   │   ├── preview-image/
│   │   ├── referrals/
│   │   ├── reset-employee-password/
│   │   ├── save-referrer/
│   │   ├── set-my-password/
│   │   ├── signed-url/
│   │   ├── transcribe-scan/      # AI-распознавание документов (главный)
│   │   ├── transcribe/           # ⚠ устаревший, под удаление
│   │   └── workspace/
│   │       ├── add-widget/
│   │       ├── backup/
│   │       ├── company-info/
│   │       ├── init-company/
│   │       ├── init-user/
│   │       └── migrate/
│   ├── auth/                     # вход / регистрация
│   ├── cabinet/                  # личный кабинет сотрудника
│   ├── company/[id]/             # страницы компании
│   │   ├── documents/
│   │   ├── employees/
│   │   ├── equipment/            # модуль «Техника»
│   │   ├── tasks/                # модуль «Задачи»
│   │   ├── tools/                # модуль «Инструменты»
│   │   └── page.tsx
│   ├── dashboard/                # рабочий стол owner-а
│   ├── invite/                   # приём приглашений
│   ├── reset-password/
│   ├── setup/                    # первый вход сотрудника
│   ├── layout.tsx                # корневой layout + PWA meta
│   ├── globals.css
│   └── page.tsx                  # редирект на /auth
├── components/                   # переиспользуемые React-компоненты
│   ├── CardEditor.tsx
│   ├── CompanyModal.tsx
│   ├── DocumentCard.tsx
│   ├── EmployeeCard.tsx
│   ├── EmployeeModal.tsx
│   └── ProfileModal.tsx
├── lib/
│   ├── crypto.ts                 # AES-256-GCM шифрование паролей сотрудников
│   ├── supabase.ts               # браузерный клиент (createBrowserClient, ANON_KEY)
│   ├── supabase-admin.ts         # серверный admin-клиент (SERVICE_ROLE_KEY)
│   ├── widgets.ts                # реестр модулей компании
│   └── workspace.ts              # файловая структура user/company в Storage
├── supabase/
│   └── migrations.sql            # SQL-миграции (применяются вручную)
├── public/
│   ├── manifest.json             # PWA манифест
│   └── icons/                    # 192×192, 512×512
├── .env.local                    # секреты (в .gitignore)
├── next.config.mjs
├── tailwind.config.ts
├── tsconfig.json
├── package.json
├── README.md
├── CLAUDE.md                     # инструкция для Claude Code (legacy)
└── AGENTS.md                     # этот файл
```

---

## 4. Команды разработки

```bash
npm run dev      # dev-сервер на порту 3000 (или 3001/3002)
npm run build    # production-сборка
npm run start    # запуск production-сборки
npm run lint     # ESLint (next-lint)
npx tsc --noEmit # проверка типов без сборки
```

**Перед коммитом обязательно:** запускать `npm run lint` и `npx tsc --noEmit`.

---

## 5. Переменные окружения (`.env.local`)

```
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Site URL (используется в письмах-приглашениях)
NEXT_PUBLIC_SITE_URL=http://167.71.125.204:3000

# AI
ANTHROPIC_API_KEY=

# Шифрование паролей сотрудников
EMPLOYEE_PASSWORD_KEY=  # 32 байта hex
```

**Правила:**
- `NEXT_PUBLIC_*` — переменные доступны в браузере. **Никогда не клади туда секреты.**
- Серверные ключи (`SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `EMPLOYEE_PASSWORD_KEY`) — только в Route Handlers / Server Components.

---

## 6. Архитектура

### 6.1 Аутентификация

Единый flow `/auth` для всех типов пользователей:

- **Owner** — регистрируется по email/паролю.
- **Employee (сотрудник)** — создаётся owner-ом, получает логин формата `a348291` (1 буква + 6 цифр). Технически в Supabase Auth email = `{login}@stroy.local`. Пароль генерируется автоматически (6 букв + 4 цифры).

После входа пользователь попадает в `/dashboard` с ролевыми вкладками:
- **Мой профиль** — личный кабинет.
- **Мой бизнес** — компании, которыми пользователь владеет.
- **Моя работа** — компании, где пользователь трудоустроен.

Связь: `profiles ↔ employments ↔ companies` (many-to-many с ролями).

**Email confirmation обязателен** — без подтверждённой почты доступ к dashboard закрыт.

### 6.2 Workspace и модульная система

Каждый пользователь получает изолированный workspace в Supabase Storage (bucket `workspace`):

```
users/
  {user_id}/
    profile.json
    companies/
      {company_number}/         # ID компании: 1 буква + 6 цифр (C000001)
        company.json
        modules/
          tasks.json
          equipment.json
          tools.json
          ...
        files/
          {uploaded files}
```

**Модули (виджеты)** — opt-in, добавляются в компанию вручную:

| Ключ | Название | Иконка | Описание |
|------|----------|--------|----------|
| `employees` | Сотрудники | 👷 | Управление персоналом |
| `documents` | Документы | 📄 | Хранение + AI-распознавание |
| `tasks` | Задачи | ✅ | Поручения между сотрудниками |
| `equipment` | Техника | 🚛 | Учёт строительной техники |
| `tools` | Инструменты | 🔧 | Инвентаризация |

Реестр модулей — `lib/widgets.ts`. Каждый модуль имеет:
- метаданные (`label`, `icon`, `description`)
- встроенную инструкцию (`title`, `intro`, `features[]`, `steps[]`)
- собственную страницу `app/company/[id]/{module}/page.tsx`

### 6.3 База данных (PostgreSQL через Supabase)

Основные таблицы:

| Таблица | Назначение |
|---------|-----------|
| `companies` | Компании пользователя (`owner_id → auth.users`) |
| `profiles` | Профили (1:1 с `auth.users`), уникальный `user_code` |
| `employees` | Сотрудники (привязаны к `company_id` и опционально `auth_user_id`) |
| `employee_field_definitions` | Шаблон кастомных полей карточки сотрудника |
| `employee_field_values` | Значения кастомных полей |
| `company_invitations` | Email-приглашения в компании |
| `scans` | Документы с AI-распознаванием (jsonb `result`) |
| `employee_documents` | Связь документов с сотрудниками |

**Правила схемы:**
- PK — UUID (`gen_random_uuid()`).
- В каждой таблице `created_at timestamptz default now()`.
- **RLS обязательно** на каждой таблице — пользователь видит только свои данные.
- Изменения схемы — в `supabase/migrations.sql`.

### 6.4 AI-распознавание документов

Эндпоинт `POST /api/transcribe-scan`:

1. Получает `scan_id`.
2. Скачивает файл из Supabase Storage (bucket `scans`).
3. HEIC → JPEG (через `heic-convert`).
4. Изображения сжимаются `sharp` (лимит 4 MB, max 3000 px, quality 85 → 45).
5. PDF отправляется как `document` в Claude API.
6. Запрос к Claude (`claude-sonnet-4-6`, `max_tokens: 2048`).
7. JSON из ответа парсится и сохраняется в `scans.result`.
8. Обновляются счётчики токенов компании.

**Поддерживаемые форматы:** JPG, PNG, WebP, GIF, HEIC/HEIF, PDF (до 10 MB).

**Стоимость:** $3 / 1M input-токенов, $15 / 1M output-токенов (отображается в UI вкладки «Статистика»).

---

## 7. Правила написания кода

### TypeScript
- **Strict mode**. Никаких `any`.
- Интерфейсы — PascalCase (`Company`, `Employee`, `Document`).
- Props компонента — отдельный `interface Props` перед компонентом.

### React / Next.js
- По умолчанию — серверные компоненты.
- `"use client"` — только если есть state, эффекты или браузерные API.
- Один компонент — один файл `PascalCase.tsx` в `components/`.

### API Routes
- Каждый маршрут — отдельная папка `app/api/{action-name}/route.ts`.
- Возврат через `NextResponse.json(data, { status })` с явным HTTP-статусом.
- Валидация входных данных **до** обращения к БД.
- Серверные операции — через `lib/supabase-admin.ts` (SERVICE_ROLE_KEY).

### Supabase
- Браузер: `createClient()` из `lib/supabase.ts` (ANON_KEY).
- Сервер: `supabaseAdmin` из `lib/supabase-admin.ts` (SERVICE_ROLE_KEY).
- **Никогда** не использовать SERVICE_ROLE_KEY на клиенте.
- Любая новая таблица требует RLS-политик.

### Стили (Tailwind)
- Только Tailwind, никаких CSS-модулей кроме `globals.css`.
- Тёмная тема:
  - фон страницы: `bg-slate-900` (#0f172a)
  - карточки: `bg-slate-800`
  - акцент: `blue-600`
  - скругления: `rounded-xl` / `rounded-2xl`
- Адаптивный дизайн обязателен (mobile + desktop).

### Общие правила
- **Комментарии** — только когда логика неочевидна. Не описывать «что делает код», только «почему».
- **Никаких `console.log`** в коммитимом коде.
- Удалённый код — удалять, не оставлять закомментированным.
- Локализация: все строки UI — на русском.

---

## 8. Безопасность

- **Пароли сотрудников** хранятся зашифрованными (AES-256-GCM, ключ `EMPLOYEE_PASSWORD_KEY`) в `employees.password_encrypted` — owner может посмотреть пароль до того, как сотрудник его сменит.
- **SERVICE_ROLE_KEY** — только серверная сторона.
- **RLS** включён на всех таблицах.
- Файлы из Storage отдаются через `signed URL` (`/api/signed-url`), не через публичные ссылки.
- При операциях с авторизацией всегда проверять `auth.uid()` на стороне БД и в Route Handler.

---

## 9. Известные подводные камни (gotchas)

- **Supabase Site URL** (Dashboard → Settings → Auth → Site URL) переопределяет параметр `redirectTo` в коде. Должен быть `http://167.71.125.204:3000`. В Redirect URLs указать `http://167.71.125.204:3000/**`.
- **Триггер `handle_new_user`** падал из-за `search_path` — фикс: `SET search_path = public` + `EXCEPTION WHEN OTHERS`.
- **Resend** убран из проекта (без верификации домена шлёт только на email владельца аккаунта). Используется Supabase Auth SMTP.
- **Dev-режим Supabase** использует Inbucket (локальная почта-заглушка), реальные письма не доходят. Для тестов приглашений — использовать удалённый Supabase-проект.
- **Старый маршрут** `app/api/transcribe/route.ts` — вероятно не используется. Перед удалением проверить, что нет вызовов.
- **`NEXT_PUBLIC_SITE_URL`** — встраивается в письма-приглашения. Неверное значение ломает invite-flow.

---

## 10. Git workflow

- Основная ветка: `main`.
- Коммитить только проверенный код: пройден `npm run lint` и `npx tsc --noEmit`.
- Стиль сообщений коммитов — короткие, на русском или английском, в повелительном наклонении:
  - `add employee invitation API`
  - `fix HEIC conversion in transcribe-scan`
  - `обновить схему employees`
- Не коммитить `.env.local`, `node_modules`, `.next`, `tsconfig.tsbuildinfo`.

---

## 11. Деплой

**Сервер:** DigitalOcean, `167.71.125.204`, папка `/root/Developper-Corporation-Manager-AI`.

```bash
# на сервере
cd /root/Developper-Corporation-Manager-AI
git pull origin main
npm install
npm run build
# рестарт через systemd / pm2 (см. systemd-user-services в knowledge base)
```

**Точка входа:** http://167.71.125.204:3000

---

## 12. Roadmap

Готово:
- [x] Аутентификация (единая, ролевая)
- [x] Компании
- [x] Сотрудники с кастомными полями
- [x] Документы + AI-распознавание
- [x] Email-приглашения
- [x] Модульная система (tasks, equipment, tools)
- [x] User-specific workspace в Storage

В разработке / запланировано:
- [ ] Объекты (строительные проекты)
- [ ] Заявки
- [ ] Сметы
- [ ] Отчёты
- [ ] Чистка старого `/api/transcribe`

---

## 13. Дополнительная документация

- `README.md` — краткий старт для разработчика.
- `CLAUDE.md` — legacy-инструкции (заменяются этим файлом).
- `supabase/migrations.sql` — актуальная схема БД.
- `lib/widgets.ts` — каноничный реестр модулей и встроенные инструкции для пользователя.

---

## 14. Контакт

Владелец проекта: **David** — `davidarturiva@gmail.com`.

При работе с проектом всегда отвечать пользователю **на русском языке**.
