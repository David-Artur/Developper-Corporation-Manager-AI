'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter, useParams } from 'next/navigation'

interface Company {
  id: string
  name: string
  description: string
  tokens_input: number
  tokens_output: number
}

const MODULES = [
  { key: 'employees', label: 'Сотрудники', icon: '👷', ready: true },
  { key: 'documents', label: 'Документы', icon: '📄', ready: true },
  { key: 'objects', label: 'Объекты', icon: '🏗️', ready: false },
  { key: 'requests', label: 'Заявки', icon: '📋', ready: false },
  { key: 'tasks', label: 'Задачи', icon: '✅', ready: false },
  { key: 'estimates', label: 'Сметы', icon: '💰', ready: false },
  { key: 'reports', label: 'Отчёты', icon: '📊', ready: false },
]

const PRICE_INPUT  = 3 / 1_000_000
const PRICE_OUTPUT = 15 / 1_000_000

function formatTokens(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K'
  return String(n)
}

function calcCostUsd(inp: number, out: number): number {
  return inp * PRICE_INPUT + out * PRICE_OUTPUT
}

function formatCost(usd: number): string {
  if (usd < 0.01) return '<$0.01'
  return '$' + usd.toFixed(2)
}

type Tab = 'modules' | 'stats'

export default function CompanyPage() {
  const [company, setCompany] = useState<Company | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('modules')
  const router = useRouter()
  const { id } = useParams()
  const supabase = createClient()

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null
    let active = true

    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!active) return
      if (!user) { router.push('/auth'); return }

      const { data } = await supabase.from('companies').select('*').eq('id', id).single()
      if (!active) return
      if (!data) { router.push('/dashboard'); return }

      setCompany(data)
      setLoading(false)

      channel = supabase
        .channel(`company-${id}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'companies', filter: `id=eq.${id}` },
          (payload) => { if (active) setCompany(payload.new as Company) }
        )
        .subscribe()
    }

    load()
    return () => {
      active = false
      if (channel) supabase.removeChannel(channel)
    }
  }, [id])

  if (loading) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center">
      <p className="text-slate-500 text-sm">Загрузка...</p>
    </div>
  )

  const inp = company?.tokens_input ?? 0
  const out = company?.tokens_output ?? 0
  const total = inp + out
  const usd = calcCostUsd(inp, out)

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <div className="border-b border-slate-800 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center gap-3">
          <button onClick={() => router.push('/dashboard')}
            className="text-slate-400 hover:text-white transition text-sm">
            ← Назад
          </button>
          <span className="text-slate-700">|</span>
          <span className="text-white font-semibold">{company?.name}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-800 px-6">
        <div className="max-w-5xl mx-auto flex gap-1">
          {([
            { key: 'modules', label: 'Модули' },
            { key: 'stats',   label: 'Статистика' },
          ] as { key: Tab; label: string }[]).map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition ${
                tab === t.key
                  ? 'border-blue-500 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8">
        {company?.description && tab === 'modules' && (
          <p className="text-slate-400 text-sm mb-8">{company.description}</p>
        )}

        {/* Modules tab */}
        {tab === 'modules' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {MODULES.map(m => (
              <div
                key={m.key}
                onClick={() => m.ready && router.push(`/company/${id}/${m.key}`)}
                className={`bg-slate-800 rounded-2xl p-5 border transition ${
                  m.ready
                    ? 'border-slate-700 hover:border-blue-600/60 cursor-pointer'
                    : 'border-slate-700 opacity-40 cursor-not-allowed'
                }`}
              >
                <span className="text-2xl mb-3 block">{m.icon}</span>
                <p className="text-white font-medium text-sm">{m.label}</p>
                {!m.ready && <p className="text-slate-500 text-xs mt-0.5">В разработке</p>}
              </div>
            ))}
          </div>
        )}

        {/* Stats tab */}
        {tab === 'stats' && (
          <div className="space-y-4 max-w-lg">
            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 space-y-4">
              <h2 className="text-white font-semibold text-sm uppercase tracking-wide text-slate-400">
                Использование ИИ
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-900 rounded-xl p-4">
                  <p className="text-slate-400 text-xs mb-1">Входящие токены</p>
                  <p className="text-white text-xl font-semibold">{formatTokens(inp)}</p>
                </div>
                <div className="bg-slate-900 rounded-xl p-4">
                  <p className="text-slate-400 text-xs mb-1">Исходящие токены</p>
                  <p className="text-white text-xl font-semibold">{formatTokens(out)}</p>
                </div>
              </div>

              <div className="border-t border-slate-700 pt-4 flex items-center justify-between">
                <div>
                  <p className="text-slate-400 text-xs mb-1">Всего токенов</p>
                  <p className="text-white text-2xl font-bold">{formatTokens(total)}</p>
                </div>
                <div className="text-right">
                  <p className="text-slate-400 text-xs mb-1">Стоимость</p>
                  <p className="text-emerald-400 text-2xl font-bold">{formatCost(usd)}</p>
                </div>
              </div>
            </div>

            <p className="text-slate-600 text-xs">
              Модель: Claude Sonnet 4.6 · $3 / 1M вх. · $15 / 1M исх.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
