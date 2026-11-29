import { useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import type { Sale, SaleInput } from '../types'
import { fmtDate, fmtMoney, fmtNum, uniqueValues } from '../lib/analytics'
import SaleModal from '../components/SaleModal'

type SortKey = 'date' | 'region' | 'product' | 'amount' | 'units'

interface Props {
  sales: Sale[]
  onCreate: (v: SaleInput) => void
  onUpdate: (id: string, v: SaleInput) => void
  onDelete: (id: string) => void
  onImport: (rows: SaleInput[]) => void
  onReset: () => void
}

const PAGE_SIZE = 10

const COLUMNS: { key: SortKey; label: string; right?: boolean }[] = [
  { key: 'date', label: 'Date' },
  { key: 'region', label: 'Région' },
  { key: 'product', label: 'Produit' },
  { key: 'amount', label: 'Montant', right: true },
  { key: 'units', label: 'Unités', right: true },
]

function toIso(raw: string): string | null {
  const s = raw.trim()
  let iso = s
  const fr = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)
  if (fr) iso = `${fr[3]}-${fr[2].padStart(2, '0')}-${fr[1].padStart(2, '0')}`
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(new Date(iso).getTime())) return null
  return iso
}

// Format attendu : date;région;produit;montant;unités (séparateur ; , ou tabulation)
function parseCsv(text: string): { rows: SaleInput[]; skipped: number } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  const rows: SaleInput[] = []
  let skipped = 0
  lines.forEach((line, i) => {
    const sep = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ','
    const c = line.split(sep).map((x) => x.trim())
    const date = c.length >= 5 ? toIso(c[0]) : null
    const amount = Number((c[3] ?? '').replace(/\s/g, '').replace(',', '.'))
    const units = Number((c[4] ?? '').replace(/\s/g, ''))
    if (!date || !c[1] || !c[2] || !Number.isFinite(amount) || amount <= 0 || !Number.isInteger(units) || units < 0) {
      if (i > 0 || date) skipped++ // la 1re ligne peut être un en-tête
      return
    }
    rows.push({ date, region: c[1], product: c[2], amount: Math.round(amount), units })
  })
  return { rows, skipped }
}

export default function Sales({ sales, onCreate, onUpdate, onDelete, onImport, onReset }: Props) {
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('date')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Sale | 'new' | null>(null)
  const [toDelete, setToDelete] = useState<Sale | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const fileRef = useRef<HTMLInputElement>(null)

  const regions = useMemo(() => uniqueValues(sales, 'region'), [sales])
  const products = useMemo(() => uniqueValues(sales, 'product'), [sales])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? sales.filter((s) => `${s.date} ${fmtDate(s.date)} ${s.region} ${s.product}`.toLowerCase().includes(q))
      : sales
    return [...list].sort((a, b) => {
      const x = a[sortKey]
      const y = b[sortKey]
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')
      return sortDir === 'asc' ? r : -r
    })
  }, [sales, query, sortKey, sortDir])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  const visible = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const total = rows.reduce((t, s) => t + s.amount, 0)

  function notify(msg: string) {
    setToast(msg)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), 3500)
  }

  function sortBy(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir(key === 'date' || key === 'amount' || key === 'units' ? 'desc' : 'asc')
    }
  }

  function save(v: SaleInput) {
    if (editing && editing !== 'new') {
      onUpdate(editing.id, v)
      notify('Vente modifiée.')
    } else {
      onCreate(v)
      notify('Vente ajoutée.')
    }
    setEditing(null)
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const { rows: imported, skipped } = parseCsv(await file.text())
    if (!imported.length) {
      notify('Aucune ligne valide. Format attendu : date;région;produit;montant;unités')
      return
    }
    onImport(imported)
    notify(`${imported.length} ligne(s) importée(s)${skipped ? `, ${skipped} ignorée(s)` : ''}.`)
  }

  return (
    <div className="space-y-4">
      {/* Barre d'outils */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
            placeholder="Rechercher (région, produit, date)…"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".csv,.txt" onChange={onFile} className="hidden" />
          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" strokeWidth={1.75} />
            Importer CSV
          </button>
          <button
            onClick={() => {
              if (window.confirm('Remplacer toutes les données par les données de démonstration ?')) {
                onReset()
                notify('Données de démonstration restaurées.')
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
            Réinitialiser
          </button>
          <button
            onClick={() => setEditing('new')}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Nouvelle vente
          </button>
        </div>
      </div>

      {/* Tableau */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 text-xs text-slate-500">
          <span>
            {fmtNum(rows.length)} enregistrement{rows.length > 1 ? 's' : ''}
            {query && ` sur ${fmtNum(sales.length)}`}
          </span>
          <span className="tabular-nums">Total affiché : {fmtMoney(total)}</span>
        </div>

        {rows.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <p className="font-medium text-slate-900">{sales.length === 0 ? 'Aucune vente enregistrée' : 'Aucun résultat'}</p>
            <p className="mt-1 text-sm text-slate-500">
              {sales.length === 0 ? 'Ajoutez une vente ou importez un fichier CSV.' : 'Modifiez votre recherche.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  {COLUMNS.map((c) => (
                    <th key={c.key} className={`px-5 py-2.5 font-medium ${c.right ? 'text-right' : 'text-left'}`}>
                      <button
                        onClick={() => sortBy(c.key)}
                        className={`inline-flex items-center gap-1 hover:text-slate-800 ${c.right ? 'flex-row-reverse' : ''}`}
                      >
                        {c.label}
                        {sortKey === c.key &&
                          (sortDir === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />)}
                      </button>
                    </th>
                  ))}
                  <th className="w-24 px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 tabular-nums text-slate-600">{fmtDate(s.date)}</td>
                    <td className="px-5 py-3 text-slate-800">{s.region}</td>
                    <td className="px-5 py-3 text-slate-800">{s.product}</td>
                    <td className="px-5 py-3 text-right font-medium tabular-nums text-slate-900">{fmtMoney(s.amount)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-600">{fmtNum(s.units)}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => setEditing(s)}
                          aria-label="Modifier"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                        >
                          <Pencil className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                        <button
                          onClick={() => setToDelete(s)}
                          aria-label="Supprimer"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
            <span>
              Page {current} sur {pages}
            </span>
            <div className="flex gap-1">
              <button
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
                aria-label="Page précédente"
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                disabled={current === pages}
                onClick={() => setPage(current + 1)}
                aria-label="Page suivante"
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-400">
        Import CSV : une ligne par vente au format <code className="rounded bg-slate-100 px-1">date;région;produit;montant;unités</code>{' '}
        (date AAAA-MM-JJ ou JJ/MM/AAAA).
      </p>

      {/* Formulaire */}
      {editing && (
        <SaleModal
          sale={editing === 'new' ? null : editing}
          regions={regions}
          products={products}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}

      {/* Confirmation de suppression */}
      {toDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && setToDelete(null)}
        >
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">Supprimer cette vente ?</h2>
            <p className="mt-2 text-sm text-slate-500">
              {fmtDate(toDelete.date)} · {toDelete.region} · {toDelete.product} · {fmtMoney(toDelete.amount)}
              <br />
              Cette action est définitive.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
                Annuler
              </button>
              <button
                onClick={() => {
                  onDelete(toDelete.id)
                  setToDelete(null)
                  notify('Vente supprimée.')
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notification */}
      {toast && (
        <div className="fixed bottom-20 right-6 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  )
}