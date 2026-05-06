import { supabaseAdmin } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const { login } = await req.json()
  if (!login) return NextResponse.json({ error: 'Missing login' }, { status: 400 })

  const { data: employee } = await supabaseAdmin
    .from('employees')
    .select('auth_user_id')
    .eq('login', login.trim())
    .maybeSingle()

  if (!employee?.auth_user_id) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { data: authData } = await supabaseAdmin.auth.admin.getUserById(employee.auth_user_id)
  if (!authData.user?.email) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json({ email: authData.user.email })
}
