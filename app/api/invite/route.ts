import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { supabaseAdmin } from '@/lib/supabase-admin'

async function sendInviteEmail(email: string, redirectUrl: string) {
  // signInWithOtp отправляет magic link на любой email (существующий или новый)
  const tempClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
  try {
    await tempClient.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: redirectUrl,
        shouldCreateUser: true,
      },
    })
  } catch {
    // Игнорируем — приглашение уже сохранено в БД
  }
}

function createServerSupabase() {
  const cookieStore = cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get: (name) => cookieStore.get(name)?.value,
        set: () => {},
        remove: () => {},
      },
    }
  )
}

export async function POST(req: NextRequest) {
  const supabase = createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const { company_id, invite_type, value } = body as {
    company_id: string
    invite_type: 'user_code' | 'email'
    value: string
  }

  if (!company_id || !invite_type || !value) {
    return NextResponse.json({ error: 'Недостаточно данных' }, { status: 400 })
  }

  const { data: company } = await supabaseAdmin
    .from('companies')
    .select('id, name')
    .eq('id', company_id)
    .eq('owner_id', user.id)
    .maybeSingle()

  if (!company) return NextResponse.json({ error: 'Компания не найдена или нет доступа' }, { status: 403 })

  const { data: inviterProfile } = await supabaseAdmin
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .maybeSingle()

  const inviterName = inviterProfile?.full_name ?? 'Администратор'
  const token = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://167.71.125.204:3000'

  if (invite_type === 'user_code') {
    const { data: targetProfile } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('user_code', value.trim().replace(/^#/, '').toUpperCase())
      .maybeSingle()

    if (!targetProfile) {
      return NextResponse.json({ error: 'Пользователь не найден' }, { status: 404 })
    }

    const { data: existing } = await supabaseAdmin
      .from('company_invitations')
      .select('id')
      .eq('company_id', company_id)
      .eq('invited_user_id', targetProfile.id)
      .eq('status', 'pending')
      .maybeSingle()

    if (existing) {
      return NextResponse.json({ error: 'Приглашение уже отправлено' }, { status: 409 })
    }

    await supabaseAdmin.from('company_invitations').insert({
      company_id,
      company_name: company.name,
      invited_by: user.id,
      invited_by_name: inviterName,
      invited_user_id: targetProfile.id,
      token,
      status: 'pending',
    })

    // Достаём email пользователя и отправляем уведомление
    const { data: { user: targetUser } } = await supabaseAdmin.auth.admin.getUserById(targetProfile.id)
    if (targetUser?.email) {
      await sendInviteEmail(targetUser.email, `${siteUrl}/dashboard?tab=work`)
    }

    return NextResponse.json({ success: true })
  }

  return NextResponse.json({ error: 'Приглашение возможно только по ID пользователя' }, { status: 400 })
}
