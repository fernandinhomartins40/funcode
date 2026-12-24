// Grava conteudo/semanas no banco de DATABASE_URL. Pode rodar quantas vezes quiser.
//   pnpm --filter @funcode/db seed              (o curso continua como está: não publica)
//   pnpm --filter @funcode/db seed -- --publicar  (mostra o curso aos alunos com acesso)
import { PrismaClient } from "@prisma/client";
import { ErroDeConteudo, gravarConteudo, lerConteudo } from "../src/conteudo.js";

const prisma = new PrismaClient();

async function main() {
  const r = await gravarConteudo(prisma, lerConteudo(), { publicar: process.argv.includes("--publicar") });
  console.log(`${r.semanas} semanas, ${r.licoes} lições, ${r.exercicios} exercícios e ${r.missoes} missões conferidos, com ${r.slides} slides. ${r.mudancas} gravações.`);
}

main()
  .catch((e) => {
    console.error(e instanceof ErroDeConteudo ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
