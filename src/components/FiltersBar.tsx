import { RotateCcw } from 'lucide-react'
import type { Filters } from '../types'

interface Props {
  filters: Filters
  regions: string[]
  products: string[]
  onChange: (f: Filters) => void
}

const select =
  'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'

export default function FiltersBar({ filters, regions, products, onChange }: Props) {
  const active = filters.region !== 'all' || filters.product !== 'all'
  return (
    <div className="flex flex-wrap items-center gap-3">
      <select className={select} value={filters.region} onChange={(e) => onChange({ ...filters, region: e.target.value })}>
        <option value="all">Toutes les régions</option>
        {regions.map((r) => <option key={r}>{r}</option>)}
      </select>
      <select className={select} value={filters.product} onChange={(e) => onChange({ ...filters, product: e.target.value })}>
        <option value="all">Tous les produits</option>
        {products.map((p) => <option key={p}>{p}</option>)}
      </select>
      {active && (
        <button
          onClick={() => onChange({ region: 'all', product: 'all' })}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Réinitialiser
        </button>
      )}
    </div>
  )
}