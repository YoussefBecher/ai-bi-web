import { CircleCheck, TrendingDown, TrendingUp, TriangleAlert } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AlertLevel, Sale } from '../types'
import { computeAlerts } from '../lib/analytics'

const STYLE: Record<AlertLevel, { border: string; icon: LucideIcon; color: string; label: string }> = {
  danger: { border: 'border-l-red-500', icon: TriangleAlert, color: 'text-red-600', label: 'Critique' },
  warning: { border: 'border-l-amber-500', icon: TrendingDown, color: 'text-amber-600', label: 'À surveiller' },
  success: { border: 'border-l-emerald-500', icon: TrendingUp, color: 'text-emerald-600', label: 'Positif' },
}

// Les alertes portent sur toutes les données (pas sur les filtres)
export default function Alerts({ sales }: { sales: Sale[] }) {
  const alerts = computeAlerts(sales)
  if (!alerts.length)
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-12 text-center">
        <CircleCheck className="h-8 w-8 text-emerald-500" strokeWidth={1.5} />
        <p className="font-medium text-slate-900">Aucune alerte</p>
        <p className="text-sm text-slate-500">Tous les indicateurs sont stables.</p>
      </div>
    )
  return (
    <div className="space-y-3">
      {alerts.map((a, i) => {
        const s = STYLE[a.level]
        const Icon = s.icon
        return (
          <div key={i} className={`flex items-start gap-4 rounded-xl border border-l-4 border-slate-200 bg-white p-4 ${s.border}`}>
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${s.color}`} strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-900">{a.title}</span>
                <span className={`shrink-0 text-xs font-medium ${s.color}`}>{s.label}</span>
              </div>
              <div className="mt-0.5 text-sm text-slate-500">{a.detail}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}