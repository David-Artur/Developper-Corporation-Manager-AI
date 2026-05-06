'use client'

import { useEffect, useRef, useState } from 'react'

export interface ScanRecord {
  id: string
  file_name: string
  file_type: string
  storage_path: string
  document_type: string
  result: Record<string, unknown> | null
  expiry_date: string | null
  transcribed_at?: string | null
  created_at: string
}

interface Props {
  scan: ScanRecord
  employees: { id: string; name: string }[]
  onRename: (id: string, newType: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onLinkEmployee: (scanId: string, employeeId: string) => Promise<void>
  onTranscribe: (scanId: string) => Promise<void>
  onUpdateExpiry: (scanId: string, date: string | null) => Promise<void>
}

const SKIP_FIELDS = new Set(['document_type', 'text', 'raw', '_notes', '_error'])

const FIELD_LABELS: Record<string, string> = {
  full_name: 'Полное имя', last_name: 'Фамилия', first_name: 'Имя', middle_name: 'Отчество',
  birth_date: 'Дата рождения', gender: 'Пол', nationality: 'Гражданство',
  document_number: 'Серия и номер', issue_date: 'Дата выдачи', expiry_date: 'Действителен до',
  issuing_authority: 'Кем выдан', place_of_birth: 'Место рождения', address: 'Адрес',
  inn: 'ИНН', snils: 'СНИЛС',
  parties: 'Стороны', subject: 'Предмет', amount: 'Суммы', dates: 'Сроки', requisites: 'Реквизиты',
}

// Splits "Label: Value" and "Label — Value" lines, but not lines starting with digits
const LINE_PATTERN = /^([^\d:\-—][^:\-—\d]{0,48}?)\s*[:\-—]+\s*(.+)$/

const TRANSCRIBABLE = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'image/heic', 'image/heif',
  'application/pdf',
])

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', gif: 'image/gif',
  heic: 'image/heic', heif: 'image/heif',
  pdf: 'application/pdf',
}

function resolveFileType(mimeType: string, fileName: string): string {
  if (mimeType && mimeType !== 'application/octet-stream') return mimeType
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  return EXT_TO_MIME[ext] ?? mimeType
}

function getPersonName(result: Record<string, unknown> | null): string | null {
  if (!result) return null
  if (result.full_name) return String(result.full_name)
  const parts = [result.last_name, result.first_name, result.middle_name].filter(Boolean)
  return parts.length > 0 ? parts.map(String).join(' ') : null
}

function ExpiryBadge({ date }: { date: string | null }) {
  if (!date) return null
  const expiry = new Date(date)
  const daysLeft = Math.ceil((expiry.getTime() - Date.now()) / 86_400_000)
  if (daysLeft < 0) {
    return <span className="px-1.5 py-0.5 rounded-md text-xs font-medium bg-red-950 text-red-400 border border-red-800/60">Истёк</span>
  }
  if (daysLeft <= 30) {
    return <span className="px-1.5 py-0.5 rounded-md text-xs font-medium bg-yellow-950 text-yellow-400 border border-yellow-800/60">{daysLeft} дн.</span>
  }
  return (
    <span className="px-1.5 py-0.5 rounded-md text-xs bg-slate-700 text-slate-400">
      до {expiry.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}
    </span>
  )
}

export default function DocumentCard({ scan, employees, onRename, onDelete, onLinkEmployee, onTranscribe, onUpdateExpiry }: Props) {
  const [expanded, setExpanded] = useState(false)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleVal, setTitleVal] = useState(scan.document_type)
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [showEmployeeMenu, setShowEmployeeMenu] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [transcribeError, setTranscribeError] = useState('')
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [editingExpiry, setEditingExpiry] = useState(false)
  const [expiryVal, setExpiryVal] = useState(scan.expiry_date ?? '')

  const titleRef = useRef<HTMLInputElement>(null)
  const isPdf = scan.file_type === 'application/pdf'
  const result = scan.result
  const notes = (result?._notes as Record<string, string>) ?? {}
  const namedFields = result
    ? Object.entries(result).filter(([k, v]) => !SKIP_FIELDS.has(k) && !k.startsWith('_') && v !== null && v !== undefined && v !== '')
    : []
  const isStructured = namedFields.length > 0
  const personName = getPersonName(result)
  const effectiveFileType = resolveFileType(scan.file_type, scan.file_name)
  const canTranscribe = TRANSCRIBABLE.has(effectiveFileType)
  const detectedType = result ? String(result.document_type ?? '') : ''
  const canAutoName = !!detectedType && detectedType !== scan.document_type

  useEffect(() => {
    if (!scan.storage_path) return
    const isHeic = effectiveFileType === 'image/heic' || effectiveFileType === 'image/heif'
    // Signed URL = original file (for download)
    fetch('/api/signed-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: scan.storage_path, bucket: 'scans' }),
    }).then(r => r.json()).then(d => {
      if (d.url) {
        setSignedUrl(d.url)
        // For non-HEIC images, preview = signed URL directly
        if (!isHeic) setPreviewUrl(d.url)
      }
    })
    // For HEIC: preview endpoint converts to displayable JPEG
    if (isHeic) {
      setPreviewUrl(`/api/preview-image?path=${encodeURIComponent(scan.storage_path)}&bucket=scans`)
    }
  }, [scan.storage_path, effectiveFileType])

  useEffect(() => {
    if (editingTitle) titleRef.current?.focus()
  }, [editingTitle])

  useEffect(() => {
    setTitleVal(scan.document_type)
    setExpiryVal(scan.expiry_date ?? '')
  }, [scan.document_type, scan.expiry_date])

  async function saveTitle() {
    if (titleVal.trim() && titleVal !== scan.document_type) await onRename(scan.id, titleVal.trim())
    setEditingTitle(false)
  }

  async function saveExpiry() {
    await onUpdateExpiry(scan.id, expiryVal || null)
    setEditingExpiry(false)
  }

  function copyValue(key: string, value: string, e?: React.MouseEvent) {
    e?.stopPropagation()
    const text = value.trim()
    const doCopy = () => {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).catch(() => fallback(text))
      } else {
        fallback(text)
      }
    }
    doCopy()
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(k => k === key ? null : k), 1500)
  }

  function fallback(text: string) {
    const el = document.createElement('textarea')
    el.value = text
    document.body.appendChild(el)
    el.select()
    document.execCommand('copy')
    document.body.removeChild(el)
  }

  function copyAll() {
    if (!result) return
    let text = ''
    if (isStructured) {
      namedFields.forEach(([k, v]) => { text += `${FIELD_LABELS[k] ?? k}: ${v}\n` })
    } else {
      text = String(result.text ?? '')
    }
    copyValue('__all__', text)
  }

  async function handleTranscribe(e: React.MouseEvent) {
    e.stopPropagation()
    setTranscribing(true)
    setTranscribeError('')
    try {
      await onTranscribe(scan.id)
      setExpanded(true)
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Ошибка распознавания')
    } finally {
      setTranscribing(false)
    }
  }

  function CopyBtn({ rowKey, value }: { rowKey: string; value: string }) {
    const copied = copiedKey === rowKey
    return (
      <button
        className="shrink-0 mt-1 w-5 text-center text-sm transition-colors"
        style={{ color: copied ? '#22c55e' : '#475569' }}
        onClick={(e) => copyValue(rowKey, value, e)}
      >
        {copied ? '✓' : '📋'}
      </button>
    )
  }

  function renderFields() {
    if (!result) return null

    if (isStructured) {
      return namedFields.map(([k, v]) => {
        const value = String(v)
        return (
          <div key={k}
            className="flex items-start gap-2 py-2 cursor-pointer hover:bg-slate-700/30 rounded-lg px-1 -mx-1 transition"
            onClick={() => copyValue(k, value)}>
            <CopyBtn rowKey={k} value={value} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-xs text-slate-500 uppercase tracking-wide">{FIELD_LABELS[k] ?? k}</p>
                {notes[k] && <span className="text-xs text-yellow-400">⚠ Проверьте вручную</span>}
              </div>
              <p className="text-sm text-white font-semibold mt-0.5 break-words">{value}</p>
            </div>
          </div>
        )
      })
    }

    return String(result.text ?? '').split('\n').filter(Boolean).map((line, i) => {
      const key = `line-${i}`
      const match = LINE_PATTERN.exec(line)
      if (match) {
        const label = match[1].trim()
        const value = match[2].trim()
        return (
          <div key={key}
            className="flex items-start gap-2 py-2 cursor-pointer hover:bg-slate-700/30 rounded-lg px-1 -mx-1 transition"
            onClick={() => copyValue(key, value)}>
            <CopyBtn rowKey={key} value={value} />
            <div className="flex-1 min-w-0">
              <p className="text-xs text-slate-500 uppercase tracking-wide">{label}</p>
              <p className="text-sm text-white font-semibold mt-0.5 break-words">{value}</p>
            </div>
          </div>
        )
      }
      return (
        <div key={key}
          className="flex items-start gap-2 py-2 cursor-pointer hover:bg-slate-700/30 rounded-lg px-1 -mx-1 transition"
          onClick={() => copyValue(key, line)}>
          <CopyBtn rowKey={key} value={line} />
          <p className="text-sm text-slate-300 break-words">{line}</p>
        </div>
      )
    })
  }

  const transcribedDate = scan.transcribed_at
    ? new Date(scan.transcribed_at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : null
  const uploadedDate = new Date(scan.created_at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })

  return (
    <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 select-none">
        {/* Preview — click opens displayable version */}
        <div
          className="w-10 h-10 rounded-lg shrink-0 overflow-hidden bg-slate-700 flex items-center justify-center cursor-pointer"
          onClick={(e) => { if (previewUrl) { e.stopPropagation(); window.open(previewUrl, '_blank') } }}
          title={previewUrl ? 'Просмотреть' : undefined}
        >
          {isPdf
            ? <span className="text-xl">📄</span>
            : previewUrl
              ? <img src={previewUrl} alt="" className="w-full h-full object-cover" />
              : <span className="text-slate-500 text-xs">···</span>
          }
        </div>

        {/* Meta */}
        <div className="flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
          {editingTitle ? (
            <input
              ref={titleRef}
              value={titleVal}
              onChange={e => setTitleVal(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={e => { if (e.key === 'Enter') saveTitle(); if (e.key === 'Escape') setEditingTitle(false) }}
              className="w-full bg-slate-900 text-white text-sm px-2 py-1 rounded-lg border border-blue-500 outline-none"
            />
          ) : (
            <div className="flex items-center gap-1.5">
              <p
                className="text-white text-sm font-medium truncate cursor-text hover:text-slate-300 transition-colors"
                onClick={() => setEditingTitle(true)}
                title="Нажмите чтобы переименовать"
              >
                {scan.document_type}
              </p>
              {canAutoName && (
                <button
                  onClick={() => onRename(scan.id, detectedType)}
                  title={`Авто-название: «${detectedType}»`}
                  className="shrink-0 text-blue-400 hover:text-blue-300 transition-colors text-sm leading-none"
                >
                  ✨
                </button>
              )}
            </div>
          )}
          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
            {personName && <span className="text-xs text-slate-400 truncate max-w-[140px]">{personName}</span>}
            {personName && <span className="text-slate-700 text-xs">·</span>}
            <span className="text-xs text-slate-500">{transcribedDate ?? uploadedDate}</span>
            {scan.expiry_date && (
              <>
                <span className="text-slate-700 text-xs">·</span>
                <ExpiryBadge date={scan.expiry_date} />
              </>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          {!result && (
            <button
              onClick={handleTranscribe}
              disabled={transcribing || !canTranscribe}
              title={!canTranscribe ? 'Тип файла не поддерживается для распознавания' : undefined}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                transcribing || !canTranscribe
                  ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-500 text-white'
              }`}
            >
              {transcribing ? '···' : '🔍 Распознать'}
            </button>
          )}

          <div className="relative">
            <button
              onClick={() => setShowEmployeeMenu(v => !v)}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-700 hover:bg-slate-600 text-sm transition"
              title="Привязать к сотруднику">
              👤
            </button>
            {showEmployeeMenu && (
              <div className="absolute top-full mt-1 right-0 bg-slate-700 rounded-xl shadow-xl border border-slate-600 min-w-[180px] z-20 overflow-hidden">
                {employees.length === 0
                  ? <p className="px-4 py-2 text-xs text-slate-400">Нет сотрудников</p>
                  : employees.map(emp => (
                    <button key={emp.id}
                      onClick={() => { onLinkEmployee(scan.id, emp.id); setShowEmployeeMenu(false) }}
                      className="w-full px-4 py-2.5 text-left text-xs text-slate-200 hover:bg-slate-600 transition">
                      {emp.name}
                    </button>
                  ))
                }
              </div>
            )}
          </div>

          <button
            onClick={() => setConfirmDelete(true)}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-700 hover:bg-red-900/50 text-slate-400 hover:text-red-400 text-sm transition">
            🗑️
          </button>

          {result && (
            <button
              onClick={() => setExpanded(e => !e)}
              className="px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-700/60 transition whitespace-nowrap"
            >
              {expanded ? 'Скрыть ▲' : 'Содержимое ▼'}
            </button>
          )}
        </div>
      </div>

      {/* Transcribe error */}
      {transcribeError && (
        <div className="px-4 pb-3 -mt-1">
          <p className="text-xs text-red-400">⚠ {transcribeError}</p>
        </div>
      )}

      {/* Delete confirm */}
      {confirmDelete && (
        <div className="px-4 pb-3 border-t border-slate-700/50">
          <p className="text-xs text-red-300 mt-3 mb-2">Удалить документ и файл без возможности восстановления?</p>
          <div className="flex gap-2">
            <button onClick={() => setConfirmDelete(false)}
              className="flex-1 py-1.5 rounded-lg bg-slate-700 text-slate-300 text-xs hover:bg-slate-600 transition">
              Отмена
            </button>
            <button onClick={() => { setConfirmDelete(false); onDelete(scan.id) }}
              className="flex-1 py-1.5 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs transition">
              Удалить
            </button>
          </div>
        </div>
      )}

      {/* Transcription body — CSS grid slide animation */}
      {result && (
        <div
          style={{
            display: 'grid',
            gridTemplateRows: expanded ? '1fr' : '0fr',
            transition: 'grid-template-rows 0.28s ease',
          }}
        >
          <div style={{ overflow: 'hidden' }}>
            <div className="px-4 pb-4 border-t border-slate-700/50">
              <div className="pt-2 divide-y divide-slate-700/30">
                {renderFields()}
              </div>

              {/* Expiry date row */}
              <div className="mt-4 pt-3 border-t border-slate-700/50">
                <p className="text-xs text-slate-500 uppercase tracking-wide mb-1.5">Срок действия</p>
                {editingExpiry ? (
                  <div className="flex gap-2 items-center">
                    <input
                      type="date"
                      value={expiryVal}
                      onChange={e => setExpiryVal(e.target.value)}
                      className="flex-1 bg-slate-900 text-white text-sm px-2 py-1.5 rounded-lg border border-blue-500 outline-none"
                    />
                    <button onClick={saveExpiry}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs transition">✓</button>
                    <button onClick={() => { setEditingExpiry(false); setExpiryVal(scan.expiry_date ?? '') }}
                      className="px-3 py-1.5 rounded-lg bg-slate-700 text-slate-300 text-xs hover:bg-slate-600 transition">✕</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-white">
                      {scan.expiry_date
                        ? new Date(scan.expiry_date).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
                        : <span className="text-slate-500">Не указан</span>}
                    </p>
                    <button onClick={() => setEditingExpiry(true)}
                      className="text-slate-600 hover:text-slate-400 text-xs transition">✏️</button>
                  </div>
                )}
              </div>

              {/* Bottom actions */}
              <div className="flex gap-2 mt-4 flex-wrap">
                <button onClick={copyAll}
                  className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition">
                  {copiedKey === '__all__' ? '✓ Скопировано' : '📋 Скопировать всё'}
                </button>
                {previewUrl && !isPdf && (
                  <a href={previewUrl} target="_blank" rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition">
                    🖼 Просмотреть
                  </a>
                )}
                {signedUrl && (
                  <a href={signedUrl} target="_blank" rel="noreferrer"
                    download={effectiveFileType === 'image/heic' || effectiveFileType === 'image/heif' ? scan.file_name : undefined}
                    className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition">
                    {isPdf ? '🔗 Открыть PDF' : (effectiveFileType === 'image/heic' || effectiveFileType === 'image/heif') ? '⬇ Скачать оригинал' : '🔗 Открыть файл'}
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
