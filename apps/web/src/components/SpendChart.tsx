import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDailyInsights } from '../hooks/useDailyInsights'
import { AXIS, fmtDia, fmtEixo, GRID, TOOLTIP } from '../lib/chart'
import { fmtBRL } from '../lib/format'
import { Skeleton } from './ui/Skeleton'
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card'

const SERIES = [
  { key: 'Investimento', cor: 'hsl(var(--primary))' },
  { key: 'Receita', cor: 'hsl(var(--success))' },
]

export function SpendChart() {
  const { data, isLoading } = useDailyInsights()
  const linhas = (data ?? []).map((d) => ({ dia: fmtDia(d.date), Investimento: d.spend, Receita: d.purchaseValue }))

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Investimento e receita por dia</CardTitle>
        <div className="flex gap-4 text-xs text-muted-foreground">
          {SERIES.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className="h-0.5 w-3 rounded-full" style={{ background: s.cor }} />{s.key}
            </span>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? <Skeleton className="h-60 w-full" /> : linhas.length < 2 ? (
          <p className="flex h-60 items-center justify-center text-sm text-muted-foreground">{linhas.length ? 'Escolha um período maior que um dia para ver a evolução.' : 'Sem dados por dia neste período.'}</p>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={linhas} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="dia" {...AXIS} minTickGap={36} dy={6} />
              <YAxis {...AXIS} width={52} tickFormatter={fmtEixo} />
              <Tooltip {...TOOLTIP} formatter={(v: number, nome: string) => [fmtBRL(v), nome]} />
              {SERIES.map((s) => (
                <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.cor} strokeWidth={2} dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }} animationDuration={400} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
