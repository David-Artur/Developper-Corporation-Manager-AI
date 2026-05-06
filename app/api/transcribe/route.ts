import Anthropic from '@anthropic-ai/sdk'
import sharp from 'sharp'
import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const SUPPORTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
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

interface FileResult {
  data: Record<string, unknown>
  input_tokens: number
  output_tokens: number
}

async function processFile(file: File): Promise<FileResult> {
  const mime = file.type
  if (!SUPPORTED.includes(mime)) {
    return { data: { _error: `Неподдерживаемый тип файла: ${mime}` }, input_tokens: 0, output_tokens: 0 }
  }
  const rawBuf = Buffer.from(await file.arrayBuffer())

  try {
    let response: Awaited<ReturnType<typeof client.messages.create>>

    if (mime === 'application/pdf') {
      const b64 = rawBuf.toString('base64')
      response = await client.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 2048,
        messages: [{
          role: 'user',
          content: [
            { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64 } },
            { type: 'text', text: PDF_PROMPT },
          ],
        }],
      })
    } else {
      const b64 = await compressToBase64(rawBuf, mime)
      const imgMime = mime as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'
      response = await client.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 2048,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: imgMime, data: b64 } },
            { type: 'text', text: IMAGE_PROMPT },
          ],
        }],
      })
    }

    const text = response.content[0].type === 'text' ? response.content[0].text : ''
    return {
      data: parseJson(text),
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
    }
  } catch (err: unknown) {
    return { data: { _error: err instanceof Error ? err.message : 'Ошибка обработки' }, input_tokens: 0, output_tokens: 0 }
  }
}

export async function POST(req: Request) {
  const formData = await req.formData()
  const files = formData.getAll('files[]') as File[]
  const companyId = formData.get('company_id') as string | null
  if (!files.length) return NextResponse.json({ error: 'No files' }, { status: 400 })

  const fileResults = await Promise.all(files.slice(0, 3).map(processFile))

  // Update token counters for the company
  if (companyId) {
    const totalInput = fileResults.reduce((s, r) => s + r.input_tokens, 0)
    const totalOutput = fileResults.reduce((s, r) => s + r.output_tokens, 0)
    if (totalInput + totalOutput > 0) {
      const { data: current } = await supabaseAdmin
        .from('companies')
        .select('tokens_input, tokens_output')
        .eq('id', companyId)
        .single()
      await supabaseAdmin.from('companies').update({
        tokens_input: (current?.tokens_input ?? 0) + totalInput,
        tokens_output: (current?.tokens_output ?? 0) + totalOutput,
      }).eq('id', companyId)
    }
  }

  return NextResponse.json(fileResults.map(r => r.data))
}
