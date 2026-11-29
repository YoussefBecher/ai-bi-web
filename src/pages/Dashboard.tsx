import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Award, MapPin, Package, Wallet } from 'lucide-react'
import type { Sale } from '../types'
import KpiCard from '../components/KpiCard'
import Panel from '../components/Panel'
import { computeKpis, fmtCompact, fmtMoney, fmtNum, totalsBy, weeklySeries } from '../lib/analytics'

function Breakdown({ rows }: { rows: { name: string; total: number }[] }) {
  const sum = rows.reduce((t, r) => t + r.total, 0) || 1
  return (
    <div className="space-y-4">
      {rows.map((r) => {
        const share = (r.total / sum) * 100
        return (
          <div key={r.name}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium text-slate-700">{r.name}</span>
              <span className="text-xs text-slate-500 tabular-nums">
                {fmtCompact(r.total)} · {share.toFixed(0)} %
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-indigo-600" style={{ width: `${share}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function Dashboard({ sales }: { sales: Sale[] }) {
  const k = computeKpis(sales)
  const series = weeklySeries(sales)
  const byProduct = totalsBy(sales, 'product')
  const byRegion = totalsBy(sales, 'region')
  const regionSum = byRegion.reduce((t, r) => t + r.total, 0) || 1
  const bestRegion = byRegion[0]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Chiffre d'affaires"
          value={fmtCompact(k.total)}
          delta={k.growth}
          sub="vs 4 sem. préc."
          icon={Wallet}
        />
        <KpiCard
          label="Unités vendues"
          value={fmtNum(k.units)}
          sub={`Prix moyen par unité ${fmtMoney(k.avgBasket)}`}
          icon={Package}
        />
        <KpiCard
          label="Meilleure région"
          value={bestRegion?.name ?? '-'}
          sub={bestRegion ? `${((bestRegion.total / regionSum) * 100).toFixed(0)} % du CA` : undefined}
          icon={MapPin}
        />
        <KpiCard label="Meilleur produit" value={k.best} sub="Selon le CA" icon={Award} />
      </div>

      <div className="space-y-6">
        <Panel
          title="Évolution du chiffre d'affaires"
          subtitle="Total hebdomadaire sur la période"
          
        >
          <div className="h-72">
            <ResponsiveContainer>
              <AreaChart data={series} margin={{ left: -8, right: 4, top: 4 }}>
                <defs>
                  <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#f1f5f9" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                  minTickGap={40}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => Number(v) >= 1000 ? `${String(Number(v) / 1000).replace(".", ",")}k` : String(v)}
                  width={48}
                />
                <Tooltip
                  formatter={(v) => fmtMoney(Number(v))}
                  contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, boxShadow: 'none' }}
                />
                <Area type="monotone" dataKey="total" name="CA" stroke="#4f46e5" strokeWidth={2} fill="url(#g)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="Répartition par produit">
            <Breakdown rows={byProduct} />
          </Panel>
          <Panel title="Répartition par région">
            <Breakdown rows={byRegion} />
          </Panel>
        </div>
      </div>
    </div>
  )
}