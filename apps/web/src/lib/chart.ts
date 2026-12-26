import type { DailyInsight, MetricInsights } from '@adspro/types'

/** Estilo comum dos gráficos, sempre pelas cores do tema (claro e escuro). */
export const AXIS = {
  tick: { fontSize: 11, fill: 'hsl(var(--muted-foreground))' },
  axisLine: false,
  tickLine: false,
} as const
export const GRID = { stroke: 'hsl(var(--border))', vertical: false } as const
export const TOOLTIP = {
  contentStyle: {
    background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8,
    fontSize: 12, color: 'hsl(var(--popover-foreground))', boxShadow: '0 8px 24px hsl(0 0% 0% / 0.18)',
  },
  labelStyle: { color: 'hsl(var(--muted-foreground))', marginBottom: 2 },
  cursor: { stroke: 'hsl(var(--muted-foreground) / 0.5)' },
} as const

const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
export const fmtEixo = (v: number) => compacto.format(v)
/** "2026-12-26" vira "26/12". */
export const fmtDia = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

const div = (a: number, b: number, k = 1) => (b > 0 ? (a / b) * k : null)

/**
 * Evolução diária de uma métrica. Taxas e custos são recalculados por dia;
 * null = dia sem base para a conta. Devolve null se a Meta não traz a métrica por dia.
 */
export function serieDiaria(key: keyof MetricInsights, dias: DailyInsight[]): (number | null)[] | null {
  // Mesma regra do total do período: compras quando existem, senão leads.
  const temCompra = dias.some((d) => d.purchases > 0)
  const resultado = (d: DailyInsight) => (temCompra ? d.purchases : d.leads) ?? 0
  const calc: Partial<Record<keyof MetricInsights, (d: DailyInsight) => number | null>> = {
    spend: (d) => d.spend,
    impressions: (d) => d.impressions,
    clicks: (d) => d.clicks,
    reach: (d) => d.reach ?? null,
    purchases: (d) => d.purchases,
    purchaseValue: (d) => d.purchaseValue,
    leads: (d) => d.leads,
    conversations: (d) => d.conversations ?? null,
    results: resultado,
    roas: (d) => div(d.purchaseValue, d.spend),
    costPerResult: (d) => div(d.spend, resultado(d)),
    costPerLead: (d) => div(d.spend, d.leads),
    costPerPurchase: (d) => div(d.spend, d.purchases),
    costPerConversation: (d) => div(d.spend, d.conversations),
    ticketAverage: (d) => div(d.purchaseValue, d.purchases),
    ctr: (d) => div(d.clicks, d.impressions, 100),
    cpc: (d) => div(d.spend, d.clicks),
    cpm: (d) => div(d.spend, d.impressions, 1000),
    frequency: (d) => div(d.impressions, d.reach),
  }
  const f = calc[key]
  if (!f) return null
  const serie = dias.map(f)
  return serie.filter((v) => v != null).length > 1 ? serie : null
}
