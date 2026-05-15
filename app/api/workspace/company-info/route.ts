import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { listCompanyFiles, getCompanyConfig } from '@/lib/workspace'

export async function POST(req: Request) {
  const { companyId, userId } = await req.json()
  if (!companyId || !userId) {
    return NextResponse.json({ error: 'companyId and userId required' }, { status: 400 })
  }

  const { data: company } = await supabaseAdmin
    .from('companies')
    .select('id, name, company_number, owner_id, tokens_input, tokens_output, tokens_limit, storage_limit_bytes, created_at')
    .eq('id', companyId)
    .eq('owner_id', userId)
    .single()

  if (!company) return NextResponse.json({ error: 'Company not found' }, { status: 404 })

  const files = await listCompanyFiles(userId, company.company_number)
  const storageUsed = files.reduce((s, f) => s + f.size, 0)
  const config = await getCompanyConfig(userId, company.company_number)

  return NextResponse.json({
    company: {
      id: company.id,
      name: company.name,
      company_number: company.company_number,
      owner_id: company.owner_id,
      created_at: company.created_at,
      tokens_input: company.tokens_input ?? 0,
      tokens_output: company.tokens_output ?? 0,
      tokens_limit: company.tokens_limit,
      storage_limit_bytes: company.storage_limit_bytes,
      storage_used_bytes: storageUsed,
      modules: config?.modules ?? [],
    },
    files: files.map(f => ({ name: f.name, size: f.size, updated_at: f.updated_at })),
  })
}
