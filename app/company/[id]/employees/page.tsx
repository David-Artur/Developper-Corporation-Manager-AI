'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useParams } from 'next/navigation'
import EmployeeCard, { Employee, FieldDefinition, FieldValue } from '@/components/EmployeeCard'
import EmployeeModal, { EmployeeFormData } from '@/components/EmployeeModal'
import ProfileModal from '@/components/ProfileModal'
import CardEditor from '@/components/CardEditor'
import { getWidget } from '@/lib/widgets'

const EMPLOYEES_WIDGET = getWidget('employees')!

function genLogin() {
  const letter = String.fromCharCode(97 + Math.floor(Math.random() * 26))
  const digits = String(Math.floor(100000 + Math.random() * 900000))
  return letter + digits
}

function genPassword() {
  const abc = 'abcdefghijklmnopqrstuvwxyz'
  let word = ''
  for (let i = 0; i < 6; i++) word += abc[Math.floor(Math.random() * 26)]
  return word + String(Math.floor(1000 + Math.random() * 9000))
}

async function saveEncryptedPassword(employeeId: string, password: string) {
  await fetch('/api/employee-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ employee_id: employeeId, password }),
  })
}

async function fetchDecryptedPassword(employeeId: string): Promise<string | null> {
  const res = await fetch(`/api/employee-password?employee_id=${employeeId}`)
  if (!res.ok) return null
  const { password } = await res.json()
  return password
}

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [templateDefs, setTemplateDefs] = useState<FieldDefinition[]>([])
  const [allFieldValues, setAllFieldValues] = useState<FieldValue[]>([])
  const [loading, setLoading] = useState(true)
  const [companyName, setCompanyName] = useState('')

  const [showCreate, setShowCreate] = useState(false)
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null)
  const [profileEmployee, setProfileEmployee] = useState<Employee | null>(null)
  const [showCardEditor, setShowCardEditor] = useState(false)
  const [showInstructions, setShowInstructions] = useState(false)

  const [showInvite, setShowInvite] = useState(false)
  const [inviteValue, setInviteValue] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [inviteSuccess, setInviteSuccess] = useState('')

  const router = useRouter()
  const { id: companyId } = useParams()
  const supabase = createClient()

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth'); return }

      const { data: company } = await supabase
        .from('companies').select('name').eq('id', companyId).single()
      setCompanyName(company?.name ?? '')

      await loadAll()
    }
    init()
  }, [companyId])

  async function loadAll() {
    await Promise.all([loadEmployees(), loadTemplateDefs()])
    setLoading(false)
  }

  async function loadEmployees() {
    const { data } = await supabase
      .from('employees')
      .select('id, auth_user_id, login, password_owner_managed, name, photo_url')
      .eq('company_id', companyId)
      .order('created_at', { ascending: true })
    const emps = data ?? []
    setEmployees(emps)

    if (emps.length > 0) {
      const ids = emps.map((e: Employee) => e.id)
      const { data: vals } = await supabase
        .from('employee_field_values')
        .select('*')
        .in('employee_id', ids)
      setAllFieldValues(vals ?? [])
    } else {
      setAllFieldValues([])
    }
  }

  async function loadTemplateDefs() {
    const { data } = await supabase
      .from('employee_field_definitions')
      .select('*')
      .eq('company_id', companyId)
      .is('employee_id', null)
      .order('sort_order', { ascending: true })
    setTemplateDefs(data ?? [])
  }

  async function handleCreate(form: EmployeeFormData) {
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('employees').insert({
      company_id: companyId,
      owner_id: user!.id,
      name: form.name,
      photo_url: form.photo_url || null,
      password_owner_managed: false,
    })
    if (error) throw new Error(error.message)
    await loadEmployees()
  }

  async function handleEdit(form: EmployeeFormData) {
    if (!editEmployee) return
    const { error } = await supabase
      .from('employees')
      .update({ name: form.name, photo_url: form.photo_url || null })
      .eq('id', editEmployee.id)
    if (error) throw new Error(error.message)
    await loadEmployees()
  }

  async function handleDelete(emp: Employee) {
    if (emp.auth_user_id) {
      await fetch('/api/delete-employee-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auth_user_id: emp.auth_user_id }),
      })
    }
    await supabase.from('employees').delete().eq('id', emp.id)
    await loadEmployees()
  }

  async function handleCreateAccess(emp: Employee) {
    const login = genLogin()
    const password = genPassword()
    const email = `${login}@stroy.local`

    const res = await fetch('/api/create-employee-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const json = await res.json()
    if (!res.ok) return

    await supabase.from('employees').update({
      auth_user_id: json.user_id,
      login,
      password_owner_managed: true,
    }).eq('id', emp.id)

    await saveEncryptedPassword(emp.id, password)
    await loadEmployees()
  }

  async function handleSaveFieldValues(employeeId: string, values: FieldValue[]) {
    const existing = values.filter(v => v.id)
    const fresh = values.filter(v => !v.id && v.value)

    if (existing.length > 0) {
      for (const v of existing) {
        await supabase.from('employee_field_values')
          .update({ value: v.value, updated_at: new Date().toISOString() })
          .eq('id', v.id!)
      }
    }
    if (fresh.length > 0) {
      await supabase.from('employee_field_values').insert(
        fresh.map(v => ({
          field_definition_id: v.field_definition_id,
          employee_id: employeeId,
          value: v.value,
        }))
      )
    }

    // Reload field values
    const ids = employees.map(e => e.id)
    const { data: vals } = await supabase
      .from('employee_field_values')
      .select('*')
      .in('employee_id', ids)
    setAllFieldValues(vals ?? [])
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    setInviteError('')
    setInviteSuccess('')
    setInviteLoading(true)
    const res = await fetch('/api/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company_id: companyId,
        invite_type: 'user_code',
        value: inviteValue.trim(),
      }),
    })
    const json = await res.json()
    if (!res.ok) {
      setInviteError(json.error ?? 'Ошибка отправки')
    } else {
      setInviteSuccess('Приглашение отправлено!')
      setInviteValue('')
    }
    setInviteLoading(false)
  }

  async function handleSaveTemplate(newDefs: FieldDefinition[]) {
    const oldIds = templateDefs.map(d => d.id)
    const newIds = newDefs.map(d => d.id)

    // Delete removed
    const toDelete = oldIds.filter(id => !newIds.includes(id))
    if (toDelete.length > 0) {
      await supabase.from('employee_field_definitions').delete().in('id', toDelete)
    }

    // Upsert remaining + new
    if (newDefs.length > 0) {
      await supabase.from('employee_field_definitions').upsert(newDefs)
    }

    await loadTemplateDefs()
  }

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push(`/company/${companyId}`)}
              className="text-slate-400 hover:text-white transition text-sm">
              ← {companyName}
            </button>
            <span className="text-slate-700">|</span>
            <span className="text-white font-semibold">Сотрудники</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowInstructions(true)}
              className="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition">
              Инструкция
            </button>
            <button
              onClick={() => setShowCardEditor(true)}
              className="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm transition">
              Шаблон
            </button>
            <button
              onClick={() => { setShowInvite(true); setInviteError(''); setInviteSuccess('');  setInviteValue('') }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition">
              Пригласить
            </button>
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition">
              + Добавить
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-5xl mx-auto px-6 py-8">
        {loading ? (
          <p className="text-slate-500 text-sm">Загрузка...</p>
        ) : employees.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mb-4">
              <span className="text-3xl">👷</span>
            </div>
            <p className="text-slate-300 font-medium">Нет сотрудников</p>
            <p className="text-slate-500 text-sm mt-1">Нажмите «Добавить» чтобы создать первого сотрудника</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {employees.map(emp => (
              <EmployeeCard
                key={emp.id}
                employee={emp}
                templateDefs={templateDefs}
                fieldValues={allFieldValues.filter(v => v.employee_id === emp.id)}
                onEdit={() => setEditEmployee(emp)}
                onDelete={() => handleDelete(emp)}
                onCreateAccess={() => handleCreateAccess(emp)}
                onGetPassword={() => fetchDecryptedPassword(emp.id)}
                onViewProfile={() => setProfileEmployee(emp)}
              />
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <EmployeeModal onSave={handleCreate} onClose={() => setShowCreate(false)} />
      )}

      {editEmployee && (
        <EmployeeModal
          initial={{ name: editEmployee.name, photo_url: editEmployee.photo_url ?? '' }}
          onSave={handleEdit}
          onClose={() => setEditEmployee(null)}
        />
      )}

      {profileEmployee && (
        <ProfileModal
          employee={profileEmployee}
          templateDefs={templateDefs}
          fieldValues={allFieldValues.filter(v => v.employee_id === profileEmployee.id)}
          onSave={values => handleSaveFieldValues(profileEmployee.id, values)}
          onClose={() => setProfileEmployee(null)}
        />
      )}

      {showCardEditor && (
        <CardEditor
          companyId={companyId as string}
          defs={templateDefs}
          onSave={handleSaveTemplate}
          onClose={() => setShowCardEditor(false)}
        />
      )}

      {showInvite && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-white font-bold text-lg">Пригласить сотрудника</h2>
              <button
                onClick={() => setShowInvite(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-slate-700 transition text-lg"
              >
                ×
              </button>
            </div>

            <p className="text-slate-400 text-sm mb-4">
              Приглашение можно отправить только по ID. Если у человека нет аккаунта — поделись с ним реферальной ссылкой через кнопку «Пригласить» наверху страницы.
            </p>

            <form onSubmit={handleInvite} className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1.5">
                  ID пользователя (например #A3BF9K2M)
                </label>
                <input
                  type="text"
                  value={inviteValue}
                  onChange={e => setInviteValue(e.target.value)}
                  placeholder="#A3BF9K2M"
                  required
                  className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-600 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition text-sm"
                />
              </div>
              {inviteError && (
                <div className="bg-red-900/40 border border-red-700 text-red-300 text-sm px-4 py-3 rounded-xl">{inviteError}</div>
              )}
              {inviteSuccess && (
                <div className="bg-emerald-900/40 border border-emerald-700 text-emerald-300 text-sm px-4 py-3 rounded-xl">
                  {inviteSuccess}
                </div>
              )}
              <button
                type="submit"
                disabled={inviteLoading}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition disabled:opacity-50"
              >
                {inviteLoading ? 'Отправка...' : 'Отправить приглашение'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Instructions modal */}
      {showInstructions && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowInstructions(false)}>
          <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-lg shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{EMPLOYEES_WIDGET.icon}</span>
                <h2 className="text-white font-semibold">{EMPLOYEES_WIDGET.instructions.title}</h2>
              </div>
              <button onClick={() => setShowInstructions(false)} className="text-slate-400 hover:text-white">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <p className="text-slate-300 text-sm leading-relaxed">{EMPLOYEES_WIDGET.instructions.intro}</p>
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wide mb-2">Возможности</p>
                <ul className="space-y-1.5">
                  {EMPLOYEES_WIDGET.instructions.features.map((f, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-300"><span className="text-blue-400">•</span>{f}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-slate-400 text-xs font-semibold uppercase tracking-wide mb-2">Как начать</p>
                <ol className="space-y-1.5">
                  {EMPLOYEES_WIDGET.instructions.steps.map((s, i) => (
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
