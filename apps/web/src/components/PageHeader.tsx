interface PageHeaderProps {
  title: string
  description?: React.ReactNode
  /** Ações da tela (filtros, botões), à direita no computador. */
  children?: React.ReactNode
}

/** Cabeçalho único de todas as telas. */
export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-[-0.02em] md:text-2xl">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex max-w-full flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}
