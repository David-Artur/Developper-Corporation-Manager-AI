'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useParams } from 'next/navigation'
import { getWidget } from '@/lib/widgets'

interface Task {
  id: string
  title: string
  description: string | null
  status: 'todo' | 'in_progress' | 'done'
  priority: 'low' | 'medium' | 'high'
  assignee_id: string | null
  due_date: string | null
  created_at: string
}

interface Employee { id: string; name: string }

const STATUS_LABELS = { todo: 'Новая', in_progress: 'В работе', done: 'Выполнена' }
const STATUS_COLORS = {
  todo:        'bg-slate-700 text-slate-300',
  in_progress: 'bg-blue-900/60 text-blue-300',
  done:        'bg-green-900/60 text-green-300',
}
const PRIORITY_COLORS = {
  low:    'bg-slate-700 text-slate-400',
  medium: 'bg-yellow-900/60 text-yellow-300',
  high:   'bg-red-900/60 text-red-300',
}
const PRIORITY_LABELS = { low: 'Низкий', medium: 'Средний', high: 'Высокий' }
const STATUS_CYCLE: Record<Task['status'], Task['status']> = {
  todo: 'in_progress', in_progress: 'done', done: 'todo'
}

const WIDGET = getWidget('tasks')!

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
              <li key={i} className="flex gap-2 text-sm text-slate-300">
                <span className="text-blue-400">•</span>{f}
              </li>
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

function TaskModal({
  task, employees, onSave, onClose,
}: {
  task: Partial<Task> | null
  employees: Employee[]
  onSave: (data: Omit<Task, 'id' | 'created_at'>) => Promise<void>
  onClose: () => void
}) {
  const [title, setTitle]       = useState(task?.title ?? '')
  const [desc, setDesc]         = useState(task?.description ?? '')
  const [status, setStatus]     = useState<Task['status']>(task?.status ?? 'todo')
  const [priority, setPriority] = useState<Task['priority']>(task?.priority ?? 'medium')
  const [assignee, setAssignee] = useState(task?.assignee_id ?? '')
  const [dueDate, setDueDate]   = useState(task?.due_date ?? '')
  const [saving, setSaving]     = useState(false)

  async function handleSave() {
    if (!title.trim()) return
    setSaving(true)
    await onSave({ title: title.trim(), description: desc || null, status, priority,
      assignee_id: assignee || null, due_date: dueDate || null })
    setSaving(false)
  }

  const inp = 'w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-600 text-white text-sm focus:outline-none focus:border-blue-500 transition'
  const sel = inp + ' cursor-pointer'

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-white font-semibold">{task?.id ? 'Редактировать задачу' : 'Новая задача'}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Название *</label>
            <input value={title} onChange={e => setTitle(e.target.value)} className={inp} placeholder="Название задачи"/>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Описание</label>
            <textarea value={desc} onChange={e => setDesc(e.target.value)} className={inp + ' resize-none'} rows={2} placeholder="Подробнее..."/>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Статус</label>
              <select value={status} onChange={e => setStatus(e.target.value as Task['status'])} className={sel}>
                <option value="todo">Новая</option>
                <option value="in_progress">В работе</option>
                <option value="done">Выполнена</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Приоритет</label>
              <select value={priority} onChange={e => setPriority(e.target.value as Task['priority'])} className={sel}>
                <option value="low">Низкий</option>
                <option value="medium">Средний</option>
                <option value="high">Высокий</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Ответственный</label>
              <select value={assignee} onChange={e => setAssignee(e.target.value)} className={sel}>
                <option value="">— не назначен —</option>
                {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Срок</label>
              <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} className={inp}/>
            </div>
          </div>
        </div>
        <div className="flex gap-2 px-6 pb-5 justify-end">
          <button onClick={onClose} className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-sm text-slate-300 transition">Отмена</button>
          <button onClick={handleSave} disabled={saving || !title.trim()}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm text-white font-medium transition disabled:opacity-50">
            {saving ? 'Сохранение…' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function TasksPage() {
  const [tasks, setTasks]         = useState<Task[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [companyName, setCompanyName] = useState('')
  const [loading, setLoading]     = useState(true)
  const [filter, setFilter]       = useState<'all' | Task['status']>('all')
  const [modal, setModal]         = useState<Partial<Task> | null | false>(false)
  const [showInstructions, setShowInstructions] = useState(false)

  const router = useRouter()
  const { id: companyId } = useParams()
  const supabase = createClient()

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth'); return }

      const [{ data: co }, { data: ts }, { data: em }] = await Promise.all([
        supabase.from('companies').select('name').eq('id', companyId).single(),
        supabase.from('tasks').select('*').eq('company_id', companyId).order('created_at', { ascending: false }),
        supabase.from('employees').select('id, name').eq('company_id', companyId).order('name'),
      ])
      setCompanyName(co?.name ?? '')
      setTasks(ts ?? [])
      setEmployees(em ?? [])
      setLoading(false)
    }
    load()
  }, [companyId])

  async function handleSave(data: Omit<Task, 'id' | 'created_at'>) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    if ((modal as Task)?.id) {
      await supabase.from('tasks').update(data).eq('id', (modal as Task).id)
      setTasks(prev => prev.map(t => t.id === (modal as Task).id ? { ...t, ...data } : t))
    } else {
      const { data: inserted } = await supabase.from('tasks')
        .insert({ ...data, company_id: companyId, owner_id: user.id })
        .select().single()
      if (inserted) setTasks(prev => [inserted, ...prev])
    }
    setModal(false)
  }

  async function handleDelete(taskId: string) {
    await supabase.from('tasks').delete().eq('id', taskId)
    setTasks(prev => prev.filter(t => t.id !== taskId))
    setModal(false)
  }

  async function cycleStatus(task: Task) {
    const next = STATUS_CYCLE[task.status]
    await supabase.from('tasks').update({ status: next }).eq('id', task.id)
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: next } : t))
  }

  const empMap = Object.fromEntries(employees.map(e => [e.id, e.name]))
  const visible = filter === 'all' ? tasks : tasks.filter(t => t.status === filter)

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
          <span className="text-white font-semibold">Задачи</span>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setShowInstructions(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs transition">
              Инструкция
            </button>
            <button onClick={() => setModal({})}
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition">
              + Задача
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-6">
        {/* Filters */}
        <div className="flex gap-2 mb-5 flex-wrap">
          {(['all', 'todo', 'in_progress', 'done'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-sm transition ${
                filter === f ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}>
              {f === 'all' ? `Все (${tasks.length})` : `${STATUS_LABELS[f]} (${tasks.filter(t => t.status === f).length})`}
            </button>
          ))}
        </div>

        {/* Task list */}
        {visible.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <div className="text-4xl mb-3">✅</div>
            <p>{filter === 'all' ? 'Нет задач. Создайте первую!' : 'Нет задач с таким статусом'}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {visible.map(task => (
              <div key={task.id}
                className="bg-slate-800 border border-slate-700 rounded-xl p-4 flex items-start gap-4 hover:border-slate-600 transition group">
                {/* Status toggle */}
                <button onClick={() => cycleStatus(task)} title="Сменить статус"
                  className={`shrink-0 mt-0.5 px-2 py-1 rounded-lg text-xs font-medium ${STATUS_COLORS[task.status]} hover:opacity-80 transition`}>
                  {STATUS_LABELS[task.status]}
                </button>

                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setModal(task)}>
                  <p className={`font-medium text-sm ${task.status === 'done' ? 'line-through text-slate-500' : 'text-white'}`}>
                    {task.title}
                  </p>
                  {task.description && (
                    <p className="text-slate-500 text-xs mt-0.5 truncate">{task.description}</p>
                  )}
                  <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                    <span className={`px-1.5 py-0.5 rounded text-xs ${PRIORITY_COLORS[task.priority]}`}>
                      {PRIORITY_LABELS[task.priority]}
                    </span>
                    {task.assignee_id && empMap[task.assignee_id] && (
                      <span className="text-slate-500 text-xs">👤 {empMap[task.assignee_id]}</span>
                    )}
                    {task.due_date && (
                      <span className="text-slate-500 text-xs">
                        📅 {new Date(task.due_date).toLocaleDateString('ru-RU')}
                      </span>
                    )}
                  </div>
                </div>

                <button onClick={() => handleDelete(task.id)}
                  className="shrink-0 text-slate-600 hover:text-red-400 transition opacity-0 group-hover:opacity-100 p-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {modal !== false && (
        <TaskModal task={modal} employees={employees} onSave={handleSave} onClose={() => setModal(false)}/>
      )}
      {showInstructions && <InstructionsModal onClose={() => setShowInstructions(false)}/>}
    </div>
  )
}
