-- Conteúdo a partir dos arquivos (P3): semana com projeto e objetivos; o que sai dos arquivos é arquivado, não apagado.
ALTER TABLE "modules" ADD COLUMN     "objetivos" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "projeto" TEXT;

ALTER TABLE "lessons" ADD COLUMN     "arquivada" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "exercises" ADD COLUMN     "arquivado" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "missoes" ADD COLUMN     "arquivada" BOOLEAN NOT NULL DEFAULT false;
