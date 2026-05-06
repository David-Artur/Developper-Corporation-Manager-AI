'use client'

import { useState } from 'react'
import type { Employee, FieldDefinition, FieldValue } from './EmployeeCard'

interface Props {
  employee: Employee
  templateDefs: FieldDefinition[]
  fieldValues: FieldValue[]
  onSave: (values: FieldValue[]) => Promise<void>
  onClose: () => void
}

export default function ProfileModal({ employee, templateDefs, fieldValues, onSave, onClose }: Props) {
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState<FieldValue[]>(() =>
    templateDefs.map(def => {
      const existing = fieldValues.find(v => v.field_definition_id === def.id)
      return existing ?? { field_definition_id: def.id, employee_id: employee.id, value: null }
    })
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const initials = employee.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  function getValue(defId: string) {
    return values.find(v => v.field_definition_id === defId)?.value ?? ''
  }

  function setValue(defId: string, val: string) {
    setValues(prev => prev.map(v =>
      v.field_definition_id === defId ? { ...v, value: val || null } : v
    ))
  }

  async function handleSave() {
    setLoading(true); setError('')
    try {
      await onSave(values)
      setEditing(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения')
    } finally {
      setLoading(false)
    }
  }

  const managerDefs = templateDefs.filter(d => d.filled_by === 'manager').sort((a, b) => a.sort_order - b.sort_order)
  const employeeDefs = templateDefs.filter(d => d.filled_by === 'employee').sort((a, b) => a.sort_order - b.sort_order)

  const inputCls = "w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500 transition"

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-slate-800 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg max-h-[90vh] flex flex-col border border-slate-700 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl shrink-0 overflow-hidden bg-blue-600/20 flex items-center justify-center">
              {employee.photo_url
                ? <img src={employee.photo_url} alt="" className="w-full h-full object-cover" />
                : <span className="text-blue-300 font-semibold text-sm">{initials}</span>
              }
            </div>
            <div>
              <p className="text-white font-semibold text-sm">{employee.name}</p>
              {employee.login && (
                <span className="text-blue-300 font-mono text-xs">{employee.login}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!editing && (
              <button
                onClick={() => setEditing(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition">
                Редактировать
              </button>
            )}
            <button onClick={onClose} className="text-slate-400 hover:text-white text-xl leading-none transition">×</button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">
          {/* Manager-filled fields */}
          {managerDefs.length > 0 && (
            <section>
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-3">Данные сотрудника</p>
              <div className="space-y-3">
                {managerDefs.map(def => (
                  <div key={def.id}>
                    <label className="block text-xs text-slate-400 mb-1">{def.field_name}</label>
                    {editing ? (
                      <input
                        type="text"
                        value={getValue(def.id)}
                        onChange={e => setValue(def.id, e.target.value)}
                        placeholder={`Введите ${def.field_name.toLowerCase()}`}
                        className={inputCls}
                      />
                    ) : (
                      <p className="text-sm text-white min-h-[1.5rem]">
                        {getValue(def.id) || <span className="text-slate-500 italic">—</span>}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Employee-filled fields */}
          {employeeDefs.length > 0 && (
            <section>
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-3">
                Заполняет сотрудник
              </p>
              <div className="space-y-3">
                {employeeDefs.map(def => (
                  <div key={def.id}>
                    <label className="block text-xs text-slate-400 mb-1">{def.field_name}</label>
                    <p className="text-sm text-slate-300 min-h-[1.5rem]">
                      {getValue(def.id) || <span className="text-slate-500 italic">Не заполнено</span>}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {templateDefs.length === 0 && (
            <div className="text-center py-8">
              <p className="text-slate-500 text-sm">Поля не настроены</p>
              <p className="text-slate-600 text-xs mt-1">Нажмите «Шаблон» на странице сотрудников чтобы добавить поля</p>
            </div>
          )}

          {error && <p className="text-red-400 text-sm">{error}</p>}
        </div>

        {/* Footer */}
        {editing && (
          <div className="flex gap-3 px-6 py-4 border-t border-slate-700 shrink-0">
            <button
              onClick={() => setEditing(false)}
              className="flex-1 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition">
              Отмена
            </button>
            <button
              onClick={handleSave}
              disabled={loading}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition disabled:opacity-50">
              {loading ? 'Сохранение...' : 'Сохранить'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
