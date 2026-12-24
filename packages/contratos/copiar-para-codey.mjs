// O Codey fica fora do workspace e usa uma cópia versionada dos contratos compilados.
// Rodar depois de mudar src/: pnpm --filter @funcode/contratos copiar
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

if (process.argv[1] === import.meta.filename) {
  const prontos = ler(join(raiz, "dist"));
  rmSync(destino, { recursive: true, force: true });
  mkdirSync(destino, { recursive: true });
  for (const [nome, texto] of prontos) writeFileSync(join(destino, nome), texto);
  // Os dois resumos deixam o teste do Codey acusar cópia velha ou mexida à mão sem precisar compilar nada.
  writeFileSync(join(destino, "origem.json"), `${JSON.stringify({ aviso: "Cópia de packages/contratos. Não editar: rode pnpm --filter @funcode/contratos copiar", fonte: resumo(ler(join(raiz, "src"))), copia: resumo(prontos) }, null, 2)}\n`);
  console.log(`${prontos.length} arquivos copiados para o Codey.`);
}
