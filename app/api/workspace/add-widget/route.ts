import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import {
  getCompanyConfig,
  saveCompanyConfig,
  saveModuleConfig,
  initCompanyWorkspace,
} from '@/lib/workspace'
import { getWidget } from '@/lib/widgets'

export async function POST(req: Request) {
  const { companyId, widgetKey, userId } = await req.json()

  if (!companyId || !widgetKey || !userId) {
    return NextResponse.json({ error: 'companyId, widgetKey and userId required' }, { status: 400 })
  }

  const meta = getWidget(widgetKey)
  if (!meta) return NextResponse.json({ error: 'Unknown widget' }, { status: 400 })

  const { data: company } = await supabaseAdmin
    .from('companies')
    .select('id, name, company_number, owner_id, tokens_limit, storage_limit_bytes')
    .eq('id', companyId)
    .eq('owner_id', userId)
    .single()

  if (!company) return NextResponse.json({ error: 'Company not found' }, { status: 404 })

  let config = await getCompanyConfig(userId, company.company_number)

  if (!config) {
    await initCompanyWorkspace(
      userId, company.company_number, company.name, userId,
      company.tokens_limit, company.storage_limit_bytes
    )
    config = await getCompanyConfig(userId, company.company_number)
    if (!config) {
      return NextResponse.json({ error: 'Failed to init workspace' }, { status: 500 })
    }
  }

  if (config.modules.includes(widgetKey)) {
    return NextResponse.json({ ok: true, already: true })
  }

  config.modules.push(widgetKey)
  await saveCompanyConfig(userId, company.company_number, config)

  await saveModuleConfig(userId, company.company_number, widgetKey, {
    module: widgetKey,
    version: '1',
    enabled: true,
    settings: {},
  })

  return NextResponse.json({ ok: true, company_number: company.company_number })
}
