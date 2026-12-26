-- Alerta de saldo das contas de anúncio. Ordem de publicação:
--   1) este arquivo   2) deploy da função alerta-saldo   3) alerta_saldo_cron.sql

-- Tipo próprio: não pertence a nenhuma área do SETE, então não some se a
-- pessoa desligar os avisos de "Clientes e conteúdo".
alter type public.notif_type add value if not exists 'ad_balance';

create table if not exists public.adspro_alerta_saldo (
  conta_id      text primary key,
  conta_nome    text,
  nivel         smallint not null default 0 check (nivel between 0 and 3),
  parada        boolean not null default false,
  saldo         numeric,
  recarga_em    timestamptz,
  verificado_em timestamptz not null default now()
);
comment on table public.adspro_alerta_saldo is
  'Último nível avisado por conta (0 ok, 1 <3 dias, 2 <1 dia, 3 zerado). Evita repetir o aviso.';

-- Só a função (service_role) acessa: RLS ligada e nenhuma policy.
alter table public.adspro_alerta_saldo enable row level security;
revoke all on public.adspro_alerta_saldo from anon, authenticated;

insert into public.adspro_config (key, value)
select 'alerta_saldo_destinatarios', u.id::text from auth.users u where u.email = 'seteotoni@gmail.com'
on conflict (key) do nothing;

-- O segredo nasce e fica no Vault.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'alerta_saldo_cron_secret')
where not exists (select 1 from vault.secrets where name = 'alerta_saldo_cron_secret');
