import type { AdAccount } from '@adspro/types'
import { cn } from '../../lib/utils'
import { situacaoDaConta, TONE } from '../../lib/saldo'

export function SituacaoBadge({ account }: { account: AdAccount }) {
  const s = situacaoDaConta(account)
  return (
    <span className={cn('inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', TONE[s.tone].badge)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', TONE[s.tone].dot, s.tone === 'red' && 'motion-safe:animate-pulse')} />
      {s.label}
    </span>
  )
}
