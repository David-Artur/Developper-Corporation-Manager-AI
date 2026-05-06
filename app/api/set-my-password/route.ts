import { supabaseAdmin } from '@/lib/supabase-admin'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const { password, email } = await req.json()
  if (!password || password.length < 6) {
    return NextResponse.json({ error: 'Пароль должен быть не менее 6 символов' }, { status: 400 })
  }
  if (!email || !email.includes('@')) {
    return NextResponse.json({ error: 'Укажите корректный email' }, { status: 400 })
  }

  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: employee } = await supabaseAdmin
    .from('employees')
    .select('id, login')
    .eq('auth_user_id', user.id)
    .maybeSingle()

  if (!employee?.login) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(user.id, { password })
  if (authError) return NextResponse.json({ error: authError.message }, { status: 500 })

  // email хранится только в employees.email — НЕ в Supabase Auth
  await supabaseAdmin
    .from('employees')
    .update({ password_encrypted: null, password_owner_managed: false, email })
    .eq('id', employee.id)

  return NextResponse.json({ ok: true })
}
