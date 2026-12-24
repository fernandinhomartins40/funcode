-- Aviso no celular quando há pedido esperando (L3). Só acrescenta: portal e ponte anteriores continuam funcionando.
-- A tabela é a fila entre a ponte e o portal. Não guarda texto, comando nem nome de arquivo.
CREATE TABLE "ponte_avisos" (
    "userId" TEXT NOT NULL,
    "pedido" TEXT NOT NULL,
    "dispositivoId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tratadoEm" TIMESTAMP(3),

    CONSTRAINT "ponte_avisos_pkey" PRIMARY KEY ("userId","pedido")
);

CREATE INDEX "ponte_avisos_tratadoEm_idx" ON "ponte_avisos"("tratadoEm");

ALTER TABLE "ponte_avisos" ADD CONSTRAINT "ponte_avisos_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- O único jeito de a ponte pedir um aviso. O computador tem de ser do aluno, e o mesmo pedido avisa uma vez só.
-- Limite por aluno: um aviso a cada 30 segundos e doze por hora.
CREATE FUNCTION "ponte_avisar_pedido"(p_user text, p_dispositivo text, p_pedido text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_agora timestamp := now() AT TIME ZONE 'UTC';
BEGIN
  IF p_pedido !~ '^[0-9a-fA-F-]{36}$' THEN RETURN 'recusado'; END IF;
  PERFORM 1 FROM "users" u JOIN "dispositivos" d ON d."userId" = u."id"
    WHERE u."id" = p_user AND u."situacao" = 'ATIVO' AND d."id" = p_dispositivo AND d."revogadoEm" IS NULL;
  IF NOT FOUND THEN RETURN 'recusado'; END IF;
  -- Quem não ativou avisos em nenhum aparelho não entra na fila.
  IF NOT EXISTS (SELECT 1 FROM "push_subscriptions" WHERE "userId" = p_user) THEN RETURN 'sem-aviso'; END IF;

  -- Dois pedidos juntos do mesmo aluno não passam do limite.
  PERFORM pg_advisory_xact_lock(hashtext('aviso:' || p_user));
  DELETE FROM "ponte_avisos" WHERE "userId" = p_user AND "criadoEm" < v_agora - interval '7 days';
  IF EXISTS (SELECT 1 FROM "ponte_avisos" WHERE "userId" = p_user AND "pedido" = p_pedido) THEN RETURN 'repetido'; END IF;
  IF EXISTS (SELECT 1 FROM "ponte_avisos" WHERE "userId" = p_user AND "criadoEm" > v_agora - interval '30 seconds')
     OR (SELECT count(*) FROM "ponte_avisos" WHERE "userId" = p_user AND "criadoEm" > v_agora - interval '1 hour') >= 12 THEN
    RETURN 'limite';
  END IF;
  INSERT INTO "ponte_avisos" ("userId", "pedido", "dispositivoId", "criadoEm") VALUES (p_user, p_pedido, p_dispositivo, v_agora);
  RETURN 'marcado';
END $$;
REVOKE ALL ON FUNCTION "ponte_avisar_pedido"(text, text, text) FROM PUBLIC;
