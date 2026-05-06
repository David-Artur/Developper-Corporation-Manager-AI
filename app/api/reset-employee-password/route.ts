import { supabaseAdmin } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const { auth_user_id, password } = await req.json()
  const { error } = await supabaseAdmin.auth.admin.updateUserById(auth_user_id, { password })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}
