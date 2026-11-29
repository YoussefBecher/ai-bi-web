import { useState } from 'react'
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react'
import type { Filters, Sale } from '../types'
import { exportExcel, exportPdf } from '../lib/exportReport'

interface Props {
  sales: Sale[]
  filters: Filters
}

const btn =
  'inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60'

export default function ExportButtons({ sales, filters }: Props) {
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null)

  async function run(kind: 'pdf' | 'xlsx') {
    setBusy(kind)
    try {
      if (kind === 'pdf') await exportPdf(sales, filters)
      else await exportExcel(sales, filters)
    } catch (e) {
      console.error(e)
      alert('L’export a échoué. Ouvrez la console du navigateur (F12) pour voir le détail.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-2">
      <button className={btn} disabled={busy !== null || sales.length === 0} onClick={() => run('pdf')}>
        {busy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4 text-red-500" strokeWidth={1.75} />}
        PDF
      </button>
      <button className={btn} disabled={busy !== null || sales.length === 0} onClick={() => run('xlsx')}>
        {busy === 'xlsx' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />}
        Excel
      </button>
    </div>
  )
}