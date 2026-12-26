// Contas de anúncio e saldo: leitura da Meta + regras de situação.
// Usado pelo painel (meta-api) e pelo alerta (alerta-saldo), para que a tela e
// o aviso no celular nunca digam coisas diferentes. Só LÊ da Meta.

const GRAPH = "https://graph.facebook.com/v22.0";
const TZ = "America/Sao_Paulo";

// ─── Graph ───────────────────────────────────────────────────────────────────
async function graph(path: string, params: Record<string, string>, token: string) {
  const url = new URL(`${GRAPH}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("access_token", token);
  let r: Response;
  try {
    r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    // O erro nativo do fetch traz a URL inteira, com o token dentro.
    throw new Error(`Falha de rede ao consultar a Meta (${(e as Error).name})`);
  }
  const body = await r.json().catch(() => null);
  if (!r.ok || body?.error) throw new Error(body?.error?.message ?? `HTTP ${r.status}`);
  return body;
}

type Linha = Record<string, unknown>;

async function graphTodas(path: string, params: Record<string, string>, token: string): Promise<Linha[]> {
  const out: Linha[] = [];
  let after: string | undefined;
  do {
    const p = await graph(path, after ? { ...params, after } : params, token);
    out.push(...(p.data ?? []));
    // cursors.after vem até na última página; só "next" diz que há mais.
    after = p.paging?.next ? p.paging.cursors?.after : undefined;
  } while (after);
  return out;
}

const num = (v: unknown) => parseFloat(String(v ?? "0")) || 0;

// ─── Configuração ────────────────────────────────────────────────────────────
export interface ConfigMeta {
  tokenCompartilhado: string | null;
  tokensPorConta: Record<string, string>;
  businessIds: string[];
  contasExtras: string[];
}

const lista = (csv?: string | null) =>
  (csv ?? "").split(",").map((x) => x.trim().replace(/^act_/, "")).filter(Boolean);

/** Lê tudo de adspro_config numa consulta só. */
// deno-lint-ignore no-explicit-any
export async function lerConfig(sb: any): Promise<ConfigMeta> {
  const { data, error } = await sb.from("adspro_config").select("key,value")
    .in("key", ["meta_access_token", "meta_account_tokens", "meta_business_ids", "meta_extra_accounts"]);
  if (error) throw new Error(`adspro_config: ${error.message}`);
  const v = (k: string) => (data as { key: string; value: string }[]).find((r) => r.key === k)?.value;
  let tokensPorConta: Record<string, string> = {};
  try { tokensPorConta = JSON.parse(v("meta_account_tokens") ?? "{}"); } catch { /* mapa inválido */ }
  return {
    tokenCompartilhado: Deno.env.get("META_ACCESS_TOKEN") ?? v("meta_access_token") ?? null,
    tokensPorConta,
    businessIds: lista(v("meta_business_ids") || "660046657198021"),
    contasExtras: lista(v("meta_extra_accounts")),
  };
}

// ─── Lista de contas ─────────────────────────────────────────────────────────
const CAMPOS_CONTA = "id,name,account_status,currency,timezone_name,balance,amount_spent,spend_cap";

export function mapAccount(a: Linha) {
  const metaId = String(a.id).replace(/^act_/, "");
  const now = new Date().toISOString();
  const cents = (v: unknown) => (v == null ? null : num(v) / 100);
  return {
    id: metaId,
    userId: "self",
    metaAccountId: metaId,
    accountName: ((a.name as string) || metaId).trim(),
    currency: (a.currency as string) || "BRL",
    timezone: (a.timezone_name as string) || TZ,
    accountStatus: (a.account_status as number) ?? 1,
    balance: cents(a.balance),
    amountSpent: cents(a.amount_spent),
    spendCap: num(a.spend_cap) > 0 ? num(a.spend_cap) / 100 : null,
    isActive: true,
    isPrincipal: false,
    source: "oauth",
    connectedAt: now,
    lastSyncAt: now,
  };
}
export type Conta = ReturnType<typeof mapAccount>;

/**
 * Tenta me/adaccounts (token de usuário traz todas). Sem resultado (token de
 * página), junta as contas dos businesses configurados. Sempre soma as contas
 * fixas. `cfg` null = usuário que não é o dono: só vê as contas do token dele.
 */
export async function listarContas(token: string, cfg: ConfigMeta | null): Promise<Conta[]> {
  const params = { fields: CAMPOS_CONTA, limit: "500" };
  // Conta sem acesso é ignorada, como sempre foi.
  const semErro = (p: Promise<Linha[]>) => p.catch(() => [] as Linha[]);

  const [proprias, extras] = await Promise.all([
    semErro(graphTodas("me/adaccounts", params, token)).then(async (r) => {
      if (r.length || !cfg) return r;
      const porBiz = cfg.businessIds.flatMap((b) =>
        ["owned_ad_accounts", "client_ad_accounts"].map((e) => semErro(graphTodas(`${b}/${e}`, params, token)))
      );
      return (await Promise.all(porBiz)).flat();
    }),
    Promise.all((cfg?.contasExtras ?? []).map((id) =>
      semErro(graph(`act_${id}`, { fields: CAMPOS_CONTA }, cfg!.tokensPorConta[id] || token).then((a) => [a]))
    )).then((r) => r.flat()),
  ]);

  const vistas = new Map<string, Conta>();
  for (const a of [...proprias, ...extras]) {
    const c = mapAccount(a);
    if (!vistas.has(c.id)) vistas.set(c.id, c);
  }
  return [...vistas.values()];
}

// ─── Saldo ───────────────────────────────────────────────────────────────────
export interface LeituraSaldo {
  /** Saldo pré-pago disponível em reais; null = pós-pago ou não informado. */
  saldo: number | null;
  /** true = estimado por limite de gastos, a Meta não informou o saldo. */
  aproximado: boolean;
  /** Gasto médio por dia, últimos 7 dias completos (desde o 1º dia com gasto). */
  mediaDia: number;
  gastoOntem: number;
  gastoHoje: number;
  /** Há anúncio que deveria estar rodando agora. Só consultado em suspeita de parada. */
  temAnuncioAtivo: boolean;
}

/** "Saldo disponível (R$1.475,79 BRL)" → 1475.79 */
export function extrairSaldo(s?: string): number | null {
  const m = s?.match(/R\$\s*([\d.]+,\d{2})/);
  return m ? Number(m[1].replace(/\./g, "").replace(",", ".")) : null;
}

export function hojeNoFuso(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}
export function somarDias(data: string, n: number): string {
  const [y, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function resumirGasto(linhas: { date_start?: string; spend?: string }[], hoje: string) {
  const porDia = new Map(linhas.map((l) => [String(l.date_start), num(l.spend)]));
  const dias = Array.from({ length: 7 }, (_, i) => porDia.get(somarDias(hoje, i - 7)) ?? 0);
  const primeiro = dias.findIndex((g) => g > 0);
  const usados = primeiro < 0 ? [] : dias.slice(primeiro);
  return {
    mediaDia: usados.length ? usados.reduce((s, g) => s + g, 0) / usados.length : 0,
    gastoOntem: dias[6],
    gastoHoje: porDia.get(hoje) ?? 0,
  };
}

/** Anúncio "ACTIVE" cujo conjunto/campanha já terminou ou ainda não começou não conta. */
export function deveriaRodar(ad: Linha, agora = Date.now()): boolean {
  const conj = ad.adset as { start_time?: string; end_time?: string } | undefined;
  const camp = ad.campaign as { stop_time?: string } | undefined;
  const t = (s?: string) => { const n = s ? Date.parse(s) : NaN; return n > 0 ? n : null; };
  const fim = t(conj?.end_time), inicio = t(conj?.start_time), fimCamp = t(camp?.stop_time);
  return !((fim && fim < agora) || (fimCamp && fimCamp < agora) || (inicio && inicio > agora));
}

const QUASE_NADA = 0.1; // abaixo de 10% da média = na prática, não está rodando
const semGasto = (l: LeituraSaldo) =>
  l.mediaDia > 0 && l.gastoOntem < l.mediaDia * QUASE_NADA && l.gastoHoje < l.mediaDia * QUASE_NADA;

export async function lerSaldo(contaId: string, token: string): Promise<LeituraSaldo> {
  const hoje = hojeNoFuso();
  const [info, ins] = await Promise.all([
    graph(`act_${contaId}`, { fields: "amount_spent,spend_cap,funding_source_details{display_string}" }, token),
    graph(`act_${contaId}/insights`, {
      fields: "spend", time_increment: "1", limit: "30",
      time_range: JSON.stringify({ since: somarDias(hoje, -7), until: hoje }),
    }, token),
  ]);

  let saldo = extrairSaldo(info.funding_source_details?.display_string);
  let aproximado = false;
  if (saldo === null && num(info.spend_cap) > 0) {
    saldo = Math.max(0, (num(info.spend_cap) - num(info.amount_spent)) / 100);
    aproximado = true;
  }
  const l: LeituraSaldo = { saldo, aproximado, ...resumirGasto(ins.data ?? [], hoje), temAnuncioAtivo: false };
  if (semGasto(l)) {
    const ads = await graphTodas(`act_${contaId}/ads`, {
      fields: "id,adset{start_time,end_time},campaign{stop_time}",
      effective_status: '["ACTIVE"]', limit: "100",
    }, token);
    l.temAnuncioAtivo = ads.some((a) => deveriaRodar(a));
  }
  return l;
}

// ─── Situação ────────────────────────────────────────────────────────────────
export type Situacao = "zerado" | "urgente" | "atencao" | "parada" | "ok" | "sem_uso";

/** Quantos dias o saldo dura no ritmo atual. null = não dá para calcular. */
export const diasRestantes = (l: LeituraSaldo) =>
  l.saldo === null || l.mediaDia <= 0 ? null : l.saldo / l.mediaDia;

/** 0 = tranquilo, 1 = menos de 3 dias, 2 = menos de 1 dia, 3 = zerado. */
export function nivelSaldo(l: LeituraSaldo): 0 | 1 | 2 | 3 {
  const d = diasRestantes(l);
  // Sem gasto na semana = conta parada de propósito: não é urgência.
  if (d === null) return 0;
  if (l.saldo! < 1) return 3;
  return d < 1 ? 2 : d < 3 ? 1 : 0;
}

export const estaParada = (l: LeituraSaldo) => nivelSaldo(l) !== 3 && l.temAnuncioAtivo && semGasto(l);

export function situacao(l: LeituraSaldo): Situacao {
  const n = nivelSaldo(l);
  if (n === 3) return "zerado";
  if (n === 2) return "urgente";
  if (estaParada(l)) return "parada";
  if (n === 1) return "atencao";
  return l.mediaDia > 0 || l.gastoHoje > 0 ? "ok" : "sem_uso";
}

// ─── Decisão do alerta ───────────────────────────────────────────────────────
export interface EstadoAlerta {
  nivel: number;
  parada: boolean;
  saldo: number | null;
  recarga_em: string | null;
}
export interface Aviso { titulo: string; texto: string }

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const FOLGA_RECARGA = 24 * 3600_000;

/** Um aviso por nível: só avisa de novo se piorar ou depois de uma recarga. */
export function decidir(nome: string, l: LeituraSaldo, antes: EstadoAlerta | null, agora = new Date()) {
  const e: EstadoAlerta = antes ?? { nivel: 0, parada: false, saldo: null, recarga_em: null };
  const avisos: Aviso[] = [];
  const recarregou = l.saldo !== null && e.saldo !== null && l.saldo > e.saldo + 1;
  const nivelAntes = recarregou ? 0 : e.nivel;
  const recargaEm = recarregou ? agora.toISOString() : e.recarga_em;
  const nivel = nivelSaldo(l);
  const media = `Gasto médio de ${brl(l.mediaDia)} por dia.`;

  if (nivel > nivelAntes) {
    const resta = `Restam ${l.aproximado ? "cerca de " : ""}${brl(l.saldo ?? 0)}`;
    if (nivel === 3) avisos.push({ titulo: `Saldo zerado: ${nome}`, texto: `Os anúncios param sem recarga. ${media}` });
    if (nivel === 2) avisos.push({ titulo: `Saldo acaba hoje: ${nome}`, texto: `${resta}, menos de 1 dia. ${media}` });
    if (nivel === 1) {
      const d = Math.floor(diasRestantes(l)!);
      avisos.push({ titulo: `Saldo baixo: ${nome}`, texto: `${resta}, cerca de ${d} ${d === 1 ? "dia" : "dias"}. ${media}` });
    }
  }

  // Depois da recarga a Meta leva um tempo para voltar a entregar.
  const emFolga = recargaEm !== null && agora.getTime() - Date.parse(recargaEm) < FOLGA_RECARGA;
  let parada = e.parada;
  if (estaParada(l)) {
    if (!parada && !emFolga) {
      parada = true;
      avisos.push({
        titulo: `Parou de gastar: ${nome}`,
        texto: `Há anúncios ativos, mas quase nada foi gasto desde ontem. O normal é ${brl(l.mediaDia)} por dia.`,
      });
    }
  } else if (l.mediaDia > 0 && !semGasto(l)) {
    parada = false; // voltou a entregar
  }

  const depois: EstadoAlerta = {
    nivel: Math.max(nivelAntes, nivel),
    parada,
    saldo: l.saldo ?? e.saldo,
    recarga_em: recargaEm,
  };
  return { avisos, depois };
}
