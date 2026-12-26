import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { cn } from '../../lib/utils'

interface DeltaProps {
  /** Variação real em fração (0.12 = +12%): o sinal nunca é invertido. */
  value: number
  /** false = subir é ruim (custos). Só muda a cor. */
  higherIsBetter?: boolean
  neutral?: boolean
}

export function Delta({ value, higherIsBetter = true, neutral = false }: DeltaProps) {
  if (Math.abs(value) < 0.0005) return <span className="text-xs text-muted-foreground">estável</span>
  const subiu = value > 0
  const Icon = subiu ? ArrowUpRight : ArrowDownRight
  const pct = Math.abs(value * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return (
    <span
      title="Em relação ao período anterior"
      className={cn('inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-medium tabular-nums',
        neutral ? 'text-muted-foreground' : subiu === higherIsBetter ? 'text-success' : 'text-destructive')}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {subiu ? '+' : '-'}{pct}%
    </span>
  )
}
