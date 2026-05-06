'use client'

import { useRef, useState } from 'react'

export interface EmployeeFormData {
  name: string
  photo_url: string
}

interface Props {
  initial?: Partial<EmployeeFormData>
  onSave: (data: EmployeeFormData) => Promise<void>
  onClose: () => void
}

const EMPTY: EmployeeFormData = { name: '', photo_url: '' }

function compressImage(file: File): Promise<string> {
  return new Promise(resolve => {
    const reader = new FileReader()
    reader.onload = e => {
      const img = new Image()
      img.onload = () => {
        const MAX = 400
        let w = img.width, h = img.height
        if (w > h && w > MAX) { h = Math.round(h * MAX / w); w = MAX }
        else if (h > MAX) { w = Math.round(w * MAX / h); h = MAX }
        const canvas = document.createElement('canvas')
        canvas.width = w; canvas.height = h
        canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.7))
      }
      img.src = e.target!.result as string
    }
    reader.readAsDataURL(file)
  })
}

export default function EmployeeModal({ initial, onSave, onClose }: Props) {
  const [form, setForm] = useState<EmployeeFormData>({ ...EMPTY, ...initial })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const compressed = await compressImage(file)
    setForm(f => ({ ...f, photo_url: compressed }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Введите имя сотрудника'); return }
    setLoading(true); setError('')
    try {
      await onSave(form)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения')
    } finally {
      setLoading(false)
    }
  }

  const inputCls = "w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500 transition"
  const labelCls = "block text-xs text-slate-400 mb-1"
  const initials = form.name ? form.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : '?'

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-slate-800 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-sm flex flex-col border border-slate-700 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700 shrink-0">
          <h2 className="text-base font-semibold text-white">
            {initial?.name ? 'Редактировать сотрудника' : 'Добавить сотрудника'}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-xl leading-none transition">×</button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5">
          <div className="flex gap-4 items-center mb-5">
            <div
              className="w-16 h-16 rounded-xl bg-slate-700 border border-slate-600 flex items-center justify-center cursor-pointer overflow-hidden hover:border-blue-500 transition shrink-0"
              onClick={() => fileRef.current?.click()}
            >
              {form.photo_url
                ? <img src={form.photo_url} alt="" className="w-full h-full object-cover" />
                : <span className="text-slate-300 font-semibold text-lg">{initials}</span>
              }
            </div>
            <div className="flex-1">
              <label className={labelCls}>Имя *</label>
              <input
                type="text"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="Иван Иванов"
                className={inputCls}
                autoFocus
              />
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
              <p className="text-xs text-slate-500 mt-1.5">Нажмите на аватар чтобы загрузить фото</p>
            </div>
          </div>

          {error && <p className="text-red-400 text-sm mb-3">{error}</p>}
        </form>

        <div className="flex gap-3 px-6 py-4 border-t border-slate-700 shrink-0">
          <button type="button" onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition">
            Отмена
          </button>
          <button
            onClick={handleSubmit as unknown as React.MouseEventHandler}
            disabled={loading}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition disabled:opacity-50">
            {loading ? 'Сохранение...' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  )
}
