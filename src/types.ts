export interface Sale {
  id: string
  date: string // ISO (AAAA-MM-JJ)
  region: string
  product: string
  amount: number
  units: number
}

export type SaleInput = Omit<Sale, 'id'>

export interface Filters {
  region: string // 'all' ou nom de la région
  product: string
}

export interface WeekPoint {
  date: string
  label: string
  total: number
}

export type AlertLevel = 'danger' | 'warning' | 'success'

export interface AlertItem {
  level: AlertLevel
  title: string
  detail: string
}