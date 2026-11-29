import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart3, Bell, Database, LayoutDashboard, MessageSquare, TrendingUp } from 'lucide-react'
import type { Filters, Sale, SaleInput } from './types'
import { generateSales } from './data'
import {
  createSale,
  createSalesBulk,
  deleteAllSales,
  deleteSale,
  fetchSales,
  updateSale,
} from './api'
import { applyFilters, computeAlerts, uniqueValues } from './lib/analytics'
import FiltersBar from './components/FiltersBar'
import ExportButtons from './components/ExportButtons'
import Dashboard from './pages/Dashboard'
import SalesPage from './components/Sales'
import Forecast from './pages/Forecast'
import Assistant from './pages/Assistant'
import Alerts from './pages/Alerts'

const TABS = [
  { id: 'dashboard', label: 'Tableau de bord', short: 'Tableau', desc: 'Vue d’ensemble des ventes et des indicateurs clés.', icon: LayoutDashboard },
  { id: 'sales', label: 'Ventes', short: 'Ventes', desc: 'Saisie, modification et suppression des enregistrements.', icon: Database },
  { id: 'forecast', label: 'Prévisions', short: 'Prévisions', desc: 'Projection du chiffre d’affaires sur 8 semaines.', icon: TrendingUp },
  { id: 'assistant', label: 'Assistant', short: 'Assistant', desc: 'Interrogez vos données en langage naturel.', icon: MessageSquare },
  { id: 'alerts', label: 'Alertes', short: 'Alertes', desc: 'Variations notables sur les 4 dernières semaines.', icon: Bell },
] as const
type TabId = (typeof TABS)[number]['id']

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Une erreur est survenue.')

export default function App() {
  const [tab, setTab] = useState<TabId>('dashboard')
  const [sales, setSales] = useState<Sale[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [filters, setFilters] = useState<Filters>({ region: 'all', product: 'all' })

  // Chargement initial depuis l'API FastAPI
  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setSales(await fetchSales())
    } catch (e) {
      setLoadError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Exécute une action sur l'API et affiche l'erreur éventuelle sans planter l'application
  const guard = async (action: () => Promise<void>) => {
    try {
      await action()
      setNotice(null)
    } catch (e) {
      setNotice(errorMessage(e))
    }
  }

  const create = (v: SaleInput) =>
    guard(async () => {
      const created = await createSale(v)
      setSales((s) => [created, ...s])
    })

  const update = (id: string, v: SaleInput) =>
    guard(async () => {
      const updated = await updateSale(id, v)
      setSales((s) => s.map((x) => (x.id === id ? updated : x)))
    })

  const remove = (id: string) =>
    guard(async () => {
      await deleteSale(id)
      setSales((s) => s.filter((x) => x.id !== id))
    })

  const importRows = (rows: SaleInput[]) =>
    guard(async () => {
      const created = await createSalesBulk(rows)
      setSales((s) => [...created, ...s])
    })

  // Réinitialiser : vide la base puis recharge les données de démonstration
  const reset = () =>
    guard(async () => {
      await deleteAllSales()
      const demo: SaleInput[] = generateSales().map(({ date, region, product, amount, units }) => ({
        date,
        region,
        product,
        amount,
        units,
      }))
      setSales(await createSalesBulk(demo))
    })

  const regions = useMemo(() => uniqueValues(sales, 'region'), [sales])
  const products = useMemo(() => uniqueValues(sales, 'product'), [sales])

  // Si une valeur filtrée n'existe plus (ex. dernière vente supprimée), on revient à « tous »
  const safeFilters: Filters = {
    region: filters.region === 'all' || regions.includes(filters.region) ? filters.region : 'all',
    product: filters.product === 'all' || products.includes(filters.product) ? filters.product : 'all',
  }

  const filtered = useMemo(() => applyFilters(sales, safeFilters), [sales, safeFilters.region, safeFilters.product]) // eslint-disable-line react-hooks/exhaustive-deps
  const alertCount = useMemo(
    () => computeAlerts(sales).filter((a) => a.level !== 'success').length,
    [sales],
  )
  const show = (id: TabId) => (tab === id ? '' : 'hidden') // pages gardées montées : filtres et chat conservés
  const current = TABS.find((t) => t.id === tab)!
  const withFilters = tab === 'dashboard' || tab === 'forecast' || tab === 'assistant'
  const withExport = tab === 'dashboard' || tab === 'forecast' || tab === 'alerts'

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Chargement des données…</div>
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="max-w-md text-sm text-red-700">{loadError}</p>
        <button
          onClick={load}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Réessayer
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen md:flex">
      {/* Barre latérale */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-slate-900 p-4 md:flex">
        <div className="mb-8 flex items-center gap-3 px-2 pt-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-white">AI BI Assistant</div>
            <div className="text-xs text-slate-400">Pilotage des ventes</div>
          </div>
        </div>
        <nav className="space-y-1">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = tab === t.id
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                  active ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                <span className="flex-1">{t.label}</span>
                {t.id === 'alerts' && alertCount > 0 && (
                  <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                    {alertCount}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </aside>

      {/* Contenu */}
      <main className="mx-auto w-full max-w-[1200px] flex-1 space-y-6 px-4 py-6 pb-24 md:px-10 md:py-8">
        {notice && (
          <div className="flex items-start justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{notice}</span>
            <button onClick={() => setNotice(null)} className="shrink-0 font-medium hover:underline">
              Fermer
            </button>
          </div>
        )}

        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{current.label}</h1>
            <p className="mt-1 text-sm text-slate-500">{current.desc}</p>
          </div>
          {withExport && <ExportButtons sales={filtered} filters={safeFilters} />}
        </header>

        {withFilters && (
          <FiltersBar filters={safeFilters} regions={regions} products={products} onChange={setFilters} />
        )}

        <div className={show('dashboard')}><Dashboard sales={filtered} /></div>
        <div className={show('sales')}>
          <SalesPage sales={sales} onCreate={create} onUpdate={update} onDelete={remove} onImport={importRows} onReset={reset} />
        </div>
        <div className={show('forecast')}><Forecast sales={filtered} /></div>
        <div className={show('assistant')}><Assistant sales={filtered} /></div>
        <div className={show('alerts')}><Alerts sales={sales} /></div>
      </main>

      {/* Barre du bas (téléphone) */}
      <nav className="fixed inset-x-0 bottom-0 flex border-t border-slate-200 bg-white md:hidden">
        {TABS.map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${
                tab === t.id ? 'font-semibold text-indigo-600' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={1.75} />
              {t.short}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
