import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase'
import { initUserWorkspace } from '@/lib/workspace'

export async function POST() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const displayName = user.user_metadata?.name ?? user.email?.split('@')[0] ?? 'User'

  try {
    await initUserWorkspace(user.id, displayName)
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
