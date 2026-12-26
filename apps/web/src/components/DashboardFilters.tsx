import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { CalendarDays, ChevronDown, RefreshCw } from 'lucide-react'
import { Button } from './ui/Button'
import { Calendar } from './ui/Calendar'
import { useDashboardStore } from '../store/dashboardStore'
import { AccountPicker } from './AccountPicker'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { getDatePreset } from '@adspro/utils'
import { fmtDate } from '../lib/format'

const DATE_PRESETS = [
  { label: 'Hoje', value: 'today' },
  { label: 'Ontem', value: 'yesterday' },
  { label: 'Últimos 7 dias', value: 'last7' },
  { label: 'Últimos 14 dias', value: 'last14' },
  { label: 'Últimos 30 dias', value: 'last30' },
  { label: 'Este mês', value: 'thisMonth' },
  { label: 'Mês passado', value: 'lastMonth' },
] as const

interface DashboardFiltersProps {
  onCompare?: () => void
}

export function DashboardFilters({ onCompare }: DashboardFiltersProps) {
  const { dateRange, datePreset, setDateRange, setDatePreset } = useDashboardStore()
  const queryClient = useQueryClient()
  const [showDateMenu, setShowDateMenu] = useState(false)
  const [showCustom, setShowCustom] = useState(false)
  const [customFrom, setCustomFrom] = useState(dateRange.from)
  const [customTo, setCustomTo] = useState(dateRange.to)

  // Os dados salvos aparecem na hora; aqui a pessoa vê que há versão nova chegando.
  const isRefreshing = useIsFetching() > 0
  const handleRefresh = () => queryClient.invalidateQueries()

  const handlePreset = (preset: typeof DATE_PRESETS[number]['value']) => {
    setDatePreset(preset)
    setShowDateMenu(false)
    setShowCustom(false)
  }

  const presetLabel = DATE_PRESETS.find((p) => p.value === datePreset)?.label

  const handleApplyCustom = () => {
    if (!customFrom || !customTo || customFrom > customTo) return
    setDateRange({ from: customFrom, to: customTo })
    setShowDateMenu(false)
    setShowCustom(false)
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* Seletor de Conta */}
      <AccountPicker />

      {/* Seletor de Período */}
      <Popover.Root open={showDateMenu} onOpenChange={(v) => { setShowDateMenu(v); setShowCustom(false) }}>
        <Popover.Trigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <CalendarDays className="h-3.5 w-3.5 opacity-70" />
          <span>{presetLabel ?? 'Período'}</span>
          <span className="hidden tabular-nums text-muted-foreground sm:inline">
            {dateRange.from === dateRange.to ? fmtDate(dateRange.from) : `${fmtDate(dateRange.from)} a ${fmtDate(dateRange.to)}`}
          </span>
          <ChevronDown className="h-3.5 w-3.5 opacity-50" />
        </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={6} collisionPadding={12}
            className="z-50 max-h-[var(--radix-popover-content-available-height)] min-w-[220px] overflow-y-auto rounded-lg border border-border bg-popover py-1 shadow-xl animate-fade-in">
            {DATE_PRESETS.map((preset) => (
              <button
                key={preset.value}
                onClick={() => handlePreset(preset.value)}
                className={`w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors ${
                  datePreset === preset.value ? 'font-medium text-primary' : 'text-foreground'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <div className="border-t border-border my-1" />
            <button
              onClick={() => { setCustomFrom(dateRange.from); setCustomTo(dateRange.to); setShowCustom(!showCustom) }}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors ${
                datePreset === 'custom' ? 'font-medium text-primary' : 'text-foreground'
              }`}
            >
              Escolher datas
            </button>
            {showCustom && (
              <div className="px-2 pb-3 pt-1 flex flex-col gap-2">
                <Calendar
                  from={customFrom}
                  to={customTo}
                  onSelect={({ from, to }) => { setCustomFrom(from); setCustomTo(to) }}
                />
                <div className="px-1 text-center text-xs text-muted-foreground">
                  {fmtDate(customFrom)} a {fmtDate(customTo)}
                </div>
                <Button
                  size="sm"
                  className="mx-1"
                  disabled={!customFrom || !customTo || customFrom > customTo}
                  onClick={handleApplyCustom}
                >
                  Aplicar período
                </Button>
              </div>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {/* Botões de ação */}
      {onCompare && (
        <Button variant="outline" size="sm" onClick={onCompare}>
          Comparar Períodos
        </Button>
      )}

      <Button
        variant="ghost"
        size="sm"
        className="gap-2 text-muted-foreground"
        onClick={handleRefresh}
        disabled={isRefreshing}
        title="Atualizar dados"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        <span aria-live="polite">{isRefreshing ? 'Atualizando' : 'Atualizar'}</span>
      </Button>
    </div>
  )
}
