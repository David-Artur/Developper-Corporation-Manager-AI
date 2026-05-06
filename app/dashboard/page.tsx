'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import CompanyModal from '@/components/CompanyModal'

interface Company {
  id: string
  name: string
  description: string
  created_at: string
}

export default function DashboardPage() {
  const [userEmail, setUserEmail] = useState('')
  const [companies, setCompanies] = useState<Company[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [editCompany, setEditCompany] = useState<Company | null>(null)
  const [menuOpen, setMenuOpen] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { router.push('/auth'); return }
      setUserEmail(data.user.email ?? '')
      loadCompanies()
    })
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

  async function loadCompanies() {
    const { data } = await supabase
      .from('companies')
      .select('*')
      .order('created_at', { ascending: false })
    setCompanies(data ?? [])
    setLoading(false)
  }

  async function handleCreate(name: string, description: string) {
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('companies').insert({
      name,
      description,
      owner_id: user!.id,
    })
    if (error) throw error
    await loadCompanies()
  }

  async function handleEdit(name: string, description: string) {
    if (!editCompany) return
    const { error } = await supabase
      .from('companies')
      .update({ name, description })
      .eq('id', editCompany.id)
    if (error) throw error
    await loadCompanies()
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/auth')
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
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 text-sm transition"
            >
              Выйти
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-5xl mx-auto px-6 py-8">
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

        {loading ? (
          <div className="text-slate-500 text-sm">Загрузка...</div>
        ) : companies.length === 0 ? (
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
              <div
                key={company.id}
                className="relative bg-slate-800 rounded-2xl border border-slate-700 hover:border-blue-600/50 transition group"
              >
                {/* Three-dot menu button */}
                <button
                  onClick={e => { e.stopPropagation(); setMenuOpen(menuOpen === company.id ? null : company.id) }}
                  className="absolute top-3 right-3 w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-slate-700 transition z-10"
                >
                  <span className="text-base leading-none tracking-tight">•••</span>
                </button>

                {/* Dropdown menu */}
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

                {/* Card body — click to enter company */}
                <div
                  className="p-5 cursor-pointer"
                  onClick={() => router.push(`/company/${company.id}`)}
                >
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
      </div>

      {/* Modals */}
      {showCreate && (
        <CompanyModal
          onSave={handleCreate}
          onClose={() => setShowCreate(false)}
        />
      )}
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
