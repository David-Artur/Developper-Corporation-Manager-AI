'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'

type Step = 'waiting' | 'form' | 'done'

export default function ResetPasswordPage() {
  const [step, setStep] = useState<Step>('waiting')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setStep('form')
    })
    return () => subscription.unsubscribe()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (password.length < 6) { setError('Минимум 6 символов'); return }
    if (password !== confirm) { setError('Пароли не совпадают'); return }
    setSaving(true)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) { setError(error.message); setSaving(false); return }
    await supabase.auth.signOut()
    setStep('done')
    setSaving(false)
  }

  const inputCls = "w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition text-sm"

  if (step === 'done') return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-green-600/20 border border-green-600/40 mb-4">
          <span className="text-2xl">✓</span>
        </div>
        <h1 className="text-xl font-bold text-white mb-2">Пароль изменён</h1>
        <p className="text-slate-400 text-sm mb-6">Теперь войдите с новым паролем</p>
        <button onClick={() => router.push('/auth')}
          className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition">
          Войти
        </button>
      </div>
    </div>
  )

  if (step === 'waiting') return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <p className="text-slate-500 text-sm">Подождите, проверяем ссылку...</p>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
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
          <h1 className="text-xl font-bold text-white">Новый пароль</h1>
          <p className="text-slate-400 text-sm mt-1">Придумайте надёжный пароль</p>
        </div>

        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Новый пароль</label>
              <div className="relative">
                <input type={showPassword ? 'text' : 'password'} value={password}
                  onChange={e => setPassword(e.target.value)} placeholder="Минимум 6 символов"
                  required className={inputCls + ' pr-10'} />
                <button type="button" onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white text-sm transition">
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1.5">Повторите пароль</label>
              <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)}
                placeholder="Повторите пароль" required className={inputCls} />
            </div>
            {error && <p className="text-red-400 text-xs">{error}</p>}
            <button type="submit" disabled={saving}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition disabled:opacity-50">
              {saving ? 'Сохранение...' : 'Сохранить пароль'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
