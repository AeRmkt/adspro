import { useState, useEffect } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  LayoutDashboard, Megaphone, Layers, Image, FileText, Settings, ChevronDown, MessageCircle, LogOut,
  TrendingUp, Database, Palette, Clock, Link2, Instagram, Building2, Sun, Moon, Wallet, X, CreditCard,
  PenLine, PanelLeftClose, PanelLeftOpen, type LucideIcon,
} from 'lucide-react'
import { cn } from '../lib/utils'
import { pedeAtencao } from '../lib/saldo'
import { useTheme } from '../lib/theme'
import { useAdAccounts } from '../hooks/useAdAccounts'
import { useDashboardStore } from '../store/dashboardStore'
import { signOut } from '../services/auth'
import { LogoMark } from './ui/Logo'

interface NavItem { label: string; href: string; icon: LucideIcon }

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Desempenho',
    items: [
      { label: 'Visão geral', href: '/', icon: LayoutDashboard },
      { label: 'Campanhas', href: '/campanhas', icon: Megaphone },
      { label: 'Conjuntos', href: '/conjuntos', icon: Layers },
      { label: 'Anúncios', href: '/anuncios', icon: Image },
      { label: 'Instagram', href: '/instagram', icon: Instagram },
      { label: 'Relatórios', href: '/relatorios', icon: FileText },
    ],
  },
  {
    title: 'Contas',
    items: [
      { label: 'Saldo', href: '/saldo', icon: Wallet },
      { label: 'Contas de anúncio', href: '/contas', icon: CreditCard },
      { label: 'Gerenciadores', href: '/gerenciadores', icon: Building2 },
    ],
  },
  {
    title: 'Inteligência artificial',
    items: [
      { label: 'Análise de copy', href: '/ia/copy', icon: PenLine },
      { label: 'Otimizador de criativos', href: '/ia/criativos', icon: Palette },
      { label: 'Previsão de gasto', href: '/ia/previsao', icon: Clock },
    ],
  },
]

const EM_BREVE: { label: string; icon: LucideIcon }[] = [
  { label: 'Google Ads', icon: TrendingUp },
  { label: 'Compilado', icon: Database },
  { label: 'Rastreamento de leads', icon: Link2 },
]

interface AppSidebarProps {
  mobileOpen?: boolean
  onClose?: () => void
}

export function AppSidebar({ mobileOpen = false, onClose }: AppSidebarProps) {
  const { sidebarCollapsed, toggleSidebar } = useDashboardStore()
  const { theme, toggle: toggleTheme } = useTheme()
  const { data: accounts } = useAdAccounts()
  const [emBreve, setEmBreve] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const reduce = useReducedMotion()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // No mobile a sidebar é um drawer (sempre expandida); o colapso é só no desktop.
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)')
    const on = () => setIsMobile(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const collapsed = isMobile ? false : sidebarCollapsed
  const closeOnMobile = () => { if (isMobile) onClose?.() }
  const alertas = (accounts ?? []).filter(pedeAtencao).length

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  const link = ({ label, href, icon: Icon }: NavItem) => {
    const ativo = href === '/' ? pathname === '/' : pathname.startsWith(href)
    const aviso = href === '/saldo' && alertas > 0
    return (
      <NavLink
        key={href}
        to={href}
        onClick={closeOnMobile}
        title={collapsed ? label : undefined}
        aria-label={aviso ? `${label}, ${alertas} pedem atenção` : label}
        className={cn(
          'relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors',
          ativo ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
          collapsed && 'justify-center px-0'
        )}
      >
        {ativo && (
          <motion.span
            layoutId="menu-ativo"
            transition={reduce ? { duration: 0 } : { type: 'spring', bounce: 0.1, duration: 0.35 }}
            className="absolute inset-0 rounded-lg border border-border bg-card shadow-sm"
          />
        )}
        <Icon className={cn('relative h-4 w-4 flex-shrink-0', ativo && 'text-primary')} />
        {!collapsed && <span className="relative flex-1 truncate">{label}</span>}
        {aviso && (collapsed
          ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-destructive" />
          : <span className="relative flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive/15 px-1.5 text-[11px] font-semibold tabular-nums text-destructive">{alertas}</span>
        )}
      </NavLink>
    )
  }

  const acao = 'flex h-9 flex-1 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-50 flex h-dvh flex-col border-r border-border bg-sidebar transition-[width,transform] duration-200 ease-out',
        'lg:static lg:z-auto lg:flex-shrink-0 lg:translate-x-0',
        collapsed ? 'w-16' : 'w-60',
        mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
      )}
    >
      <div className={cn('flex h-16 flex-shrink-0 items-center gap-2 px-4', collapsed && 'justify-center px-0')}>
        {!collapsed && (
          <>
            <LogoMark className="h-8 w-8 flex-shrink-0" />
            <span className="flex-1 text-[17px] font-semibold tracking-[-0.02em]">Ads Pro</span>
          </>
        )}
        <button
          type="button"
          onClick={isMobile ? onClose : toggleSidebar}
          aria-label={isMobile ? 'Fechar menu' : collapsed ? 'Expandir menu' : 'Recolher menu'}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {isMobile ? <X className="h-4 w-4" /> : collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      <nav aria-label="Principal" className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        {SECTIONS.map((s) => (
          <div key={s.title}>
            {!collapsed && <p className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">{s.title}</p>}
            <div className="space-y-0.5">{s.items.map(link)}</div>
          </div>
        ))}

        {!collapsed && (
          <div>
            <button
              type="button"
              aria-expanded={emBreve}
              onClick={() => setEmBreve((v) => !v)}
              className="flex w-full items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Em breve
              <ChevronDown className={cn('h-3 w-3 transition-transform', emBreve && 'rotate-180')} />
            </button>
            {emBreve && EM_BREVE.map(({ label, icon: Icon }) => (
              <p key={label} className="flex h-9 items-center gap-3 px-2.5 text-sm text-muted-foreground">
                <Icon className="h-4 w-4" /> {label}
              </p>
            ))}
          </div>
        )}
      </nav>

      <div className="space-y-1 border-t border-border p-3">
        {link({ label: 'Configurações', href: '/configuracoes', icon: Settings })}
        <div className={cn('flex gap-1', collapsed && 'flex-col')}>
          <button type="button" onClick={toggleTheme} className={cn(acao, collapsed && 'flex-none')}
            title={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'} aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}>
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <a href="https://wa.me/5511999999999" target="_blank" rel="noopener noreferrer" className={cn(acao, collapsed && 'flex-none')}
            title="Suporte no WhatsApp" aria-label="Suporte no WhatsApp">
            <MessageCircle className="h-4 w-4" />
          </a>
          <button type="button" onClick={handleLogout} className={cn(acao, 'hover:text-destructive', collapsed && 'flex-none')} title="Sair" aria-label="Sair">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  )
}
