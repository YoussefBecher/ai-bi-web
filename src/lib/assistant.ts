import type { AlertItem, Sale } from '../types'
import type { ForecastPoint } from './analytics'
import {
  computeAlerts,
  computeKpis,
  fmtCompact,
  fmtMoney,
  fmtNum,
  fmtPct,
  forecast,
  totalsBy,
  weeklySeries,
} from './analytics'

export type Block =
  | { type: 'text'; text: string }
  | { type: 'stats'; items: { label: string; value: string; hint?: string }[] }
  | { type: 'ranking'; title: string; rows: { name: string; value: string; share: number }[] }
  | { type: 'alerts'; items: AlertItem[] }
  | { type: 'forecast'; total: string; trend: string; up: boolean; points: ForecastPoint[] }

const ENDPOINT = import.meta.env.VITE_LLM_ENDPOINT as string | undefined // ex: http://localhost:8000/ask

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

function ranking(sales: Sale[], key: 'product' | 'region', title: string): Block {
  const rows = totalsBy(sales, key)
  const sum = rows.reduce((t, r) => t + r.total, 0) || 1
  return {
    type: 'ranking',
    title,
    rows: rows.map((r) => ({ name: r.name, value: fmtCompact(r.total), share: (r.total / sum) * 100 })),
  }
}

function overview(sales: Sale[]): Block {
  const k = computeKpis(sales)
  return {
    type: 'stats',
    items: [
      { label: "Chiffre d'affaires", value: fmtCompact(k.total), hint: `${fmtMoney(k.avgWeek)} / semaine` },
      { label: 'Unités vendues', value: fmtNum(k.units), hint: `Prix moyen par unité ${fmtMoney(k.avgBasket)}` },
      { label: 'Croissance 4 sem.', value: k.growth === null ? '-' : fmtPct(k.growth), hint: 'vs 4 semaines précédentes' },
      { label: 'Meilleur produit', value: k.best, hint: 'Selon le CA' },
    ],
  }
}

function localAnswer(q: string, sales: Sale[]): Block[] {
  const t = normalize(q)

  if (/^(bonjour|salut|hello|bonsoir|coucou|salam)/.test(t) && t.length < 25) {
    return [{ type: 'text', text: 'Bonjour. Je peux analyser vos ventes : synthèse, classement des produits ou des régions, alertes et prévisions.' }]
  }
  if (/merci/.test(t)) {
    return [{ type: 'text', text: 'Avec plaisir. N’hésitez pas si vous souhaitez approfondir un indicateur.' }]
  }
  if (/alerte|probleme|baisse|risque|anomalie/.test(t)) {
    const items = computeAlerts(sales)
    if (!items.length) return [{ type: 'text', text: 'Aucune alerte : tous les indicateurs sont stables sur les 4 dernières semaines.' }]
    return [
      { type: 'text', text: `${items.length} variation${items.length > 1 ? 's' : ''} notable${items.length > 1 ? 's' : ''} détectée${items.length > 1 ? 's' : ''} (4 dernières semaines contre les 4 précédentes) :` },
      { type: 'alerts', items },
    ]
  }
  if (/prevision|futur|prochain|tendance|projection/.test(t)) {
    const f = forecast(weeklySeries(sales))
    if (!f.points.length) return [{ type: 'text', text: 'Pas assez de données pour établir une prévision.' }]
    return [
      { type: 'text', text: 'Projection du chiffre d’affaires sur les 8 prochaines semaines, par régression linéaire :' },
      {
        type: 'forecast',
        total: fmtCompact(f.next),
        trend: `${f.slope >= 0 ? '+' : ''}${fmtMoney(f.slope)} / semaine`,
        up: f.slope >= 0,
        points: f.points,
      },
    ]
  }
  if (/produit|classement/.test(t)) {
    return [ranking(sales, 'product', 'Chiffre d’affaires par produit')]
  }
  if (/region|ville|zone/.test(t)) {
    return [ranking(sales, 'region', 'Chiffre d’affaires par région')]
  }
  if (/croissance|evolution|progress/.test(t)) {
    const k = computeKpis(sales)
    return [
      {
        type: 'text',
        text:
          k.growth === null
            ? 'Pas assez de données pour calculer la croissance.'
            : `Sur les 4 dernières semaines, le chiffre d’affaires évolue de ${fmtPct(k.growth)} par rapport aux 4 semaines précédentes.`,
      },
    ]
  }
  if (/synthese|resume|bilan|global|chiffre|vente|kpi|indicateur/.test(t)) {
    return [{ type: 'text', text: 'Voici la synthèse du périmètre sélectionné :' }, overview(sales)]
  }
  return [
    { type: 'text', text: 'Je n’ai pas bien compris la question. Je peux répondre sur la synthèse, les produits, les régions, les alertes et les prévisions.' },
  ]
}

export async function ask(question: string, sales: Sale[]): Promise<Block[]> {
  if (!ENDPOINT) return localAnswer(question, sales)
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, context: { kpis: computeKpis(sales), alerts: computeAlerts(sales) } }),
    })
    if (!res.ok) throw new Error(String(res.status))
    const data = (await res.json()) as { answer: string }
    return [{ type: 'text', text: data.answer }]
  } catch {
    return [
      ...localAnswer(question, sales),
      { type: 'text', text: 'Le service d’IA est indisponible : réponse calculée localement.' },
    ]
  }
}