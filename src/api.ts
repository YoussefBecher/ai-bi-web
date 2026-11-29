import type { Sale, SaleInput } from './types'

const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    })
  } catch {
    throw new Error('Impossible de joindre l’API. Vérifie que le serveur FastAPI est lancé.')
  }

  if (!res.ok) {
    let detail = `Erreur ${res.status}`
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') detail = body.detail
    } catch {
      // corps non JSON : on garde le message par défaut
    }
    throw new Error(detail)
  }

  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}

export const fetchSales = () => request<Sale[]>('/sales')

export const createSale = (v: SaleInput) =>
  request<Sale>('/sales', { method: 'POST', body: JSON.stringify(v) })

export const createSalesBulk = (rows: SaleInput[]) =>
  request<Sale[]>('/sales/bulk', { method: 'POST', body: JSON.stringify(rows) })

export const updateSale = (id: string, v: SaleInput) =>
  request<Sale>(`/sales/${id}`, { method: 'PUT', body: JSON.stringify(v) })

export const deleteSale = (id: string) => request<void>(`/sales/${id}`, { method: 'DELETE' })

export const deleteAllSales = () => request<void>('/sales?confirm=true', { method: 'DELETE' })
