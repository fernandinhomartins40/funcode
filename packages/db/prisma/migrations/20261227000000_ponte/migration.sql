-- Ponte (L1). Só acrescenta: a versão anterior do portal continua funcionando com este banco.
-- AlterTable
ALTER TABLE "dispositivos" ADD COLUMN     "desligadoEm" TIMESTAMP(3),
ADD COLUMN     "revogadoMotivo" TEXT;

-- CreateTable
CREATE TABLE "pareamentos" (
    "id" TEXT NOT NULL,
    "codigoHash" TEXT NOT NULL,
    "chaveHash" TEXT NOT NULL,
    "nomePc" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pareamentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ponte_bilhetes" (
    "tokenHash" TEXT NOT NULL,
    "sessaoId" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ponte_bilhetes_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "ponte_registros" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "userId" TEXT NOT NULL,
    "dispositivoId" TEXT,
    "acao" TEXT NOT NULL,
    "tipo" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ponte_registros_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pareamentos_codigoHash_key" ON "pareamentos"("codigoHash");

-- CreateIndex
CREATE UNIQUE INDEX "pareamentos_chaveHash_key" ON "pareamentos"("chaveHash");

-- CreateIndex
CREATE INDEX "pareamentos_expiraEm_idx" ON "pareamentos"("expiraEm");

-- CreateIndex
CREATE INDEX "ponte_bilhetes_sessaoId_idx" ON "ponte_bilhetes"("sessaoId");

-- CreateIndex
CREATE INDEX "ponte_bilhetes_expiraEm_idx" ON "ponte_bilhetes"("expiraEm");

-- CreateIndex
CREATE INDEX "ponte_registros_userId_criadoEm_idx" ON "ponte_registros"("userId", "criadoEm");

-- CreateIndex
CREATE INDEX "ponte_registros_criadoEm_idx" ON "ponte_registros"("criadoEm");

-- AddForeignKey
ALTER TABLE "ponte_bilhetes" ADD CONSTRAINT "ponte_bilhetes_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ponte_registros" ADD CONSTRAINT "ponte_registros_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Avisos para a ponte, no canal "ponte". Ficam no banco para valer por qualquer caminho: tela, admin, painel externo
-- ou comando do contêiner. Sem ponte ouvindo, o aviso se perde sem erro, e ela confere tudo de novo ao voltar.
CREATE FUNCTION "ponte_ao_mudar_dispositivo"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    INSERT INTO "ponte_registros" ("userId", "dispositivoId", "acao", "tipo", "criadoEm")
      VALUES (NEW."userId", NEW."id", 'revogar', NEW."revogadoMotivo", now() AT TIME ZONE 'UTC');
  END IF;
  PERFORM pg_notify('ponte', json_build_object('tipo', 'aparelho', 'id', OLD."id", 'aluno', OLD."userId")::text);
  RETURN NULL;
END $$;
CREATE TRIGGER "ponte_dispositivo_revogado" AFTER UPDATE OF "revogadoEm" ON "dispositivos"
  FOR EACH ROW WHEN (OLD."revogadoEm" IS NULL AND NEW."revogadoEm" IS NOT NULL) EXECUTE FUNCTION "ponte_ao_mudar_dispositivo"();
CREATE TRIGGER "ponte_dispositivo_apagado" AFTER DELETE ON "dispositivos"
  FOR EACH ROW EXECUTE FUNCTION "ponte_ao_mudar_dispositivo"();

CREATE FUNCTION "ponte_ao_mudar_conta"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Senha nova: todo computador precisa ser conectado de novo.
  IF NEW."senhaHash" IS DISTINCT FROM OLD."senhaHash" THEN
    UPDATE "dispositivos" SET "revogadoEm" = now() AT TIME ZONE 'UTC', "revogadoMotivo" = 'senha'
      WHERE "userId" = NEW."id" AND "revogadoEm" IS NULL;
  END IF;
  IF NEW."situacao" = 'SUSPENSO' AND OLD."situacao" <> 'SUSPENSO' THEN
    PERFORM pg_notify('ponte', json_build_object('tipo', 'conta', 'id', NEW."id")::text);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER "ponte_conta_mudou" AFTER UPDATE OF "senhaHash", "situacao" ON "users"
  FOR EACH ROW EXECUTE FUNCTION "ponte_ao_mudar_conta"();

CREATE FUNCTION "ponte_ao_encerrar_sessao"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('ponte', json_build_object('tipo', 'sessao', 'id', OLD."id")::text);
  RETURN NULL;
END $$;
CREATE TRIGGER "ponte_sessao_encerrada" AFTER DELETE ON "sessions"
  FOR EACH ROW EXECUTE FUNCTION "ponte_ao_encerrar_sessao"();

-- O único jeito de gravar um passo, usado pela ponte e pela rota HTTP do portal. Repetido não grava de novo.
-- SECURITY DEFINER: o usuário da ponte chama a função, mas não lê nem escreve nas tabelas de progresso.
CREATE FUNCTION "ponte_registrar_passo"(
  p_user text, p_projeto text, p_missao text, p_versao int, p_passo int, p_com_guia boolean, p_feito_em timestamptz
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_missao "missoes"%ROWTYPE;
  v_projeto text;
BEGIN
  -- Cinco minutos de folga para relógio de PC um pouco adiantado.
  IF p_feito_em > now() + interval '5 minutes' THEN RETURN 'data-no-futuro'; END IF;
  SELECT * INTO v_missao FROM "missoes" WHERE "id" = p_missao;
  IF NOT FOUND OR p_versao > v_missao."versao" THEN RETURN 'missao-desconhecida'; END IF;
  -- Versão antiga pode chegar atrasada, de um PC sem internet; dela só dá para conferir o limite do contrato.
  IF p_passo < 1 OR p_passo > (CASE WHEN p_versao = v_missao."versao" THEN jsonb_array_length(v_missao."conteudo"->'passos') ELSE 20 END) THEN
    RETURN 'passo-invalido';
  END IF;

  SELECT "id" INTO v_projeto FROM "projetos_aluno" WHERE "userId" = p_user AND "nome" = p_projeto;
  IF NOT FOUND THEN
    IF (SELECT count(*) FROM "projetos_aluno" WHERE "userId" = p_user) >= 200 THEN RETURN 'projetos-demais'; END IF;
    INSERT INTO "projetos_aluno" ("id", "userId", "nome", "tipo", "atualizadoEm")
      VALUES (gen_random_uuid()::text, p_user, p_projeto, v_missao."conteudo"->>'modelo', now() AT TIME ZONE 'UTC')
      ON CONFLICT ("userId", "nome") DO NOTHING;
    SELECT "id" INTO v_projeto FROM "projetos_aluno" WHERE "userId" = p_user AND "nome" = p_projeto;
  END IF;

  -- A linha pode já existir sem a data (passo aberto, ajuda pedida). Feito uma vez, a primeira data fica.
  INSERT INTO "progresso_missoes" ("id", "userId", "projetoId", "missaoId", "versao", "passo", "comGuia", "iniciadoEm", "feitoEm")
    VALUES (gen_random_uuid()::text, p_user, v_projeto, p_missao, p_versao, p_passo, p_com_guia, now() AT TIME ZONE 'UTC', p_feito_em AT TIME ZONE 'UTC')
    ON CONFLICT ("userId", "projetoId", "missaoId", "versao", "passo")
    DO UPDATE SET "feitoEm" = EXCLUDED."feitoEm", "comGuia" = EXCLUDED."comGuia" WHERE "progresso_missoes"."feitoEm" IS NULL;
  IF NOT FOUND THEN RETURN 'repetido'; END IF;
  UPDATE "projetos_aluno" SET "missaoAtualId" = p_missao, "atualizadoEm" = now() AT TIME ZONE 'UTC' WHERE "id" = v_projeto;
  RETURN 'gravado';
END $$;
REVOKE ALL ON FUNCTION "ponte_registrar_passo"(text, text, text, int, int, boolean, timestamptz) FROM PUBLIC;
