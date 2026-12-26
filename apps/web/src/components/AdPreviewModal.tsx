import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink, X } from 'lucide-react'
import { getAdPreview } from '../services/api'
import { useDashboardStore } from '../store/dashboardStore'
import { fmtBRL, fmtNumber, fmtPct, fmtMultiplier } from '../lib/format'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'
import { Segmented } from './ui/Segmented'
import { Skeleton } from './ui/Skeleton'
import type { Ad } from '@adspro/types'

const CTA: Record<string, string> = {
  SHOP_NOW: 'Comprar agora', LEARN_MORE: 'Saiba mais', SIGN_UP: 'Cadastre-se', WHATSAPP_MESSAGE: 'Enviar mensagem no WhatsApp',
  MESSAGE_PAGE: 'Enviar mensagem', CONTACT_US: 'Fale conosco', GET_QUOTE: 'Obter cotação', BOOK_TRAVEL: 'Reservar',
  DOWNLOAD: 'Baixar', SUBSCRIBE: 'Assinar', APPLY_NOW: 'Candidatar-se', CALL_NOW: 'Ligar agora',
}

const quadro = 'flex min-h-[260px] w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-muted'

function Criativo({ ad }: { ad: Ad }) {
  const { selectedAccountId } = useDashboardStore()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['ad-preview', selectedAccountId, ad.id],
    queryFn: () => getAdPreview(selectedAccountId!, ad.id),
    enabled: !!selectedAccountId,
    staleTime: 10 * 60 * 1000, // os endereços da Meta vencem
    retry: 1,
  })
  const [modo, setModo] = useState<'midia' | 'meta'>('midia')
  const [falhou, setFalhou] = useState(false)

  // Vídeo que a Meta não libera e carrossel só aparecem completos na prévia dela.
  const soNaMeta = !!data?.previaUrl && (data.tipo === 'carrossel' || (data.tipo === 'video' && !data.videoUrl) || (!data.videoUrl && !data.imageUrl))
  useEffect(() => { if (soNaMeta) setModo('meta') }, [soNaMeta])

  if (isLoading) return <Skeleton className="h-[420px] w-full rounded-xl" />

  const imagem = data?.imageUrl ?? ad.creative?.thumbnailUrl
  const rotulo = data?.tipo === 'video' && data.videoUrl ? 'Vídeo' : data?.tipo === 'video' ? 'Capa do vídeo' : 'Imagem'

  return (
    <div className="space-y-3">
      {data?.previaUrl && (
        <Segmented label="Forma de ver o anúncio" value={modo} onChange={setModo}
          options={[{ key: 'midia', label: rotulo }, { key: 'meta', label: 'Como aparece no feed' }]} />
      )}
      {modo === 'meta' && data?.previaUrl ? (
        <iframe src={data.previaUrl} title={`Prévia de ${ad.name}`} loading="lazy" allow="autoplay; encrypted-media; fullscreen"
          className="h-[560px] w-full rounded-xl border border-border bg-white" />
      ) : data?.videoUrl && !falhou ? (
        <div className={quadro}>
          <video src={data.videoUrl} poster={imagem ?? undefined} controls playsInline preload="metadata"
            onError={() => setFalhou(true)} className="max-h-[560px] w-full" />
        </div>
      ) : imagem ? (
        <div className={quadro}><img src={imagem} alt={`Imagem de ${ad.name}`} className="max-h-[560px] w-full object-contain" /></div>
      ) : (
        <div className={`${quadro} px-6 text-center text-sm text-muted-foreground`}>
          {isError ? 'Não foi possível buscar o anúncio na Meta.' : 'A Meta não liberou a imagem nem o vídeo deste anúncio.'}
        </div>
      )}
      {(isError || falhou) && (
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>{falhou ? 'O vídeo não abriu.' : 'A versão completa não carregou.'}</span>
          <Button variant="outline" size="sm" onClick={() => { setFalhou(false); refetch() }}>Tentar de novo</Button>
        </div>
      )}
    </div>
  )
}

export function AdPreviewModal({ ad, onClose }: { ad: Ad | null; onClose: () => void }) {
  const m = ad?.insights
  const linhas: [string, string][] = [
    ['Investimento', fmtBRL(m?.spend ?? 0)],
    ['Resultados', fmtNumber(m?.results ?? 0)],
    ['Custo por resultado', m?.costPerResult ? fmtBRL(m.costPerResult) : '-'],
    ['Receita em compras', fmtBRL(m?.purchaseValue ?? 0)],
    ['ROAS', fmtMultiplier(m?.roas ?? 0)],
    ['Compras', fmtNumber(m?.purchases ?? 0)],
    ['Impressões', fmtNumber(m?.impressions ?? 0)],
    ['Alcance', fmtNumber(m?.reach ?? 0)],
    ['Cliques', fmtNumber(m?.clicks ?? 0)],
    ['CTR', fmtPct(m?.ctr ?? 0)],
    ['CPM', fmtBRL(m?.cpm ?? 0)],
    ['CPC', fmtBRL(m?.cpc ?? 0)],
    ['Frequência', fmtMultiplier(m?.frequency ?? 0, 1)],
  ]
  const c = ad?.creative

  return (
    <Dialog.Root open={!!ad} onOpenChange={(v) => { if (!v) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        {ad && (
          <Dialog.Content aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-50 flex max-h-[92dvh] w-[min(860px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-border bg-card shadow-2xl outline-none">
            <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
              <div className="min-w-0">
                <Dialog.Title className="break-words text-base font-semibold">{ad.name}</Dialog.Title>
                <Badge variant={ad.status === 'ACTIVE' ? 'success' : 'muted'} className="mt-1.5">
                  {ad.status === 'ACTIVE' ? 'Ativo' : 'Pausado'}
                </Badge>
              </div>
              <Dialog.Close aria-label="Fechar" className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            <div className="grid gap-6 overflow-y-auto p-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                <Criativo key={ad.id} ad={ad} />
                {(c?.title || c?.body) && (
                  <div className="mt-4 space-y-1">
                    {c.title && <p className="text-sm font-medium">{c.title}</p>}
                    {c.body && <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{c.body}</p>}
                    {c.callToAction && (
                      <p className="flex items-center gap-1.5 pt-1 text-xs text-muted-foreground">
                        <ExternalLink className="h-3 w-3" /> Botão: {CTA[c.callToAction] ?? c.callToAction.replace(/_/g, ' ').toLowerCase()}
                      </p>
                    )}
                  </div>
                )}
              </div>
              <div>
                <h3 className="mb-1 text-sm font-semibold">Números do período</h3>
                <dl className="divide-y divide-border">
                  {linhas.map(([nome, valor]) => (
                    <div key={nome} className="flex justify-between gap-4 py-2 text-sm">
                      <dt className="text-muted-foreground">{nome}</dt>
                      <dd className="font-medium tabular-nums">{valor}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </Dialog.Content>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  )
}
