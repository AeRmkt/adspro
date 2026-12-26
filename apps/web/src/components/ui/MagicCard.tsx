import { useRef } from 'react'
import { cn } from '../../lib/utils'

interface MagicCardProps extends React.HTMLAttributes<HTMLDivElement> {
  spotlightColor?: string
}

// Card com brilho radial que segue o cursor (estilo Magic UI).
// A posição vai direto para o CSS: não redesenha o conteúdo a cada movimento.
export function MagicCard({ className, children, spotlightColor = 'hsl(var(--primary) / 0.10)', ...props }: MagicCardProps) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={ref}
      onMouseMove={(e) => {
        const el = ref.current
        if (!el) return
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${e.clientX - r.left}px`)
        el.style.setProperty('--my', `${e.clientY - r.top}px`)
      }}
      className={cn('group/magic relative overflow-hidden', className)}
      {...props}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/magic:opacity-100"
        style={{ background: `radial-gradient(320px circle at var(--mx, 50%) var(--my, 0px), ${spotlightColor}, transparent 70%)` }}
      />
      <div className="relative">{children}</div>
    </div>
  )
}
