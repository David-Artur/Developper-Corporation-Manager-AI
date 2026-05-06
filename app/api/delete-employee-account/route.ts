import { supabaseAdmin } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const { auth_user_id } = await req.json()
  // Only delete accounts with @stroy.local — protects owner accounts
  const { data: user } = await supabaseAdmin.auth.admin.getUserById(auth_user_id)
  if (!user?.user?.email?.endsWith('@stroy.local')) {
    return NextResponse.json({ error: 'Cannot delete this account' }, { status: 403 })
  }
  const { error } = await supabaseAdmin.auth.admin.deleteUser(auth_user_id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}
