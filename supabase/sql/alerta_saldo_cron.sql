-- Rodar só depois do deploy da função alerta-saldo e de um teste com ?dry=1.
-- Desligar: select cron.unschedule('alerta-saldo');
select cron.schedule('alerta-saldo', '7 * * * *', $$
  select net.http_post(
    url := 'https://ezdxkdpalibpmclcuyuu.supabase.co/functions/v1/alerta-saldo',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-alerta-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'alerta_saldo_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
