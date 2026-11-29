import type { Sale } from './types'

// Valeurs proposées par défaut dans le formulaire (on peut en saisir d'autres)
export const DEFAULT_REGIONS = ['Tunis', 'Sousse', 'Sfax']
export const DEFAULT_PRODUCTS = ['Ordinateurs', 'Smartphones', 'Imprimantes', 'Accessoires']

const BASE: Record<string, number> = {
  Ordinateurs: 9000,
  Smartphones: 7000,
  Imprimantes: 3000,
  Accessoires: 1500,
}
const PRICE: Record<string, number> = {
  Ordinateurs: 1800,
  Smartphones: 1200,
  Imprimantes: 450,
  Accessoires: 60,
}
const REGION_FACTOR: Record<string, number> = { Tunis: 1.3, Sousse: 1, Sfax: 0.8 }

function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

export function generateSales(weeks = 52): Sale[] {
  const r = rng(42)
  const out: Sale[] = []
  const now = new Date()
  for (let w = weeks - 1; w >= 0; w--) {
    const d = new Date(now)
    d.setDate(d.getDate() - w * 7)
    const date = d.toISOString().slice(0, 10)
    for (const region of DEFAULT_REGIONS) {
      for (const product of DEFAULT_PRODUCTS) {
        let amount =
          BASE[product] *
          REGION_FACTOR[region] *
          (1 + 0.004 * (weeks - w)) *
          (0.85 + 0.3 * r())
        // Baisse volontaire pour déclencher une alerte dans la démo
        if (product === 'Imprimantes' && w < 4) amount *= 0.6
        amount = Math.round(amount)
        out.push({
          id: `demo-${w}-${region}-${product}`,
          date,
          region,
          product,
          amount,
          units: Math.round(amount / PRICE[product]),
        })
      }
    }
  }
  return out
}

/* ---------------------------------------------------------- Persistance */

const KEY = 'ai-bi-web:sales:v1'

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`

function readStoredSales(): Sale[] | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const data: unknown = JSON.parse(raw)
    return Array.isArray(data) ? (data as Sale[]) : null
  } catch {
    return null
  }
}

export function writeStoredSales(sales: Sale[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sales))
  } catch {
    // stockage plein ou indisponible : on ignore
  }
}

// Premier lancement : données de démonstration. Ensuite : ce que l'utilisateur a saisi.
export function initialSales(): Sale[] {
  return readStoredSales() ?? generateSales()
}