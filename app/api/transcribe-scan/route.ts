import Anthropic from '@anthropic-ai/sdk'
import sharp from 'sharp'
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const SUPPORTED_MIME = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'image/heic', 'image/heif',
  'application/pdf',
])
const IMG_LIMIT = 4 * 1024 * 1024

const IMAGE_PROMPT = `Ты — OCR-система. Проанализируй изображение.

Если это удостоверяющий документ (паспорт, водительское удостоверение, СНИЛС, ИНН, загранпаспорт и т.п.) — верни ТОЛЬКО JSON без пояснений:
{
  "document_type": "тип документа",
  "full_name": "...", "last_name": "...", "first_name": "...", "middle_name": "...",
  "birth_date": "ДД.ММ.ГГГГ", "gender": "...", "nationality": "...",
  "document_number": "...", "issue_date": "ДД.ММ.ГГГГ", "expiry_date": "ДД.ММ.ГГГГ",
  "issuing_authority": "...", "place_of_birth": "...", "address": "...",
  "inn": "...", "snils": "..."
}
Пропусти поля которых нет. Если поле нечёткое — добавь "_notes": {"поле": "Проверьте вручную"}.

Если это НЕ удостоверяющий документ (чек, скриншот, письмо, фото и т.п.) — верни ТОЛЬКО JSON:
{"document_type": "краткое описание типа", "text": "весь текст документа"}

Никаких пояснений, только JSON.`

const PDF_PROMPT = `Ты — система анализа документов. Проанализируй PDF.

Если это договор, смета, акт или деловой документ — верни ТОЛЬКО JSON:
{"document_type": "тип", "parties": "стороны", "subject": "предмет", "amount": "суммы", "dates": "сроки", "requisites": "реквизиты", "text": "краткое резюме"}

Если это удостоверяющий документ — используй структурированный формат как для изображений.

Иначе — {"document_type": "тип", "text": "ключевое содержание"}

Только JSON, без пояснений.`

function parseJson(raw: string): Record<string, unknown> {
  const cleaned = raw.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/)
    if (match) return JSON.parse(match[0])
    throw new Error('Cannot parse JSON from response')
  }
}

async function compressToBase64(rawBuf: Buffer, mime: string): Promise<string> {
  if (rawBuf.length <= IMG_LIMIT) return rawBuf.toString('base64')
  let quality = 85
  const img = sharp(rawBuf)
  const meta = await img.metadata()
  const maxDim = 3000
  let resized = img
  if ((meta.width ?? 0) > maxDim || (meta.height ?? 0) > maxDim) {
    resized = img.resize(maxDim, maxDim, { fit: 'inside', withoutEnlargement: true })
  }
  const fmt = mime === 'image/png' ? 'png' : 'jpeg'
  while (quality >= 45) {
    const out: Buffer = fmt === 'jpeg'
      ? await resized.jpeg({ quality }).toBuffer()
      : await resized.png({ quality }).toBuffer()
    if (out.length <= IMG_LIMIT) return out.toString('base64')
    quality -= 10
  }
  return rawBuf.toString('base64')
}

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', gif: 'image/gif',
  heic: 'image/heic', heif: 'image/heif',
  pdf: 'application/pdf',
}

function resolveFileMime(mimeType: string, fileName: string): string {
  if (mimeType && mimeType !== 'application/octet-stream') return mimeType
  const ext = (fileName ?? '').split('.').pop()?.toLowerCase() ?? ''
  return EXT_TO_MIME[ext] ?? mimeType
}

function parseExpiryDate(result: Record<string, unknown>): string | null {
  const raw = result.expiry_date as string | undefined
  if (!raw) return null
  const match = raw.match(/(\d{2})\.(\d{2})\.(\d{4})/)
  if (match) return `${match[3]}-${match[2]}-${match[1]}`
  return null
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const { scan_id } = body
  if (!scan_id) return NextResponse.json({ error: 'scan_id required' }, { status: 400 })

  const { data: scan, error: scanError } = await supabaseAdmin
    .from('scans')
    .select('*')
    .eq('id', scan_id)
    .single()
  if (scanError || !scan) return NextResponse.json({ error: 'Документ не найден' }, { status: 404 })

  const effectiveMime = resolveFileMime(scan.file_type, scan.file_name ?? '')

  if (!SUPPORTED_MIME.has(effectiveMime)) {
    return NextResponse.json({ error: `Тип файла не поддерживается для распознавания: ${effectiveMime || scan.file_type}` }, { status: 400 })
  }

  const { data: fileBlob, error: dlError } = await supabaseAdmin.storage
    .from('scans')
    .download(scan.storage_path)
  if (dlError || !fileBlob) return NextResponse.json({ error: 'Не удалось загрузить файл из хранилища' }, { status: 500 })

  const rawBuf = Buffer.from(await fileBlob.arrayBuffer())
  let result: Record<string, unknown>
  let input_tokens = 0
  let output_tokens = 0

  try {
    let response: Awaited<ReturnType<typeof client.messages.create>>

    if (effectiveMime === 'application/pdf') {
      response = await client.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 2048,
        messages: [{ role: 'user', content: [
          { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: rawBuf.toString('base64') } },
          { type: 'text', text: PDF_PROMPT },
        ]}],
      })
    } else {
      // HEIC/HEIF → convert to JPEG (Sharp lacks libheif; use heic-convert WASM instead)
      const isHeic = effectiveMime === 'image/heic' || effectiveMime === 'image/heif'
      let imgBuf = rawBuf
      if (isHeic) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const heicConvert = require('heic-convert') as (o: { buffer: Buffer; format: string; quality: number }) => Promise<ArrayBuffer>
        const out = await heicConvert({ buffer: rawBuf, format: 'JPEG', quality: 0.9 })
        imgBuf = Buffer.from(out)
      }
      const imgMime = isHeic ? 'image/jpeg' : effectiveMime as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'
      const b64 = await compressToBase64(imgBuf, imgMime)
      response = await client.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 2048,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: imgMime, data: b64 } },
          { type: 'text', text: IMAGE_PROMPT },
        ]}],
      })
    }

    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    result = parseJson(text)
    input_tokens = response.usage.input_tokens
    output_tokens = response.usage.output_tokens
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Ошибка распознавания' }, { status: 500 })
  }

  const expiryDate = parseExpiryDate(result)
  const detectedType = String(result.document_type ?? '')

  // Try update with transcribed_at; fall back silently if column not yet migrated
  const attempt1 = await supabaseAdmin
    .from('scans')
    .update({ result, expiry_date: expiryDate, transcribed_at: new Date().toISOString() })
    .eq('id', scan_id)
    .select()
    .single()

  let updatedScan = attempt1.data
  let updateError = attempt1.error

  if (attempt1.error?.message?.includes('transcribed_at')) {
    const attempt2 = await supabaseAdmin
      .from('scans')
      .update({ result, expiry_date: expiryDate })
      .eq('id', scan_id)
      .select()
      .single()
    updatedScan = attempt2.data
    updateError = attempt2.error
  }

  if (updateError || !updatedScan) {
    return NextResponse.json({ error: updateError?.message ?? 'Ошибка обновления' }, { status: 500 })
  }

  if (input_tokens + output_tokens > 0) {
    const { data: company } = await supabaseAdmin
      .from('companies')
      .select('tokens_input, tokens_output')
      .eq('id', scan.company_id)
      .single()
    await supabaseAdmin.from('companies').update({
      tokens_input:  (company?.tokens_input  ?? 0) + input_tokens,
      tokens_output: (company?.tokens_output ?? 0) + output_tokens,
    }).eq('id', scan.company_id)
  }

  return NextResponse.json({ scan: updatedScan, detected_type: detectedType })
}
