import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Image as ImageIcon, Search } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCampaigns } from '../hooks/useCampaigns'
import { useAdSets } from '../hooks/useAdSets'
import { AdPreviewModal } from './AdPreviewModal'
import { useAds } from '../hooks/useAds'
import { setEntityStatus } from '../services/api'
import { useDashboardStore } from '../store/dashboardStore'
import { toast } from './ui/useToast'
import { Switch } from './ui/Switch'
import { ConfirmDialog } from './ui/ConfirmDialog'
import { Input } from './ui/Input'
import { Skeleton } from './ui/Skeleton'
import { Segmented } from './ui/Segmented'
import { cn } from '../lib/utils'
import { fmtBRL, fmtNumber, fmtPct, fmtMultiplier } from '../lib/format'
import type { Ad, MetricInsights } from '@adspro/types'

// ─── Status helpers ───────────────────────────────────────────────────────────
function effLabel(s?: string): string {
  const map: Record<string, string> = {
    ACTIVE: 'Ativo', PAUSED: 'Pausado', CAMPAIGN_PAUSED: 'Camp. pausada',
    ADSET_PAUSED: 'Conj. pausado', IN_PROCESS: 'Em processo', WITH_ISSUES: 'Com problemas',
    PENDING_REVIEW: 'Em análise', DISAPPROVED: 'Reprovado', PREAPPROVED: 'Pré-aprovado',
    PENDING_BILLING_INFO: 'Falta pagamento', ARCHIVED: 'Arquivado', DELETED: 'Excluído',
  }
  return map[s ?? ''] || 'Pausado'
}
function statusCor(s?: string): string {
  if (s === 'ACTIVE') return 'text-success'
  if (s === 'DISAPPROVED' || s === 'DELETED') return 'text-destructive'
  if (s === 'WITH_ISSUES' || s === 'PENDING_REVIEW' || s === 'PENDING_BILLING_INFO' || s === 'IN_PROCESS') return 'text-warning'
  return 'text-muted-foreground'
}

function StatusPill({ status }: { status?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs', statusCor(status))}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {effLabel(status)}
    </span>
  )
}

const NIVEL = {
  campanha: { artigo: 'esta campanha', pausa: 'Os anúncios dela param de rodar na Meta.' },
  conjunto: { artigo: 'este conjunto', pausa: 'Os anúncios dele param de rodar na Meta.' },
  anuncio: { artigo: 'este anúncio', pausa: 'Ele para de rodar na Meta.' },
}

// ─── Toggle com confirmação e mutation otimista ─────────────────────────────────────────────
function StatusToggle({ id, name, nivel, status, size = 'md', invalidate }: {
  id: string; name: string; nivel: keyof typeof NIVEL; status: string; size?: 'sm' | 'md'; invalidate: string[]
}) {
  const qc = useQueryClient()
  const { selectedAccountId } = useDashboardStore()
  const [optimistic, setOptimistic] = useState<boolean | null>(null)
  const [pedido, setPedido] = useState<boolean | null>(null)
  const mut = useMutation({
    mutationFn: (next: boolean) => setEntityStatus(id, next ? 'ACTIVE' : 'PAUSED', selectedAccountId ?? undefined),
    onSuccess: (_d, next) => {
      toast({ title: next ? 'Ativado' : 'Pausado', description: next ? 'Voltou a rodar no Meta.' : 'Foi pausado no Meta.' })
      invalidate.forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
    },
    onError: (err) => {
      setOptimistic(null)
      toast({ title: 'Não foi possível alterar', description: (err as Error).message, variant: 'destructive' })
    },
  })
  const checked = optimistic ?? status === 'ACTIVE'
  return (
    <>
      <Switch size={size} checked={checked} loading={mut.isPending}
        title={checked ? 'Pausar' : 'Ativar'}
        onCheckedChange={setPedido} />
      <ConfirmDialog
        open={pedido !== null}
        title={`${checked ? 'Pausar' : 'Ativar'} ${NIVEL[nivel].artigo}?`}
        description={<>
          <strong className="font-medium text-foreground">{name}</strong>
          <br />
          {checked ? NIVEL[nivel].pausa : 'A Meta volta a gastar o orçamento configurado.'}
        </>}
        confirmLabel={checked ? 'Pausar' : 'Ativar'}
        onConfirm={() => { const v = !checked; setOptimistic(v); mut.mutate(v) }}
        onClose={() => setPedido(null)}
      />
    </>
  )
}

// ─── Colunas (computador) ─────────────────────────────────────────────────────
const COLUNAS: { label: string; largura: string; valor: (m: MetricInsights) => string | null }[] = [
  { label: 'Investido', largura: 'w-28', valor: (m) => fmtBRL(m.spend) },
  { label: 'Resultados', largura: 'w-24', valor: (m) => fmtNumber(m.results) },
  { label: 'Custo por resultado', largura: 'w-36', valor: (m) => (m.costPerResult ? fmtBRL(m.costPerResult) : null) },
  { label: 'ROAS', largura: 'w-16', valor: (m) => (m.roas ? fmtMultiplier(m.roas) : null) },
  { label: 'CTR', largura: 'w-16', valor: (m) => fmtPct(m.ctr) },
]
const vazio = <span className="text-muted-foreground" aria-label="Sem dados">-</span>

// ─── Linha genérica ───────────────────────────────────────────────────────────
function Row({
  name, effectiveStatus, insights, toggle, expandable, expanded, onToggleExpand, depth, thumbnail,
}: {
  name: string; effectiveStatus?: string; insights: MetricInsights | null
  toggle: React.ReactNode; expandable?: boolean; expanded?: boolean; onToggleExpand?: () => void
  depth: 0 | 1 | 2; thumbnail?: string | null
}) {
  return (
    <div className={cn('flex items-center gap-3 py-3 pr-5 transition-colors hover:bg-accent/60',
      ['pl-5', 'bg-muted/30 pl-7 md:pl-12', 'bg-muted/60 pl-9 md:pl-20'][depth])}>
      {toggle}
      <button
        type="button"
        onClick={onToggleExpand}
        disabled={!onToggleExpand}
        title={expandable || !onToggleExpand ? undefined : 'Ver o anúncio'}
        aria-expanded={expandable ? expanded : undefined}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-left"
      >
        {expandable && (
          <ChevronRight className={cn('h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform duration-200', expanded && 'rotate-90')} />
        )}
        {depth === 2 && (thumbnail
          ? <img src={thumbnail} alt="" className="h-9 w-9 flex-shrink-0 rounded-md border border-border object-cover" />
          : <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><ImageIcon className="h-4 w-4" /></span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium" title={name}>{name}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
            <StatusPill status={effectiveStatus} />
            {insights && (
              <span className="flex flex-wrap gap-x-3 md:hidden">
                <span><b className="font-medium text-foreground">{fmtBRL(insights.spend)}</b> investidos</span>
                <span><b className="font-medium text-foreground">{fmtNumber(insights.results)}</b> resultados</span>
              </span>
            )}
          </span>
        </span>
      </button>
      <div className="hidden items-center gap-4 md:flex">
        {COLUNAS.map((c) => (
          <span key={c.label} className={cn('flex-shrink-0 text-right text-sm tabular-nums', c.largura)}>
            {(insights && c.valor(insights)) ?? vazio}
          </span>
        ))}
      </div>
    </div>
  )
}

// Wrapper de expansão animado (altura + fade)
function Expand({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeInOut' }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ─── Nível 3: anúncios ────────────────────────────────────────────────────────
function AdList({ adsetId }: { adsetId: string }) {
  const { data: ads, isLoading } = useAds(adsetId)
  const [aberto, setAberto] = useState<Ad | null>(null)
  if (isLoading) return <div className="py-2 pl-16 pr-3"><Skeleton className="h-8 w-full" /></div>
  if (!ads?.length) return <div className="py-3 pl-16 text-xs text-muted-foreground">Nenhum anúncio neste conjunto.</div>
  return (
    <div className="divide-y divide-border">
      {ads.map((ad) => (
        <Row key={ad.id} depth={2} onToggleExpand={() => setAberto(ad)} thumbnail={ad.creative?.thumbnailUrl}
          name={ad.name} effectiveStatus={ad.effectiveStatus ?? ad.status} insights={ad.insights}
          toggle={<StatusToggle id={ad.id} name={ad.name} nivel="anuncio" status={ad.status} size="sm" invalidate={['ads']} />} />
      ))}
      <AdPreviewModal ad={aberto} onClose={() => setAberto(null)} />
    </div>
  )
}

// ─── Nível 2: conjuntos ───────────────────────────────────────────────────────
function AdSetList({ campaignId }: { campaignId: string }) {
  const { data: adsets, isLoading } = useAdSets(campaignId)
  const [open, setOpen] = useState<Set<string>>(new Set())
  if (isLoading) return <div className="py-2 pl-9 pr-3"><Skeleton className="h-8 w-full" /></div>
  if (!adsets?.length) return <div className="py-3 pl-9 text-xs text-muted-foreground">Nenhum conjunto nesta campanha.</div>
  return (
    <div className="divide-y divide-border">
      {adsets.map((s) => {
        const isOpen = open.has(s.id)
        return (
          <div key={s.id}>
            <Row depth={1} name={s.name}
              effectiveStatus={s.effectiveStatus ?? s.status} insights={s.insights}
              expandable expanded={isOpen}
              onToggleExpand={() => setOpen((p) => { const n = new Set(p); n.has(s.id) ? n.delete(s.id) : n.add(s.id); return n })}
              toggle={<StatusToggle id={s.id} name={s.name} nivel="conjunto" status={s.status} size="sm" invalidate={['adsets']} />} />
            <Expand show={isOpen}><AdList adsetId={s.id} /></Expand>
          </div>
        )
      })}
    </div>
  )
}

// ─── Nível 1: campanhas ───────────────────────────────────────────────────────
export function AdsManager() {
  const { data: campaigns, isLoading } = useCampaigns()
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [soAtivas, setSoAtivas] = useState(true)

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    return (campaigns ?? []).filter((c) =>
      (!soAtivas || c.status === 'ACTIVE') && (!q || c.name.toLowerCase().includes(q)))
  }, [campaigns, query, soAtivas])

  const activeCount = (campaigns ?? []).filter((c) => c.status === 'ACTIVE').length

  return (
    <section className="glass-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">Gerenciador de anúncios</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Abra uma campanha para ver conjuntos e anúncios.</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Segmented
            label="Filtrar campanhas"
            value={soAtivas ? 'ativas' : 'todas'}
            onChange={(v) => setSoAtivas(v === 'ativas')}
            options={[
              { key: 'ativas', label: isLoading ? 'Ativas' : `Ativas (${activeCount})` },
              { key: 'todas', label: isLoading ? 'Todas' : `Todas (${campaigns?.length ?? 0})` },
            ]}
          />
          <div className="relative min-w-[180px] flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar campanha" aria-label="Buscar campanha" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
          </div>
        </div>
      </div>

      <div className="hidden items-center gap-4 border-y border-border bg-muted/40 py-2 pl-5 pr-5 text-xs text-muted-foreground md:flex" aria-hidden>
        <span className="flex-1">Campanha</span>
        {COLUNAS.map((c) => <span key={c.label} className={cn('flex-shrink-0 text-right', c.largura)}>{c.label}</span>)}
      </div>

      {/* Corpo */}
      <div className="overflow-x-auto">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            {soAtivas && campaigns?.length
              ? (query ? 'Nenhuma campanha ativa com esse nome.' : 'Nenhuma campanha ativa nesta conta.')
              : (query ? 'Nenhuma campanha com esse nome.' : 'Nenhuma campanha nesta conta.')}
            {soAtivas && !!campaigns?.length && (
              <button onClick={() => setSoAtivas(false)} className="ml-1.5 font-medium text-primary hover:underline">Ver todas</button>
            )}
          </div>
        ) : (
          <div className="min-w-0 divide-y divide-border border-t border-border md:min-w-[860px] md:border-t-0">
            <AnimatePresence initial={false} mode="popLayout">
              {filtered.map((c, i) => {
                const isOpen = open.has(c.id)
                return (
                  <motion.div
                    key={c.id}
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, delay: Math.min(i, 12) * 0.025 }}
                  >
                    <Row depth={0} name={c.name}
                      effectiveStatus={c.effectiveStatus ?? c.status} insights={c.insights}
                      expandable expanded={isOpen}
                      onToggleExpand={() => setOpen((p) => { const n = new Set(p); n.has(c.id) ? n.delete(c.id) : n.add(c.id); return n })}
                      toggle={<StatusToggle id={c.id} name={c.name} nivel="campanha" status={c.status} invalidate={['campaigns']} />} />
                    <Expand show={isOpen}><AdSetList campaignId={c.id} /></Expand>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </section>
  )
}
