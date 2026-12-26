import type { AccountSituation, AdAccount } from '@adspro/types'
import { fmtBRL } from './format'

type Tone = 'red' | 'amber' | 'green' | 'gray'

// A ordem é a de urgência: define quem aparece primeiro.
const SITUACOES: Record<AccountSituation, { label: string; tone: Tone; rank: number }> = {
  zerado: { label: 'Saldo zerado', tone: 'red', rank: 0 },
  urgente: { label: 'Acaba hoje', tone: 'red', rank: 1 },
  parada: { label: 'Parou de gastar', tone: 'amber', rank: 2 },
  atencao: { label: 'Saldo baixo', tone: 'amber', rank: 3 },
  ok: { label: 'Em dia', tone: 'green', rank: 4 },
  indisponivel: { label: 'Sem leitura', tone: 'gray', rank: 5 },
  sem_uso: { label: 'Sem uso recente', tone: 'gray', rank: 6 },
}

export const TONE: Record<Tone, { dot: string; text: string; badge: string; bar: string }> = {
  red: { dot: 'bg-destructive', text: 'text-destructive', badge: 'bg-destructive/10 text-destructive ring-destructive/25', bar: 'bg-destructive' },
  amber: { dot: 'bg-warning', text: 'text-warning', badge: 'bg-warning/10 text-warning ring-warning/25', bar: 'bg-warning' },
  green: { dot: 'bg-success', text: 'text-success', badge: 'bg-success/10 text-success ring-success/25', bar: 'bg-success' },
  gray: { dot: 'bg-muted-foreground/50', text: 'text-muted-foreground', badge: 'bg-muted text-muted-foreground ring-border', bar: 'bg-muted-foreground/40' },
}

/** Conta bloqueada pela Meta vence qualquer leitura de saldo. */
export function situacaoDaConta(a: AdAccount) {
  if (a.accountStatus === 2) return { label: 'Desativada pela Meta', tone: 'red' as Tone, rank: 1.5 }
  if (a.accountStatus === 3) return { label: 'Pagamento pendente', tone: 'red' as Tone, rank: 1.5 }
  return SITUACOES[a.accountSituation ?? 'indisponivel']
}

export const pedeAtencao = (a: AdAccount) => situacaoDaConta(a).rank < 4
export const pedeRecarga = (a: AdAccount) =>
  a.accountSituation === 'zerado' || a.accountSituation === 'urgente' || a.accountSituation === 'atencao'

/** Quem precisa de ação primeiro; no empate, quem dura menos. */
export function ordenarContas(accounts: AdAccount[]): AdAccount[] {
  return [...accounts].sort((a, b) =>
    situacaoDaConta(a).rank - situacaoDaConta(b).rank ||
    (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) ||
    a.accountName.localeCompare(b.accountName, 'pt-BR'))
}

export function textoSaldo(a: AdAccount): string {
  if (a.availableBalance == null) return 'Não informado'
  return `${a.balanceApprox ? '≈ ' : ''}${fmtBRL(a.availableBalance)}`
}

export function textoDuracao(a: AdAccount): string | null {
  if (a.daysLeft == null || a.accountSituation === 'zerado') return null
  if (a.daysLeft < 1) return 'dura menos de 1 dia'
  if (a.daysLeft > 60) return 'dura mais de 60 dias'
  const d = Math.floor(a.daysLeft)
  return `dura cerca de ${d} ${d === 1 ? 'dia' : 'dias'}`
}
