// O Codey fica fora do workspace e usa uma cópia versionada dos contratos compilados e das missões de conteudo/semanas.
// É por esta cópia, dentro do instalador, que uma missão chega ao aluno: nenhuma vem da nuvem.
// Rodar depois de mudar src/ ou uma missão: pnpm --filter @funcode/contratos copiar
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const raiz = import.meta.dirname;
export const destino = join(raiz, "../../apps/codey/src/contratos");

/** Os arquivos da pasta, em ordem, com fim de linha igual em qualquer sistema. */
export const ler = (pasta) =>
  readdirSync(pasta)
    .filter((n) => /\.(ts|js)$/.test(n))
    .sort()
    .map((nome) => [nome, readFileSync(join(pasta, nome), "utf8").replaceAll("\r\n", "\n")]);
export const resumo = (arquivos) => createHash("sha256").update(JSON.stringify(arquivos)).digest("hex");

const semanas = join(raiz, "../../conteudo/semanas");
export const destinoDasMissoes = join(raiz, "../../apps/codey/src/ensino/conteudo.json");
const json = (arquivo) => JSON.parse(readFileSync(arquivo, "utf8"));

/** O que o Codey leva de cada semana: título, projeto e as missões, na ordem. Lições, exercícios e respostas ficam de fora. */
export const lerSemanas = () =>
  readdirSync(semanas)
    .filter((n) => /^\d{2}$/.test(n) && existsSync(join(semanas, n, "semana.json")))
    .sort()
    .map((pasta) => {
      const { numero, titulo, projeto } = json(join(semanas, pasta, "semana.json"));
      const missoes = readdirSync(join(semanas, pasta))
        .map((n) => /^missao-(\d+)\.json$/.exec(n))
        .filter(Boolean)
        .sort((a, b) => a[1] - b[1])
        .map((m) => json(join(semanas, pasta, m[0])));
      return { numero, titulo, projeto, missoes };
    });

/** Lança no primeiro erro: missão fora do contrato, ou com o id de outra semana, não entra no instalador. */
export async function validarSemanas(lista) {
  const { missao } = await import("./dist/index.js");
  const vistos = new Set();
  for (const s of lista)
    for (const m of s.missoes) {
      const { id } = missao.parse(m);
      if (!id.startsWith(`s${String(s.numero).padStart(2, "0")}-`) || vistos.has(id)) throw new Error(`${id}: id repetido ou de outra semana`);
      vistos.add(id);
    }
}

if (process.argv[1] === import.meta.filename) {
  const prontos = ler(join(raiz, "dist"));
  rmSync(destino, { recursive: true, force: true });
  mkdirSync(destino, { recursive: true });
  for (const [nome, texto] of prontos) writeFileSync(join(destino, nome), texto);
  // Os dois resumos deixam o teste do Codey acusar cópia velha ou mexida à mão sem precisar compilar nada.
  writeFileSync(join(destino, "origem.json"), `${JSON.stringify({ aviso: "Cópia de packages/contratos. Não editar: rode pnpm --filter @funcode/contratos copiar", fonte: resumo(ler(join(raiz, "src"))), copia: resumo(prontos) }, null, 2)}\n`);
  const lista = lerSemanas();
  await validarSemanas(lista);
  writeFileSync(destinoDasMissoes, `${JSON.stringify({ aviso: "Cópia de conteudo/semanas. Não editar: rode pnpm --filter @funcode/contratos copiar", semanas: lista }, null, 2)}\n`);
  console.log(`${prontos.length} arquivos e ${lista.flatMap((s) => s.missoes).length} missões copiados para o Codey.`);
}
