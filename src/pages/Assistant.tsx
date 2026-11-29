import { useEffect, useRef, useState } from 'react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import {
  ArrowUp,
  BarChart3,
  Bell,
  MapPin,
  Package,
  RotateCcw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AlertLevel, Sale } from '../types'
import { ask } from '../lib/assistant'
import type { Block } from '../lib/assistant'
import { fmtMoney } from '../lib/analytics'

type Msg =
  | { id: number; role: 'user'; text: string; time: string }
  | { id: number; role: 'assistant'; blocks: Block[]; time: string }

const PROMPTS: { icon: LucideIcon; title: string; desc: string; q: string }[] = [
  { icon: BarChart3, title: 'Synthèse des ventes', desc: 'Indicateurs clés du périmètre', q: 'Fais-moi une synthèse des ventes' },
  { icon: Package, title: 'Classement des produits', desc: 'Chiffre d’affaires par produit', q: 'Quel est le classement des produits ?' },
  { icon: MapPin, title: 'Performance par région', desc: 'Répartition géographique du CA', q: 'CA par région ?' },
  { icon: Bell, title: 'Alertes en cours', desc: 'Baisses et hausses notables', q: 'Quelles sont les alertes ?' },
  { icon: TrendingUp, title: 'Prévisions à 8 semaines', desc: 'Projection du chiffre d’affaires', q: 'Quelles sont les prévisions ?' },
]

const ALERT_STYLE: Record<AlertLevel, { dot: string; text: string }> = {
  danger: { dot: 'bg-red-500', text: 'text-red-700' },
  warning: { dot: 'bg-amber-500', text: 'text-amber-700' },
  success: { dot: 'bg-emerald-500', text: 'text-emerald-700' },
}

const now = () => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'text':
      return <p className="text-sm leading-relaxed text-slate-700">{block.text}</p>

    case 'stats':
      return (
        <div className="grid grid-cols-2 gap-3">
          {block.items.map((it) => (
            <div key={it.label} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <div className="text-xs text-slate-500">{it.label}</div>
              <div className="mt-1 truncate text-lg font-semibold tabular-nums text-slate-900">{it.value}</div>
              {it.hint && <div className="mt-0.5 truncate text-[11px] text-slate-400">{it.hint}</div>}
            </div>
          ))}
        </div>
      )

    case 'ranking':
      return (
        <div className="rounded-lg border border-slate-200">
          <div className="border-b border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-500">{block.title}</div>
          <ul className="divide-y divide-slate-100">
            {block.rows.map((r, i) => (
              <li key={r.name} className="px-4 py-3">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium text-slate-800">
                    <span className="mr-2 text-xs text-slate-400 tabular-nums">{i + 1}</span>
                    {r.name}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {r.value} · {r.share.toFixed(0)} %
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-indigo-600" style={{ width: `${r.share}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )

    case 'alerts':
      return (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {block.items.map((a, i) => {
            const s = ALERT_STYLE[a.level]
            return (
              <li key={i} className="flex items-start gap-3 px-4 py-3">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${s.dot}`} />
                <div className="min-w-0">
                  <div className={`text-sm font-medium ${s.text}`}>{a.title}</div>
                  <div className="text-xs text-slate-500">{a.detail}</div>
                </div>
              </li>
            )
          })}
        </ul>
      )

    case 'forecast': {
      const Icon = block.up ? TrendingUp : TrendingDown
      return (
        <div className="rounded-lg border border-slate-200 p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">CA prévu (8 semaines)</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{block.total}</div>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
                block.up ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {block.trend}
            </span>
          </div>
          <div className="mt-3 h-32">
            <ResponsiveContainer>
              <LineChart data={block.points} margin={{ left: 4, right: 4, top: 4, bottom: 0 }}>
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} tickLine={false} axisLine={false} minTickGap={24} />
                <Tooltip
                  formatter={(v) => fmtMoney(Number(v))}
                  contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, boxShadow: 'none' }}
                />
                <Line dataKey="actual" name="Réel" stroke="#4f46e5" strokeWidth={2} dot={false} />
                <Line dataKey="forecast" name="Prévision" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 4" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )
    }
  }
}

export default function Assistant({ sales }: { sales: Sale[] }) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const nextId = useRef(1)

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [msgs, busy])

  async function send(text: string) {
    const q = text.trim()
    if (!q || busy) return
    setInput('')
    setBusy(true)
    setMsgs((m) => [...m, { id: nextId.current++, role: 'user', text: q, time: now() }])
    const blocks = await ask(q, sales)
    await new Promise((r) => setTimeout(r, 350)) // petit délai : l'analyse paraît plus naturelle
    setMsgs((m) => [...m, { id: nextId.current++, role: 'assistant', blocks, time: now() }])
    setBusy(false)
  }

  return (
    <div className="flex h-[calc(100vh-16rem)] min-h-[520px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* En-tête */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-slate-900">Assistant BI</div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {sales.length.toLocaleString('fr-FR')} lignes analysées
            </div>
          </div>
        </div>
        {msgs.length > 0 && (
          <button
            onClick={() => setMsgs([])}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Nouvelle conversation
          </button>
        )}
      </div>

      {/* Conversation */}
      <div ref={scroller} className="flex-1 overflow-y-auto">
        {msgs.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col justify-center px-5 py-8">
            <h2 className="text-lg font-semibold text-slate-900">Que souhaitez-vous analyser ?</h2>
            <p className="mt-1 text-sm text-slate-500">
              Choisissez une analyse ou posez votre question. Les réponses tiennent compte des filtres sélectionnés.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {PROMPTS.map((p) => {
                const Icon = p.icon
                return (
                  <button
                    key={p.title}
                    onClick={() => send(p.q)}
                    className="group flex items-start gap-3 rounded-xl border border-slate-200 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
                  >
                    <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-slate-400 group-hover:text-indigo-600" strokeWidth={1.75} />
                    <span>
                      <span className="block text-sm font-medium text-slate-900">{p.title}</span>
                      <span className="block text-xs text-slate-500">{p.desc}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 px-5 py-6">
            {msgs.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex flex-col items-end">
                  <div className="max-w-[80%] rounded-2xl rounded-br-md bg-indigo-600 px-4 py-2.5 text-sm text-white">{m.text}</div>
                  <span className="mt-1 text-[11px] text-slate-400">{m.time}</span>
                </div>
              ) : (
                <div key={m.id} className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-3">
                    {m.blocks.map((b, i) => (
                      <BlockView key={i} block={b} />
                    ))}
                    <span className="block text-[11px] text-slate-400">Assistant BI · {m.time}</span>
                  </div>
                </div>
              ),
            )}
            {busy && (
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                  <TriangleAlert className="hidden" />
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Saisie */}
      <div className="border-t border-slate-200 p-4">
        {msgs.length > 0 && (
          <div className="mx-auto mb-3 flex max-w-3xl flex-wrap gap-2">
            {PROMPTS.map((p) => (
              <button
                key={p.title}
                onClick={() => send(p.q)}
                disabled={busy}
                className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50"
              >
                {p.title}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send(input)
          }}
          className="mx-auto flex max-w-3xl items-center gap-2 rounded-xl border border-slate-300 bg-white py-1.5 pl-4 pr-1.5 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Posez une question sur vos ventes…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Envoyer"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  )
}