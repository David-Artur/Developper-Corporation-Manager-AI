import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'Token required' }, { status: 400 })

  const { data: invitation } = await supabaseAdmin
    .from('company_invitations')
    .select('invited_email, company_name')
    .eq('token', token)
    .eq('status', 'pending')
    .maybeSingle()

  if (!invitation) return NextResponse.json({ error: 'Приглашение не найдено' }, { status: 404 })

  return NextResponse.json({
    email: invitation.invited_email ?? '',
    company_name: invitation.company_name,
  })
}
