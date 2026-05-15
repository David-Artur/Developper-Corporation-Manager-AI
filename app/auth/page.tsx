'use client'

import { useState, useEffect, Suspense } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useSearchParams } from 'next/navigation'

const inputCls = "w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-600 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition text-sm"

function Logo() {
  return (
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
  )
}

function AuthContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()

  const inviteToken = searchParams.get('invite')
  const emailParam = searchParams.get('email')
  const refCode = searchParams.get('ref')

  // Login state
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [loginError, setLoginError] = useState('')
  // Unconfirmed email gate
  const [unconfirmedEmail, setUnconfirmedEmail] = useState('')
  const [resendLoading, setResendLoading] = useState(false)
  const [resendDone, setResendDone] = useState(false)

  // Register state
  const [showRegister, setShowRegister] = useState(false)
  const [regName, setRegName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regConfirm, setRegConfirm] = useState('')
  const [regLoading, setRegLoading] = useState(false)
  const [regError, setRegError] = useState('')
  const [regDone, setRegDone] = useState(false)

  // Invite state
  const [inviteCompany, setInviteCompany] = useState('')
  const [inviteEmailLocked, setInviteEmailLocked] = useState('')

  // Forgot password state
  const [showForgot, setShowForgot] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotDone, setForgotDone] = useState(false)
  const [forgotError, setForgotError] = useState('')

  // If ?email=... param — pre-fill register form (came from invite email)
  useEffect(() => {
    if (!emailParam || inviteToken) return
    setRegEmail(emailParam)
    setRegName('')
    setRegPassword('')
    setRegConfirm('')
    setRegError('')
    setRegDone(false)
    setShowRegister(true)
  }, [emailParam, inviteToken])

  // If ?ref=... param — open register form (referral link) and save for later
  useEffect(() => {
    if (!refCode || inviteToken || emailParam) return
    try { localStorage.setItem('pending_ref', refCode) } catch {}
    setShowRegister(true)
  }, [refCode, inviteToken, emailParam])

  // If invite token in URL — check if already logged in, then either auto-accept or open register form
  useEffect(() => {
    if (!inviteToken) return

    async function handleInviteToken() {
      // Сначала проверяем: может пользователь уже залогинен (Supabase invite link)
      const { data: { user: currentUser } } = await supabase.auth.getUser()
      if (currentUser) {
        // Уже залогинен — автоматически принимаем приглашение и идём на дашборд
        await fetch('/api/invitation-respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: inviteToken, action: 'accept' }),
        })
        router.push('/dashboard')
        return
      }

      // Не залогинен — загружаем данные приглашения и открываем форму регистрации
      const r = await fetch(`/api/invite-info?token=${inviteToken}`)
      if (!r.ok) return
      const data: { email: string; company_name: string } = await r.json()
      setInviteCompany(data.company_name)
      setInviteEmailLocked(data.email)
      setRegEmail(data.email)
      setRegName('')
      setRegPassword('')
      setRegConfirm('')
      setRegError('')
      setRegDone(false)
      setShowRegister(true)
    }

    handleInviteToken()
  }, [inviteToken])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoginLoading(true)
    setLoginError('')
    setUnconfirmedEmail('')
    setResendDone(false)
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setLoginError('Неверный email или пароль')
      setLoginLoading(false)
      return
    }

    // Email не подтверждён — не пропускаем дальше
    if (!data.user?.email_confirmed_at) {
      setUnconfirmedEmail(data.user?.email ?? email)
      await supabase.auth.signOut()
      setLoginLoading(false)
      return
    }

    // Email подтверждён — связываем приглашения и идём на дашборд
    try {
      const r = await fetch('/api/link-invitations', { method: 'POST' })
      const { linked } = await r.json() as { linked: number }
      router.push(linked > 0 ? '/dashboard?tab=work' : '/dashboard')
    } catch {
      router.push('/dashboard')
    }
    setLoginLoading(false)
  }

  async function handleResendConfirmation() {
    if (!unconfirmedEmail) return
    setResendLoading(true)
    setResendDone(false)
    try {
      await supabase.auth.resend({ type: 'signup', email: unconfirmedEmail })
      setResendDone(true)
    } catch {
      // Игнорируем — Supabase лимитирует resend
      setResendDone(true)
    }
    setResendLoading(false)
  }

  function openRegister() {
    setRegName(''); setRegEmail(''); setRegPassword(''); setRegConfirm('')
    setRegError(''); setRegDone(false)
    setInviteEmailLocked('')
    setShowRegister(true)
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setRegError('')
    if (regPassword !== regConfirm) { setRegError('Пароли не совпадают'); return }
    if (regPassword.length < 6) { setRegError('Минимум 6 символов'); return }
    setRegLoading(true)

    const { data: signUpData, error } = await supabase.auth.signUp({
      email: regEmail,
      password: regPassword,
      options: { data: { full_name: regName } },
    })

    if (error) {
      setRegError(error.message)
      setRegLoading(false)
      return
    }

    // Если email auto-confirmed (Supabase config) — пробуем зайти и связать приглашения
    if (signUpData.user?.email_confirmed_at) {
      await supabase.auth.signInWithPassword({ email: regEmail, password: regPassword })

      // Сохраняем реферера, если регистрация по реферальной ссылке
      if (refCode) {
        try {
          await fetch('/api/save-referrer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ref_code: refCode }),
          })
        } catch {
          // не критично
        }
      }

      if (inviteToken) {
        try {
          await fetch('/api/invitation-respond', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: inviteToken, action: 'accept' }),
          })
        } catch {
          // Не критично — пользователь увидит приглашение в «Моя работа»
        }
      }

      try {
        const r = await fetch('/api/link-invitations', { method: 'POST' })
        const { linked } = await r.json() as { linked: number }
        router.push(linked > 0 || inviteToken ? '/dashboard?tab=work' : '/dashboard')
      } catch {
        router.push('/dashboard')
      }
      return
    }

    // Email требует подтверждения — показываем "проверьте почту"
    setRegDone(true)
    setRegLoading(false)
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault()
    setForgotError('')
    setForgotLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/reset-password`,
    })
    if (error) setForgotError(error.message)
    else setForgotDone(true)
    setForgotLoading(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-slate-950 relative overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-blue-600/10 blur-[80px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-[400px] h-[200px] bg-violet-600/10 blur-[80px] rounded-full pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        <Logo />

        {/* Unconfirmed email gate */}
        {unconfirmedEmail && (
          <div className="mb-4 bg-amber-900/40 border border-amber-700 rounded-2xl p-5">
            <div className="flex items-start gap-3 mb-3">
              <span className="text-2xl leading-none">✉️</span>
              <div>
                <p className="text-amber-200 font-semibold text-sm mb-1">Подтвердите email</p>
                <p className="text-amber-300/80 text-xs leading-relaxed">
                  На <span className="text-white font-medium">{unconfirmedEmail}</span> отправлено письмо с подтверждением. Перейдите по ссылке в письме чтобы активировать аккаунт.
                </p>
              </div>
            </div>
            {resendDone ? (
              <p className="text-emerald-400 text-xs">Письмо отправлено повторно</p>
            ) : (
              <button
                onClick={handleResendConfirmation}
                disabled={resendLoading}
                className="w-full py-2 rounded-lg bg-amber-700/40 hover:bg-amber-700/60 border border-amber-600/40 text-amber-200 text-xs font-medium transition disabled:opacity-50"
              >
                {resendLoading ? 'Отправка...' : 'Отправить повторно'}
              </button>
            )}
          </div>
        )}

        {/* Login form */}
        <div className="bg-slate-800 rounded-2xl p-6 shadow-2xl border border-slate-700">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Email</label>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com" required className={inputCls}
              />
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Пароль</label>
              <input
                type="password" value={password} onChange={e => setPassword(e.target.value)}
                placeholder="••••••••" required minLength={6} className={inputCls}
              />
            </div>
            {loginError && (
              <div className="bg-red-900/40 border border-red-700 text-red-300 text-sm px-4 py-3 rounded-xl">{loginError}</div>
            )}
            <button
              type="submit" disabled={loginLoading}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold transition disabled:opacity-50"
            >
              {loginLoading ? 'Загрузка...' : 'Войти'}
            </button>
          </form>
          <button
            onClick={() => setShowForgot(true)}
            className="w-full mt-3 text-center text-slate-500 hover:text-slate-300 text-xs transition"
          >
            Забыли пароль?
          </button>
        </div>

        <div className="mt-4 text-center">
          <p className="text-slate-500 text-xs mb-3">Ещё нет аккаунта?</p>
          <button
            onClick={openRegister}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition shadow-lg shadow-emerald-900/40"
          >
            Зарегистрироваться
          </button>
        </div>

        <p className="text-center text-slate-600 text-xs mt-6">Corporation Manager AI © 2026</p>
      </div>

      {/* Register modal */}
      {showRegister && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-white font-bold text-lg">
                {inviteToken ? 'Регистрация' : 'Регистрация'}
              </h2>
              <button
                onClick={() => setShowRegister(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-slate-700 transition text-lg"
              >
                ×
              </button>
            </div>

            {/* Invite banner */}
            {inviteToken && inviteCompany && !regDone && (
              <div className="mb-5 bg-blue-950/60 border border-blue-700/50 rounded-xl px-4 py-3">
                <p className="text-blue-300 text-sm font-semibold mb-0.5">
                  Вас приглашают в компанию «{inviteCompany}»
                </p>
                <p className="text-blue-400/70 text-xs">
                  Зарегистрируйтесь чтобы принять приглашение
                </p>
              </div>
            )}

            {/* Email-from-invite banner */}
            {emailParam && !inviteToken && !regDone && (
              <div className="mb-5 bg-blue-950/60 border border-blue-700/50 rounded-xl px-4 py-3">
                <p className="text-blue-300 text-sm font-semibold mb-0.5">
                  У вас есть приглашение на работу
                </p>
                <p className="text-blue-400/70 text-xs">
                  Зарегистрируйтесь чтобы увидеть его в личном кабинете
                </p>
              </div>
            )}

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
                  <input
                    type="email"
                    value={regEmail}
                    onChange={e => { if (!inviteEmailLocked && !emailParam) setRegEmail(e.target.value) }}
                    readOnly={!!inviteEmailLocked || !!emailParam}
                    placeholder="you@example.com"
                    required
                    className={`${inputCls} ${(inviteEmailLocked || emailParam) ? 'opacity-60 cursor-not-allowed' : ''}`}
                  />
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
                  {regLoading
                    ? 'Создание аккаунта...'
                    : inviteToken
                      ? 'Зарегистрироваться и принять приглашение'
                      : 'Создать аккаунт'}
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
                <p className="text-slate-400 text-sm">Инструкции отправлены на <span className="text-white font-mono">{forgotEmail}</span></p>
                <button onClick={() => setShowForgot(false)}
                  className="mt-5 w-full py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm transition">
                  Закрыть
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgot} className="space-y-4">
                <p className="text-slate-400 text-sm">Введите email — мы отправим ссылку для сброса пароля.</p>
                <div>
                  <label className="block text-sm text-slate-400 mb-1.5">Email</label>
                  <input
                    type="email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)}
                    placeholder="you@example.com" required className={inputCls}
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

export default function AuthPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <div className="text-slate-500 text-sm">Загрузка...</div>
      </div>
    }>
      <AuthContent />
    </Suspense>
  )
}
