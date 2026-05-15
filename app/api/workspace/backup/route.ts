import { NextResponse } from 'next/server'
import JSZip from 'jszip'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { listCompanyFiles, paths } from '@/lib/workspace'

const BUCKET = 'workspace'

export async function POST(req: Request) {
  const { companyId, userId } = await req.json()
  if (!companyId || !userId) {
    return NextResponse.json({ error: 'companyId and userId required' }, { status: 400 })
  }

  const { data: company } = await supabaseAdmin
    .from('companies')
    .select('id, name, company_number, owner_id')
    .eq('id', companyId)
    .eq('owner_id', userId)
    .single()

  if (!company) return NextResponse.json({ error: 'Company not found' }, { status: 404 })

  const zip = new JSZip()

  // Корневая папка внутри архива: «{number}-{name}»
  const safeName = company.name.replace(/[\\/:*?"<>|]/g, '_')
  const rootFolder = zip.folder(`${company.company_number}-${safeName}`)
  if (!rootFolder) {
    return NextResponse.json({ error: 'ZIP folder error' }, { status: 500 })
  }

  // company.json
  const { data: companyJsonBlob } = await supabaseAdmin.storage
    .from(BUCKET)
    .download(paths.company(userId, company.company_number))
  if (companyJsonBlob) {
    rootFolder.file('company.json', await companyJsonBlob.arrayBuffer())
  }

  // modules/
  const { data: moduleFiles } = await supabaseAdmin.storage
    .from(BUCKET)
    .list(paths.modulesDir(userId, company.company_number), { limit: 1000 })
  const modulesFolder = rootFolder.folder('modules')
  if (modulesFolder && moduleFiles) {
    for (const f of moduleFiles) {
      if (!f.name || f.name === '.keep') continue
      const { data } = await supabaseAdmin.storage
        .from(BUCKET)
        .download(`${paths.modulesDir(userId, company.company_number)}/${f.name}`)
      if (data) modulesFolder.file(f.name, await data.arrayBuffer())
    }
  }

  // files/
  const companyFiles = await listCompanyFiles(userId, company.company_number)
  const filesFolder = rootFolder.folder('files')
  if (filesFolder) {
    for (const f of companyFiles) {
      const { data } = await supabaseAdmin.storage.from(BUCKET).download(f.path)
      if (data) filesFolder.file(f.name, await data.arrayBuffer())
    }
  }

  const archive = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })

  const filename = `${company.company_number}-${safeName}-backup.zip`

  return new Response(new Uint8Array(archive), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      'Content-Length': archive.byteLength.toString(),
    },
  })
}
