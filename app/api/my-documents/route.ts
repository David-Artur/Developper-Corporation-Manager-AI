import { supabaseAdmin } from '@/lib/supabase-admin'
import { NextResponse } from 'next/server'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const employeeId = searchParams.get('employee_id')
  if (!employeeId) return NextResponse.json({ error: 'employee_id required' }, { status: 400 })

  const { data: links, error: linksError } = await supabaseAdmin
    .from('employee_documents')
    .select('scan_id')
    .eq('employee_id', employeeId)

  if (linksError) return NextResponse.json({ error: linksError.message }, { status: 500 })
  if (!links || links.length === 0) return NextResponse.json({ documents: [] })

  const scanIds = links.map((l: { scan_id: string }) => l.scan_id)

  const { data: scans, error: scansError } = await supabaseAdmin
    .from('scans')
    .select('*')
    .in('id', scanIds)
    .order('created_at', { ascending: false })

  if (scansError) return NextResponse.json({ error: scansError.message }, { status: 500 })

  return NextResponse.json({ documents: scans ?? [] })
}
