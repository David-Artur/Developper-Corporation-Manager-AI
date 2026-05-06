'use client'

import { useState } from 'react'
import type { FieldDefinition } from './EmployeeCard'

interface Props {
  companyId: string
  defs: FieldDefinition[]
  onSave: (defs: FieldDefinition[]) => Promise<void>
  onClose: () => void
}

type DraftDef = Omit<FieldDefinition, 'company_id' | 'employee_id'> & { isNew?: boolean }

export default function CardEditor({ companyId, defs, onSave, onClose }: Props) {
  const [fields, setFields] = useState<DraftDef[]>(() =>
    defs.map(({ id, field_name, filled_by, visible_to_employee, sort_order }) => ({
      id, field_name, filled_by, visible_to_employee, sort_order
    }))
  )
  const [newName, setNewName] = useState('')
  const [newFilledBy, setNewFilledBy] = useState<'manager' | 'employee'>('manager')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function addField() {
    const name = newName.trim()
    if (!name) return
    const maxOrder = fields.reduce((m, f) => Math.max(m, f.sort_order), -1)
    setFields(prev => [
      ...prev,
      {
        id: `new-${Date.now()}`,
        field_name: name,
        filled_by: newFilledBy,
        visible_to_employee: true,
        sort_order: maxOrder + 1,
        isNew: true,
      }
    ])
    setNewName('')
  }

  function removeField(id: string) {
    setFields(prev => prev.filter(f => f.id !== id))
  }

  function moveUp(idx: number) {
    if (idx === 0) return
    setFields(prev => {
      const arr = [...prev]
      ;[arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]]
      return arr.map((f, i) => ({ ...f, sort_order: i }))
    })
  }

  function moveDown(idx: number) {
    if (idx === fields.length - 1) return
    setFields(prev => {
      const arr = [...prev]
      ;[arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]]
      return arr.map((f, i) => ({ ...f, sort_order: i }))
    })
  }

  async function handleSave() {
    setLoading(true); setError('')
    try {
      const normalized: FieldDefinition[] = fields.map((f, i) => ({
        id: f.isNew ? crypto.randomUUID() : f.id,
        company_id: companyId,
        employee_id: null,
        field_name: f.field_name,
        filled_by: f.filled_by,
        visible_to_employee: f.visible_to_employee,
        sort_order: i,
      }))
      await onSave(normalized)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения')
    } finally {
      setLoading(false)
    }
  }

  const inputCls = "px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500 transition"

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-slate-800 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[90vh] flex flex-col border border-slate-700 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-white">Шаблон карточки</h2>
            <p className="text-xs text-slate-500 mt-0.5">Поля отображаются для всех сотрудников</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-xl leading-none transition">×</button>
        </div>

        {/* Field list */}
        <div className="overflow-y-auto flex-1 px-6 py-4">
          {fields.length === 0 && (
            <p className="text-slate-500 text-sm text-center py-4">Нет полей. Добавьте первое поле ниже.</p>
          )}
          <div className="space-y-2 mb-5">
            {fields.map((f, idx) => (
              <div key={f.id} className="flex items-center gap-2 bg-slate-700/50 rounded-xl px-3 py-2.5">
                <div className="flex flex-col gap-0.5 shrink-0">
                  <button
                    onClick={() => moveUp(idx)}
                    disabled={idx === 0}
                    className="text-slate-500 hover:text-white disabled:opacity-20 leading-none text-xs transition">
                    ▲
                  </button>
                  <button
                    onClick={() => moveDown(idx)}
                    disabled={idx === fields.length - 1}
                    className="text-slate-500 hover:text-white disabled:opacity-20 leading-none text-xs transition">
                    ▼
                  </button>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm truncate">{f.field_name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {f.filled_by === 'manager' ? 'Заполняет менеджер' : 'Заполняет сотрудник'}
                    {!f.visible_to_employee && ' · скрыто'}
                  </p>
                </div>
                <button
                  onClick={() => removeField(f.id)}
                  className="text-slate-500 hover:text-red-400 transition shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                  </svg>
                </button>
              </div>
            ))}
          </div>

          {/* Add new field */}
          <div className="border-t border-slate-700 pt-4">
            <p className="text-xs text-slate-500 mb-2">Новое поле</p>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addField() } }}
                placeholder="Название поля"
                className={inputCls + ' flex-1'}
              />
            </div>
            <div className="flex gap-2 items-center">
              <select
                value={newFilledBy}
                onChange={e => setNewFilledBy(e.target.value as 'manager' | 'employee')}
                className={inputCls + ' flex-1 bg-slate-900'}>
                <option value="manager">Заполняет менеджер</option>
                <option value="employee">Заполняет сотрудник</option>
              </select>
              <button
                onClick={addField}
                disabled={!newName.trim()}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm transition disabled:opacity-40">
                + Добавить
              </button>
            </div>
          </div>

          {error && <p className="text-red-400 text-sm mt-3">{error}</p>}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-slate-700 shrink-0">
          <button onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition">
            Отмена
          </button>
          <button
            onClick={handleSave}
            disabled={loading}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition disabled:opacity-50">
            {loading ? 'Сохранение...' : 'Сохранить шаблон'}
          </button>
        </div>
      </div>
    </div>
  )
}
