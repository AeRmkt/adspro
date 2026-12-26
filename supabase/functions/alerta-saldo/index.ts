// ─── Alerta de saldo das contas de anúncio (Meta) ───────────────────────────
//
// Disparado pelo pg_cron de hora em hora. Só LÊ da Meta. Quando uma conta piora
// de nível, grava uma notificação no SETE, que a envia ao celular e computador.
//
// Exige o header x-alerta-secret = segredo alerta_saldo_cron_secret (Vault).
// Quem recebe: adspro_config.alerta_saldo_destinatarios (ids de usuário, por vírgula).
//
//   ?dry=1   devolve o que faria, sem gravar nem avisar

import { createClient } from "jsr:@supabase/supabase-js@2";
import { decidir, type EstadoAlerta, lerConfig, lerSaldo, listarContas, situacao } from "../_shared/contas.ts";

const LINK = "https://ads.7otoni.com.br/saldo";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const resposta = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b, null, 2), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  try {
    const { data: segredo } = await sb.rpc("adspro_vault_get", { p_name: "alerta_saldo_cron_secret" });
    if (!segredo || req.headers.get("x-alerta-secret") !== segredo) return resposta({ error: "não autorizado" }, 401);
    const dry = new URL(req.url).searchParams.get("dry") === "1";

    const [cfg, dest, est] = await Promise.all([
      lerConfig(sb),
      sb.from("adspro_config").select("value").eq("key", "alerta_saldo_destinatarios").maybeSingle(),
      sb.from("adspro_alerta_saldo").select("conta_id,nivel,parada,saldo,recarga_em"),
    ]);
    // Sem o estado anterior, tudo pareceria novo e o aviso se repetiria a cada hora.
    if (est.error) throw new Error(`estado: ${est.error.message}`);
    if (!cfg.tokenCompartilhado) throw new Error("meta_access_token ausente");
    const destinatarios = String(dest.data?.value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!destinatarios.length) throw new Error("alerta_saldo_destinatarios ausente");

    const antes = new Map(est.data.map((r) => [r.conta_id as string, r as EstadoAlerta]));
    const contas = await listarContas(cfg.tokenCompartilhado, cfg);
    if (!contas.length) throw new Error("nenhuma conta retornada pela Meta");

    const resultado = await Promise.all(contas.map(async (c) => {
      const base = { conta: c.accountName, id: c.id };
      try {
        const l = await lerSaldo(c.id, cfg.tokensPorConta[c.id] || cfg.tokenCompartilhado!);
        const anterior = antes.get(c.id) ?? null;
        const { avisos, depois } = decidir(c.accountName, l, anterior);
        if (!dry) {
          const linha = (e: EstadoAlerta) => ({
            conta_id: c.id, conta_nome: c.accountName, nivel: e.nivel, parada: e.parada,
            saldo: e.saldo, recarga_em: e.recarga_em, verificado_em: new Date().toISOString(),
          });
          // Grava antes de avisar: se a gravação falhar, não avisa a cada hora.
          const g = await sb.from("adspro_alerta_saldo").upsert(linha(depois));
          if (g.error) throw new Error(`gravar estado: ${g.error.message}`);
          if (avisos.length) {
            const n = await sb.from("notifications").insert(avisos.flatMap((a) =>
              destinatarios.map((recipient_id) => ({
                recipient_id, type: "ad_balance", title: a.titulo, body: a.texto, link: LINK,
                metadata: { conta_id: c.id, saldo: l.saldo, media_dia: l.mediaDia },
              }))
            ));
            if (n.error) {
              // Desfaz para tentar de novo na próxima hora.
              await sb.from("adspro_alerta_saldo").upsert(
                linha(anterior ?? { nivel: 0, parada: false, saldo: null, recarga_em: null }));
              throw new Error(`notificar: ${n.error.message}`);
            }
          }
        }
        return { ...base, situacao: situacao(l), ...l, avisos };
      } catch (e) {
        console.error(`alerta-saldo ${c.id}:`, (e as Error).message);
        return { ...base, erro: (e as Error).message };
      }
    }));
    return resposta({ dry, contas: resultado });
  } catch (e) {
    console.error("alerta-saldo:", (e as Error).message);
    return resposta({ error: (e as Error).message }, 500);
  }
});
