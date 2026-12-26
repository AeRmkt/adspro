import { useState } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import { AdPreviewModal } from './AdPreviewModal'
import { useAds } from '../hooks/useAds'
import { Skeleton } from './ui/Skeleton'
import { Badge } from './ui/Badge'
import { MagicCard } from './ui/MagicCard'
import { Segmented } from './ui/Segmented'
import { fmtBRL, fmtNumber, fmtPct, fmtMultiplier } from '../lib/format'
import type { Ad, MetricInsights } from '@adspro/types'

type SortKey = 'results' | 'spend' | 'roas' | 'ctr'
const TABS: { key: SortKey; label: string; fmt: (m: MetricInsights) => string }[] = [
  { key: 'results', label: 'Resultados', fmt: (m) => fmtNumber(m.results) },
  { key: 'spend', label: 'Investido', fmt: (m) => fmtBRL(m.spend) },
  { key: 'roas', label: 'ROAS', fmt: (m) => fmtMultiplier(m.roas) },
  { key: 'ctr', label: 'CTR', fmt: (m) => fmtPct(m.ctr) },
]

export function BestAdsCard() {
  const { data: ads, isLoading } = useAds() // sem adsetId → anúncios da conta inteira
  const [sort, setSort] = useState<SortKey>('results')

  const [aberto, setAberto] = useState<Ad | null>(null)

  const fmt = TABS.find((t) => t.key === sort)!.fmt
  const top = (ads ?? [])
    .filter((a: Ad) => a.insights && (a.insights[sort] as number) > 0)
    .sort((a, b) => ((b.insights![sort] as number) ?? 0) - ((a.insights![sort] as number) ?? 0))
    .slice(0, 5)

  return (
    <MagicCard className="glass-card h-full">
      <div className="flex items-center justify-between gap-2 px-5 py-4 flex-wrap">
        <h2 className="text-sm font-semibold">Melhores anúncios</h2>
        <Segmented label="Ordenar por" options={TABS} value={sort} onChange={setSort} />
      </div>

      <div className="space-y-0.5 px-3 pb-3">
        {isLoading ? (
          [...Array(5)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)
        ) : top.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">Sem anúncios com dados no período.</p>
        ) : (
          top.map((ad, i) => (
            <button key={ad.id} type="button" onClick={() => setAberto(ad)} title="Ver o anúncio" className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-accent/60">
              <span className="w-4 flex-shrink-0 text-center text-sm tabular-nums text-muted-foreground">
                {i + 1}
              </span>
              {ad.creative?.thumbnailUrl ? (
                <img src={ad.creative.thumbnailUrl} alt="" className="h-10 w-10 rounded-md object-cover flex-shrink-0 border border-border/50" />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-md bg-muted text-muted-foreground flex-shrink-0">
                  <ImageIcon className="h-4 w-4" />
                </span>
              )}
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-medium">{ad.name}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <Badge variant={ad.status === 'ACTIVE' ? 'success' : 'muted'} >
                    {ad.status === 'ACTIVE' ? 'Ativo' : 'Pausado'}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground tabular-nums">{fmtBRL(ad.insights!.spend)} gastos</span>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <div className="text-sm font-semibold tabular-nums">{fmt(ad.insights!)}</div>
                <div className="text-[11px] text-muted-foreground">
                  {TABS.find((t) => t.key === sort)!.label}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
      <AdPreviewModal ad={aberto} onClose={() => setAberto(null)} />
    </MagicCard>
  )
}
