import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function POST(req: NextRequest) {
  const cookieStore = cookies()
  const supabase = createServerClient(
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

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json() as {
    invitation_id?: string
    token?: string
    action: 'accept' | 'decline'
  }

  const { action } = body
  if (!action) return NextResponse.json({ error: 'Недостаточно данных' }, { status: 400 })

  let invitation: Record<string, string> | null = null

  if (body.token) {
    const { data } = await supabaseAdmin
      .from('company_invitations')
      .select('*')
      .eq('token', body.token)
      .eq('status', 'pending')
      .maybeSingle()
    invitation = data
  } else if (body.invitation_id) {
    const { data } = await supabaseAdmin
      .from('company_invitations')
      .select('*')
      .eq('id', body.invitation_id)
      .eq('status', 'pending')
      .maybeSingle()
    invitation = data
  }

  if (!invitation) {
    return NextResponse.json({ error: 'Приглашение не найдено' }, { status: 404 })
  }

  // Verify this invitation belongs to the current user
  const { data: { user: fullUser } } = await supabaseAdmin.auth.admin.getUserById(user.id)
  const userEmail = fullUser?.email?.toLowerCase()

  const isForUser =
    invitation.invited_user_id === user.id ||
    (invitation.invited_email && invitation.invited_email.toLowerCase() === userEmail)

  if (!isForUser) {
    return NextResponse.json({ error: 'Нет доступа' }, { status: 403 })
  }

  await supabaseAdmin
    .from('company_invitations')
    .update({ status: action === 'accept' ? 'accepted' : 'declined' })
    .eq('id', invitation.id)

  if (action === 'accept') {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle()

    await supabaseAdmin.from('employees').insert({
      company_id: invitation.company_id,
      auth_user_id: user.id,
      owner_id: invitation.invited_by,
      name: profile?.full_name ?? userEmail ?? 'Сотрудник',
      password_owner_managed: false,
    })
  }

  return NextResponse.json({ success: true })
}
