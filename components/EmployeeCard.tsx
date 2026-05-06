'use client'

import { useState } from 'react'

export interface Employee {
  id: string
  auth_user_id: string | null
  login: string | null
  password_owner_managed: boolean
  name: string
  photo_url: string | null
}

export interface FieldDefinition {
  id: string
  company_id: string
  employee_id: string | null
  field_name: string
  filled_by: 'manager' | 'employee'
  visible_to_employee: boolean
  sort_order: number
}

export interface FieldValue {
  id?: string
  field_definition_id: string
  employee_id: string
  value: string | null
}

interface Props {
  employee: Employee
  templateDefs: FieldDefinition[]
  fieldValues: FieldValue[]
  onEdit: () => void
  onDelete: () => void
  onCreateAccess: () => Promise<void>
  onGetPassword: () => Promise<string | null>
  onViewProfile: () => void
}

export default function EmployeeCard({
  employee, templateDefs, fieldValues, onEdit, onDelete, onCreateAccess, onGetPassword, onViewProfile
}: Props) {
  const [creatingAccess, setCreatingAccess] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [decryptedPassword, setDecryptedPassword] = useState<string | null>(null)
  const [loadingPassword, setLoadingPassword] = useState(false)

  const initials = employee.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  const previewFields = templateDefs
    .filter(d => d.filled_by === 'manager' && d.employee_id === null)
    .sort((a, b) => a.sort_order - b.sort_order)
    .slice(0, 3)

  function getValue(defId: string) {
    return fieldValues.find(v => v.field_definition_id === defId)?.value ?? null
  }

  async function fetchPassword(): Promise<string | null> {
    if (decryptedPassword !== null) return decryptedPassword
    setLoadingPassword(true)
    const pwd = await onGetPassword()
    setDecryptedPassword(pwd)
    setLoadingPassword(false)
    return pwd
  }

  async function handleTogglePassword() {
    if (showPassword) { setShowPassword(false); return }
    await fetchPassword()
    setShowPassword(true)
  }

  async function handleCopyCredentials() {
    const pwd = await fetchPassword()
    await navigator.clipboard.writeText(`Логин: ${employee.login}\nПароль: ${pwd ?? ''}`)
  }

  async function handleCreateAccess() {
    setCreatingAccess(true)
    await onCreateAccess()
    setCreatingAccess(false)
  }

  const hasPreview = previewFields.some(d => getValue(d.id))

  return (
    <div className="bg-slate-800 rounded-2xl border border-slate-700 p-4 flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl shrink-0 overflow-hidden bg-blue-600/20 flex items-center justify-center">
          {employee.photo_url
            ? <img src={employee.photo_url} alt="" className="w-full h-full object-cover" />
            : <span className="text-blue-300 font-semibold text-sm">{initials}</span>
          }
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white font-medium text-sm leading-snug">{employee.name}</p>
          {employee.login && (
            <div className="flex items-center gap-1.5 mt-1">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
              </span>
              <span className="text-blue-300 font-mono text-xs bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 rounded-md">
                {employee.login}
              </span>
            </div>
          )}
        </div>
        <div className="flex gap-1 shrink-0">
          <button
            onClick={onEdit}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-slate-700 transition">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
          </button>
          <button
            onClick={() => setConfirmDelete(true)}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-red-400 hover:bg-slate-700 transition">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
          </button>
        </div>
      </div>

      {/* Field preview */}
      {hasPreview && (
        <div className="space-y-1">
          {previewFields.map(def => {
            const val = getValue(def.id)
            if (!val) return null
            return (
              <div key={def.id} className="flex gap-2 text-xs">
                <span className="text-slate-500 shrink-0 w-20 truncate">{def.field_name}</span>
                <span className="text-slate-300 truncate">{val}</span>
              </div>
            )
          })}
        </div>
      )}

      {/* Bottom section */}
      <div className="mt-auto pt-2 border-t border-slate-700 space-y-2">
        {employee.login && employee.password_owner_managed && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-400 bg-slate-900 px-2 py-1 rounded-lg flex-1 truncate">
              {loadingPassword ? '...' : showPassword ? (decryptedPassword ?? '—') : '••••••••'}
            </span>
            <button onClick={handleTogglePassword} className="text-slate-500 hover:text-white transition shrink-0">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {showPassword
                  ? <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></>
                  : <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>
                }
              </svg>
            </button>
            <button onClick={handleCopyCredentials} className="text-slate-500 hover:text-white transition shrink-0" title="Скопировать">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
          </div>
        )}

        <div className="flex gap-2">
          {!employee.login && (
            <button
              onClick={handleCreateAccess}
              disabled={creatingAccess}
              className="flex-1 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 text-xs border border-blue-600/30 transition disabled:opacity-50">
              {creatingAccess ? 'Создание...' : '🔑 Доступ'}
            </button>
          )}
          <button
            onClick={onViewProfile}
            className="flex-1 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition">
            Открыть профиль
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div className="pt-2 border-t border-red-800/40">
          <p className="text-xs text-red-300 mb-2">Удалить сотрудника и его аккаунт?</p>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirmDelete(false)}
              className="flex-1 py-1.5 rounded-lg bg-slate-700 text-slate-300 text-xs hover:bg-slate-600 transition">
              Отмена
            </button>
            <button
              onClick={() => { setConfirmDelete(false); onDelete() }}
              className="flex-1 py-1.5 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs transition">
              Удалить
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
