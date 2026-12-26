import { useEffect, useRef } from 'react'
import { animate, useReducedMotion } from 'framer-motion'

interface NumberTickerProps {
  value: number
  format: (n: number) => string
  className?: string
}

// Conta até o valor (estilo Magic UI). Em trocas, parte do número que já estava
// na tela, e sempre termina no valor exato.
export function NumberTicker({ value, format, className }: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const atual = useRef(0)
  const reduce = useReducedMotion()

  useEffect(() => {
    const escrever = (n: number) => {
      atual.current = n
      if (ref.current) ref.current.textContent = format(n)
    }
    if (reduce || atual.current === value) { escrever(value); return }
    const c = animate(atual.current, value, {
      duration: 0.7, ease: [0.16, 1, 0.3, 1], onUpdate: escrever, onComplete: () => escrever(value),
    })
    return () => c.stop()
  }, [value, format, reduce])

  return <span ref={ref} className={className} />
}
