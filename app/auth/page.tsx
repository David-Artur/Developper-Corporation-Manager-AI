'use client'

import { useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'

type Tab = 'owner' | 'employee'

async function routeByRole(supabase: ReturnType<typeof createClient>, userId: string, router: ReturnType<typeof useRouter>) {
  const { data } = await supabase
    .from('employees')
    .select('login, password_owner_managed')
    .eq('auth_user_id', userId)
    .maybeSingle()

  if (data?.login) {
    if (data.password_owner_managed) router.push('/setup')
    else router.push('/cabinet')
  } else {
    router.push('/dashboard')
  }
}

export default function AuthPage() {
  const [tab, setTab] = useState<Tab>('owner')           // активная кнопка
  const [displayTab, setDisplayTab] = useState<Tab>('owner') // что рендерится
  const [fading, setFading] = useState(false)            // идёт fade-out

  const switchTab = useCallback((newTab: Tab) => {
    if (newTab === tab) return
    setTab(newTab)
    setFading(true)
    setTimeout(() => {
      setDisplayTab(newTab)
      setFading(false)
    }, 160)
  }, [tab])

  // Owner login
  const [ownerEmail, setOwnerEmail] = useState('')
  const [ownerPassword, setOwnerPassword] = useState('')
  const [ownerLoading, setOwnerLoading] = useState(false)
  const [ownerError, setOwnerError] = useState('')

  // Employee login
  const [empLogin, setEmpLogin] = useState('')
  const [empPassword, setEmpPassword] = useState('')
  const [empLoading, setEmpLoading] = useState(false)
  const [empError, setEmpError] = useState('')

  // Register modal
  const [showRegister, setShowRegister] = useState(false)
  const [regName, setRegName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regConfirm, setRegConfirm] = useState('')
  const [regLoading, setRegLoading] = useState(false)
  const [regError, setRegError] = useState('')
  const [regDone, setRegDone] = useState(false)

  // Forgot password modal
  const [showForgot, setShowForgot] = useState(false)
  const [forgotType, setForgotType] = useState<Tab>('owner')
  const [forgotInput, setForgotInput] = useState('')
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotDone, setForgotDone] = useState(false)
  const [forgotMasked, setForgotMasked] = useState('')
  const [forgotError, setForgotError] = useState('')

  const router = useRouter()
  const supabase = createClient()

  function openForgot(type: Tab) {
    setForgotType(type)
    setForgotInput('')
    setForgotDone(false)
    setForgotError('')
    setShowForgot(true)
  }

  function openRegister() {
    setRegName(''); setRegEmail(''); setRegPassword(''); setRegConfirm('')
    setRegError(''); setRegDone(false)
    setShowRegister(true)
  }

  async function handleOwnerLogin(e: React.FormEvent) {
    e.preventDefault()
    setOwnerLoading(true); setOwnerError('')
    const { data, error } = await supabase.auth.signInWithPassword({ email: ownerEmail, password: ownerPassword })
    if (error) setOwnerError('Неверный email или пароль')
    else await routeByRole(supabase, data.user.id, router)
    setOwnerLoading(false)
  }

  async function handleEmployeeLogin(e: React.FormEvent) {
    e.preventDefault()
    setEmpLoading(true); setEmpError('')

    const infoRes = await fetch('/api/employee-login-info', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: empLogin.trim() }),
    })
    if (!infoRes.ok) { setEmpError('Неверный логин или пароль'); setEmpLoading(false); return }
    const { email: authEmail } = await infoRes.json()

    const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail, password: empPassword })
    if (error) setEmpError('Неверный логин или пароль')
    else await routeByRole(supabase, data.user.id, router)
    setEmpLoading(false)
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setRegError('')
    if (regPassword !== regConfirm) { setRegError('Пароли не совпадают'); return }
    if (regPassword.length < 6) { setRegError('Минимум 6 символов'); return }
    setRegLoading(true)
    const { error } = await supabase.auth.signUp({
      email: regEmail, password: regPassword,
      options: { data: { full_name: regName } },
    })
    if (error) setRegError(error.message)
    else setRegDone(true)
    setRegLoading(false)
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault()
    setForgotError('')
    setForgotLoading(true)

    if (forgotType === 'owner') {
      const { error } = await supabase.auth.resetPasswordForEmail(forgotInput.trim(), {
        redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/reset-password`,
      })
      if (error) setForgotError(error.message)
      else { setForgotMasked(forgotInput.trim()); setForgotDone(true) }
    } else {
      const res = await fetch('/api/employee-forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: forgotInput.trim() }),
      })
      const json = await res.json()
      if (!res.ok) setForgotError(json.error ?? 'Ошибка')
      else { setForgotMasked(json.maskedEmail); setForgotDone(true) }
    }
    setForgotLoading(false)
  }

  const inputCls = "w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-600 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition text-sm"

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-slate-950 relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-blue-600/10 blur-[80px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-[400px] h-[200px] bg-violet-600/10 blur-[80px] rounded-full pointer-events-none" />
      <div className="w-full max-w-md relative z-10">

        {/* Logo */}
        <div className="text-center mb-8">
          <div className="relative inline-flex items-center justify-center mb-5">
            <div className="absolute w-20 h-20 rounded-full bg-blue-500/20 blur-xl" />
            <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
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
          <h1 className="text-2xl font-bold bg-gradient-to-r from-white via-slate-100 to-slate-300 bg-clip-text text-transparent tracking-tight">
            Corporation Manager
          </h1>
          <p className="text-blue-400 text-sm font-semibold tracking-widest uppercase mt-1">AI Platform</p>
        </div>

        {/* Tabs */}
        <div className="flex rounded-xl bg-slate-800 border border-slate-700 p-1 mb-4">
          <button onClick={() => switchTab('owner')}
            className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
              tab === 'owner' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}>
            Владелец бизнеса
          </button>
          <button onClick={() => switchTab('employee')}
            className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
              tab === 'employee' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}>
            Сотрудник
          </button>
        </div>

        {/* Animated form area */}
        <div className={`transition-all duration-[160ms] ease-in-out ${
          fading ? 'opacity-0 translate-y-1 blur-[1px]' : 'opacity-100 translate-y-0 blur-0'
        }`}>

          {/* Owner form */}
          {displayTab === 'owner' && (
            <div className="bg-slate-800 rounded-2xl p-6 shadow-2xl border border-slate-700">
              <form onSubmit={handleOwnerLogin} className="space-y-4">
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">Email</label>
                  <input type="email" value={ownerEmail} onChange={e => setOwnerEmail(e.target.value)}
                    placeholder="you@example.com" required className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">Пароль</label>
                  <input type="password" value={ownerPassword} onChange={e => setOwnerPassword(e.target.value)}
                    placeholder="••••••••" required minLength={6} className={inputCls} />
                </div>
                {ownerError && (
                  <div className="bg-red-900/40 border border-red-700 text-red-300 text-sm px-4 py-3 rounded-xl">{ownerError}</div>
                )}
                <button type="submit" disabled={ownerLoading}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold transition disabled:opacity-50">
                  {ownerLoading ? 'Загрузка...' : 'Войти'}
                </button>
              </form>
              <button onClick={() => openForgot('owner')}
                className="w-full mt-3 text-center text-slate-500 hover:text-slate-300 text-xs transition">
                Забыли пароль?
              </button>
            </div>
          )}

          {/* Employee form */}
          {displayTab === 'employee' && (
            <div className="bg-slate-800 rounded-2xl p-6 shadow-2xl border border-slate-700">
              <form onSubmit={handleEmployeeLogin} className="space-y-4">
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">Логин</label>
                  <input type="text" value={empLogin} onChange={e => setEmpLogin(e.target.value)}
                    placeholder="a348291" required className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">Пароль</label>
                  <input type="password" value={empPassword} onChange={e => setEmpPassword(e.target.value)}
                    placeholder="••••••••" required className={inputCls} />
                </div>
                {empError && (
                  <div className="bg-red-900/40 border border-red-700 text-red-300 text-sm px-4 py-3 rounded-xl">{empError}</div>
                )}
                <button type="submit" disabled={empLoading}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold transition disabled:opacity-50">
                  {empLoading ? 'Загрузка...' : 'Войти как сотрудник'}
                </button>
              </form>
              <button onClick={() => openForgot('employee')}
                className="w-full mt-3 text-center text-slate-500 hover:text-slate-300 text-xs transition">
                Забыли пароль?
              </button>
            </div>
          )}

          {/* Register button — плавно появляется/исчезает */}
          <div className={`transition-all duration-200 ease-in-out overflow-hidden ${
            displayTab === 'owner' ? 'max-h-28 opacity-100 mt-4' : 'max-h-0 opacity-0 mt-0'
          }`}>
            <div className="text-center">
              <p className="text-slate-500 text-xs mb-3">Ещё нет аккаунта владельца?</p>
              <button onClick={openRegister}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition shadow-lg shadow-emerald-900/40">
                Зарегистрироваться
              </button>
            </div>
          </div>

        </div>{/* end animated area */}

        <p className="text-center text-slate-600 text-xs mt-6">Corporation Manager AI © 2026</p>
      </div>

      {/* Register modal */}
      {showRegister && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-white font-bold text-lg">Регистрация владельца</h2>
              <button onClick={() => setShowRegister(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-slate-700 transition text-lg">
                ×
              </button>
            </div>

            {regDone ? (
              <div className="text-center py-4">
                <div className="text-3xl mb-3">✉️</div>
                <p className="text-white font-medium mb-1">Проверьте почту</p>
                <p className="text-slate-400 text-sm">Письмо с подтверждением отправлено на <span className="text-white">{regEmail}</span></p>
                <button onClick={() => setShowRegister(false)}
                  className="mt-5 px-6 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm transition">
                  Закрыть
                </button>
              </div>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">Имя</label>
                  <input type="text" value={regName} onChange={e => setRegName(e.target.value)}
                    placeholder="Иван Иванов" required className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">Email</label>
                  <input type="email" value={regEmail} onChange={e => setRegEmail(e.target.value)}
                    placeholder="you@example.com" required className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">Пароль</label>
                  <input type="password" value={regPassword} onChange={e => setRegPassword(e.target.value)}
                    placeholder="Минимум 6 символов" required minLength={6} className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">Повторите пароль</label>
                  <input type="password" value={regConfirm} onChange={e => setRegConfirm(e.target.value)}
                    placeholder="Повторите пароль" required className={inputCls} />
                </div>
                {regError && (
                  <div className="bg-red-900/40 border border-red-700 text-red-300 text-sm px-4 py-3 rounded-xl">{regError}</div>
                )}
                <button type="submit" disabled={regLoading}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition disabled:opacity-50">
                  {regLoading ? 'Создание аккаунта...' : 'Создать аккаунт'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Forgot password modal */}
      {showForgot && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-sm p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-white font-bold">Восстановление пароля</h2>
              <button onClick={() => setShowForgot(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-slate-700 transition text-lg">
                ×
              </button>
            </div>

            {forgotDone ? (
              <div className="text-center py-2">
                <div className="text-3xl mb-3">✉️</div>
                <p className="text-white font-medium mb-2">Письмо отправлено</p>
                <p className="text-slate-400 text-sm">
                  Инструкции по сбросу пароля отправлены на{' '}
                  <span className="text-white font-mono">{forgotMasked}</span>
                </p>
                <button onClick={() => setShowForgot(false)}
                  className="mt-5 w-full py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm transition">
                  Закрыть
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <p className="text-slate-400 text-sm">
                  {forgotType === 'owner'
                    ? 'Введите email вашего аккаунта — мы отправим ссылку для сброса пароля.'
                    : 'Введите ваш логин сотрудника — инструкции будут отправлены на привязанный email.'}
                </p>
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">
                    {forgotType === 'owner' ? 'Email' : 'Логин сотрудника'}
                  </label>
                  <input
                    type={forgotType === 'owner' ? 'email' : 'text'}
                    value={forgotInput}
                    onChange={e => setForgotInput(e.target.value)}
                    placeholder={forgotType === 'owner' ? 'you@example.com' : 'a348291'}
                    required
                    className={inputCls}
                  />
                </div>
                {forgotError && <p className="text-red-400 text-xs">{forgotError}</p>}
                <button type="submit" disabled={forgotLoading}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition disabled:opacity-50">
                  {forgotLoading ? 'Отправка...' : 'Отправить инструкции'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
