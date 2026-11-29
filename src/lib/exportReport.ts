import type { Filters, Sale } from '../types'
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

// Les espaces insécables fines (format fr-FR) s'affichent mal dans jsPDF
const clean = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ')
const money = (n: number) => clean(fmtMoney(n))
const stamp = () => new Date().toISOString().slice(0, 10)
const longDate = () =>
  new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })

const LEVEL_LABEL = { danger: 'Critique', warning: 'À surveiller', success: 'Positif' } as const

function scopeLabel(f: Filters) {
  const region = f.region === 'all' ? 'toutes les régions' : f.region
  const product = f.product === 'all' ? 'tous les produits' : f.product
  return `Périmètre : ${region} · ${product}`
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/* ------------------------------------------------------------------ PDF */

export async function exportPdf(sales: Sale[], filters: Filters) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const M = 15
  const k = computeKpis(sales)
  const series = weeklySeries(sales)
  const byProduct = totalsBy(sales, 'product')
  const byRegion = totalsBy(sales, 'region')
  const alerts = computeAlerts(sales)
  const f = forecast(series)
  const share = (n: number, all: number) => `${((n / (all || 1)) * 100).toFixed(1).replace('.', ',')} %`

  // En-tête
  doc.setFillColor(15, 23, 42)
  doc.rect(0, 0, W, 28, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.text('Rapport de ventes', M, 13)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(203, 213, 225)
  doc.text('AI BI Assistant', M, 20)
  doc.text(`Généré le ${longDate()}`, W - M, 13, { align: 'right' })
  doc.text(clean(scopeLabel(filters)), W - M, 20, { align: 'right' })

  // Cartes KPI
  const kpis = [
    { label: "Chiffre d'affaires", value: clean(fmtCompact(k.total)) },
    { label: 'Unités vendues', value: clean(fmtNum(k.units)) },
    { label: 'Croissance (4 sem.)', value: k.growth === null ? '-' : clean(fmtPct(k.growth)) },
    { label: 'Meilleur produit', value: k.best },
  ]
  const gap = 4
  const cw = (W - 2 * M - 3 * gap) / 4
  kpis.forEach((c, i) => {
    const x = M + i * (cw + gap)
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, 36, cw, 22, 2, 2)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(c.label, x + 4, 43)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(15, 23, 42)
    doc.text(c.value, x + 4, 52)
  })

  let y = 70
  const ensure = (need: number) => {
    if (y + need > 280) {
      doc.addPage()
      y = 20
    }
  }
  const title = (t: string) => {
    ensure(30)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(15, 23, 42)
    doc.text(clean(t), M, y)
    y += 5
  }
  const table = (head: string[], body: string[][], right: number[] = []) => {
    autoTable(doc, {
      startY: y,
      head: [head],
      body: body.map((r) => r.map(clean)),
      margin: { left: M, right: M },
      styles: { fontSize: 9, cellPadding: 2.2, textColor: [51, 65, 85], lineColor: [226, 232, 240] },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: Object.fromEntries(right.map((i) => [i, { halign: 'right' as const }])),
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9
  }

  // Courbe hebdomadaire
  title('Évolution hebdomadaire du chiffre d’affaires')
  if (series.length >= 2) {
    const x0 = M + 12
    const x1 = W - M
    const h = 42
    const yTop = y + 2
    const yb = yTop + h
    const max = Math.max(...series.map((p) => p.total))
    const unit = max > 20000 ? 10000 : 1000
    const top = Math.max(unit, Math.ceil(max / unit) * unit)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(148, 163, 184)
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.2)
    for (let i = 0; i <= 4; i++) {
      const gy = yb - (h * i) / 4
      doc.line(x0, gy, x1, gy)
      doc.text(`${Math.round((top * i) / 4000)}k`, x0 - 2, gy + 1, { align: 'right' })
    }
    const px = (i: number) => x0 + ((x1 - x0) * i) / (series.length - 1)
    const py = (v: number) => yb - (h * v) / top
    doc.setDrawColor(79, 70, 229)
    doc.setLineWidth(0.6)
    for (let i = 1; i < series.length; i++) {
      doc.line(px(i - 1), py(series[i - 1].total), px(i), py(series[i].total))
    }
    const mid = Math.floor(series.length / 2)
    doc.setTextColor(148, 163, 184)
    doc.text(series[0].label, px(0), yb + 4, { align: 'left' })
    doc.text(series[mid].label, px(mid), yb + 4, { align: 'center' })
    doc.text(series[series.length - 1].label, px(series.length - 1), yb + 4, { align: 'right' })
    y = yb + 13
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(100, 116, 139)
    doc.text('Pas assez de données pour tracer la courbe.', M, y + 4)
    y += 12
  }

  // Classements
  title('Chiffre d’affaires par produit')
  table(
    ['Produit', 'CA', 'Part'],
    byProduct.map((r) => [r.name, money(r.total), share(r.total, k.total)]),
    [1, 2],
  )

  title('Chiffre d’affaires par région')
  table(
    ['Région', 'CA', 'Part'],
    byRegion.map((r) => [r.name, money(r.total), share(r.total, k.total)]),
    [1, 2],
  )

  // Prévision
  title('Prévision à 8 semaines')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(51, 65, 85)
  if (f.points.length) {
    const trend = `${f.slope >= 0 ? '+' : ''}${money(f.slope)} / semaine`
    const lines = doc.splitTextToSize(
      clean(`CA prévu : ${money(f.next)} (régression linéaire, tendance ${trend}).`),
      W - 2 * M,
    )
    doc.text(lines, M, y + 1)
    y += lines.length * 5 + 8
  } else {
    doc.text('Pas assez de données pour établir une prévision.', M, y + 1)
    y += 12
  }

  // Alertes
  title('Alertes')
  if (alerts.length) {
    table(
      ['Niveau', 'Indicateur', 'Détail'],
      alerts.map((a) => [LEVEL_LABEL[a.level], a.title, a.detail]),
    )
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(51, 65, 85)
    doc.text('Aucune alerte : les indicateurs sont stables.', M, y + 1)
    y += 10
  }

  // Pied de page
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(148, 163, 184)
    doc.text(`Page ${i} / ${pages}`, W / 2, 291, { align: 'center' })
    doc.text('AI BI Assistant', M, 291)
  }

  doc.save(`rapport-ventes-${stamp()}.pdf`)
}

/* ---------------------------------------------------------------- Excel */

export async function exportExcel(sales: Sale[], filters: Filters) {
  const mod = (await import('exceljs')) as unknown as { default: typeof import('exceljs') }
  const wb = new mod.default.Workbook()
  wb.creator = 'AI BI Assistant'
  wb.created = new Date()

  const k = computeKpis(sales)
  const series = weeklySeries(sales)
  const byProduct = totalsBy(sales, 'product')
  const byRegion = totalsBy(sales, 'region')
  const alerts = computeAlerts(sales)
  const f = forecast(series)
  const MONEY = '#,##0 "TND"'

  const styleHeader = (row: import('exceljs').Row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } }
    row.alignment = { vertical: 'middle' }
  }

  // Synthèse
  const s = wb.addWorksheet('Synthèse')
  s.columns = [{ width: 30 }, { width: 22 }, { width: 34 }]
  s.getCell('A1').value = 'Rapport de ventes'
  s.getCell('A1').font = { bold: true, size: 16 }
  s.getCell('A2').value = `Généré le ${longDate()}`
  s.getCell('A3').value = scopeLabel(filters)
  s.getCell('A2').font = s.getCell('A3').font = { color: { argb: 'FF64748B' } }
  const head = s.getRow(5)
  head.values = ['Indicateur', 'Valeur', 'Détail']
  styleHeader(head)
  const rows: [string, number | string, string, string?][] = [
    ["Chiffre d'affaires", k.total, `${money(k.avgWeek)} / semaine`, MONEY],
    ['Unités vendues', k.units, `Prix moyen par unité ${money(k.avgBasket)}`, '#,##0'],
    ['Croissance (4 sem.)', k.growth === null ? '-' : k.growth / 100, 'vs 4 semaines précédentes', '0.0%'],
    ['Meilleur produit', k.best, 'Selon le chiffre d’affaires'],
    ['CA prévu (8 semaines)', f.points.length ? f.next : '-', 'Régression linéaire', MONEY],
  ]
  rows.forEach((r, i) => {
    const row = s.getRow(6 + i)
    row.values = [r[0], r[1], r[2]]
    if (r[3]) row.getCell(2).numFmt = r[3]
    row.getCell(2).alignment = { horizontal: 'right' }
  })

  // Hebdomadaire
  const w = wb.addWorksheet('Hebdomadaire')
  w.columns = [
    { header: 'Semaine', key: 'date', width: 16 },
    { header: 'CA', key: 'total', width: 18 },
  ]
  styleHeader(w.getRow(1))
  series.forEach((p) => w.addRow({ date: new Date(p.date), total: p.total }))
  w.getColumn('date').numFmt = 'dd/mm/yyyy'
  w.getColumn('total').numFmt = MONEY
  w.views = [{ state: 'frozen', ySplit: 1 }]

  // Produits et régions
  const breakdown = (name: string, label: string, data: { name: string; total: number }[]) => {
    const ws = wb.addWorksheet(name)
    ws.columns = [
      { header: label, key: 'name', width: 24 },
      { header: 'CA', key: 'total', width: 18 },
      { header: 'Part', key: 'share', width: 12 },
    ]
    styleHeader(ws.getRow(1))
    data.forEach((r) => ws.addRow({ name: r.name, total: r.total, share: r.total / (k.total || 1) }))
    ws.getColumn('total').numFmt = MONEY
    ws.getColumn('share').numFmt = '0.0%'
  }
  breakdown('Produits', 'Produit', byProduct)
  breakdown('Régions', 'Région', byRegion)

  // Alertes
  const a = wb.addWorksheet('Alertes')
  a.columns = [
    { header: 'Niveau', key: 'level', width: 16 },
    { header: 'Indicateur', key: 'title', width: 36 },
    { header: 'Détail', key: 'detail', width: 70 },
  ]
  styleHeader(a.getRow(1))
  alerts.forEach((x) => a.addRow({ level: LEVEL_LABEL[x.level], title: x.title, detail: x.detail }))

  // Données brutes
  const d = wb.addWorksheet('Données')
  d.columns = [
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Région', key: 'region', width: 16 },
    { header: 'Produit', key: 'product', width: 18 },
    { header: 'Montant', key: 'amount', width: 16 },
    { header: 'Unités', key: 'units', width: 10 },
  ]
  styleHeader(d.getRow(1))
  sales.forEach((x) =>
    d.addRow({ date: new Date(x.date), region: x.region, product: x.product, amount: x.amount, units: x.units }),
  )
  d.getColumn('date').numFmt = 'dd/mm/yyyy'
  d.getColumn('amount').numFmt = MONEY
  d.views = [{ state: 'frozen', ySplit: 1 }]
  d.autoFilter = { from: 'A1', to: 'E1' }

  const buffer = await wb.xlsx.writeBuffer()
  download(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `rapport-ventes-${stamp()}.xlsx`,
  )
}
