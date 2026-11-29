import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { X } from 'lucide-react'
import type { Sale, SaleInput } from '../types'

interface Props {
  sale: Sale | null // null = nouvelle vente
  regions: string[]
  products: string[]
  onSave: (v: SaleInput) => void
  onClose: () => void
}

const input =
  'w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:ring-2'
const ok = 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-100'
const bad = 'border-red-400 focus:border-red-500 focus:ring-red-100'

export default function SaleModal({ sale, regions, products, onSave, onClose }: Props) {
  const [date, setDate] = useState(sale?.date ?? new Date().toISOString().slice(0, 10))
  const [region, setRegion] = useState(sale?.region ?? '')
  const [product, setProduct] = useState(sale?.product ?? '')
  const [amount, setAmount] = useState(sale ? String(sale.amount) : '')
  const [units, setUnits] = useState(sale ? String(sale.units) : '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function submit(e: FormEvent) {
    e.preventDefault()
    const err: Record<string, string> = {}
    const amountN = Number(amount.replace(',', '.'))
    const unitsN = Number(units)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(date).getTime())) err.date = 'Date invalide.'
    if (!region.trim()) err.region = 'La région est obligatoire.'
    if (!product.trim()) err.product = 'Le produit est obligatoire.'
    if (!Number.isFinite(amountN) || amountN <= 0) err.amount = 'Saisissez un montant supérieur à 0.'
    if (units.trim() === '' || !Number.isInteger(unitsN) || unitsN < 0) err.units = 'Saisissez un nombre entier (0 ou plus).'
    setErrors(err)
    if (Object.keys(err).length) return
    onSave({ date, region: region.trim(), product: product.trim(), amount: Math.round(amountN), units: unitsN })
  }

  const field = (key: string) => (errors[key] ? bad : ok)
  const Err = ({ k }: { k: string }) =>
    errors[k] ? <p className="mt-1 text-xs text-red-600">{errors[k]}</p> : null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form onSubmit={submit} noValidate className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {sale ? 'Modifier la vente' : 'Nouvelle vente'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 p-5">
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${input} ${field('date')}`} />
            <Err k="date" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Région</label>
            <input list="regions-list" value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Ex. Tunis" className={`${input} ${field('region')}`} />
            <datalist id="regions-list">{regions.map((r) => <option key={r} value={r} />)}</datalist>
            <Err k="region" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Produit</label>
            <input list="products-list" value={product} onChange={(e) => setProduct(e.target.value)} placeholder="Ex. Ordinateurs" className={`${input} ${field('product')}`} />
            <datalist id="products-list">{products.map((p) => <option key={p} value={p} />)}</datalist>
            <Err k="product" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Montant (TND)</label>
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={`${input} ${field('amount')}`} />
            <Err k="amount" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Unités vendues</label>
            <input inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value)} placeholder="0" className={`${input} ${field('units')}`} />
            <Err k="units" />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
            Annuler
          </button>
          <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            {sale ? 'Enregistrer' : 'Ajouter'}
          </button>
        </div>
      </form>
    </div>
  )
}