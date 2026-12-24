-- Matrícula e pagamento. Só acrescenta: a versão anterior do portal continua funcionando com este banco.
ALTER TYPE "StatusPagamento" ADD VALUE 'ESTORNADO';
ALTER TYPE "StatusPagamento" ADD VALUE 'CONTESTADO';

ALTER TABLE "inscricoes" ADD COLUMN "aceiteVersao" TEXT,
ADD COLUMN "pagaEm" TIMESTAMP(3),
ADD COLUMN "reservaAte" TIMESTAMP(3);

ALTER TABLE "payments" ADD COLUMN "conferidoEm" TIMESTAMP(3),
ADD COLUMN "estornadoEm" TIMESTAMP(3),
ADD COLUMN "inscricaoId" TEXT,
ADD COLUMN "linkPagamento" TEXT,
ADD COLUMN "pixCodigo" TEXT,
ADD COLUMN "pixImagem" TEXT,
ADD COLUMN "problema" TEXT,
ADD COLUMN "provedor" TEXT,
ADD COLUMN "situacaoProvedor" TEXT;

CREATE INDEX "payments_inscricaoId_idx" ON "payments"("inscricaoId");
ALTER TABLE "payments" ADD CONSTRAINT "payments_inscricaoId_fkey" FOREIGN KEY ("inscricaoId") REFERENCES "inscricoes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Cobranças do Asaas falso. Fica vazia em produção.
CREATE TABLE "cobrancas_simuladas" (
    "id" TEXT NOT NULL,
    "dados" JSONB NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cobrancas_simuladas_pkey" PRIMARY KEY ("id")
);
