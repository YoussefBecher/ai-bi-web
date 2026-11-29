import type { AlertItem, Filters, Sale, WeekPoint } from '../types'

export const fmtMoney = (n: number) =>
  new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'TND',
    maximumFractionDigits: 0,
  }).format(n)

export const fmtNum = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n))
export const fmtPct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1).replace(".", ",")} %`

export const fmtCompact = (n: number) =>
  `${new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 2 }).format(n)} TND`

export const shortLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })

export const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })

export function uniqueValues(sales: Sale[], key: 'region' | 'product'): string[] {
  return [...new Set(sales.map((s) => s[key]))].sort((a, b) => a.localeCompare(b, 'fr'))
}

// Lundi de la semaine de la date donnée (les saisies manuelles tombent dans la bonne semaine)
function weekStart(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

export function applyFilters(sales: Sale[], f: Filters): Sale[] {
  return sales.filter(
    (s) =>
      (f.region === 'all' || s.region === f.region) &&
      (f.product === 'all' || s.product === f.product),
  )
}

export function weeklySeries(sales: Sale[]): WeekPoint[] {
  const m = new Map<string, number>()
  for (const s of sales) {
    const w = weekStart(s.date)
    m.set(w, (m.get(w) ?? 0) + s.amount)
  }
  return [...m.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, total]) => ({ date, label: shortLabel(date), total }))
}

export function growth4v4(series: WeekPoint[]): number | null {
  if (series.length < 8) return null
  const sum = (a: WeekPoint[]) => a.reduce((t, p) => t + p.total, 0)
  const last = sum(series.slice(-4))
  const prev = sum(series.slice(-8, -4))
  return prev === 0 ? null : ((last - prev) / prev) * 100
}

export function totalsBy(sales: Sale[], key: 'product' | 'region') {
  const m = new Map<string, number>()
  for (const s of sales) m.set(s[key], (m.get(s[key]) ?? 0) + s.amount)
  return [...m.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total)
}

export function computeKpis(sales: Sale[]) {
  const series = weeklySeries(sales)
  const total = sales.reduce((t, s) => t + s.amount, 0)
  const units = sales.reduce((t, s) => t + s.units, 0)
  const weeks = series.length || 1
  const avgWeek = total / weeks
  return {
    total,
    units,
    avgWeek,
    avgBasket: units ? total / units : 0,
    growth: growth4v4(series),
    best: totalsBy(sales, 'product')[0]?.name ?? '-',
  }
}

export interface ForecastPoint {
  label: string
  actual?: number
  forecast?: number
  low?: number
  high?: number
}

export function forecast(series: WeekPoint[], horizon = 8, history = 12) {
  const n = series.length
  if (n < 3) return { points: [] as ForecastPoint[], slope: 0, next: 0 }
  const xs = series.map((_, i) => i)
  const ys = series.map((p) => p.total)
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  const slope = xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0) / xs.reduce((t, x) => t + (x - mx) ** 2, 0)
  const intercept = my - slope * mx
  const sd = Math.sqrt(ys.reduce((t, y, i) => t + (y - (intercept + slope * i)) ** 2, 0) / Math.max(1, n - 2))

  const points: ForecastPoint[] = series.slice(-history).map((p) => ({ label: p.label, actual: p.total }))
  const lastIdx = points.length - 1
  points[lastIdx].forecast = points[lastIdx].actual

  const lastDate = new Date(series[n - 1].date)
  for (let k = 1; k <= horizon; k++) {
    const d = new Date(lastDate)
    d.setDate(d.getDate() + 7 * k)
    const v = Math.max(0, intercept + slope * (n - 1 + k))
    points.push({
      label: shortLabel(d.toISOString().slice(0, 10)),
      forecast: v,
      low: Math.max(0, v - 1.64 * sd),
      high: v + 1.64 * sd,
    })
  }
  const next = points.slice(-horizon).reduce((t, p) => t + (p.forecast ?? 0), 0)
  return { points, slope, next }
}

export function computeAlerts(sales: Sale[]): AlertItem[] {
  const out: AlertItem[] = []
  const check = (name: string, subset: Sale[]) => {
    const g = growth4v4(weeklySeries(subset))
    if (g === null) return
    if (g <= -25) out.push({ level: 'danger', title: `${name} : forte baisse`, detail: `${fmtPct(g)} sur les 4 dernières semaines vs les 4 précédentes.` })
    else if (g <= -10) out.push({ level: 'warning', title: `${name} : baisse`, detail: `${fmtPct(g)} sur les 4 dernières semaines vs les 4 précédentes.` })
    else if (g >= 15) out.push({ level: 'success', title: `${name} : belle progression`, detail: `${fmtPct(g)} sur les 4 dernières semaines vs les 4 précédentes.` })
  }
  for (const p of uniqueValues(sales, 'product')) check(`Produit ${p}`, sales.filter((s) => s.product === p))
  for (const r of uniqueValues(sales, 'region')) check(`Région ${r}`, sales.filter((s) => s.region === r))
  const order = { danger: 0, warning: 1, success: 2 }
  return out.sort((a, b) => order[a.level] - order[b.level])
}