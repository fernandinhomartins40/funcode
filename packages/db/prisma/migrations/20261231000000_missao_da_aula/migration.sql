-- Missão da aula (A2): a missão que o professor abre para a turma, a resposta de cada aluno e o pedido de ajuda.
-- Só acrescenta: tabelas novas e colunas que podem ficar vazias. A versão anterior do portal continua funcionando.
CREATE TABLE "missoes_da_aula" (
    "id" TEXT NOT NULL,
    "liveSessionId" TEXT NOT NULL,
    "missaoId" TEXT NOT NULL,
    "versao" INTEGER NOT NULL,
    "abertaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechadaEm" TIMESTAMP(3),

    CONSTRAINT "missoes_da_aula_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "missoes_da_aula_liveSessionId_missaoId_key" ON "missoes_da_aula"("liveSessionId", "missaoId");
-- Uma missão aberta de cada vez em cada aula. O Prisma não sabe escrever este índice.
CREATE UNIQUE INDEX "missoes_da_aula_uma_aberta" ON "missoes_da_aula"("liveSessionId") WHERE "fechadaEm" IS NULL;

CREATE TABLE "convites_missao" (
    "missaoDaAulaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "recebidoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resposta" TEXT,
    "respondidoEm" TIMESTAMP(3),

    CONSTRAINT "convites_missao_pkey" PRIMARY KEY ("missaoDaAulaId", "userId"),
    CONSTRAINT "convites_missao_resposta" CHECK ("resposta" IN ('comecou', 'recusou'))
);
CREATE INDEX "convites_missao_userId_idx" ON "convites_missao"("userId");

ALTER TABLE "pedidos_ajuda" ADD COLUMN "missaoDaAulaId" TEXT, ADD COLUMN "canceladoEm" TIMESTAMP(3);
CREATE INDEX "pedidos_ajuda_missaoDaAulaId_userId_idx" ON "pedidos_ajuda"("missaoDaAulaId", "userId");
-- Pedir ajuda duas vezes não cria dois pedidos.
CREATE UNIQUE INDEX "pedidos_ajuda_um_aberto" ON "pedidos_ajuda"("missaoDaAulaId", "userId") WHERE "atendidoEm" IS NULL AND "canceladoEm" IS NULL;

ALTER TABLE "missoes_da_aula" ADD CONSTRAINT "missoes_da_aula_liveSessionId_fkey" FOREIGN KEY ("liveSessionId") REFERENCES "live_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "missoes_da_aula" ADD CONSTRAINT "missoes_da_aula_missaoId_fkey" FOREIGN KEY ("missaoId") REFERENCES "missoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "convites_missao" ADD CONSTRAINT "convites_missao_missaoDaAulaId_fkey" FOREIGN KEY ("missaoDaAulaId") REFERENCES "missoes_da_aula"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "convites_missao" ADD CONSTRAINT "convites_missao_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pedidos_ajuda" ADD CONSTRAINT "pedidos_ajuda_missaoDaAulaId_fkey" FOREIGN KEY ("missaoDaAulaId") REFERENCES "missoes_da_aula"("id") ON DELETE CASCADE ON UPDATE CASCADE;
