// AdsPro — Edge Function que substitui a API (Railway) sem custo.
// Lê o token Meta (por usuário via OAuth, ou o token compartilhado de config) e chama a Graph API.
// Roteia os caminhos /api/* que o frontend consome, incluindo OAuth e escrita de status.
import { midiaDoCriativo, urlDaPrevia } from "../_shared/criativo.ts";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { diasRestantes, lerConfig, lerSaldo, listarContas, situacao } from "../_shared/contas.ts";

const META = "https://graph.facebook.com/v19.0";
const FB_DIALOG = "https://www.facebook.com/v19.0/dialog/oauth";

const APP_ID = Deno.env.get("META_APP_ID") ?? "1230523169225608";
const WEB_URL = Deno.env.get("ADSPRO_WEB_URL") ?? "https://adspro-web.vercel.app";
// App secret: env (se setado como secret) ou tabela adspro_config (key='meta_app_secret').
async function getAppSecret(): Promise<string> {
  return Deno.env.get("META_APP_SECRET") ?? (await getConfig("meta_app_secret")) ?? "";
}
// Redirect precisa bater EXATAMENTE com o cadastrado no app Meta.
const REDIRECT_URI =
  Deno.env.get("META_REDIRECT_URI") ??
  `${Deno.env.get("SUPABASE_URL")}/functions/v1/meta-api/api/auth/meta/callback`;
const OAUTH_SCOPE = "ads_read,ads_management,business_management,read_insights,pages_show_list";

// Origem fechada por allow-list. Com "*", qualquer site na internet conseguia
// falar com esta API pelo navegador do usuário.
const ALLOWED_ORIGINS = new Set(
  (Deno.env.get("ALLOWED_ORIGINS") ?? "https://ads.7otoni.com.br,https://adspro-web.vercel.app,http://localhost:5173")
    .split(",").map((o) => o.trim()).filter(Boolean),
);

let cors: Record<string, string> = {
  "Access-Control-Allow-Origin": WEB_URL,
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

function corsFor(origin: string | null): Record<string, string> {
  return {
    ...cors,
    "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : WEB_URL,
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

function admin(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

// ─── Auth do usuário logado (JWT do Supabase) ───────────────────────────────
// Dono(s) desta instância interna. Só eles podem usar o token compartilhado de
// system user; para qualquer outro usuário logado, ele simplesmente não existe.
const OWNER_EMAILS = new Set(
  (Deno.env.get("OWNER_EMAILS") ?? "seteotoni@gmail.com")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
);

interface AuthUser { id: string; email: string; isOwner: boolean }

async function getUser(req: Request): Promise<AuthUser | null> {
  const auth = req.headers.get("Authorization") ?? "";
  const jwt = auth.replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  try {
    const { data } = await admin().auth.getUser(jwt);
    const u = data.user;
    if (!u?.id) return null;
    const email = (u.email ?? "").toLowerCase();
    return { id: u.id, email, isOwner: OWNER_EMAILS.has(email) };
  } catch {
    return null;
  }
}

async function getConfig(key: string): Promise<string | null> {
  const { data } = await admin().from("adspro_config").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}

// Token do usuário (OAuth) se existir; senão o token compartilhado (config/env).
async function getSharedToken(): Promise<string | null> {
  const envTok = Deno.env.get("META_ACCESS_TOKEN");
  if (envTok) return envTok;
  return await getConfig("meta_access_token");
}

async function getUserToken(user: AuthUser): Promise<string | null> {
  const { data } = await admin()
    .from("adspro_user_meta")
    .select("access_token")
    .eq("user_id", user.id)
    .maybeSingle();
  if (data?.access_token) return data.access_token;
  // Antes, QUALQUER chamada sem OAuth próprio caía aqui — inclusive anônima —
  // e recebia o token de system user do dono.
  return user.isOwner ? await getSharedToken() : null;
}

// Mapa conta→token (config meta_account_tokens, JSON). Algumas contas só são
// acessíveis por um token específico (ex.: system user). Cai no fallback se não houver.
async function getAccountTokens(): Promise<Record<string, string>> {
  const raw = await getConfig("meta_account_tokens");
  if (!raw) return {};
  try { return JSON.parse(raw) as Record<string, string>; } catch { return {}; }
}

async function tokenForAccount(accountId: string, fallback: string, isOwner: boolean): Promise<string> {
  const id = accountId.replace(/^act_/, "");
  // O mapa é de tokens de system user do dono: ninguém mais pode alcançá-lo.
  if (!id || !isOwner) return fallback;
  const map = await getAccountTokens();
  return map[id] || fallback;
}

// ─── Graph helpers ──────────────────────────────────────────────────────────
async function graph<T>(endpoint: string, params: Record<string, string>, token: string): Promise<T> {
  const url = new URL(`${META}/${endpoint}`);
  url.searchParams.set("access_token", token);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString());
  const j = await res.json();
  if (j.error) throw new Error(`Meta ${j.error.code}: ${j.error.message}`);
  return j as T;
}

async function graphPost(endpoint: string, params: Record<string, string>, token: string): Promise<unknown> {
  const body = new URLSearchParams({ ...params, access_token: token });
  const res = await fetch(`${META}/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const j = await res.json();
  if (j.error) throw new Error(`Meta ${j.error.code}: ${j.error.message}`);
  return j;
}

async function graphAll<T>(endpoint: string, params: Record<string, string>, token: string): Promise<T[]> {
  const out: T[] = [];
  let after: string | undefined;
  do {
    const p = { ...params };
    if (after) p["after"] = after;
    const page = await graph<{ data: T[]; paging?: { cursors?: { after?: string }; next?: string } }>(endpoint, p, token);
    out.push(...(page.data ?? []));
    // cursors.after vem até na última página: sem olhar "next", toda consulta
    // fazia uma chamada extra e vazia à Meta.
    after = page.paging?.next ? page.paging.cursors?.after : undefined;
  } while (after);
  return out;
}

// ─── Datas ───────────────────────────────────────────────────────────────────
// As contas reportam no fuso delas; usar UTC desloca o dia e faz o número
// divergir do Gerenciador de Anúncios.
const ACCOUNT_TZ = Deno.env.get("ADSPRO_ACCOUNT_TZ") ?? "America/Sao_Paulo";

/** "YYYY-MM-DD" de hoje no fuso da conta. */
function todayInTz(timeZone = ACCOUNT_TZ): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Soma dias a uma data "YYYY-MM-DD" (aritmética de calendário, sem fuso). */
function shiftDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Dias inteiros entre duas datas "YYYY-MM-DD". */
function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

// ─── parseInsights (portado de metaApi.ts) ───────────────────────────────────
type Action = { action_type: string; value: string };
const num = (v: unknown) => parseFloat(String(v ?? "0")) || 0;
const act = (arr: Action[] | undefined, t: string) => num(arr?.find((a) => a.action_type === t)?.value);

function parseInsights(d: Record<string, unknown> | undefined) {
  const data = d ?? {};
  const actions = data.actions as Action[] | undefined;
  const actionValues = data.action_values as Action[] | undefined;
  const outbound = data.outbound_clicks as Action[] | undefined;
  const outboundCtr = data.outbound_clicks_ctr as Action[] | undefined;

  const spend = num(data.spend);
  const purchases = act(actions, "purchase");
  const purchaseValue = act(actionValues, "purchase");
  const leads = act(actions, "lead");
  const conversations = act(actions, "onsite_conversion.messaging_conversation_started_7d");
  const linkClicks = act(outbound, "outbound_click") || act(actions, "link_click");
  const roas = purchaseValue > 0 && spend > 0 ? purchaseValue / spend : 0;
  const results = purchases || leads || 0;

  return {
    spend,
    impressions: num(data.impressions),
    clicks: num(data.clicks),
    reach: num(data.reach),
    frequency: num(data.frequency),
    ctr: num(data.ctr),
    cpm: num(data.cpm),
    cpp: num(data.cpp),
    cpc: num(data.cpc),
    purchases,
    purchaseValue,
    roas,
    addToCart: act(actions, "add_to_cart"),
    leads,
    costPerLead: leads > 0 ? spend / leads : null,
    costPerPurchase: purchases > 0 ? spend / purchases : null,
    linkClicks,
    ctrLink: num(outboundCtr?.find((a) => a.action_type === "outbound_click")?.value),
    cpcLink: linkClicks > 0 ? spend / linkClicks : 0,
    websiteViews: act(actions, "landing_page_view"),
    videoViews: act(actions, "video_view"),
    pageEngagements: act(actions, "page_engagement"),
    conversations,
    costPerConversation: conversations > 0 ? spend / conversations : null,
    results,
    costPerResult: results > 0 ? spend / results : null,
    revenueByUtm: purchaseValue,
    roardByUtm: roas,
    resultsByUtm: results,
    ticketAverage: purchases > 0 ? purchaseValue / purchases : null,
  };
}

const INSIGHT_FIELDS =
  "spend,impressions,clicks,reach,frequency,ctr,cpm,cpp,cpc,actions,action_values,cost_per_action_type,outbound_clicks,outbound_clicks_ctr";

// Lista as contas e, em paralelo, lê saldo e ritmo de gasto de cada uma.
// Conta que a Meta não deixa ler volta com accountSituation "indisponivel".
async function listAccounts(token: string, isOwner: boolean) {
  // Contas e tokens fixados em config são da operação do dono: só valem para ele.
  const cfg = isOwner ? await lerConfig(admin()) : null;
  const contas = await listarContas(token, cfg);
  return await Promise.all(contas.map(async (c) => {
    try {
      const l = await lerSaldo(c.id, cfg?.tokensPorConta[c.id] || token);
      return {
        ...c,
        availableBalance: l.saldo,
        balanceApprox: l.aproximado,
        avgDailySpend: l.mediaDia,
        daysLeft: diasRestantes(l),
        accountSituation: situacao(l),
      };
    } catch (err) {
      console.error(`saldo ${c.id}:`, (err as Error).message);
      return {
        ...c, availableBalance: null, balanceApprox: false, avgDailySpend: null,
        daysLeft: null, accountSituation: "indisponivel",
      };
    }
  }));
}

// ─── OAuth ───────────────────────────────────────────────────────────────────
async function buildOAuthUrl(userId: string): Promise<string> {
  const { data } = await admin().from("adspro_oauth_state").insert({ user_id: userId }).select("state").single();
  const state = data!.state as string;
  const u = new URL(FB_DIALOG);
  u.searchParams.set("client_id", APP_ID);
  u.searchParams.set("redirect_uri", REDIRECT_URI);
  u.searchParams.set("state", state);
  u.searchParams.set("scope", OAUTH_SCOPE);
  u.searchParams.set("response_type", "code");
  return u.toString();
}

function redirectWeb(qs: string): Response {
  return new Response(null, { status: 302, headers: { ...cors, Location: `${WEB_URL}/auth/meta/callback?${qs}` } });
}

async function handleCallback(code: string, state: string): Promise<Response> {
  const sb = admin();
  // Consome o state (identifica o usuário) e limpa states antigos.
  const { data: st } = await sb.from("adspro_oauth_state").select("user_id").eq("state", state).maybeSingle();
  if (!st) return redirectWeb(`error=${encodeURIComponent("Sessão de conexão expirada. Tente novamente.")}`);
  const userId = st.user_id as string;
  await sb.from("adspro_oauth_state").delete().eq("state", state);
  await sb.from("adspro_oauth_state").delete().lt("created_at", new Date(Date.now() - 3600_000).toISOString());

  try {
    const APP_SECRET = await getAppSecret();
    // code → token curto (chamada direta; não passa access_token, usa client_secret)
    const shortUrl = new URL(`${META}/oauth/access_token`);
    shortUrl.searchParams.set("client_id", APP_ID);
    shortUrl.searchParams.set("redirect_uri", REDIRECT_URI);
    shortUrl.searchParams.set("client_secret", APP_SECRET);
    shortUrl.searchParams.set("code", code);
    const shortRes = await fetch(shortUrl.toString());
    const short = await shortRes.json();
    if (short.error) throw new Error(short.error.message);

    // token curto → token longo (60 dias)
    const longUrl = new URL(`${META}/oauth/access_token`);
    longUrl.searchParams.set("grant_type", "fb_exchange_token");
    longUrl.searchParams.set("client_id", APP_ID);
    longUrl.searchParams.set("client_secret", APP_SECRET);
    longUrl.searchParams.set("fb_exchange_token", short.access_token);
    const longRes = await fetch(longUrl.toString());
    const longJson = await longRes.json();
    const token: string = longJson.access_token ?? short.access_token;
    const expiresIn: number = longJson.expires_in ?? 60 * 86400;

    const me = await graph<{ id: string; name: string }>("me", { fields: "id,name" }, token);

    await sb.from("adspro_user_meta").upsert({
      user_id: userId,
      fb_user_id: me.id,
      fb_user_name: me.name,
      access_token: token,
      token_expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    });

    return redirectWeb(`success=true&name=${encodeURIComponent(me.name)}`);
  } catch (err) {
    return redirectWeb(`error=${encodeURIComponent((err as Error).message)}`);
  }
}

// ─── Handler ─────────────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  cors = corsFor(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const url = new URL(req.url);
  const i = url.pathname.indexOf("/api/");
  const route = i >= 0 ? url.pathname.slice(i) : url.pathname;
  const q = url.searchParams;
  // IDs da Graph são numéricos. Sem esta allow-list, um accountId como
  // "1/../../v19.0/me/adaccounts" era normalizado por new URL() e virava outra
  // chamada na Graph com o token do dono. Idem "1?fields=...".
  const isGraphId = (v: string) => /^\d{5,25}$/.test(v);
  const rawAccountId = (q.get("accountId") || "").replace(/^act_/, "");
  if (rawAccountId && !isGraphId(rawAccountId)) {
    return json({ error: "accountId inválido.", code: "INVALID_ID" }, 400);
  }
  const accountId = rawAccountId;
  const from = q.get("from") || q.get("from1") || "";
  const to = q.get("to") || q.get("to1") || "";
  const tr = () => JSON.stringify({ since: from, until: to });

  // ── OAuth callback (público, vem do Facebook, sem JWT) ──
  if (route.includes("/auth/meta/callback")) {
    const code = q.get("code");
    const state = q.get("state") || "";
    const oauthErr = q.get("error_description") || q.get("error");
    if (oauthErr) return redirectWeb(`error=${encodeURIComponent(oauthErr)}`);
    if (!code) return redirectWeb(`error=${encodeURIComponent("Código de autorização ausente.")}`);
    return await handleCallback(code, state);
  }

  const user = await getUser(req);

  // Default-deny. A função estava deployada com --no-verify-jwt, então qualquer
  // request anônima chegava aqui e era atendida com o token do dono.
  if (!user) {
    if (route.includes("/auth/meta/status")) return json({ connected: false, connection: null });
    return json({ error: "Não autenticado", code: "UNAUTHENTICATED" }, 401);
  }
  const userId = user.id;

  try {
    // ── Gerar URL de OAuth (precisa do usuário logado) ──
    if (route.includes("/auth/meta/url")) {
      if (!(await getAppSecret())) return json({ error: "OAuth não configurado (falta META_APP_SECRET)." }, 500);
      return json({ url: await buildOAuthUrl(userId) });
    }

    // ── Desconectar ──
    if (route.includes("/auth/meta") && req.method === "DELETE") {
      await admin().from("adspro_user_meta").delete().eq("user_id", userId);
      return json({ success: true });
    }

    const token = await getUserToken(user);
    if (!token) {
      if (route.includes("/auth/meta/status")) return json({ connected: false, connection: null });
      // 200 + lista vazia fazia o dashboard parecer quebrado em vez de pedir conexão.
      return json({
        error: "Conecte sua conta do Facebook para ver seus dados.",
        code: "META_DISCONNECTED",
      }, 401);
    }
    // Token específico da conta selecionada (system user do dono), se houver.
    const acctToken = accountId ? await tokenForAccount(accountId, token, user.isOwner) : token;

    // ── Status da conexão ──
    if (route.includes("/auth/meta/status")) {
      try {
        const me = await graph<{ id: string; name: string }>("me", { fields: "id,name" }, token);
        return json({
          connected: true,
          connection: {
            id: "1", userId: userId ?? "self", fbUserId: me.id, fbUserName: me.name,
            fbUserEmail: null, tokenExpiresAt: new Date(Date.now() + 60 * 864e5).toISOString(),
            tokenInvalid: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          },
        });
      } catch {
        return json({ connected: false, connection: null });
      }
    }

    // ── Escrita: ativar/pausar campanha, conjunto ou anúncio ──
    if (route.includes("/api/entity/status")) {
      // Só POST. Em GET, um <img src="...&status=PAUSED"> num e-mail ou o
      // preview de link do WhatsApp pausava campanha sozinho.
      if (req.method !== "POST") {
        return json({ error: "Método não permitido.", code: "METHOD_NOT_ALLOWED" }, 405);
      }
      const bodyText = await req.text();
      let id = q.get("id") || "";
      let status = (q.get("status") || "").toUpperCase();
      let acct = accountId;
      if (bodyText) {
        try {
          const b = JSON.parse(bodyText);
          id = b.id ?? id;
          status = String(b.status ?? status).toUpperCase();
          if (b.accountId) acct = String(b.accountId).replace(/^act_/, "");
        } catch { /* ignora */ }
      }
      // graphPost concatena o id na URL: sem esta allow-list, um id com "/" ou
      // "?" transformava "mudar status" em qualquer escrita na Graph API.
      if (!isGraphId(id) || (status !== "ACTIVE" && status !== "PAUSED")) {
        return json({ error: "Parâmetros inválidos (id, status ACTIVE|PAUSED)." }, 400);
      }
      if (acct && !isGraphId(acct)) {
        return json({ error: "accountId inválido.", code: "INVALID_ID" }, 400);
      }
      const writeToken = acct ? await tokenForAccount(acct, token, user.isOwner) : token;
      await graphPost(id, { status }, writeToken);
      return json({ success: true, id, status });
    }

    // ── Contas ──
    if (route.startsWith("/api/accounts") || route.startsWith("/api/meta/ad-accounts")) {
      return json({ data: await listAccounts(token, user.isOwner) });
    }

    // ── Última veiculação ──
    // Detecta conta/campanha que parou de entregar (saldo zerado, rejeição, pausa
    // esquecida). Varre o histórico diário e pega o último dia com impressão.
    if (route.startsWith("/api/insights/last-delivery")) {
      const lookback = Math.min(Math.max(parseInt(q.get("lookback") || "90", 10) || 90, 7), 180);
      const until = todayInTz();
      const since = shiftDays(until, -lookback);
      const ids = (q.get("accountIds") || accountId)
        .split(",").map((s) => s.trim().replace(/^act_/, "")).filter(Boolean)
        .filter(isGraphId)   // descarta IDs malformados antes de ir para a Graph
        .slice(0, 30);       // cada id vira paginação completa: limita o amplificador

      const results = await Promise.all(ids.map(async (id) => {
        try {
          const t = await tokenForAccount(id, token, user.isOwner);
          const rows = await graphAll<Record<string, unknown>>(
            `act_${id}/insights`,
            {
              fields: "campaign_id,campaign_name,impressions,spend",
              level: "campaign",
              time_increment: "1",
              time_range: JSON.stringify({ since, until }),
              limit: "500",
            },
            t,
          );

          const byCampaign = new Map<string, { id: string; name: string; lastDate: string; spend: number }>();
          let accountLast = "";
          for (const r of rows) {
            if (num(r.impressions) <= 0) continue;
            const date = String(r.date_start ?? "");
            if (!date) continue;
            if (date > accountLast) accountLast = date;
            const cid = String(r.campaign_id ?? "");
            const prev = byCampaign.get(cid);
            const spend = num(r.spend);
            if (!prev) {
              byCampaign.set(cid, { id: cid, name: String(r.campaign_name ?? cid), lastDate: date, spend });
            } else {
              prev.spend += spend;
              if (date > prev.lastDate) prev.lastDate = date;
            }
          }

          return {
            accountId: id,
            lastDelivery: accountLast || null,
            daysSince: accountLast ? daysBetween(accountLast, until) : null,
            lookbackDays: lookback,
            campaigns: [...byCampaign.values()]
              .map((c) => ({
                id: c.id,
                name: c.name,
                lastDelivery: c.lastDate,
                daysSince: daysBetween(c.lastDate, until),
                spend: c.spend,
              }))
              .sort((a, b) => b.daysSince - a.daysSince),
          };
        } catch (err) {
          return { accountId: id, error: (err as Error).message, lastDelivery: null, daysSince: null, campaigns: [] };
        }
      }));

      return json({ data: results });
    }

    // ── Métricas agregadas ──
    if (route.startsWith("/api/insights/metrics")) {
      const r = await graph<{ data: Record<string, unknown>[] }>(
        `act_${accountId}/insights`,
        { fields: INSIGHT_FIELDS + ",website_ctr", time_range: tr() },
        acctToken,
      );
      return json({ data: parseInsights(r.data?.[0]) });
    }

    // ── Demografia (breakdowns) ──
    if (route.startsWith("/api/insights/demographics")) {
      // Allow-list: qualquer string ia direto como breakdown para a Graph API.
      const BREAKDOWNS = new Set(["age", "gender", "age_gender", "region", "country"]);
      const bd = (q.get("breakdown") || "age").toLowerCase();
      if (!BREAKDOWNS.has(bd)) {
        return json({ error: "breakdown inválido.", code: "INVALID_BREAKDOWN" }, 400);
      }
      const breakdowns = bd === "age_gender" ? "age,gender" : bd; // age | gender | age,gender | region | country
      const rows = await graphAll<Record<string, unknown>>(
        `act_${accountId}/insights`,
        { fields: "spend,impressions,clicks,reach,actions,action_values", breakdowns, time_range: tr(), limit: "500" },
        acctToken,
      );
      const data = rows.map((d) => {
        const actions = d.actions as Action[] | undefined;
        const spend = num(d.spend);
        const purchases = act(actions, "purchase");
        const leads = act(actions, "lead");
        const age = d.age as string | undefined;
        const gender = d.gender as string | undefined;
        const region = d.region as string | undefined;
        const country = d.country as string | undefined;
        const label = [age, gender].filter(Boolean).join(" · ") || region || country || "—";
        return {
          key: label,
          age: age ?? null,
          gender: gender ?? null,
          spend,
          impressions: num(d.impressions),
          clicks: num(d.clicks),
          reach: num(d.reach),
          leads,
          purchases,
          results: purchases || leads || 0,
        };
      });
      return json({ data });
    }

    // ── Comparação de períodos ──
    if (route.startsWith("/api/insights/compare")) {
      const from2 = q.get("from2") || "";
      const to2 = q.get("to2") || "";
      const fetchAgg = async (s: string, u: string) => {
        const r = await graph<{ data: Record<string, unknown>[] }>(
          `act_${accountId}/insights`,
          { fields: INSIGHT_FIELDS, time_range: JSON.stringify({ since: s, until: u }) },
          acctToken,
        );
        return parseInsights(r.data?.[0]);
      };
      const [current, previous] = await Promise.all([fetchAgg(from, to), fetchAgg(from2, to2)]);
      return json({ data: { current, previous } });
    }

    // ── Série diária ──
    if (route.startsWith("/api/insights/daily")) {
      const rows = await graphAll<Record<string, unknown>>(
        `act_${accountId}/insights`,
        { fields: "spend,impressions,clicks,reach,actions,action_values,outbound_clicks", time_increment: "1", time_range: tr(), limit: "90" },
        acctToken,
      );
      return json({
        data: rows.map((d) => {
          const spend = num(d.spend);
          const pv = act(d.action_values as Action[], "purchase");
          return {
            date: d.date_start,
            spend,
            impressions: num(d.impressions),
            clicks: num(d.clicks),
            reach: num(d.reach),
            purchases: act(d.actions as Action[], "purchase"),
            purchaseValue: pv,
            revenueByUtm: pv,
            roas: pv > 0 && spend > 0 ? pv / spend : 0,
            leads: act(d.actions as Action[], "lead"),
            conversations: act(d.actions as Action[], "onsite_conversion.messaging_conversation_started_7d"),
          };
        }),
      });
    }

    // ── Campanhas ──
    if (route.startsWith("/api/campaigns")) {
      const raw = await graphAll<Record<string, unknown>>(
        `act_${accountId}/campaigns`,
        {
          fields: `id,name,status,effective_status,objective,daily_budget,lifetime_budget,start_time,stop_time,insights.time_range(${tr()}){${INSIGHT_FIELDS}}`,
          limit: "200",
        },
        acctToken,
      );
      return json({
        data: raw.map((c) => {
          const ins = (c.insights as { data?: Record<string, unknown>[] } | undefined)?.data?.[0];
          return {
            id: c.id,
            name: c.name,
            status: c.status,
            effectiveStatus: c.effective_status ?? c.status,
            objective: c.objective,
            dailyBudget: c.daily_budget ? parseFloat(String(c.daily_budget)) / 100 : null,
            lifetimeBudget: c.lifetime_budget ? parseFloat(String(c.lifetime_budget)) / 100 : null,
            startTime: c.start_time ?? null,
            stopTime: c.stop_time ?? null,
            insights: ins ? parseInsights(ins) : null,
          };
        }),
      });
    }

    // ── Conjuntos ──
    if (route.startsWith("/api/adsets")) {
      const campaignId = q.get("campaignId");
      if (campaignId && !isGraphId(campaignId)) {
        return json({ error: "campaignId inválido.", code: "INVALID_ID" }, 400);
      }
      const ep = campaignId ? `${campaignId}/adsets` : `act_${accountId}/adsets`;
      const raw = await graphAll<Record<string, unknown>>(
        ep,
        { fields: `id,campaign_id,name,status,effective_status,daily_budget,lifetime_budget,insights.time_range(${tr()}){${INSIGHT_FIELDS}}`, limit: "200" },
        acctToken,
      );
      return json({
        data: raw.map((s) => {
          const ins = (s.insights as { data?: Record<string, unknown>[] } | undefined)?.data?.[0];
          return {
            id: s.id, campaignId: s.campaign_id, name: s.name, status: s.status,
            effectiveStatus: s.effective_status ?? s.status,
            dailyBudget: s.daily_budget ? parseFloat(String(s.daily_budget)) / 100 : null,
            lifetimeBudget: s.lifetime_budget ? parseFloat(String(s.lifetime_budget)) / 100 : null,
            targeting: null,
            insights: ins ? parseInsights(ins) : null,
          };
        }),
      });
    }

    // ── Prévia de um anúncio: imagem grande, vídeo e a versão da própria Meta ──
    if (route.startsWith("/api/ad-preview")) {
      const adId = q.get("adId") ?? "";
      if (!isGraphId(adId)) return json({ error: "adId inválido.", code: "INVALID_ID" }, 400);
      const ad = await graph<{ creative?: unknown }>(adId, {
        fields: "creative.thumbnail_width(720).thumbnail_height(720){image_url,image_hash,video_id,thumbnail_url,object_story_spec,asset_feed_spec,effective_instagram_media_id,effective_object_story_id}",
      }, acctToken);
      const midia = midiaDoCriativo(ad.creative);

      // Cada busca é opcional: a permissão varia por página, e a falta de uma
      // não pode esconder as outras.
      const tentar = async <T>(oque: string, p: Promise<T>): Promise<T | null> => {
        try { return await p; } catch (e) {
          console.warn(`ad-preview ${oque}:`, (e as Error).message);
          return null;
        }
      };
      // Só com o token da conta a Meta omite o arquivo do vídeo, sem dar erro.
      // Ele vem pela publicação do Instagram ou, na falta dela, com o token da página.
      const buscarVideo = async (id: string): Promise<string | null> => {
        if (midia.instagramId) {
          const ig = await tentar("instagram", graph<{ media_type?: string; media_url?: string }>(
            midia.instagramId, { fields: "media_type,media_url" }, acctToken));
          if (ig?.media_type === "VIDEO" && ig.media_url) return ig.media_url;
        }
        const pagina = midia.pageId
          ? await tentar("pagina", graph<{ access_token?: string }>(midia.pageId, { fields: "access_token" }, acctToken))
          : null;
        const video = await tentar("video", graph<{ source?: string }>(id, { fields: "source" }, pagina?.access_token ?? acctToken));
        return video?.source ?? null;
      };
      const [videoUrl, imagens, previa] = await Promise.all([
        midia.videoId ? buscarVideo(midia.videoId) : null,
        midia.imageHash && accountId
          ? tentar("adimages", graph<{ data?: { url?: string }[] }>(`act_${accountId}/adimages`, {
            fields: "url", hashes: JSON.stringify([midia.imageHash]),
          }, acctToken))
          : null,
        tentar("previews", graph<{ data?: { body?: string }[] }>(`${adId}/previews`, { ad_format: "MOBILE_FEED_STANDARD" }, acctToken)),
      ]);
      return json({
        data: {
          tipo: midia.tipo,
          videoUrl,
          imageUrl: imagens?.data?.[0]?.url ?? midia.imageUrl,
          previaUrl: urlDaPrevia(previa?.data?.[0]?.body),
        },
      });
    }

    // ── Anúncios ──
    if (route.startsWith("/api/ads")) {
      const adsetId = q.get("adsetId");
      if (adsetId && !isGraphId(adsetId)) {
        return json({ error: "adsetId inválido.", code: "INVALID_ID" }, 400);
      }
      const ep = adsetId ? `${adsetId}/ads` : `act_${accountId}/ads`;
      const raw = await graphAll<Record<string, unknown>>(
        ep,
        { fields: `id,adset_id,name,status,effective_status,creative.thumbnail_width(200).thumbnail_height(200){thumbnail_url,title,body,call_to_action_type},insights.time_range(${tr()}){${INSIGHT_FIELDS}}`, limit: "200" },
        acctToken,
      );
      return json({
        data: raw.map((a) => {
          const ins = (a.insights as { data?: Record<string, unknown>[] } | undefined)?.data?.[0];
          const cr = a.creative as Record<string, unknown> | undefined;
          return {
            id: a.id, adsetId: a.adset_id, name: a.name, status: a.status,
            effectiveStatus: a.effective_status ?? a.status,
            creative: cr ? { thumbnailUrl: cr.thumbnail_url ?? null, title: cr.title ?? null, body: cr.body ?? null, callToAction: cr.call_to_action_type ?? null } : null,
            insights: ins ? parseInsights(ins) : null,
          };
        }),
      });
    }

    // Não implementados ainda → vazio (não quebra o app)
    if (route.startsWith("/api/business-managers") || route.startsWith("/api/instagram")) return json([]);
    if (route.startsWith("/api/reports")) return json({ data: [] });

    return json({ data: [] });
  } catch (err) {
    // A mensagem da Meta expõe IDs de conta, nomes e a permissão que falta
    // ("Requires business_management on ad account 1441..."), que é exatamente
    // o mapa que um atacante usa. Detalhe fica no log; sai só a referência.
    // E erro deixa de responder 200, que fazia monitoramento ver sucesso.
    const ref = crypto.randomUUID().slice(0, 8);
    console.error(`meta-api erro [${ref}]:`, (err as Error).message);
    if (route.includes("/auth/meta/status")) return json({ connected: false, connection: null });
    return json(
      { error: "Erro ao consultar a Meta. Tente novamente.", code: "UPSTREAM_ERROR", ref },
      route.includes("/api/entity/status") ? 400 : 502,
    );
  }
});
