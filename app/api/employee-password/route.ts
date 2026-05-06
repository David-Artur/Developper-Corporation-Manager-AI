import { supabaseAdmin } from '@/lib/supabase-admin'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { decryptPassword, encryptPassword } from '@/lib/crypto'

async function getRequestUser() {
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
  return user
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const employeeId = searchParams.get('employee_id')
  if (!employeeId) return NextResponse.json({ error: 'Missing employee_id' }, { status: 400 })

  const user = await getRequestUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: employee } = await supabaseAdmin
    .from('employees')
    .select('owner_id, password_encrypted, password_owner_managed')
    .eq('id', employeeId)
    .single()

  if (!employee) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (employee.owner_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (!employee.password_owner_managed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  if (!employee.password_encrypted) return NextResponse.json({ password: null })

  const password = decryptPassword(employee.password_encrypted)
  return NextResponse.json({ password })
}

export async function POST(req: Request) {
  const { employee_id, password } = await req.json()
  if (!employee_id || !password) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })

  const user = await getRequestUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: employee } = await supabaseAdmin
    .from('employees')
    .select('owner_id, password_owner_managed')
    .eq('id', employee_id)
    .single()

  if (!employee || employee.owner_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (!employee.password_owner_managed) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const encrypted = encryptPassword(password)
  const { error } = await supabaseAdmin
    .from('employees')
    .update({ password_encrypted: encrypted })
    .eq('id', employee_id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
