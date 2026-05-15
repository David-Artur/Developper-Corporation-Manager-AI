import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { initCompanyWorkspace } from '@/lib/workspace'

export async function POST(req: Request) {
  const { companyId, userId } = await req.json()
  if (!companyId || !userId) {
    return NextResponse.json({ error: 'companyId and userId required' }, { status: 400 })
  }

  const { data: company } = await supabaseAdmin
    .from('companies')
    .select('id, name, company_number, owner_id, tokens_limit, storage_limit_bytes')
    .eq('id', companyId)
    .eq('owner_id', userId)
    .single()

  if (!company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  try {
    await initCompanyWorkspace(
      company.owner_id,
      company.company_number,
      company.name,
      company.owner_id,
      company.tokens_limit,
      company.storage_limit_bytes
    )
    return NextResponse.json({ ok: true, company_number: company.company_number })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
