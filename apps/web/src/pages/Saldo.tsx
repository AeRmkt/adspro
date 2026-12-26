import { PageHeader } from '../components/PageHeader'
import { motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react'
import { useAdAccounts } from '../hooks/useAdAccounts'
import { LastDeliveryCard } from '../components/LastDeliveryCard'
import { Button } from '../components/ui/Button'
import { MagicCard } from '../components/ui/MagicCard'
import { NumberTicker } from '../components/ui/NumberTicker'
import { SituacaoBadge } from '../components/ui/SituacaoBadge'
import { Skeleton } from '../components/ui/Skeleton'
import { fmtBRL } from '../lib/format'
import { ordenarContas, pedeAtencao, pedeRecarga, situacaoDaConta, textoDuracao, textoSaldo, TONE } from '../lib/saldo'
import { cn } from '../lib/utils'
import type { AdAccount } from '@adspro/types'

const ESCALA_DIAS = 14 // barra cheia = duas semanas de saldo

function AccountCard({ acc, index }: { acc: AdAccount; index: number }) {
  const tone = TONE[situacaoDaConta(acc).tone]
  const duracao = textoDuracao(acc)
  const recarga = pedeRecarga(acc)
  const semGasto = acc.avgDailySpend === 0
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index, 8) * 0.03 }}
    >
      <MagicCard className="glass-card h-full p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold" title={acc.accountName}>{acc.accountName}</h3>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">ID {acc.metaAccountId}</p>
          </div>
          <SituacaoBadge account={acc} />
        </div>

        <p className={cn('mt-5 text-2xl font-semibold tracking-tight tabular-nums', recarga && tone.text,
          acc.availableBalance == null && 'text-base font-medium text-muted-foreground')}>
          {acc.availableBalance == null ? 'Saldo não informado pela Meta' : textoSaldo(acc)}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {acc.accountSituation === 'zerado' ? 'Sem saldo: os anúncios param até a recarga'
            : duracao ? `No ritmo atual, ${duracao}`
              : semGasto ? 'Sem gasto nos últimos 7 dias' : 'Não dá para calcular quanto dura'}
        </p>

        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <motion.div
            className={cn('h-full rounded-full', tone.bar)}
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, ((acc.daysLeft ?? 0) / ESCALA_DIAS) * 100)}%` }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-muted-foreground">Gasto médio por dia</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{acc.avgDailySpend == null ? 'Não informado' : semGasto ? 'Sem gasto' : fmtBRL(acc.avgDailySpend)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Total já gasto na conta</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{acc.amountSpent != null ? fmtBRL(acc.amountSpent) : 'Não informado'}</dd>
          </div>
        </dl>
      </MagicCard>
    </motion.div>
  )
}

function Resumo({ accounts }: { accounts: AdAccount[] }) {
  const recarga = accounts.filter(pedeRecarga)
  const total = accounts.reduce((s, a) => s + (a.availableBalance ?? 0), 0)
  const porDia = accounts.reduce((s, a) => s + (a.avgDailySpend ?? 0), 0)
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <MagicCard className="glass-card p-5">
        <p className="text-xs text-muted-foreground">Precisam de recarga</p>
        <p className={cn('mt-1 flex items-center gap-2 text-2xl font-semibold tabular-nums', recarga.length ? 'text-destructive' : 'text-success')}>
          {recarga.length ? <AlertTriangle className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
          {recarga.length ? `${recarga.length} ${recarga.length === 1 ? 'conta' : 'contas'}` : 'Nenhuma'}
        </p>
      </MagicCard>
      <MagicCard className="glass-card p-5">
        <p className="text-xs text-muted-foreground">Saldo somado das contas</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums"><NumberTicker value={total} format={fmtBRL} /></p>
      </MagicCard>
      <MagicCard className="glass-card p-5">
        <p className="text-xs text-muted-foreground">Gasto médio por dia, somado</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums"><NumberTicker value={porDia} format={fmtBRL} /></p>
      </MagicCard>
    </div>
  )
}

function Grupo({ titulo, accounts }: { titulo: string; accounts: AdAccount[] }) {
  if (!accounts.length) return null
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold">{titulo}</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((a, i) => <AccountCard key={a.id} acc={a} index={i} />)}
      </div>
    </section>
  )
}

export default function Saldo() {
  const { data: accounts, isLoading, isError, isFetching, refetch } = useAdAccounts()
  const contas = ordenarContas(accounts ?? [])

  return (
    <div className="page">
      <PageHeader title="Saldo das contas" description="Quanto resta em cada conta e quem precisa de recarga primeiro">
        <Button variant="outline" size="sm" className="gap-2" disabled={isFetching} onClick={() => refetch()}>
          <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
          {isFetching ? 'Atualizando' : 'Atualizar'}
        </Button>
      </PageHeader>

      {isLoading ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-[92px] w-full rounded-xl" />)}
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-56 w-full rounded-xl" />)}
          </div>
        </>
      ) : isError && !accounts ? (
        <div className="glass-card p-10 text-center text-sm text-muted-foreground">
          Não foi possível carregar o saldo.
          <button onClick={() => refetch()} className="ml-1.5 font-medium text-primary hover:underline">Tentar de novo</button>
        </div>
      ) : !contas.length ? (
        <div className="glass-card p-10 text-center text-sm text-muted-foreground">Nenhuma conta conectada ainda.</div>
      ) : (
        <>
          <Resumo accounts={contas} />
          <Grupo titulo="Pedem atenção" accounts={contas.filter(pedeAtencao)} />
          <Grupo titulo="Demais contas" accounts={contas.filter((a) => !pedeAtencao(a))} />
          <LastDeliveryCard accounts={contas} />
        </>
      )}
    </div>
  )
}
