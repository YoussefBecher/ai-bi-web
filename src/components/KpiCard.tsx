import type { LucideIcon } from 'lucide-react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'

interface Props {
  label: string
  value: string
  sub?: string
  icon: LucideIcon
  delta?: number | null
}

export default function KpiCard({ label, value, sub, icon: Icon, delta }: Props) {
  const up = (delta ?? 0) >= 0
  return (
    <div className="flex h-[132px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-slate-500">{label}</span>
        <Icon className="h-[18px] w-[18px] text-slate-400" strokeWidth={1.75} />
      </div>
      <div>
        <div className="truncate text-[26px] font-semibold leading-none tracking-tight text-slate-900 tabular-nums">
          {value}
        </div>
        <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-500">
          {delta != null && (
            <span
              className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium ${
                up ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
              }`}
            >
              {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {Math.abs(delta).toFixed(1).replace('.', ',')} %
            </span>
          )}
          {sub && <span className="truncate">{sub}</span>}
        </div>
      </div>
    </div>
  )
}