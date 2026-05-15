import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function POST() {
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
  if (!user?.email) return NextResponse.json({ linked: 0 })

  const email = user.email.toLowerCase()

  const { data: orphans } = await supabaseAdmin
    .from('company_invitations')
    .select('id')
    .eq('invited_email', email)
    .is('invited_user_id', null)
    .eq('status', 'pending')

  if (!orphans || orphans.length === 0) {
    const { count } = await supabaseAdmin
      .from('company_invitations')
      .select('id', { count: 'exact', head: true })
      .eq('invited_user_id', user.id)
      .eq('status', 'pending')
    return NextResponse.json({ linked: count ?? 0 })
  }

  await supabaseAdmin
    .from('company_invitations')
    .update({ invited_user_id: user.id })
    .eq('invited_email', email)
    .is('invited_user_id', null)
    .eq('status', 'pending')

  const { count } = await supabaseAdmin
    .from('company_invitations')
    .select('id', { count: 'exact', head: true })
    .eq('invited_user_id', user.id)
    .eq('status', 'pending')

  return NextResponse.json({ linked: count ?? 0 })
}
