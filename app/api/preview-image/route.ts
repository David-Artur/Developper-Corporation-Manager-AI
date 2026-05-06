import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', gif: 'image/gif',
  heic: 'image/heic', heif: 'image/heif',
}

export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.get('path')
  const bucket = req.nextUrl.searchParams.get('bucket') ?? 'scans'
  if (!path) return NextResponse.json({ error: 'path required' }, { status: 400 })

  const { data, error } = await supabaseAdmin.storage.from(bucket).download(path)
  if (error || !data) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const rawBuf = Buffer.from(await data.arrayBuffer())
  const ext = path.split('.').pop()?.toLowerCase() ?? ''
  const isHeic = ext === 'heic' || ext === 'heif'

  if (isHeic) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const heicConvert = require('heic-convert') as (o: { buffer: Buffer; format: string; quality: number }) => Promise<ArrayBuffer>
    const out = await heicConvert({ buffer: rawBuf, format: 'JPEG', quality: 0.92 })
    return new NextResponse(Buffer.from(out), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, max-age=3600',
      },
    })
  }

  const contentType = EXT_TO_MIME[ext] ?? 'application/octet-stream'
  return new NextResponse(rawBuf, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
