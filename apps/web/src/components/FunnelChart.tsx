import * as Popover from '@radix-ui/react-popover'
import { motion } from 'framer-motion'
import { ArrowDown, ChevronDown, Check } from 'lucide-react'
import { useMetrics } from '../hooks/useMetrics'
import { fmtNumber, fmtPct } from '../lib/format'
import { Skeleton } from './ui/Skeleton'
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card'
import { useDashboardStore } from '../store/dashboardStore'
import { METRIC_DEFS } from '../lib/metrics'
import type { MetricInsights } from '@adspro/types'

// Métricas que fazem sentido como etapa de funil (contagens, não taxas/custos).
const FUNNEL_OPTIONS = METRIC_DEFS.filter((m) =>
  ['impressions', 'reach', 'clicks', 'linkClicks', 'websiteViews', 'videoViews',
    'pageEngagements', 'leads', 'conversations', 'addToCart', 'purchases', 'results'].includes(m.key)
)

function StepPicker({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  const def = METRIC_DEFS.find((m) => m.key === value)
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button className="inline-flex items-center gap-1 rounded-md -ml-2 px-2 py-1 text-sm font-medium hover:bg-accent transition-colors">
          {def?.label ?? value}
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={4}
          className="z-50 w-56 max-h-[50vh] overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-xl animate-fade-in">
          {FUNNEL_OPTIONS.map((m) => (
            <Popover.Close asChild key={m.key}>
              <button
                onClick={() => onChange(m.key)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent transition-colors"
              >
                <span className="flex h-5 w-5 items-center justify-center text-muted-foreground">{m.icon}</span>
                <span className="flex-1 truncate">{m.label}</span>
                {value === m.key && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
            </Popover.Close>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

export function FunnelChart() {
  const { current: { data, isLoading } } = useMetrics()
  const { funnelSteps, setFunnelSteps } = useDashboardStore()

  const steps = funnelSteps.length ? funnelSteps : ['impressions', 'clicks', 'leads']

  const setStep = (i: number, key: string) => {
    const next = [...steps]
    next[i] = key
    setFunnelSteps(next)
  }

  const etapas = steps.map((key) => ({ key, valor: (data?.[key as keyof MetricInsights] as number) ?? 0 }))
  const max = Math.max(1, ...etapas.map((e) => e.valor))

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Funil de conversão</CardTitle>
        <p className="text-xs text-muted-foreground">Clique em uma etapa para trocar</p>
      </CardHeader>
      <CardContent>
        {isLoading ? <Skeleton className="h-60 w-full" /> : (
          <ol>
            {etapas.map((e, i) => {
              const anterior = i > 0 ? etapas[i - 1].valor : 0
              return (
                <li key={i}>
                  {i > 0 && (
                    <p className="flex items-center gap-1.5 py-2.5 text-xs text-muted-foreground">
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                      {anterior > 0
                        ? <><strong className="font-semibold tabular-nums text-foreground">{fmtPct((e.valor / anterior) * 100)}</strong> da etapa anterior</>
                        : 'Sem base para calcular'}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <StepPicker value={e.key} onChange={(k) => setStep(i, k)} />
                    <span className="text-lg font-semibold tabular-nums tracking-[-0.02em]">{fmtNumber(e.valor)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <motion.div
                      className="h-full rounded-full bg-primary"
                      initial={false}
                      animate={{ width: e.valor > 0 ? `max(4px, ${(e.valor / max) * 100}%)` : '0%' }}
                      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
