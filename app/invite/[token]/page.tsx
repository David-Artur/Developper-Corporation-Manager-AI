'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useParams } from 'next/navigation'

interface InvitationData {
  id: string
  company_name: string
  invited_by_name: string | null
  status: string
  expires_at: string
}

export default function InvitePage() {
  const [invitation, setInvitation] = useState<InvitationData | null>(null)
  const [loading, setLoading] = useState(true)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [responding, setResponding] = useState(false)
  const [invalid, setInvalid] = useState(false)

  const router = useRouter()
  const { token } = useParams()
  const supabase = createClient()

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      setIsLoggedIn(!!user)

      const { data } = await supabase
        .from('company_invitations')
        .select('id, company_name, invited_by_name, status, expires_at')
        .eq('token', token as string)
        .maybeSingle()

      if (!data || data.status !== 'pending' || new Date(data.expires_at) < new Date()) {
        setInvalid(true)
      } else {
        setInvitation(data)
      }
      setLoading(false)
    }
    init()
  }, [token])

  async function respond(action: 'accept' | 'decline') {
    if (!invitation) return
    setResponding(true)
    const res = await fetch('/api/invitation-respond', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invitation_id: invitation.id, action }),
    })
    if (res.ok) {
      router.push('/dashboard?tab=work')
    } else {
      setResponding(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <p className="text-slate-500">Загрузка...</p>
      </div>
    )
  }

  if (invalid) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-8 max-w-sm w-full text-center">
          <div className="text-4xl mb-4">⛔</div>
          <h2 className="text-white font-bold text-lg mb-2">Приглашение недействительно</h2>
          <p className="text-slate-400 text-sm mb-6">Ссылка устарела, уже использована или не существует.</p>
          <button
            onClick={() => router.push('/dashboard')}
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition"
          >
            На главную
          </button>
        </div>
      </div>
    )
  }

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
        <div className="bg-slate-800 rounded-2xl border border-slate-700 p-8 max-w-sm w-full text-center">
          <div className="text-4xl mb-4">📨</div>
          <h2 className="text-white font-bold text-lg mb-2">Вас приглашают в компанию</h2>
          <p className="text-white font-semibold mt-1 mb-1">{invitation?.company_name}</p>
          {invitation?.invited_by_name && (
            <p className="text-slate-400 text-sm mb-6">Пригласил: {invitation.invited_by_name}</p>
          )}
          <p className="text-slate-400 text-sm mb-6">Войдите или зарегистрируйтесь, чтобы принять приглашение.</p>
          <button
            onClick={() => router.push(`/auth?invite=${token as string}`)}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition"
          >
            Войти или зарегистрироваться
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="bg-slate-800 rounded-2xl border border-slate-700 p-8 max-w-sm w-full text-center">
        <div className="w-14 h-14 rounded-2xl bg-emerald-600/20 flex items-center justify-center mx-auto mb-4">
          <span className="text-2xl">🏢</span>
        </div>
        <h2 className="text-white font-bold text-lg mb-1">Приглашение в компанию</h2>
        <p className="text-blue-400 font-semibold text-base mb-2">{invitation?.company_name}</p>
        {invitation?.invited_by_name && (
          <p className="text-slate-400 text-sm mb-6">Пригласил: {invitation.invited_by_name}</p>
        )}
        <div className="flex gap-3">
          <button
            onClick={() => respond('decline')}
            disabled={responding}
            className="flex-1 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-300 font-medium text-sm transition disabled:opacity-50"
          >
            Отклонить
          </button>
          <button
            onClick={() => respond('accept')}
            disabled={responding}
            className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition disabled:opacity-50"
          >
            {responding ? 'Загрузка...' : 'Принять'}
          </button>
        </div>
      </div>
    </div>
  )
}
