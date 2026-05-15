'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useParams } from 'next/navigation'
import DocumentCard, { ScanRecord } from '@/components/DocumentCard'
import { getWidget } from '@/lib/widgets'

const DOCUMENTS_WIDGET = getWidget('documents')!

interface QueueItem {
  id: string
  file: File
  status: 'queued' | 'uploading' | 'transcribing' | 'done' | 'error'
  error?: string
}

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  webp: 'image/webp', gif: 'image/gif',
  heic: 'image/heic', heif: 'image/heif',
  pdf: 'application/pdf',
}

function resolveFileMime(file: File): string {
  if (file.type && file.type !== 'application/octet-stream') return file.type
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return EXT_TO_MIME[ext] ?? file.type ?? 'application/octet-stream'
}

export default function DocumentsPage() {
  const [scans, setScans] = useState<ScanRecord[]>([])
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>([])
  const [companyName, setCompanyName] = useState('')
  const [loading, setLoading] = useState(true)
  const [sizeError, setSizeError] = useState('')
  const [autoRename, setAutoRename] = useState(false)
  const [autoTranscribePhotos, setAutoTranscribePhotos] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [showInstructions, setShowInstructions] = useState(false)
  const processingRef = useRef(false)
  const queueRef = useRef<QueueItem[]>([])
  const autoRenameRef = useRef(false)
  const autoTranscribeRef = useRef(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const { id: companyId } = useParams()
  const supabase = createClient()

  useEffect(() => {
    setAutoRename(localStorage.getItem('docs_autoRename') === 'true')
    setAutoTranscribePhotos(localStorage.getItem('docs_autoTranscribe') === 'true')
  }, [])

  useEffect(() => { autoRenameRef.current = autoRename }, [autoRename])
  useEffect(() => { autoTranscribeRef.current = autoTranscribePhotos }, [autoTranscribePhotos])

  function toggleAutoRename() {
    setAutoRename(v => {
      const next = !v
      localStorage.setItem('docs_autoRename', String(next))
      return next
    })
  }

  function toggleAutoTranscribe() {
    setAutoTranscribePhotos(v => {
      const next = !v
      localStorage.setItem('docs_autoTranscribe', String(next))
      return next
    })
  }

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth'); return }

      const [{ data: company }, { data: emps }, { data: history }] = await Promise.all([
        supabase.from('companies').select('name').eq('id', companyId).single(),
        supabase.from('employees').select('id, name').eq('company_id', companyId),
        supabase.from('scans').select('*').eq('company_id', companyId)
          .order('created_at', { ascending: false }).limit(50),
      ])
      setCompanyName(company?.name ?? '')
      setEmployees(emps ?? [])
      setScans(history ?? [])
      setLoading(false)
    }
    load()
  }, [companyId])

  useEffect(() => {
    queueRef.current = queue
    if (!processingRef.current) processQueue()
  }, [queue])

  async function processQueue() {
    if (processingRef.current) return
    const pending = queueRef.current.find(q => q.status === 'queued')
    if (!pending) return

    processingRef.current = true
    setQueue(q => q.map(item => item.id === pending.id ? { ...item, status: 'uploading' } : item))

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Не авторизован')

      const timestamp = Date.now()
      const safeName = pending.file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const storagePath = `${user.id}/${timestamp}_${safeName}`

      const { error: uploadError } = await supabase.storage
        .from('scans')
        .upload(storagePath, pending.file)
      if (uploadError) throw new Error(uploadError.message)

      const fileType = resolveFileMime(pending.file)

      const { data: scan, error: dbError } = await supabase
        .from('scans')
        .insert({
          user_id: user.id,
          company_id: companyId,
          file_name: pending.file.name,
          file_type: fileType,
          storage_path: storagePath,
          document_type: pending.file.name.replace(/\.[^.]+$/, ''),
          result: null,
          expiry_date: null,
        })
        .select()
        .single()
      if (dbError) throw new Error(dbError.message)

      setScans(prev => [scan, ...prev])

      // Auto-transcribe photos if toggle is on
      if (autoTranscribeRef.current && fileType.startsWith('image/')) {
        setQueue(q => q.map(item => item.id === pending.id ? { ...item, status: 'transcribing' } : item))
        try {
          const res = await fetch('/api/transcribe-scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scan_id: scan.id }),
          })
          const data = await res.json()
          if (data.scan) {
            let updated = data.scan
            if (autoRenameRef.current && data.detected_type) {
              await supabase.from('scans').update({ document_type: data.detected_type }).eq('id', scan.id)
              updated = { ...updated, document_type: data.detected_type }
            }
            setScans(prev => prev.map(s => s.id === scan.id ? updated : s))
          }
        } catch {} // keep as uploaded if transcription fails
      }

      setQueue(q => q.map(item => item.id === pending.id ? { ...item, status: 'done' } : item))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Ошибка'
      setQueue(q => q.map(item => item.id === pending.id ? { ...item, status: 'error', error: msg } : item))
    }

    processingRef.current = false
    setTimeout(() => {
      if (queueRef.current.some(q => q.status === 'queued')) processQueue()
    }, 100)
  }

  function addFiles(files: FileList | null) {
    if (!files) return
    const oversized: string[] = []
    const newItems: QueueItem[] = []

    Array.from(files).slice(0, 10).forEach(file => {
      if (file.size > MAX_FILE_SIZE) {
        oversized.push(file.name)
      } else {
        newItems.push({ id: Math.random().toString(36).slice(2), file, status: 'queued' })
      }
    })

    if (oversized.length > 0) {
      setSizeError(`Файлы больше 10 МБ пропущены: ${oversized.join(', ')}`)
      setTimeout(() => setSizeError(''), 5000)
    }

    if (newItems.length > 0) setQueue(prev => [...prev, ...newItems])
  }

  async function handleTranscribe(scanId: string) {
    const res = await fetch('/api/transcribe-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scan_id: scanId }),
    })
    const data = await res.json()
    if (data.error) throw new Error(data.error)
    if (data.scan) {
      let updated = data.scan
      if (autoRename && data.detected_type) {
        await supabase.from('scans').update({ document_type: data.detected_type }).eq('id', scanId)
        updated = { ...updated, document_type: data.detected_type }
      }
      setScans(prev => prev.map(s => s.id === scanId ? updated : s))
    }
  }

  async function handleUpdateExpiry(id: string, date: string | null) {
    await supabase.from('scans').update({ expiry_date: date }).eq('id', id)
    setScans(prev => prev.map(s => s.id === id ? { ...s, expiry_date: date } : s))
  }

  async function handleRename(id: string, newType: string) {
    await supabase.from('scans').update({ document_type: newType }).eq('id', id)
    setScans(prev => prev.map(s => s.id === id ? { ...s, document_type: newType } : s))
  }

  async function handleDelete(id: string) {
    const scan = scans.find(s => s.id === id)
    if (scan?.storage_path) await supabase.storage.from('scans').remove([scan.storage_path])
    await supabase.from('scans').delete().eq('id', id)
    setScans(prev => prev.filter(s => s.id !== id))
  }

  async function handleLinkEmployee(scanId: string, employeeId: string) {
    await supabase.from('employee_documents').upsert({ scan_id: scanId, employee_id: employeeId })
  }

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <button onClick={() => router.push(`/company/${companyId}`)}
            className="text-slate-400 hover:text-white transition text-sm">
            ← {companyName}
          </button>
          <span className="text-slate-700">|</span>
          <span className="text-white font-semibold">Документы</span>
          <button
            onClick={() => setShowInstructions(true)}
            className="ml-auto px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition">
            Инструкция
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-6">
        {/* Upload buttons + drop zone */}
        <div
          className={`rounded-2xl border-2 border-dashed transition-colors mb-3 ${
            dragging ? 'border-blue-500 bg-blue-950/30' : 'border-slate-700 bg-transparent'
          }`}
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false) }}
          onDrop={e => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files) }}
        >
          <div className="flex gap-3 p-2">
            <button onClick={() => cameraRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition">
              📷 Сфотографировать
            </button>
            <button onClick={() => fileRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium transition">
              📁 Загрузить файл
            </button>
          </div>
          {dragging && (
            <div className="pb-4 text-center pointer-events-none">
              <p className="text-blue-400 text-sm font-medium">Отпустите файлы для загрузки</p>
              <p className="text-blue-500/60 text-xs mt-0.5">до 10 файлов, каждый не более 10 МБ</p>
            </div>
          )}
        </div>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden"
          onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
        <input ref={fileRef} type="file" multiple className="hidden"
          onChange={e => { addFiles(e.target.files); e.target.value = '' }} />

        {/* Toggles */}
        <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-1 mb-4">
          {[
            { label: 'Авто-распознавание фото', checked: autoTranscribePhotos, onToggle: toggleAutoTranscribe },
            { label: 'Авто-название после распознавания', checked: autoRename, onToggle: toggleAutoRename },
          ].map(({ label, checked, onToggle }) => (
            <label key={label} className="flex items-center gap-2 cursor-pointer select-none group">
              <span className="text-xs text-slate-500 group-hover:text-slate-400 transition">{label}</span>
              <button
                type="button"
                onClick={onToggle}
                className={`relative w-9 h-5 rounded-full transition-colors ${checked ? 'bg-blue-600' : 'bg-slate-600'}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`} />
              </button>
            </label>
          ))}
        </div>

        {sizeError && (
          <p className="text-xs text-yellow-400 mb-3">⚠ {sizeError}</p>
        )}

        {/* Upload errors only */}
        {queue.some(i => i.status === 'error') && (
          <div className="space-y-2 mb-4">
            {queue.filter(i => i.status === 'error').map(item => (
              <div key={item.id} className="bg-red-950 rounded-xl border border-red-800/60 px-4 py-3 flex items-center gap-3">
                <span className="text-red-400 text-sm shrink-0">❌</span>
                <div className="flex-1 min-w-0">
                  <p className="text-red-300 text-sm truncate font-medium">{item.file.name}</p>
                  <p className="text-red-400 text-xs mt-0.5">{item.error ?? 'Ошибка загрузки'}</p>
                </div>
                <button
                  onClick={() => setQueue(q => q.filter(i => i.id !== item.id))}
                  className="text-red-500 hover:text-red-300 text-xl shrink-0 leading-none">×</button>
              </div>
            ))}
          </div>
        )}

        {/* Documents list */}
        {loading ? (
          <p className="text-slate-500 text-sm">Загрузка...</p>
        ) : scans.length === 0 && queue.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <span className="text-4xl mb-4">📂</span>
            <p className="text-slate-300 font-medium">Нет документов</p>
            <p className="text-slate-500 text-sm mt-1">Сфотографируйте или загрузите любой файл до 10 МБ</p>
          </div>
        ) : (
          <div className="space-y-3">
            {scans.map(scan => (
              <DocumentCard
                key={scan.id}
                scan={scan}
                employees={employees}
                onRename={handleRename}
                onDelete={handleDelete}
                onLinkEmployee={handleLinkEmployee}
                onTranscribe={handleTranscribe}
                onUpdateExpiry={handleUpdateExpiry}
              />
            ))}
          </div>
        )}
      </div>

      {showInstructions && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowInstructions(false)}>
          <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-lg shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{DOCUMENTS_WIDGET.icon}</span>
                <h2 className="text-white font-semibold">{DOCUMENTS_WIDGET.instructions.title}</h2>
              </div>
              <button onClick={() => setShowInstructions(false)} className="text-slate-400 hover:text-white">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <p className="text-slate-300 text-sm leading-relaxed">{DOCUMENTS_WIDGET.instructions.intro}</p>
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wide mb-2">Возможности</p>
                <ul className="space-y-1.5">
                  {DOCUMENTS_WIDGET.instructions.features.map((f, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-300"><span className="text-blue-400">•</span>{f}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wide mb-2">Как начать</p>
                <ol className="space-y-1.5">
                  {DOCUMENTS_WIDGET.instructions.steps.map((s, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-300">
                      <span className="text-blue-500 font-bold shrink-0">{i + 1}.</span>{s}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
