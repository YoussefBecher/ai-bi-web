import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Target, TrendingDown, TrendingUp } from 'lucide-react'
import type { Sale } from '../types'
import KpiCard from '../components/KpiCard'
import Panel from '../components/Panel'
import { fmtCompact, fmtMoney, forecast, weeklySeries } from '../lib/analytics'

export default function Forecast({ sales }: { sales: Sale[] }) {
  const f = forecast(weeklySeries(sales))
  const data = f.points.map((p) => ({
    ...p,
    band: p.low !== undefined && p.high !== undefined ? [p.low, p.high] : undefined,
  }))

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard label="CA prévu (8 semaines)" value={fmtCompact(f.next)} sub="Régression linéaire" icon={Target} />
        <KpiCard
          label="Tendance hebdomadaire"
          value={`${f.slope >= 0 ? '+' : ''}${fmtMoney(f.slope)}`}
          sub="Variation moyenne par semaine"
          icon={f.slope >= 0 ? TrendingUp : TrendingDown}
        />
      </div>

      <Panel title="Réel et prévision" subtitle="La zone grisée correspond à l'intervalle de confiance à 90 %.">
        <div className="h-80">
          <ResponsiveContainer>
            <ComposedChart data={data} margin={{ left: -8, right: 4, top: 4 }}>
              <CartesianGrid stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
              <YAxis
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                width={48}
              />
              <Tooltip
                formatter={(v) => (Array.isArray(v) ? `${fmtMoney(Number(v[0]))} – ${fmtMoney(Number(v[1]))}` : fmtMoney(Number(v)))}
                contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, boxShadow: 'none' }}
              />
              <Area dataKey="band" name="Intervalle" stroke="none" fill="#4f46e5" fillOpacity={0.08} />
              <Line dataKey="actual" name="Réel" stroke="#4f46e5" strokeWidth={2} dot={false} />
              <Line dataKey="forecast" name="Prévision" stroke="#f59e0b" strokeWidth={2} strokeDasharray="6 4" dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </div>
  )
}