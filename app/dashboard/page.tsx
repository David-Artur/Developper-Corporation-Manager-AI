'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useSearchParams } from 'next/navigation'
import CompanyModal from '@/components/CompanyModal'
import { Suspense } from 'react'

interface Company {
  id: string
  name: string
  description: string
  created_at: string
}

interface Profile {
  id: string
  full_name: string | null
  user_code: string
}

interface Invitation {
  id: string
  company_id: string
  company_name: string
  invited_by_name: string | null
  created_at: string
}

type Tab = 'profile' | 'business' | 'work'

function DashboardContent() {
  const [activeTab, setActiveTab] = useState<Tab>('business')
  const [displayTab, setDisplayTab] = useState<Tab>('business')
  const [fading, setFading] = useState(false)

  const [userEmail, setUserEmail] = useState('')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [companies, setCompanies] = useState<Company[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  const [showCreate, setShowCreate] = useState(false)
  const [editCompany, setEditCompany] = useState<Company | null>(null)
  const [menuOpen, setMenuOpen] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const [respondingId, setRespondingId] = useState<string | null>(null)

  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()

  const switchTab = useCallback((newTab: Tab) => {
    if (newTab === activeTab) return
    setFading(true)
    setActiveTab(newTab)
    setTimeout(() => {
      setDisplayTab(newTab)
      setFading(false)
    }, 150)
  }, [activeTab])

  useEffect(() => {
    const tabParam = searchParams.get('tab')
    if (tabParam === 'work') switchTab('work')
    else if (tabParam === 'profile') switchTab('profile')
  }, [searchParams, switchTab])

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth'); return }

      // Email не подтверждён — выкидываем на /auth
      if (!user.email_confirmed_at) {
        await supabase.auth.signOut()
        router.push('/auth')
        return
      }

      setUserEmail(user.email ?? '')

      // Связываем приглашения по email с user_id (на случай если регистрация прошла недавно)
      try { await fetch('/api/link-invitations', { method: 'POST' }) } catch {}

      // Инициализируем workspace пользователя (создаёт profile.json если нет)
      try { await fetch('/api/workspace/init-user', { method: 'POST' }) } catch {}

      await Promise.all([loadProfile(user.id), loadCompanies(), loadInvitations(user.id)])
      setLoading(false)
    }
    init()
  }, [])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  async function loadProfile(userId: string) {
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, user_code')
      .eq('id', userId)
      .maybeSingle()
    setProfile(data)
  }

  async function loadCompanies() {
    const { data } = await supabase
      .from('companies')
      .select('*')
      .order('created_at', { ascending: false })
    setCompanies(data ?? [])
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async function loadInvitations(_userId: string) {
    const res = await fetch('/api/invitations')
    if (res.ok) {
      const data = await res.json()
      setInvitations(data)
    }
  }

  async function handleCreate(name: string, description: string) {
    const { data: { user } } = await supabase.auth.getUser()
    const { data: inserted, error } = await supabase
      .from('companies')
      .insert({ name, description, owner_id: user!.id })
      .select('id, name')
      .single()
    if (error) throw error

    if (inserted) {
      try {
        await fetch('/api/workspace/init-company', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ companyId: inserted.id, userId: user!.id }),
        })
      } catch {}
    }

    await loadCompanies()
  }

  async function handleEdit(name: string, description: string) {
    if (!editCompany) return
    const { error } = await supabase.from('companies').update({ name, description }).eq('id', editCompany.id)
    if (error) throw error
    await loadCompanies()
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/auth')
  }

  async function handleInvitationRespond(invitationId: string, action: 'accept' | 'decline') {
    setRespondingId(invitationId)
    const res = await fetch('/api/invitation-respond', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invitation_id: invitationId, action }),
    })
    if (res.ok) {
      setInvitations(prev => prev.filter(i => i.id !== invitationId))
      if (action === 'accept') await loadCompanies()
    }
    setRespondingId(null)
  }

  function copyUserCode() {
    if (!profile?.user_code) return
    navigator.clipboard.writeText(profile.user_code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const pendingCount = invitations.length

  const tabBtn = (tab: Tab, label: string) => (
    <button
      onClick={() => switchTab(tab)}
      className={`relative flex-1 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
        activeTab === tab ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
      }`}
    >
      {label}
      {tab === 'work' && pendingCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
          {pendingCount}
        </span>
      )}
    </button>
  )

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <p className="text-slate-500 text-sm">Загрузка...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shadow shadow-blue-500/30">
              <svg width="16" height="16" viewBox="0 0 28 28" fill="none">
                <path d="M14 3L25 8.5V19.5L14 25L3 19.5V8.5L14 3Z" stroke="white" strokeWidth="2" fill="none"/>
                <circle cx="14" cy="14" r="3" fill="white"/>
              </svg>
            </div>
            <span className="text-white font-semibold text-sm hidden sm:block">Corporation Manager AI</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-slate-400 text-sm hidden sm:block">{userEmail}</span>
            <button onClick={handleLogout} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 text-sm transition">
              Выйти
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="max-w-5xl mx-auto px-6 pt-6">
        <div className="flex rounded-xl bg-slate-800 border border-slate-700 p-1 gap-1">
          {tabBtn('profile', 'Мой профиль')}
          {tabBtn('business', 'Мой бизнес')}
          {tabBtn('work', 'Моя работа')}
        </div>
      </div>

      {/* Content */}
      <div className={`max-w-5xl mx-auto px-6 py-8 transition-all duration-150 ease-in-out ${
        fading ? 'opacity-0 translate-y-1' : 'opacity-100 translate-y-0'
      }`}>

        {/* === Мой профиль === */}
        {displayTab === 'profile' && (
          <div className="flex flex-col items-center pt-6">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white text-2xl font-bold mb-4 shadow-lg">
              {profile?.full_name ? profile.full_name.charAt(0).toUpperCase() : userEmail.charAt(0).toUpperCase()}
            </div>
            <h2 className="text-white text-xl font-bold">{profile?.full_name || 'Без имени'}</h2>
            <p className="text-slate-400 text-sm mt-1">{userEmail}</p>

            {profile?.user_code && (
              <button
                onClick={copyUserCode}
                className="flex items-center gap-2 mt-4 px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 hover:border-blue-500/50 transition group"
              >
                <span className="text-slate-400 text-xs">ID:</span>
                <span className="font-mono text-blue-400 font-semibold tracking-widest">#{profile.user_code}</span>
                <span className="text-slate-500 group-hover:text-slate-300 transition text-xs">
                  {copied ? '✓ Скопировано' : 'Копировать'}
                </span>
              </button>
            )}

            <button
              onClick={handleLogout}
              className="mt-8 px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-sm transition border border-slate-700"
            >
              Выйти из аккаунта
            </button>
          </div>
        )}

        {/* === Мой бизнес === */}
        {displayTab === 'business' && (
          <>
            <div className="flex items-center justify-between mb-6">
              <h1 className="text-xl font-bold text-white">Мои компании</h1>
              <button
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition"
              >
                <span className="text-lg leading-none">+</span>
                Открыть компанию
              </button>
            </div>

            {companies.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mb-4">
                  <span className="text-3xl">🏗️</span>
                </div>
                <p className="text-slate-300 font-medium">У вас ещё нет компаний</p>
                <p className="text-slate-500 text-sm mt-1">Нажмите «Открыть компанию» чтобы начать</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {companies.map(company => (
                  <div key={company.id} className="relative bg-slate-800 rounded-2xl border border-slate-700 hover:border-blue-600/50 transition group">
                    <button
                      onClick={e => { e.stopPropagation(); setMenuOpen(menuOpen === company.id ? null : company.id) }}
                      className="absolute top-3 right-3 w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-slate-700 transition z-10"
                    >
                      <span className="text-base leading-none tracking-tight">•••</span>
                    </button>
                    {menuOpen === company.id && (
                      <div ref={menuRef} className="absolute top-10 right-3 z-20 bg-slate-700 rounded-xl shadow-xl border border-slate-600 overflow-hidden min-w-[140px]">
                        <button
                          onClick={e => { e.stopPropagation(); setEditCompany(company); setMenuOpen(null) }}
                          className="w-full px-4 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-600 transition"
                        >
                          Редактировать
                        </button>
                      </div>
                    )}
                    <div className="p-5 cursor-pointer" onClick={() => router.push(`/company/${company.id}`)}>
                      <div className="w-10 h-10 rounded-xl bg-blue-600/20 flex items-center justify-center mb-3">
                        <span className="text-blue-400 text-lg">🏢</span>
                      </div>
                      <h3 className="text-white font-semibold text-sm leading-snug pr-6">{company.name}</h3>
                      {company.description && (
                        <p className="text-slate-400 text-xs mt-1.5 leading-relaxed line-clamp-2">{company.description}</p>
                      )}
                      <p className="text-slate-600 text-xs mt-3">
                        {new Date(company.created_at).toLocaleDateString('ru-RU')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* === Моя работа === */}
        {displayTab === 'work' && (
          <>
            <h1 className="text-xl font-bold text-white mb-6">Моя работа</h1>

            {invitations.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mb-4">
                  <span className="text-3xl">📬</span>
                </div>
                <p className="text-slate-300 font-medium">Нет приглашений</p>
                <p className="text-slate-500 text-sm mt-1">Здесь появятся приглашения от компаний</p>
              </div>
            ) : (
              <div className="space-y-3">
                {invitations.map(inv => (
                  <div key={inv.id} className="bg-slate-800 rounded-2xl border border-slate-700 p-5 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600/20 flex items-center justify-center flex-shrink-0">
                      <span className="text-emerald-400 text-lg">🏢</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-white font-semibold text-sm">{inv.company_name}</p>
                      {inv.invited_by_name && (
                        <p className="text-slate-400 text-xs mt-0.5">Пригласил: {inv.invited_by_name}</p>
                      )}
                      <p className="text-slate-600 text-xs mt-0.5">
                        {new Date(inv.created_at).toLocaleDateString('ru-RU')}
                      </p>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <button
                        onClick={() => handleInvitationRespond(inv.id, 'accept')}
                        disabled={respondingId === inv.id}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition disabled:opacity-50"
                      >
                        Принять
                      </button>
                      <button
                        onClick={() => handleInvitationRespond(inv.id, 'decline')}
                        disabled={respondingId === inv.id}
                        className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs font-medium transition disabled:opacity-50"
                      >
                        Отклонить
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {showCreate && <CompanyModal onSave={handleCreate} onClose={() => setShowCreate(false)} />}
      {editCompany && (
        <CompanyModal
          initial={{ name: editCompany.name, description: editCompany.description }}
          onSave={handleEdit}
          onClose={() => setEditCompany(null)}
        />
      )}
    </div>
  )
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-900 flex items-center justify-center"><p className="text-slate-500">Загрузка...</p></div>}>
      <DashboardContent />
    </Suspense>
  )
}
