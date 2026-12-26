import { PageHeader } from '../../components/PageHeader'
import { Sparkles, Check, AlertTriangle } from 'lucide-react'

const breakdown = [
  { lb: 'Gancho (primeiros 3s)', v: 92, cor: 'hsl(var(--success))' },
  { lb: 'Clareza da oferta', v: 85, cor: 'hsl(var(--success))' },
  { lb: 'CTA', v: 78, cor: 'hsl(var(--primary))' },
  { lb: 'Gatilhos mentais', v: 71, cor: 'hsl(var(--primary))' },
  { lb: 'Prova / credibilidade', v: 54, cor: 'hsl(var(--warning))' },
]

export default function AnaliseCopy() {
  return (
    <div className="page max-w-6xl">
      <PageHeader title="Análise de copy" description="Avaliação do texto do anúncio, com sugestões antes de publicar" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* copy + score */}
        <div className="lg:col-span-2 glass-card p-6">
          <div className="text-xs text-muted-foreground mb-2">Copy analisada</div>
          <div className="rounded-xl p-4 text-sm leading-relaxed" style={{ background: 'hsl(var(--muted) / 0.6)' }}>
            "Sua clínica perde paciente porque ninguém responde a tempo? Com o Kualiz, a Liz atende na hora, organiza tudo no CRM e você vê o time inteiro numa tela. Comece hoje."
          </div>
          <div className="mt-5">
            <div className="text-xs text-muted-foreground mb-3">Avaliação por critério</div>
            {breakdown.map((b, i) => (
              <div key={i} className="mb-3">
                <div className="flex justify-between text-xs mb-1"><span>{b.lb}</span><b style={{ color: b.cor }}>{b.v}</b></div>
                <div className="h-2 rounded-full overflow-hidden" style={{ background: 'hsl(var(--muted))' }}><div className="h-full rounded-full" style={{ width: `${b.v}%`, background: b.cor }} /></div>
              </div>
            ))}
          </div>
        </div>

        {/* score geral */}
        <div className="glass-card p-6 flex flex-col items-center justify-center text-center">
          <div className="relative w-36 h-36 rounded-full flex items-center justify-center" style={{ background: 'conic-gradient(hsl(var(--success)) 0% 87%, hsl(var(--muted)) 87% 100%)' }}>
            <div className="w-28 h-28 rounded-full flex flex-col items-center justify-center" style={{ background: 'hsl(var(--card))' }}>
              <div className="text-4xl font-semibold">87</div>
              <div className="text-[11px] text-muted-foreground">de 100</div>
            </div>
          </div>
          <div className="mt-4 text-sm font-semibold text-success">Copy forte</div>
          <div className="text-xs text-muted-foreground mt-1">Acima da média da categoria (média 64).</div>
        </div>
      </div>

      {/* sugestões */}
      <div className="glass-card p-6">
        <h3 className="font-semibold mb-4 flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /> Sugestões da IA</h3>
        <ul className="space-y-3 text-sm">
          <li className="flex gap-3"><Check className="h-4 w-4 text-success shrink-0 mt-0.5" /><span><b>Gancho excelente.</b> A dor no início prende a atenção. Mantenha.</span></li>
          <li className="flex gap-3"><AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" /><span><b>Adicione prova.</b> Inclua um número concreto, ex: "clínicas atendem 3x mais rápido", pra subir o critério de credibilidade.</span></li>
          <li className="flex gap-3"><AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" /><span><b>Fortaleça o CTA.</b> Troque "Comece hoje" por algo com menor fricção, ex: "Veja como funciona em 2 minutos".</span></li>
        </ul>
      </div>
    </div>
  )
}
