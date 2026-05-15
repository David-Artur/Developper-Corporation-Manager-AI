import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { initUserWorkspace, initCompanyWorkspace, paths } from '@/lib/workspace'

const BUCKET = 'workspace'

// Запустить один раз для миграции существующих данных на новую структуру:
// users/{userId}/companies/{companyNumber}/...
// Защищён служебным токеном.
export async function POST(req: Request) {
  const auth = req.headers.get('x-migrate-token')
  if (auth !== process.env.MIGRATE_SECRET) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const results: string[] = []
  const errors: string[] = []

  // ── 1. Профили пользователей ──────────────────────────────────────────────
  const { data: users } = await supabaseAdmin.auth.admin.listUsers()
  const owners = (users?.users ?? []).filter(u =>
    u.email && !u.email.endsWith('@stroy.local')
  )

  for (const user of owners) {
    const displayName = user.user_metadata?.name ?? user.email?.split('@')[0] ?? 'User'
    try {
      await initUserWorkspace(user.id, displayName)
      results.push(`✓ profile: ${user.email}`)
    } catch (e) {
      errors.push(`✗ profile ${user.email}: ${e}`)
    }
  }

  // ── 2. Компании: перенос со старого пути на новый ─────────────────────────
  const { data: companies } = await supabaseAdmin
    .from('companies')
    .select('id, name, company_number, owner_id, tokens_limit, storage_limit_bytes')

  for (const company of companies ?? []) {
    try {
      const oldRoot = `users/${company.owner_id}/companies/${company.id}`
      const newRoot = paths.companyRoot(company.owner_id, company.company_number)

      // Перенос всех файлов из старого корня в новый
      const { data: oldFiles } = await supabaseAdmin.storage.from(BUCKET).list(oldRoot, { limit: 1000 })
      if (oldFiles && oldFiles.length) {
        for (const f of oldFiles) {
          if (!f.name) continue
          const from = `${oldRoot}/${f.name}`
          const to = `${newRoot}/${f.name}`
          await supabaseAdmin.storage.from(BUCKET).move(from, to).catch(() => null)
        }
      }

      // Создаём company.json со свежими данными (перезаписывает, если уже был)
      await initCompanyWorkspace(
        company.owner_id,
        company.company_number,
        company.name,
        company.owner_id,
        company.tokens_limit,
        company.storage_limit_bytes
      )

      results.push(`✓ company: ${company.name} → ${company.company_number}`)
    } catch (e) {
      errors.push(`✗ company ${company.name}: ${e}`)
    }
  }

  return NextResponse.json({ results, errors, total: results.length, failed: errors.length })
}
