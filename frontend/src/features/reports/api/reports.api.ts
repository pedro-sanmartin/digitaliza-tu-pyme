import { http, type DownloadedFile } from '@/app/http'

/** Contrato de `GET /api/v1/reports/sales` y `GET /api/v1/reports/sales.csv` (spec 3C-1; Swagger en `/api/v1/docs/`). */

export const API_PERIODS = ['7d', '30d', 'month', 'last_month', 'custom'] as const
export type ApiPeriod = (typeof API_PERIODS)[number]
export type ReportChannel = 'tienda_fisica' | 'web' | 'whatsapp'
export type Granularity = 'day' | 'week' | 'month'

export interface SeriesPoint {
  /** `AAAA-MM-DD` en la hora de Chile, ambos incluidos. */
  start: string
  end: string
  totalClp: number
  orders: number
}

export interface SalesReport {
  period: { key: ApiPeriod; from: string; to: string; days: number }
  plan: { name: string; advancedReports: boolean }
  summary: {
    salesClp: number
    orders: number
    averageTicketClp: number | null
    topProduct: { name: string; units: number } | null
  }
  series: { granularity: Granularity; points: SeriesPoint[] }
  topProducts: { productId: string; name: string; units: number; totalClp: number }[]
  /** Solo con el Plan Emprendedor. */
  comparison: { from: string; to: string; salesClp: number; changePercent: number | null } | null
  /** Solo con el Plan Emprendedor; porcentajes enteros que suman 100 (o 0). */
  channels: { channel: ReportChannel; orders: number; totalClp: number; percent: number }[] | null
}

export interface ReportRequest {
  period: ApiPeriod
  from?: string
  to?: string
}

export function reportQuery(request: ReportRequest): string {
  const search = new URLSearchParams({ period: request.period })
  if (request.period === 'custom') {
    if (request.from) search.set('from', request.from)
    if (request.to) search.set('to', request.to)
  }
  return `?${search.toString()}`
}

export const reportsApi = {
  sales: (request: ReportRequest): Promise<SalesReport> => http.get(`/reports/sales${reportQuery(request)}`),
  exportCsv: (request: ReportRequest): Promise<DownloadedFile> => http.download(`/reports/sales.csv${reportQuery(request)}`),
}
