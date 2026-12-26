import { useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '../../lib/utils'

interface SegmentedProps<T extends string> {
  options: { key: T; label: React.ReactNode }[]
  value: T
  onChange: (v: T) => void
  label: string
}

/** Alternador com a marca que desliza até a opção escolhida. */
export function Segmented<T extends string>({ options, value, onChange, label }: SegmentedProps<T>) {
  const id = useId()
  const reduce = useReducedMotion()
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn('relative whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
            value === o.key ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          {value === o.key && (
            <motion.span layoutId={id} transition={reduce ? { duration: 0 } : { type: 'spring', bounce: 0.15, duration: 0.35 }}
              className="absolute inset-0 rounded-md border border-border bg-card shadow-sm" />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}
