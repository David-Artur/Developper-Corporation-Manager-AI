'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useParams } from 'next/navigation'
import { WIDGET_REGISTRY, getWidget, type WidgetMeta } from '@/lib/widgets'

interface CompanyInfo {
  id: string
  name: string
  company_number: string
  owner_id: string
  created_at: string
  tokens_input: number
  tokens_output: number
  tokens_limit: number
  storage_limit_bytes: number
  storage_used_bytes: number
  modules: string[]
}

interface FileEntry {
  name: string
  size: number
  updated_at: string
}

const PRICE_INPUT  = 3 / 1_000_000
const PRICE_OUTPUT = 15 / 1_000_000

function formatTokens(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K'
  return String(n)
}
function formatCost(usd: number) {
  return usd < 0.01 ? '<$0.01' : '$' + usd.toFixed(2)
}
function formatBytes(n: number) {
  if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(2) + ' ГБ'
  if (n >= 1024 ** 2) return (n / 1024 ** 2).toFixed(1) + ' МБ'
  if (n >= 1024) return (n / 1024).toFixed(0) + ' КБ'
  return n + ' Б'
}

type Tab = 'modules' | 'info'

// ── Modals ────────────────────────────────────────────────────────────────────

function InstructionsModal({ widget, onClose }: { widget: WidgetMeta; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{widget.icon}</span>
            <h2 className="text-white font-semibold">{widget.instructions.title}</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <p className="text-slate-300 text-sm leading-relaxed">{widget.instructions.intro}</p>
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-wide mb-2">Возможности</p>
            <ul className="space-y-1.5">
              {widget.instructions.features.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                  <span className="text-blue-400 mt-0.5">•</span>{f}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-wide mb-2">Как начать</p>
            <ol className="space-y-1.5">
              {widget.instructions.steps.map((s, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                  <span className="text-blue-500 font-bold shrink-0">{i + 1}.</span>{s}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  )
}

function AddWidgetModal({ activeKeys, onAdd, onClose }: {
  activeKeys: string[]
  onAdd: (key: string) => void
  onClose: () => void
}) {
  const available = WIDGET_REGISTRY.filter(w => !activeKeys.includes(w.key))
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-white font-semibold">Добавить модуль</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="p-4 space-y-2">
          {available.length === 0 ? (
            <p className="text-slate-400 text-sm text-center py-4">Все доступные модули уже добавлены</p>
          ) : available.map(w => (
            <button key={w.key} onClick={() => onAdd(w.key)}
              className="w-full flex items-center gap-4 p-4 rounded-xl bg-slate-700/50 hover:bg-slate-700 border border-slate-600/50 hover:border-blue-600/50 transition text-left group">
              <span className="text-3xl">{w.icon}</span>
              <div className="flex-1 min-w-0">
                <p className="text-white font-medium text-sm">{w.label}</p>
                <p className="text-slate-400 text-xs mt-0.5">{w.description}</p>
              </div>
              <span className="text-blue-400 text-sm opacity-0 group-hover:opacity-100 transition">Добавить →</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function FilesModal({
  companyId, userId, info, onClose,
}: {
  companyId: string
  userId: string
  info: CompanyInfo
  onClose: () => void
}) {
  const [files, setFiles] = useState<FileEntry[] | null>(null)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    fetch('/api/workspace/company-info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId, userId }),
    })
      .then(r => r.json())
      .then(d => setFiles(d.files ?? []))
      .catch(() => setFiles([]))
  }, [companyId, userId])

  async function handleBackup() {
    setDownloading(true)
    try {
      const res = await fetch('/api/workspace/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId, userId }),
      })
      if (!res.ok) throw new Error('Backup failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${info.company_number}-${info.name}-backup.zip`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-2xl shadow-2xl flex flex-col max-h-[80vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-white font-semibold">Файлы компании</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div className="px-6 py-4 border-b border-slate-700 flex items-center justify-between gap-4">
          <div className="text-sm text-slate-400">
            {files === null ? 'Загрузка…' : (
              files.length === 0 ? 'Файлов пока нет' :
              `${files.length} файл(ов) · ${formatBytes(files.reduce((s, f) => s + f.size, 0))}`
            )}
          </div>
          <button onClick={handleBackup} disabled={downloading || !files || files.length === 0}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition disabled:opacity-50 flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4"/>
            </svg>
            {downloading ? 'Создание…' : 'Резервная копия (ZIP)'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {files && files.length > 0 ? (
            <div className="space-y-1.5">
              {files.map(f => (
                <div key={f.name} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-slate-900/50 border border-slate-700/50">
                  <span className="text-lg">📄</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm truncate">{f.name}</p>
                    <p className="text-slate-500 text-xs">
                      {formatBytes(f.size)}{f.updated_at ? ` · ${new Date(f.updated_at).toLocaleDateString('ru-RU')}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : files !== null ? (
            <div className="text-center py-12 text-slate-500">
              <div className="text-4xl mb-3">📁</div>
              <p className="text-sm">Файлы появятся здесь, когда модули начнут их загружать</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CompanyPage() {
  const [info, setInfo] = useState<CompanyInfo | null>(null)
  const [activeWidgetKeys, setActiveWidgetKeys] = useState<string[]>([])
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('modules')
  const [instructionsWidget, setInstructionsWidget] = useState<WidgetMeta | null>(null)
  const [showAddWidget, setShowAddWidget] = useState(false)
  const [addingWidget, setAddingWidget] = useState(false)
  const [showFiles, setShowFiles] = useState(false)

  const router = useRouter()
  const { id } = useParams()
  const supabase = createClient()

  async function loadInfo(uid: string) {
    const res = await fetch('/api/workspace/company-info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: id, userId: uid }),
    })
    if (!res.ok) {
      router.push('/dashboard')
      return null
    }
    const data = await res.json()
    return data.company as CompanyInfo
  }

  useEffect(() => {
    let active = true
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!active) return
      if (!user) { router.push('/auth'); return }
      setUserId(user.id)

      const data = await loadInfo(user.id)
      if (!active || !data) return

      setInfo(data)
      setActiveWidgetKeys(data.modules)
      setWorkspaceLoaded(true)
      setLoading(false)
    }
    load()
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  async function handleAddWidget(widgetKey: string) {
    if (!userId) return
    setAddingWidget(true)
    setShowAddWidget(false)
    const res = await fetch('/api/workspace/add-widget', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: id, widgetKey, userId }),
    })
    if (res.ok) setActiveWidgetKeys(prev => [...prev, widgetKey])
    setAddingWidget(false)
  }

  if (loading || !info) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center">
      <p className="text-slate-500 text-sm">Загрузка...</p>
    </div>
  )

  const tokensUsed = info.tokens_input + info.tokens_output
  const tokensPct = Math.min(100, (tokensUsed / info.tokens_limit) * 100)
  const storagePct = Math.min(100, (info.storage_used_bytes / info.storage_limit_bytes) * 100)
  const usd = info.tokens_input * PRICE_INPUT + info.tokens_output * PRICE_OUTPUT

  const activeWidgets = activeWidgetKeys
    .map(k => getWidget(k))
    .filter((w): w is WidgetMeta => !!w)

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center gap-3">
          <button onClick={() => router.push('/dashboard')} className="text-slate-400 hover:text-white transition text-sm">
            ← Назад
          </button>
          <span className="text-slate-700">|</span>
          <span className="text-white font-semibold">{info.name}</span>
          <span className="text-slate-600 text-xs font-mono bg-slate-800 px-2 py-0.5 rounded">{info.company_number}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-800 px-6">
        <div className="max-w-5xl mx-auto flex gap-1">
          {([{ key: 'modules', label: 'Модули' }, { key: 'info', label: 'Информация' }] as { key: Tab; label: string }[]).map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition ${
                tab === t.key ? 'border-blue-500 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* ── Modules tab ── */}
        {tab === 'modules' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {activeWidgets.map(w => (
              <div key={w.key} className="relative group">
                <button onClick={e => { e.stopPropagation(); setInstructionsWidget(w) }}
                  className="absolute top-3 right-3 z-10 w-6 h-6 rounded-full bg-slate-700 hover:bg-blue-600 text-slate-400 hover:text-white text-xs font-bold transition opacity-0 group-hover:opacity-100 flex items-center justify-center"
                  title="Инструкция">?</button>
                <div onClick={() => router.push(`/company/${id}/${w.key}`)}
                  className="bg-slate-800 rounded-2xl p-5 border border-slate-700 hover:border-blue-600/60 cursor-pointer transition h-full">
                  <span className="text-3xl mb-3 block">{w.icon}</span>
                  <p className="text-white font-medium text-sm">{w.label}</p>
                  <p className="text-slate-500 text-xs mt-0.5">{w.description}</p>
                </div>
              </div>
            ))}

            {workspaceLoaded && (
              <button onClick={() => setShowAddWidget(true)} disabled={addingWidget}
                className="bg-slate-800/50 rounded-2xl p-5 border border-dashed border-slate-700 hover:border-blue-600/60 hover:bg-slate-800 cursor-pointer transition flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-slate-300 min-h-[110px]">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4"/>
                </svg>
                <span className="text-sm">{addingWidget ? 'Добавление…' : 'Добавить модуль'}</span>
              </button>
            )}
          </div>
        )}

        {/* ── Info tab ── */}
        {tab === 'info' && (
          <div className="space-y-4 max-w-2xl">
            {/* Карточка с базовой инфой */}
            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 space-y-3">
              <h2 className="text-slate-400 font-semibold text-xs uppercase tracking-wide">О компании</h2>
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                <div>
                  <p className="text-slate-500 text-xs">Номер компании</p>
                  <p className="text-white font-mono">{info.company_number}</p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs">Название</p>
                  <p className="text-white">{info.name}</p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs">Активных модулей</p>
                  <p className="text-white">{info.modules.length}</p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs">Создана</p>
                  <p className="text-white">{new Date(info.created_at).toLocaleDateString('ru-RU')}</p>
                </div>
              </div>
            </div>

            {/* Токены */}
            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-slate-400 font-semibold text-xs uppercase tracking-wide">Токены ИИ</h2>
                <span className="text-emerald-400 text-xs">{formatCost(usd)}</span>
              </div>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-white text-2xl font-bold">{formatTokens(tokensUsed)}</p>
                  <p className="text-slate-500 text-xs">из {formatTokens(info.tokens_limit)}</p>
                </div>
                <div className="text-right">
                  <p className="text-slate-400 text-xs">Осталось</p>
                  <p className="text-white font-semibold">{formatTokens(Math.max(0, info.tokens_limit - tokensUsed))}</p>
                </div>
              </div>
              <div className="h-2 bg-slate-900 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500 transition-all" style={{ width: `${tokensPct}%` }}/>
              </div>
              <p className="text-slate-600 text-xs">Вх: {formatTokens(info.tokens_input)} · Исх: {formatTokens(info.tokens_output)}</p>
            </div>

            {/* Память */}
            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 space-y-3">
              <h2 className="text-slate-400 font-semibold text-xs uppercase tracking-wide">Память</h2>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-white text-2xl font-bold">{formatBytes(info.storage_used_bytes)}</p>
                  <p className="text-slate-500 text-xs">из {formatBytes(info.storage_limit_bytes)}</p>
                </div>
                <div className="text-right">
                  <p className="text-slate-400 text-xs">Свободно</p>
                  <p className="text-white font-semibold">{formatBytes(Math.max(0, info.storage_limit_bytes - info.storage_used_bytes))}</p>
                </div>
              </div>
              <div className="h-2 bg-slate-900 rounded-full overflow-hidden">
                <div className={`h-full transition-all ${storagePct > 90 ? 'bg-red-500' : storagePct > 70 ? 'bg-yellow-500' : 'bg-emerald-500'}`} style={{ width: `${storagePct}%` }}/>
              </div>
            </div>

            {/* Кнопка Файлы */}
            <button onClick={() => setShowFiles(true)}
              className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-blue-600/60 rounded-2xl p-5 flex items-center gap-4 transition group">
              <span className="text-3xl">📁</span>
              <div className="flex-1 text-left">
                <p className="text-white font-medium">Файлы компании</p>
                <p className="text-slate-500 text-xs mt-0.5">Просмотр и резервная копия всех файлов</p>
              </div>
              <span className="text-slate-500 group-hover:text-blue-400 transition">→</span>
            </button>
          </div>
        )}
      </div>

      {/* Modals */}
      {instructionsWidget && (
        <InstructionsModal widget={instructionsWidget} onClose={() => setInstructionsWidget(null)} />
      )}
      {showAddWidget && (
        <AddWidgetModal activeKeys={activeWidgetKeys} onAdd={handleAddWidget} onClose={() => setShowAddWidget(false)} />
      )}
      {showFiles && userId && (
        <FilesModal companyId={id as string} userId={userId} info={info} onClose={() => setShowFiles(false)} />
      )}
    </div>
  )
}
