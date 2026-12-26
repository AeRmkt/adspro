import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getDemographics, type DemographicBreakdown } from '../services/api'
import { useDashboardStore } from '../store/dashboardStore'
import { Skeleton } from './ui/Skeleton'
import { MagicCard } from './ui/MagicCard'
import { Segmented } from './ui/Segmented'
import { fmtBRL, fmtNumber } from '../lib/format'

const GENDER_LABEL: Record<string, string> = { male: 'Homens', female: 'Mulheres', unknown: 'Não informado' }

type MetricKey = 'spend' | 'results'
const METRIC_TABS: { key: MetricKey; label: string; fmt: (v: number) => string }[] = [
  { key: 'spend', label: 'Investido', fmt: fmtBRL },
  { key: 'results', label: 'Resultados', fmt: fmtNumber },
]
const BD_TABS: { key: DemographicBreakdown; label: string }[] = [
  { key: 'age', label: 'Idade' },
  { key: 'gender', label: 'Gênero' },
  { key: 'age_gender', label: 'Idade + Gênero' },
]

export function DemographicsCard() {
  const { selectedAccountId, dateRange } = useDashboardStore()
  const [metric, setMetric] = useState<MetricKey>('spend')
  const [breakdown, setBreakdown] = useState<DemographicBreakdown>('age')

  const { data, isLoading } = useQuery({
    queryKey: ['demographics', selectedAccountId, dateRange.from, dateRange.to, breakdown],
    queryFn: () => getDemographics(selectedAccountId!, dateRange.from, dateRange.to, breakdown),
    enabled: !!selectedAccountId,
    staleTime: 5 * 60 * 1000,
  })

  const fmt = METRIC_TABS.find((t) => t.key === metric)!.fmt
  const rows = (data ?? [])
    .map((r) => ({ label: breakdown === 'gender' ? (GENDER_LABEL[r.key] ?? r.key) : r.key, value: r[metric] }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
  const max = Math.max(1, ...rows.map((r) => r.value))

  return (
    <MagicCard className="glass-card h-full">
      <div className="flex items-center justify-between gap-2 px-5 py-4 flex-wrap">
        <h2 className="text-sm font-semibold">Dados demográficos</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Dividir por" options={BD_TABS} value={breakdown} onChange={setBreakdown} />
          <Segmented label="Medir por" options={METRIC_TABS} value={metric} onChange={setMetric} />
        </div>
      </div>

      <div className="space-y-3 px-5 pb-5">
        {isLoading ? (
          [...Array(5)].map((_, i) => <Skeleton key={i} className="h-7 w-full" />)
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">Sem dados demográficos no período.</p>
        ) : (
          rows.map((r) => (
            <div key={r.label} className="flex items-center gap-3">
              <span className="w-28 flex-shrink-0 truncate text-xs text-muted-foreground">{r.label}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
                  style={{ width: `${(r.value / max) * 100}%` }}
                />
              </div>
              <span className="w-24 flex-shrink-0 text-right text-xs font-medium tabular-nums">{fmt(r.value)}</span>
            </div>
          ))
        )}
      </div>
    </MagicCard>
  )
}
