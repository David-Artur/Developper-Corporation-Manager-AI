'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useParams } from 'next/navigation'
import { getWidget } from '@/lib/widgets'

interface Equipment {
  id: string
  name: string
  type: string | null
  model: string | null
  serial_number: string | null
  status: 'active' | 'repair' | 'inactive'
  location: string | null
  notes: string | null
  created_at: string
}

const STATUS_LABELS  = { active: 'Активна', repair: 'В ремонте', inactive: 'Списана' }
const STATUS_COLORS  = {
  active:   'bg-green-900/60 text-green-300',
  repair:   'bg-yellow-900/60 text-yellow-300',
  inactive: 'bg-slate-700 text-slate-400',
}
const WIDGET = getWidget('equipment')!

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

function EquipmentModal({
  item, onSave, onClose,
}: {
  item: Partial<Equipment> | null
  onSave: (data: Omit<Equipment, 'id' | 'created_at'>) => Promise<void>
  onClose: () => void
}) {
  const [name, setName]     = useState(item?.name ?? '')
  const [type, setType]     = useState(item?.type ?? '')
  const [model, setModel]   = useState(item?.model ?? '')
  const [serial, setSerial] = useState(item?.serial_number ?? '')
  const [status, setStatus] = useState<Equipment['status']>(item?.status ?? 'active')
  const [location, setLocation] = useState(item?.location ?? '')
  const [notes, setNotes]   = useState(item?.notes ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (!name.trim()) return
    setSaving(true)
    await onSave({
      name: name.trim(), type: type || null, model: model || null,
      serial_number: serial || null, status, location: location || null, notes: notes || null,
    })
    setSaving(false)
  }

  const inp = 'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-white text-sm focus:outline-none focus:border-blue-500 transition'

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-white font-semibold">{item?.id ? 'Редактировать технику' : 'Добавить технику'}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Название *</label>
            <input value={name} onChange={e => setName(e.target.value)} className={inp} placeholder="Экскаватор JCB"/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Тип</label>
              <input value={type} onChange={e => setType(e.target.value)} className={inp} placeholder="Экскаватор"/>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Модель</label>
              <input value={model} onChange={e => setModel(e.target.value)} className={inp} placeholder="JCB 3CX"/>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Серийный номер</label>
              <input value={serial} onChange={e => setSerial(e.target.value)} className={inp} placeholder="SN-12345"/>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Статус</label>
              <select value={status} onChange={e => setStatus(e.target.value as Equipment['status'])}
                className={inp + ' cursor-pointer'}>
                <option value="active">Активна</option>
                <option value="repair">В ремонте</option>
                <option value="inactive">Списана</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Местонахождение</label>
            <input value={location} onChange={e => setLocation(e.target.value)} className={inp} placeholder="Объект №3"/>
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

export default function EquipmentPage() {
  const [items, setItems]     = useState<Equipment[]>([])
  const [companyName, setCompanyName] = useState('')
  const [loading, setLoading] = useState(true)
  const [filter, setFilter]   = useState<'all' | Equipment['status']>('all')
  const [modal, setModal]     = useState<Partial<Equipment> | null | false>(false)
  const [showInstructions, setShowInstructions] = useState(false)

  const router = useRouter()
  const { id: companyId } = useParams()
  const supabase = createClient()

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth'); return }
      const [{ data: co }, { data: eq }] = await Promise.all([
        supabase.from('companies').select('name').eq('id', companyId).single(),
        supabase.from('equipment').select('*').eq('company_id', companyId).order('created_at', { ascending: false }),
      ])
      setCompanyName(co?.name ?? '')
      setItems(eq ?? [])
      setLoading(false)
    }
    load()
  }, [companyId])

  async function handleSave(data: Omit<Equipment, 'id' | 'created_at'>) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    if ((modal as Equipment)?.id) {
      await supabase.from('equipment').update(data).eq('id', (modal as Equipment).id)
      setItems(prev => prev.map(i => i.id === (modal as Equipment).id ? { ...i, ...data } : i))
    } else {
      const { data: ins } = await supabase.from('equipment')
        .insert({ ...data, company_id: companyId, owner_id: user.id }).select().single()
      if (ins) setItems(prev => [ins, ...prev])
    }
    setModal(false)
  }

  async function handleDelete(itemId: string) {
    await supabase.from('equipment').delete().eq('id', itemId)
    setItems(prev => prev.filter(i => i.id !== itemId))
    setModal(false)
  }

  const visible = filter === 'all' ? items : items.filter(i => i.status === filter)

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
          <span className="text-white font-semibold">Техника</span>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setShowInstructions(true)} className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition">Инструкция</button>
            <button onClick={() => setModal({})} className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition">+ Техника</button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-6">
        <div className="flex gap-2 mb-5 flex-wrap">
          {(['all', 'active', 'repair', 'inactive'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-sm transition ${filter === f ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}>
              {f === 'all' ? `Вся техника (${items.length})` : `${STATUS_LABELS[f]} (${items.filter(i => i.status === f).length})`}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <div className="text-4xl mb-3">🚛</div>
            <p>{filter === 'all' ? 'Нет техники. Добавьте первую!' : 'Нет техники с таким статусом'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visible.map(item => (
              <div key={item.id} onClick={() => setModal(item)}
                className="bg-slate-800 border border-slate-700 hover:border-slate-600 rounded-xl p-4 cursor-pointer transition group relative">
                <button onClick={e => { e.stopPropagation(); handleDelete(item.id) }}
                  className="absolute top-3 right-3 text-slate-600 hover:text-red-400 transition opacity-0 group-hover:opacity-100 p-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                  </svg>
                </button>
                <div className="flex items-start gap-3">
                  <span className="text-2xl">🚛</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-medium text-sm">{item.name}</p>
                    {(item.type || item.model) && (
                      <p className="text-slate-400 text-xs mt-0.5">{[item.type, item.model].filter(Boolean).join(' · ')}</p>
                    )}
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-xs ${STATUS_COLORS[item.status]}`}>{STATUS_LABELS[item.status]}</span>
                      {item.location && <span className="text-slate-500 text-xs">📍 {item.location}</span>}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {modal !== false && <EquipmentModal item={modal} onSave={handleSave} onClose={() => setModal(false)}/>}
      {showInstructions && <InstructionsModal onClose={() => setShowInstructions(false)}/>}
    </div>
  )
}
