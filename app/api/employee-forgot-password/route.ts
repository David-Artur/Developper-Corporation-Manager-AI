import { supabaseAdmin } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'

function maskEmail(email: string): string {
  const [name, domain] = email.split('@')
  const masked = name.length <= 2 ? name[0] + '***' : name[0] + '***' + name[name.length - 1]
  return `${masked}@${domain}`
}

export async function POST(req: Request) {
  const { login } = await req.json()
  if (!login) return NextResponse.json({ error: 'Укажите логин' }, { status: 400 })

  const { data: employee } = await supabaseAdmin
    .from('employees')
    .select('auth_user_id, email')
    .eq('login', login.trim())
    .maybeSingle()

  if (!employee?.auth_user_id) {
    return NextResponse.json({ error: 'Сотрудник не найден' }, { status: 404 })
  }
  if (!employee.email) {
    return NextResponse.json({ error: 'Email не указан. Обратитесь к администратору компании.' }, { status: 400 })
  }

  // Переключаем auth-email на личный email сотрудника, чтобы Supabase мог отправить письмо
  await supabaseAdmin.auth.admin.updateUserById(employee.auth_user_id, {
    email: employee.email,
    email_confirm: true,
  })

  const { error } = await supabaseAdmin.auth.resetPasswordForEmail(employee.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/reset-password`,
  })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ maskedEmail: maskEmail(employee.email) })
}
