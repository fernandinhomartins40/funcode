-- O aviso no aparelho vale enquanto vale a sessão que o ativou (L4). Só acrescenta: o portal anterior não usa a
-- coluna e a ponte não olha para ela. Inscrição antiga fica sem sessão até o portal ser aberto de novo naquele aparelho.
ALTER TABLE "push_subscriptions" ADD COLUMN "sessaoId" TEXT;
CREATE INDEX "push_subscriptions_sessaoId_idx" ON "push_subscriptions"("sessaoId");

CREATE FUNCTION "avisos_ao_encerrar_sessao"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM "push_subscriptions" WHERE "sessaoId" = OLD."id" AND "userId" = OLD."userId";
  RETURN NULL;
END $$;
-- Sair, trocar a senha e encerrar à força apagam sessão que ainda valia. A limpeza das vencidas não: quem só ficou
-- dias sem abrir o portal continua recebendo os avisos.
CREATE TRIGGER "avisos_sessao_encerrada" AFTER DELETE ON "sessions"
  FOR EACH ROW WHEN (OLD."expiraEm" > (now() AT TIME ZONE 'UTC')) EXECUTE FUNCTION "avisos_ao_encerrar_sessao"();
