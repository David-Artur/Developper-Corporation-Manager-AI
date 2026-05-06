'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import { Employee, FieldDefinition, FieldValue } from '@/components/EmployeeCard'
import { ScanRecord } from '@/components/DocumentCard'

function ExpiryBadge({ date }: { date: string | null }) {
  if (!date) return null
  const daysLeft = Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000)
  if (daysLeft < 0) return <span className="px-1.5 py-0.5 rounded-md text-xs bg-red-950 text-red-400 border border-red-800/60">Истёк</span>
  if (daysLeft <= 30) return <span className="px-1.5 py-0.5 rounded-md text-xs bg-yellow-950 text-yellow-400 border border-yellow-800/60">{daysLeft} дн.</span>
  return <span className="px-1.5 py-0.5 rounded-md text-xs bg-slate-700 text-slate-400">до {new Date(date).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span>
}

export default function CabinetPage() {
  const [employee, setEmployee] = useState<Employee | null>(null)
  const [visibleDefs, setVisibleDefs] = useState<FieldDefinition[]>([])
  const [fieldValues, setFieldValues] = useState<FieldValue[]>([])
  const [myEditValues, setMyEditValues] = useState<Record<string, string>>({})
  const [documents, setDocuments] = useState<ScanRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [savingFields, setSavingFields] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordStatus, setPasswordStatus] = useState<'idle' | 'saving' | 'ok' | 'error'>('idle')
  const [passwordError, setPasswordError] = useState('')

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth'); return }

      const { data: emp } = await supabase
        .from('employees')
        .select('id, auth_user_id, login, password_owner_managed, name, photo_url, company_id')
        .eq('auth_user_id', user.id)
        .maybeSingle()

      if (!emp || !emp.login) { router.push('/dashboard'); return }
      if (emp.password_owner_managed) { router.push('/setup'); return }
      setEmployee(emp)

      // Load field definitions visible to employee
      const { data: defs } = await supabase
        .from('employee_field_definitions')
        .select('*')
        .eq('company_id', emp.company_id)
        .is('employee_id', null)
        .eq('visible_to_employee', true)
        .order('sort_order')
      const defsArr: FieldDefinition[] = defs ?? []
      setVisibleDefs(defsArr)

      // Load field values for this employee
      const { data: vals } = await supabase
        .from('employee_field_values')
        .select('*')
        .eq('employee_id', emp.id)
      const valsArr: FieldValue[] = vals ?? []
      setFieldValues(valsArr)

      // Populate edit state for employee-filled fields
      const initial: Record<string, string> = {}
      for (const def of defsArr.filter(d => d.filled_by === 'employee')) {
        const existing = valsArr.find(v => v.field_definition_id === def.id)
        initial[def.id] = existing?.value ?? ''
      }
      setMyEditValues(initial)

      const res = await fetch(`/api/my-documents?employee_id=${emp.id}`)
      const json = await res.json()
      if (json.documents) setDocuments(json.documents)

      setLoading(false)
    }
    load()
  }, [])

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/auth')
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault()
    setPasswordError('')
    if (newPassword.length < 6) { setPasswordError('Минимум 6 символов'); return }
    if (newPassword !== confirmPassword) { setPasswordError('Пароли не совпадают'); return }
    setPasswordStatus('saving')
    const res = await fetch('/api/set-my-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPassword }),
    })
    if (res.ok) {
      setPasswordStatus('ok')
      setNewPassword('')
      setConfirmPassword('')
    } else {
      const json = await res.json()
      setPasswordError(json.error ?? 'Ошибка')
      setPasswordStatus('error')
    }
  }

  async function handleSaveMyFields(e: React.FormEvent) {
    e.preventDefault()
    if (!employee) return
    setSavingFields(true)
    try {
      for (const [defId, val] of Object.entries(myEditValues)) {
        const existing = fieldValues.find(v => v.field_definition_id === defId)
        if (existing?.id) {
          await supabase.from('employee_field_values')
            .update({ value: val || null, updated_at: new Date().toISOString() })
            .eq('id', existing.id)
        } else if (val) {
          await supabase.from('employee_field_values')
            .insert({ field_definition_id: defId, employee_id: employee.id, value: val })
        }
      }
      // Reload
      const { data: vals } = await supabase
        .from('employee_field_values')
        .select('*')
        .eq('employee_id', employee.id)
      setFieldValues(vals ?? [])
    } finally {
      setSavingFields(false)
    }
  }

  if (loading) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center">
      <p className="text-slate-500 text-sm">Загрузка...</p>
    </div>
  )

  const initials = employee?.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  const managerDefs = visibleDefs.filter(d => d.filled_by === 'manager')
  const employeeDefs = visibleDefs.filter(d => d.filled_by === 'employee')
  const inputCls = "w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition"

  return (
    <div className="min-h-screen bg-slate-900">
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <span className="text-white font-semibold text-sm">Мой кабинет</span>
          <button onClick={handleLogout}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 text-sm transition">
            Выйти
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-6 py-8">
        {/* Profile header */}
        <div className="flex items-center gap-4 mb-8">
          <div className="w-16 h-16 rounded-2xl bg-blue-600/20 flex items-center justify-center overflow-hidden">
            {employee?.photo_url
              ? <img src={employee.photo_url} alt="" className="w-full h-full object-cover" />
              : <span className="text-blue-300 font-bold text-xl">{initials}</span>
            }
          </div>
          <div>
            <h1 className="text-white font-bold text-lg">{employee?.name}</h1>
            {employee?.login && (
              <span className="text-blue-300 font-mono text-xs">{employee.login}</span>
            )}
          </div>
        </div>

        {/* Manager-filled fields (read-only for employee) */}
        {managerDefs.length > 0 && (
          <div className="space-y-3 mb-6">
            {managerDefs.map(def => {
              const val = fieldValues.find(v => v.field_definition_id === def.id)?.value
              if (!val) return null
              return (
                <div
                  key={def.id}
                  className="flex items-start gap-3 bg-slate-800 rounded-xl px-4 py-3 cursor-pointer hover:bg-slate-750 transition"
                  onClick={() => navigator.clipboard.writeText(val)}>
                  <span className="text-slate-500 text-xs w-24 shrink-0 pt-0.5">{def.field_name}</span>
                  <span className="text-slate-200 text-sm">{val}</span>
                </div>
              )
            })}
          </div>
        )}

        {/* Employee-filled fields (editable) */}
        {employeeDefs.length > 0 && (
          <div className="mb-8">
            <p className="text-slate-400 text-xs mb-3">Мои данные</p>
            <form onSubmit={handleSaveMyFields} className="bg-slate-800 rounded-2xl border border-slate-700 p-4 space-y-3">
              {employeeDefs.map(def => (
                <div key={def.id}>
                  <label className="block text-xs text-slate-400 mb-1">{def.field_name}</label>
                  <input
                    type="text"
                    value={myEditValues[def.id] ?? ''}
                    onChange={e => setMyEditValues(prev => ({ ...prev, [def.id]: e.target.value }))}
                    placeholder={`Введите ${def.field_name.toLowerCase()}`}
                    className={inputCls}
                  />
                </div>
              ))}
              <button
                type="submit"
                disabled={savingFields}
                className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition disabled:opacity-50">
                {savingFields ? 'Сохранение...' : 'Сохранить'}
              </button>
            </form>
          </div>
        )}

        {/* Change password */}
        <div className="mb-8">
          <p className="text-slate-400 text-xs mb-3">Безопасность</p>
          <form onSubmit={handleChangePassword} className="bg-slate-800 rounded-2xl border border-slate-700 p-4 space-y-3">
            <p className="text-white text-sm font-medium">Сменить пароль</p>
            <p className="text-slate-500 text-xs">После смены пароля только вы будете знать его — никто из компании не сможет его увидеть.</p>
            <input type="password" placeholder="Новый пароль" value={newPassword}
              onChange={e => { setNewPassword(e.target.value); setPasswordStatus('idle') }}
              className={inputCls} />
            <input type="password" placeholder="Повторите пароль" value={confirmPassword}
              onChange={e => { setConfirmPassword(e.target.value); setPasswordStatus('idle') }}
              className={inputCls} />
            {passwordError && <p className="text-red-400 text-xs">{passwordError}</p>}
            {passwordStatus === 'ok' && <p className="text-green-400 text-xs">Пароль успешно изменён</p>}
            <button type="submit" disabled={passwordStatus === 'saving'}
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition disabled:opacity-50">
              {passwordStatus === 'saving' ? 'Сохранение...' : 'Изменить пароль'}
            </button>
          </form>
        </div>

        {/* Documents */}
        <div>
          <p className="text-slate-400 text-xs mb-3">Мои документы</p>
          {documents.length === 0 ? (
            <p className="text-slate-600 text-sm">Нет прикреплённых документов</p>
          ) : (
            <div className="space-y-2">
              {documents.map(doc => {
                const isPdf = doc.file_type === 'application/pdf'
                const isImage = doc.file_type.startsWith('image/')
                const previewUrl = isImage
                  ? `/api/preview-image?path=${encodeURIComponent(doc.storage_path)}&bucket=scans`
                  : null
                return (
                  <div key={doc.id} className="flex items-center gap-3 bg-slate-800 rounded-xl px-4 py-3 border border-slate-700">
                    <div className="w-10 h-10 rounded-lg shrink-0 overflow-hidden bg-slate-700 flex items-center justify-center">
                      {isPdf
                        ? <span className="text-xl">📄</span>
                        : previewUrl
                          ? <img src={previewUrl} alt="" className="w-full h-full object-cover" />
                          : <span className="text-slate-500 text-xs">···</span>
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm font-medium truncate">{doc.document_type}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-slate-500 text-xs">
                          {new Date(doc.created_at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                        </span>
                        {doc.expiry_date && (
                          <>
                            <span className="text-slate-700 text-xs">·</span>
                            <ExpiryBadge date={doc.expiry_date} />
                          </>
                        )}
                      </div>
                    </div>
                    <a
                      href={`/api/preview-image?path=${encodeURIComponent(doc.storage_path)}&bucket=scans`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={e => e.stopPropagation()}
                      className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-400 hover:text-white text-sm transition"
                      title="Открыть файл">
                      ↗
                    </a>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
