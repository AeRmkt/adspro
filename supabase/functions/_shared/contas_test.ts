import { assertEquals } from "jsr:@std/assert@1";
import { decidir, deveriaRodar, type EstadoAlerta, extrairSaldo, type LeituraSaldo, listarContas, resumirGasto, situacao } from "./contas.ts";

const HOJE = "2026-12-26";
const gasto = (v: number[]) => v.map((s, i) => ({ date_start: `2026-12-${19 + i}`, spend: String(s) }));
const leitura = (saldo: number | null, dias: number[], ativo = true): LeituraSaldo =>
  ({ saldo, aproximado: false, ...resumirGasto(gasto(dias), HOJE), temAnuncioAtivo: ativo });
const NORMAL = [100, 100, 100, 100, 100, 100, 100, 50];
const em = (h: number) => new Date(Date.parse("2026-12-26T12:00:00Z") + h * 3600_000);

Deno.test("lê o saldo do texto da Meta, inclusive com espaço especial e milhar", () => {
  assertEquals(extrairSaldo("Saldo disponível (R$299,40\u00a0BRL)"), 299.4);
  assertEquals(extrairSaldo("Saldo disponível (R$1.475,79 BRL)"), 1475.79);
  assertEquals(extrairSaldo("Visa *1234"), null);
});

Deno.test("casos reais de 26/12", () => {
  const zerada = leitura(0, [220.12, 233.87, 163.57, 236, 159.99, 12.11, 0.02]);
  const off = leitura(92.2, [43.46, 33.44, 37.57, 29.33, 24, 14.51, 23.9]);
  assertEquals(situacao(zerada), "zerado");
  assertEquals(situacao(off), "ok"); // 3,1 dias
  assertEquals(situacao(leitura(0, [])), "sem_uso"); // sem gasto e sem saldo: não avisa
  assertEquals(situacao(leitura(299.4, [], false)), "sem_uso"); // com saldo, mas sem gasto
  assertEquals(decidir("x", leitura(0, []), null).avisos, []);
});

Deno.test("campanha nova: média conta desde o primeiro dia com gasto", () => {
  assertEquals(resumirGasto(gasto([0, 0, 0, 0, 0, 100, 100]), HOJE).mediaDia, 100);
});

Deno.test("um aviso por nível, sem repetir, e rearma depois da recarga", () => {
  let e: EstadoAlerta | null = null;
  const passo = (saldo: number, h: number) => {
    const r = decidir("Conta", leitura(saldo, NORMAL), e, em(h));
    e = r.depois;
    return r.avisos.map((a) => a.titulo.split(":")[0]);
  };
  assertEquals(passo(500, 0), []);
  assertEquals(passo(290, 1), ["Saldo baixo"]);
  assertEquals(passo(280, 2), []);
  assertEquals(passo(90, 3), ["Saldo acaba hoje"]);
  assertEquals(passo(0, 4), ["Saldo zerado"]);
  assertEquals(passo(0, 5), []);
  assertEquals(passo(1000, 6), []);
  assertEquals(passo(250, 7), ["Saldo baixo"]);
});

Deno.test("oscilar na faixa de 3 dias sem recarga não repete o aviso", () => {
  const a = decidir("C", leitura(299, NORMAL), null, em(0));
  const b = decidir("C", leitura(298, [100, 100, 100, 100, 100, 90, 90, 0]), a.depois, em(1));
  const c = decidir("C", leitura(297, NORMAL), b.depois, em(2));
  assertEquals([a, b, c].map((r) => r.avisos.length), [1, 0, 0]);
});

Deno.test("parou de gastar: avisa uma vez, com folga de 24h após recarga", () => {
  const parada = [100, 100, 100, 100, 100, 100, 0, 0];
  const a = decidir("C", leitura(900, parada), null, em(0));
  assertEquals(a.avisos.map((x) => x.titulo), ["Parou de gastar: C"]);
  assertEquals(decidir("C", leitura(900, parada), a.depois, em(1)).avisos, []);
  assertEquals(decidir("C", leitura(900, parada, false), null, em(0)).avisos, []); // sem anúncio ativo

  const zerada: EstadoAlerta = { nivel: 3, parada: false, saldo: 0, recarga_em: null };
  const r = decidir("C", leitura(900, parada), zerada, em(0));
  assertEquals(r.avisos, []);
  assertEquals(decidir("C", leitura(900, parada), r.depois, em(25)).avisos.length, 1);
});

Deno.test("anúncio de campanha encerrada ou agendada não conta como ativo", () => {
  const t = Date.parse("2026-12-26T12:00:00Z");
  assertEquals(deveriaRodar({ adset: {}, campaign: {} }, t), true);
  assertEquals(deveriaRodar({ adset: { end_time: "2026-12-20T00:00:00-0300" } }, t), false);
  assertEquals(deveriaRodar({ campaign: { stop_time: "2026-12-20T00:00:00-0300" } }, t), false);
  assertEquals(deveriaRodar({ adset: { start_time: "2027-01-05T00:00:00-0300" } }, t), false);
});

Deno.test("listagem: junta businesses e extras, sem repetir e ignorando sem acesso", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = ((u: URL) => {
    const p = u.pathname.replace("/v22.0/", "");
    const ok = (b: unknown) => Promise.resolve(new Response(JSON.stringify(b)));
    if (p === "10/owned_ad_accounts") return ok({ data: [{ id: "act_1", name: "Um " }], paging: { cursors: { after: "x" } } });
    if (p === "10/client_ad_accounts") return ok({ data: [{ id: "act_2", name: "Dois" }] });
    if (p === "act_2" || p === "act_3") {
      assertEquals(u.searchParams.get("access_token"), p === "act_3" ? "T3" : "T");
      return ok({ id: p, name: p });
    }
    return ok({ error: { message: "sem acesso" } });
  }) as typeof fetch;
  try {
    const cfg = { tokenCompartilhado: "T", tokensPorConta: { "3": "T3" }, businessIds: ["10"], contasExtras: ["2", "3", "4"] };
    assertEquals((await listarContas("T", cfg)).map((c) => [c.id, c.accountName]), [["1", "Um"], ["2", "Dois"], ["3", "act_3"]]);
    assertEquals(await listarContas("T", null), []);
  } finally { globalThis.fetch = original; }
});
