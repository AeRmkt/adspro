import { useMemo, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { SituacaoBadge } from './ui/SituacaoBadge'
import { useDashboardStore } from '../store/dashboardStore'
import { useAdAccounts } from '../hooks/useAdAccounts'
import { ordenarContas, pedeAtencao, situacaoDaConta, textoDuracao, textoSaldo, TONE } from '../lib/saldo'
import { cn } from '../lib/utils'
import type { AdAccount } from '@adspro/types'

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function AccountPicker() {
  const { selectedAccountId, setSelectedAccount } = useDashboardStore()
  const { data: accounts, isLoading, isError } = useAdAccounts()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const selected = accounts?.find((a) => a.id === selectedAccountId)
  const { atencao, demais } = useMemo(() => {
    const q = semAcento(query.trim())
    const lista = ordenarContas(accounts ?? []).filter(
      (a) => !q || semAcento(a.accountName).includes(q) || a.metaAccountId.includes(q))
    return { atencao: lista.filter(pedeAtencao), demais: lista.filter((a) => !pedeAtencao(a)) }
  }, [accounts, query])
  const primeira = atencao[0] ?? demais[0]

  const escolher = (id: string) => {
    if (id !== selectedAccountId) setSelectedAccount(id)
    setOpen(false)
  }

  const item = (a: AdAccount) => {
    const atual = a.id === selectedAccountId
    const duracao = textoDuracao(a)
    return (
      <button
        key={a.id}
        type="button"
        onClick={() => escolher(a.id)}
        aria-current={atual || undefined}
        className={cn(
          'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-primary/50',
          atual && 'bg-primary/5'
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium" title={a.accountName}>{a.accountName}</span>
            {atual && <Check className="h-3.5 w-3.5 flex-shrink-0 text-primary" />}
          </span>
          <span className="mt-0.5 block truncate text-xs tabular-nums text-muted-foreground">
            Saldo: {textoSaldo(a)}{duracao && ` · ${duracao}`}
          </span>
        </span>
        <SituacaoBadge account={a} />
      </button>
    )
  }

  const grupo = (titulo: string, lista: AdAccount[]) => lista.length > 0 && (
    <div className="py-1">
      <p className="px-3 pb-1 pt-1.5 text-[11px] font-semibold text-muted-foreground">{titulo} ({lista.length})</p>
      {lista.map(item)}
    </div>
  )

  return (
    <Popover.Root open={open} onOpenChange={(v) => { setOpen(v); if (v) setQuery('') }}>
      <Popover.Trigger asChild>
        <Button variant="outline" size="sm" className="max-w-full gap-2" aria-label="Escolher conta de anúncio">
          <span className={cn('h-2 w-2 flex-shrink-0 rounded-full', selected ? TONE[situacaoDaConta(selected).tone].dot : 'bg-muted-foreground/40')} />
          <span className="max-w-[200px] truncate">
            {selected?.accountName ?? (isLoading ? 'Carregando contas...' : 'Selecionar conta')}
          </span>
          {selected?.availableBalance != null && (
            <span className="hidden tabular-nums text-muted-foreground sm:inline">{textoSaldo(selected)}</span>
          )}
          <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 opacity-50" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 flex max-h-[min(480px,var(--radix-popover-content-available-height))] w-[min(420px,calc(100vw-24px))] flex-col rounded-xl border border-border bg-popover shadow-xl outline-none data-[state=open]:motion-safe:animate-in data-[state=open]:motion-safe:fade-in-0 data-[state=open]:motion-safe:zoom-in-95"
        >
          <div className="relative border-b border-border/50 p-2">
            <Search className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && query.trim() && primeira) escolher(primeira.id) }}
              placeholder="Buscar por nome ou ID"
              aria-label="Buscar conta"
              className="h-9 pl-9 text-sm"
            />
          </div>
          <div className="flex-1 overflow-y-auto p-1">
            {grupo('Pedem atenção', atencao)}
            {grupo(atencao.length ? 'Demais contas' : 'Contas', demais)}
            {!primeira && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {isLoading ? 'Carregando contas...'
                  : isError && !accounts ? 'Não foi possível carregar as contas.'
                    : query ? 'Nenhuma conta com esse nome.' : 'Nenhuma conta conectada.'}
              </p>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
