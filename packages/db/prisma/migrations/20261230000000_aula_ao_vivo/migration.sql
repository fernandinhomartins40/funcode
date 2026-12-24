-- Aula ao vivo (A1): até onde a turma chegou, para o resumo. Só acrescenta, com valor padrão: a versão anterior do
-- portal continua funcionando sobre o banco novo.
ALTER TABLE "live_sessions" ADD COLUMN "maiorPasso" INTEGER NOT NULL DEFAULT 1;
