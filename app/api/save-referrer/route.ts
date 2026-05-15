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

  const { ref_code } = await req.json() as { ref_code: string }
  if (!ref_code) return NextResponse.json({ error: 'No ref_code' }, { status: 400 })

  const code = ref_code.trim().replace(/^#/, '').toUpperCase()

  // Находим инвайтера по user_code
  const { data: referrer } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('user_code', code)
    .maybeSingle()

  if (!referrer || referrer.id === user.id) {
    return NextResponse.json({ success: false })
  }

  // Записываем referrer_id ТОЛЬКО если он ещё не установлен
  await supabaseAdmin
    .from('profiles')
    .update({ referrer_id: referrer.id })
    .eq('id', user.id)
    .is('referrer_id', null)

  return NextResponse.json({ success: true })
}
