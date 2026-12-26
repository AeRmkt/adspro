import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDailyInsights } from '../hooks/useDailyInsights'
import { useMetrics } from '../hooks/useMetrics'
import { AXIS, fmtDia, fmtEixo, GRID, serieDiaria, TOOLTIP } from '../lib/chart'
import { calcDelta } from '../lib/format'
import { METRIC_DEFS, type MetricDef } from '../lib/metrics'
import { cn } from '../lib/utils'
import { useDashboardStore } from '../store/dashboardStore'
import { Delta } from './ui/Delta'
import { MagicCard } from './ui/MagicCard'
import { NumberTicker } from './ui/NumberTicker'
import { Skeleton } from './ui/Skeleton'
import type { MetricInsights } from '@adspro/types'

interface MetricsGridProps {
  campaignData?: MetricInsights | null
  campaignLoading?: boolean
}

const PRINCIPAIS = ['spend', 'results', 'costPerResult']
/** Quarta posição: a primeira que tiver valor na conta (venda, lead ou conversa). */
const QUARTA = ['roas', 'leads', 'conversations', 'ctr']

export function MetricsGrid({ campaignData, campaignLoading }: MetricsGridProps) {
  const { current, previous } = useMetrics()
  const { data: daily, isLoading: dailyLoading } = useDailyInsights()
  const { metricsOrder, visibleMetrics, dateRange } = useDashboardStore()
  const [escolhida, setEscolhida] = useState<string>('spend')

  const isCampaignView = campaignData !== undefined
  const umDia = dateRange.from === dateRange.to
  const dados = isCampaignView ? campaignData : current.data
  const loading = isCampaignView ? (campaignLoading ?? false) : current.isLoading

  const { destaque, demais } = useMemo(() => {
    const visiveis = METRIC_DEFS.filter((m) => visibleMetrics.includes(m.key))
    const pos = (m: MetricDef) => { const i = metricsOrder.indexOf(m.key); return i < 0 ? 999 : i }
    const lista = metricsOrder.length ? [...visiveis].sort((a, b) => pos(a) - pos(b)) : visiveis
    let topo = lista.slice(0, 4)
    if (!metricsOrder.length) {
      const quarta = QUARTA.find((k) => visibleMetrics.includes(k) && dados?.[k as keyof MetricInsights])
      const chaves = [...PRINCIPAIS, quarta]
      const fixas = chaves.flatMap((k) => lista.find((m) => m.key === k) ?? [])
      topo = [...fixas, ...lista.filter((m) => !fixas.includes(m))].slice(0, 4)
    }
    return { destaque: topo, demais: lista.filter((m) => !topo.includes(m)) }
  }, [metricsOrder, visibleMetrics, dados])

  const todas = [...destaque, ...demais]
  const ativa = todas.find((m) => m.key === escolhida) ?? todas[0]
  const serie = useMemo(() => {
    const valores = ativa && daily ? serieDiaria(ativa.key, daily) : null
    return valores && daily!.map((d, i) => ({ dia: fmtDia(d.date), valor: valores[i] }))
  }, [ativa, daily])

  if (!ativa) {
    return (
      <div className="glass-card p-8 text-center text-sm text-muted-foreground">
        Nenhuma métrica selecionada. Use o botão <strong>Métricas</strong> para escolher o que exibir.
      </div>
    )
  }

  const celula = (m: MetricDef, grande: boolean) => {
    const valor = dados?.[m.key] as number | null | undefined
    const antes = previous.data?.[m.key] as number | null | undefined
    // Sem valor em um dos períodos (ex.: custo por lead sem leads) não há o que comparar.
    const delta = !isCampaignView && valor != null && antes ? calcDelta(valor, antes) : null
    const marcada = !isCampaignView && ativa.key === m.key
    return (
      <button
        key={m.key}
        type="button"
        title={m.tooltip}
        aria-pressed={isCampaignView ? undefined : marcada}
        disabled={isCampaignView}
        onClick={() => setEscolhida(m.key)}
        className={cn(
          '-ml-px -mt-px flex min-w-0 flex-col items-start border-l border-t border-border text-left transition-colors focus-visible:-outline-offset-2',
          grande ? 'gap-1.5 px-4 py-4 md:px-5 md:py-5' : 'gap-1 px-4 py-3 md:px-5',
          marcada ? 'bg-primary/[0.08]' : !isCampaignView && 'hover:bg-accent/60'
        )}
      >
        <span className="flex max-w-full items-center gap-1.5 text-xs text-muted-foreground">
          {marcada && <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />}
          <span className="truncate">{m.label}</span>
        </span>
        {loading ? <Skeleton className={grande ? 'h-8 w-28' : 'h-5 w-20'} /> : (
          <span className={cn('flex max-w-full flex-wrap items-baseline gap-x-2 gap-y-0.5', grande && 'md:gap-x-3')}>
            <span className={cn('whitespace-nowrap font-semibold tabular-nums tracking-[-0.02em]', grande ? 'text-xl md:text-[28px] md:leading-9' : 'text-base')}>
              {valor == null ? <span className="font-normal text-muted-foreground">Sem dados</span> : <NumberTicker value={valor} format={m.format} />}
            </span>
            {delta != null && <Delta value={delta} higherIsBetter={m.higherIsBetter} neutral={m.neutral} />}
          </span>
        )}
      </button>
    )
  }

  return (
    <div className="relative rounded-xl">
      <MagicCard className="glass-card">
        <div className="grid grid-cols-2 overflow-hidden xl:grid-cols-4">{destaque.map((m) => celula(m, true))}</div>

        {!isCampaignView && umDia && (
          <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
            Escolha um período maior que um dia para ver a evolução em gráfico.
          </p>
        )}

        {!isCampaignView && !umDia && (
          <div className="border-t border-border px-2 pb-2 pt-5 md:px-4">
            {dailyLoading ? <Skeleton className="h-[230px] w-full" /> : serie ? (
              <div role="img" aria-label={`Evolução diária de ${ativa.label}`}>
                <ResponsiveContainer width="100%" height={230}>
                  <AreaChart data={serie} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="desempenho" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="dia" {...AXIS} minTickGap={36} dy={6} />
                    <YAxis {...AXIS} width={52} tickFormatter={fmtEixo} />
                    <Tooltip {...TOOLTIP} formatter={(v: number) => [ativa.format(v), ativa.label]} />
                    <Area type="monotone" dataKey="valor" connectNulls stroke="hsl(var(--primary))" strokeWidth={2}
                      fill="url(#desempenho)" activeDot={{ r: 4, strokeWidth: 0 }} animationDuration={400} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="flex h-[230px] items-center justify-center px-6 text-center text-sm text-muted-foreground">
                {daily?.length ? `${ativa.label} não tem evolução por dia neste período.` : 'Sem dados por dia neste período.'}
              </p>
            )}
          </div>
        )}

        {demais.length > 0 && (
          <div className="grid grid-cols-2 overflow-hidden border-t border-border sm:grid-cols-3 lg:grid-cols-4">
            {demais.map((m) => celula(m, false))}
          </div>
        )}
      </MagicCard>
      <span className="border-beam" aria-hidden />
    </div>
  )
}
