-- Lista de espera: a fila é a turma cheia (id dela) ou a cidade sem turma ("cidade:UF:nome").
ALTER TABLE "inscricoes" ADD COLUMN "fila" TEXT;

-- Uma pessoa, um lugar por fila. Fora da fila a coluna fica nula e não conta.
CREATE UNIQUE INDEX "inscricoes_userId_fila_key" ON "inscricoes"("userId", "fila");
CREATE INDEX "inscricoes_fila_criadoEm_idx" ON "inscricoes"("fila", "criadoEm");
