export { fmtBRL, fmtPct, fmtMultiplier, fmtDelta, fmtDate, calcDelta } from '@adspro/utils'

/** Número inteiro completo; a partir de 1 milhão, abreviado ("8,2 mi"). */
export function fmtNumber(v: number | null | undefined): string {
  if (v == null || isNaN(v)) return '0'
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}
