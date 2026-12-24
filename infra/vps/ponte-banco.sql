-- Usuário da ponte no banco do portal: só o que ela precisa. Rodar de novo não estraga nada.
-- Quem roda é funcode-ponte-banco, que também define a senha. Os testes de apps/ponte usam este mesmo arquivo.
-- A ponte não lê nome, e-mail, senha, progresso, pagamento nem auditoria, e não apaga nem cria aparelho.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'funcode_ponte') THEN CREATE ROLE funcode_ponte; END IF;
END $$;
ALTER ROLE funcode_ponte WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 10;
ALTER ROLE funcode_ponte SET statement_timeout = '5s';
ALTER ROLE funcode_ponte SET timezone = 'UTC';

-- Permissão tirada daqui sai do banco na próxima vez que o arquivo rodar.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM funcode_ponte;
GRANT USAGE ON SCHEMA public TO funcode_ponte;
GRANT SELECT ("id", "situacao") ON "users" TO funcode_ponte;
GRANT SELECT ("id", "userId", "expiraEm") ON "sessions" TO funcode_ponte;
GRANT SELECT ("id", "userId", "nomePc", "chaveHash", "criadoEm", "ultimoContatoEm", "revogadoEm") ON "dispositivos" TO funcode_ponte;
GRANT UPDATE ("ultimoContatoEm", "desligadoEm") ON "dispositivos" TO funcode_ponte;
GRANT SELECT, DELETE ON "ponte_bilhetes" TO funcode_ponte;
GRANT INSERT ON "ponte_registros" TO funcode_ponte;
GRANT EXECUTE ON FUNCTION "ponte_registrar_passo"(text, text, text, int, int, boolean, timestamptz) TO funcode_ponte;
GRANT EXECUTE ON FUNCTION "ponte_avisar_pedido"(text, text, text) TO funcode_ponte;
