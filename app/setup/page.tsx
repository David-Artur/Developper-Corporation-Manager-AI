'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'

type Step = 'form' | 'success'

export default function SetupPage() {
  const [empLogin, setEmpLogin] = useState('')
  const [loading, setLoading] = useState(true)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const [step, setStep] = useState<Step>('form')
  const [donePassword, setDonePassword] = useState('')
  const [doneEmail, setDoneEmail] = useState('')
  const [showDonePassword, setShowDonePassword] = useState(false)

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth'); return }

      const { data } = await supabase
        .from('employees')
        .select('login, password_owner_managed')
        .eq('auth_user_id', user.id)
        .maybeSingle()

      if (!data?.login) { router.push('/dashboard'); return }
      if (!data.password_owner_managed) { router.push('/cabinet'); return }

      setEmpLogin(data.login)
      setLoading(false)
    }
    load()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (password.length < 6) { setError('Минимум 6 символов'); return }
    if (password !== confirm) { setError('Пароли не совпадают'); return }

    setSaving(true)
    const res = await fetch('/api/set-my-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, email }),
    })

    if (res.ok) {
      setDonePassword(password)
      setDoneEmail(email)
      setStep('success')
    } else {
      const json = await res.json()
      setError(json.error ?? 'Ошибка')
    }
    setSaving(false)
  }

  const inputCls = "w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition text-sm"

  if (loading) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center">
      <p className="text-slate-500 text-sm">Загрузка...</p>
    </div>
  )

  if (step === 'success') return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-green-600/20 border border-green-600/40 mb-4">
            <span className="text-2xl">✓</span>
          </div>
          <h1 className="text-xl font-bold text-white">Аккаунт настроен</h1>
          <p className="text-slate-400 text-sm mt-1">Сохраните данные для входа</p>
        </div>

        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6 space-y-3 mb-6">
          <div className="flex items-center gap-3">
            <span className="text-slate-500 text-xs w-16 shrink-0">Логин</span>
            <span className="font-mono text-sm text-slate-200 bg-slate-900 px-3 py-1.5 rounded-lg flex-1">{empLogin}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-slate-500 text-xs w-16 shrink-0">Email</span>
            <span className="text-sm text-slate-200 bg-slate-900 px-3 py-1.5 rounded-lg flex-1 break-all">{doneEmail}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-slate-500 text-xs w-16 shrink-0">Пароль</span>
            <span className="font-mono text-sm text-slate-200 bg-slate-900 px-3 py-1.5 rounded-lg flex-1">
              {showDonePassword ? donePassword : '••••••••••'}
            </span>
            <button onClick={() => setShowDonePassword(v => !v)}
              className="text-slate-500 hover:text-white text-sm transition shrink-0">
              {showDonePassword ? '🙈' : '👁️'}
            </button>
          </div>
        </div>

        <button
          onClick={() => router.push('/cabinet')}
          className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition">
          Перейти в профиль
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="relative inline-flex items-center justify-center mb-1">
            <div className="absolute w-16 h-16 rounded-full bg-blue-500/20 blur-xl" />
            <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <svg width="24" height="24" viewBox="0 0 28 28" fill="none">
                <path d="M14 3L25 8.5V19.5L14 25L3 19.5V8.5L14 3Z" stroke="white" strokeWidth="1.5" fill="none"/>
                <circle cx="14" cy="14" r="3" fill="white"/>
                <line x1="14" y1="3" x2="14" y2="11" stroke="white" strokeWidth="1.2"/>
                <line x1="14" y1="17" x2="14" y2="25" stroke="white" strokeWidth="1.2"/>
                <line x1="3" y1="8.5" x2="11" y2="12.5" stroke="white" strokeWidth="1.2"/>
                <line x1="17" y1="15.5" x2="25" y2="19.5" stroke="white" strokeWidth="1.2"/>
                <line x1="25" y1="8.5" x2="17" y2="12.5" stroke="white" strokeWidth="1.2"/>
                <line x1="11" y1="15.5" x2="3" y2="19.5" stroke="white" strokeWidth="1.2"/>
              </svg>
            </div>
          </div>
          <h1 className="text-xl font-bold text-white mt-3">Настройка аккаунта</h1>
          <p className="text-slate-400 text-sm mt-1">Установите личный пароль и укажите email для восстановления доступа</p>
        </div>

        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6 mb-4">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-700">
            <span className="text-slate-500 text-xs">Ваш логин</span>
            <span className="font-mono text-sm text-blue-300 bg-slate-900 px-3 py-1 rounded-lg">{empLogin}</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Email <span className="text-red-400">*</span></label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="your@email.com"
                required
                className={inputCls}
              />
              <p className="text-slate-600 text-xs mt-1">Только для восстановления пароля — не используется для входа</p>
            </div>

            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Новый пароль <span className="text-red-400">*</span></label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Минимум 6 символов"
                  required
                  minLength={6}
                  className={inputCls + ' pr-10'}
                />
                <button type="button" onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition text-sm">
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Подтвердите пароль <span className="text-red-400">*</span></label>
              <input
                type="password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="Повторите пароль"
                required
                className={inputCls}
              />
            </div>

            {error && (
              <div className="bg-red-900/40 border border-red-700/60 text-red-300 text-sm px-4 py-3 rounded-xl">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition disabled:opacity-50">
              {saving ? 'Сохранение...' : 'Сохранить и продолжить'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
