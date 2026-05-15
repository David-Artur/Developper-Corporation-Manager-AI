'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useParams } from 'next/navigation'
import { getWidget } from '@/lib/widgets'

interface Tool {
  id: string
  name: string
  category: string | null
  quantity: number
  condition: 'good' | 'fair' | 'needs_repair'
  location: string | null
  notes: string | null
  created_at: string
}

const CONDITION_LABELS = { good: 'Хорошее', fair: 'Удовлетворительное', needs_repair: 'Требует ремонта' }
const CONDITION_COLORS = {
  good:         'bg-green-900/60 text-green-300',
  fair:         'bg-yellow-900/60 text-yellow-300',
  needs_repair: 'bg-red-900/60 text-red-300',
}

const TOOL_CATEGORIES = ['Ручной инструмент', 'Электроинструмент', 'Измерительный', 'Защитное оборудование', 'Прочее']
const WIDGET = getWidget('tools')!

function InstructionsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{WIDGET.icon}</span>
            <h2 className="text-white font-semibold">{WIDGET.instructions.title}</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="px-6 py-5 space-y-4">
          <p className="text-slate-300 text-sm">{WIDGET.instructions.intro}</p>
          <ul className="space-y-1">
            {WIDGET.instructions.features.map((f, i) => (
              <li key={i} className="flex gap-2 text-sm text-slate-300"><span className="text-blue-400">•</span>{f}</li>
            ))}
          </ul>
          <ol className="space-y-1">
            {WIDGET.instructions.steps.map((s, i) => (
              <li key={i} className="flex gap-2 text-sm text-slate-300">
                <span className="text-blue-500 font-bold shrink-0">{i + 1}.</span>{s}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}

function ToolModal({
  tool, onSave, onClose,
}: {
  tool: Partial<Tool> | null
  onSave: (data: Omit<Tool, 'id' | 'created_at'>) => Promise<void>
  onClose: () => void
}) {
  const [name, setName]           = useState(tool?.name ?? '')
  const [category, setCategory]   = useState(tool?.category ?? '')
  const [quantity, setQuantity]   = useState(tool?.quantity ?? 1)
  const [condition, setCondition] = useState<Tool['condition']>(tool?.condition ?? 'good')
  const [location, setLocation]   = useState(tool?.location ?? '')
  const [notes, setNotes]         = useState(tool?.notes ?? '')
  const [saving, setSaving]       = useState(false)

  async function handleSave() {
    if (!name.trim()) return
    setSaving(true)
    await onSave({
      name: name.trim(), category: category || null,
      quantity, condition, location: location || null, notes: notes || null,
    })
    setSaving(false)
  }

  const inp = 'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-white text-sm focus:outline-none focus:border-blue-500 transition'

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-white font-semibold">{tool?.id ? 'Редактировать инструмент' : 'Добавить инструмент'}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Название *</label>
            <input value={name} onChange={e => setName(e.target.value)} className={inp} placeholder="Перфоратор Bosch"/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Категория</label>
              <select value={category} onChange={e => setCategory(e.target.value)} className={inp + ' cursor-pointer'}>
                <option value="">— выберите —</option>
                {TOOL_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Количество</label>
              <input type="number" min={1} value={quantity} onChange={e => setQuantity(Number(e.target.value))} className={inp}/>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Состояние</label>
              <select value={condition} onChange={e => setCondition(e.target.value as Tool['condition'])} className={inp + ' cursor-pointer'}>
                <option value="good">Хорошее</option>
                <option value="fair">Удовлетворительное</option>
                <option value="needs_repair">Требует ремонта</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Местонахождение</label>
              <input value={location} onChange={e => setLocation(e.target.value)} className={inp} placeholder="Склад"/>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Заметки</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} className={inp + ' resize-none'} rows={2}/>
          </div>
        </div>
        <div className="flex gap-2 px-6 pb-5 justify-end">
          <button onClick={onClose} className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-sm text-slate-300 transition">Отмена</button>
          <button onClick={handleSave} disabled={saving || !name.trim()}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm text-white font-medium transition disabled:opacity-50">
            {saving ? 'Сохранение…' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ToolsPage() {
  const [tools, setTools]         = useState<Tool[]>([])
  const [companyName, setCompanyName] = useState('')
  const [loading, setLoading]     = useState(true)
  const [filter, setFilter]       = useState<'all' | Tool['condition']>('all')
  const [modal, setModal]         = useState<Partial<Tool> | null | false>(false)
  const [showInstructions, setShowInstructions] = useState(false)

  const router = useRouter()
  const { id: companyId } = useParams()
  const supabase = createClient()

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth'); return }
      const [{ data: co }, { data: tl }] = await Promise.all([
        supabase.from('companies').select('name').eq('id', companyId).single(),
        supabase.from('tools').select('*').eq('company_id', companyId).order('name'),
      ])
      setCompanyName(co?.name ?? '')
      setTools(tl ?? [])
      setLoading(false)
    }
    load()
  }, [companyId])

  async function handleSave(data: Omit<Tool, 'id' | 'created_at'>) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    if ((modal as Tool)?.id) {
      await supabase.from('tools').update(data).eq('id', (modal as Tool).id)
      setTools(prev => prev.map(t => t.id === (modal as Tool).id ? { ...t, ...data } : t))
    } else {
      const { data: ins } = await supabase.from('tools')
        .insert({ ...data, company_id: companyId, owner_id: user.id }).select().single()
      if (ins) setTools(prev => [...prev, ins].sort((a, b) => a.name.localeCompare(b.name)))
    }
    setModal(false)
  }

  async function handleDelete(toolId: string) {
    await supabase.from('tools').delete().eq('id', toolId)
    setTools(prev => prev.filter(t => t.id !== toolId))
    setModal(false)
  }

  const visible = filter === 'all' ? tools : tools.filter(t => t.condition === filter)

  if (loading) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center">
      <p className="text-slate-500 text-sm">Загрузка...</p>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-900">
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <button onClick={() => router.push(`/company/${companyId}`)} className="text-slate-400 hover:text-white text-sm transition">← Назад</button>
          <span className="text-slate-700">|</span>
          <span className="text-slate-400 text-sm">{companyName}</span>
          <span className="text-slate-700">·</span>
          <span className="text-white font-semibold">Инструменты</span>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setShowInstructions(true)} className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition">Инструкция</button>
            <button onClick={() => setModal({})} className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition">+ Инструмент</button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-6">
        <div className="flex gap-2 mb-5 flex-wrap">
          {(['all', 'good', 'fair', 'needs_repair'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-sm transition ${filter === f ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}>
              {f === 'all' ? `Все (${tools.length})` : `${CONDITION_LABELS[f]} (${tools.filter(t => t.condition === f).length})`}
            </button>
          ))}
        </div>

        {/* Summary bar */}
        {tools.length > 0 && (
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 mb-5 flex gap-6">
            <div>
              <p className="text-slate-400 text-xs">Позиций</p>
              <p className="text-white font-semibold">{tools.length}</p>
            </div>
            <div>
              <p className="text-slate-400 text-xs">Единиц всего</p>
              <p className="text-white font-semibold">{tools.reduce((s, t) => s + t.quantity, 0)}</p>
            </div>
            <div>
              <p className="text-slate-400 text-xs">Требуют ремонта</p>
              <p className={`font-semibold ${tools.some(t => t.condition === 'needs_repair') ? 'text-red-400' : 'text-slate-400'}`}>
                {tools.filter(t => t.condition === 'needs_repair').length}
              </p>
            </div>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <div className="text-4xl mb-3">🔧</div>
            <p>{filter === 'all' ? 'Нет инструментов. Добавьте первый!' : 'Нет инструментов с таким состоянием'}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {visible.map(tool => (
              <div key={tool.id} onClick={() => setModal(tool)}
                className="bg-slate-800 border border-slate-700 hover:border-slate-600 rounded-xl px-4 py-3 flex items-center gap-4 cursor-pointer transition group">
                <span className="text-xl shrink-0">🔧</span>
                <div className="flex-1 min-w-0">
                  <p className="text-white font-medium text-sm">{tool.name}</p>
                  {tool.category && <p className="text-slate-500 text-xs">{tool.category}</p>}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-slate-400 text-sm font-medium">{tool.quantity} шт.</span>
                  <span className={`px-2 py-0.5 rounded text-xs ${CONDITION_COLORS[tool.condition]}`}>
                    {CONDITION_LABELS[tool.condition]}
                  </span>
                  {tool.location && <span className="text-slate-500 text-xs hidden sm:block">📍 {tool.location}</span>}
                </div>
                <button onClick={e => { e.stopPropagation(); handleDelete(tool.id) }}
                  className="text-slate-600 hover:text-red-400 transition opacity-0 group-hover:opacity-100 p-1 shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {modal !== false && <ToolModal tool={modal} onSave={handleSave} onClose={() => setModal(false)}/>}
      {showInstructions && <InstructionsModal onClose={() => setShowInstructions(false)}/>}
    </div>
  )
}
