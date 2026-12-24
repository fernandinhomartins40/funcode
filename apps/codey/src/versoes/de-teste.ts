// Apoio dos testes: projetos em pasta temporária, com Git de verdade e a configuração do Git isolada da deste PC.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after } from "node:test";

export const base = realpathSync.native(mkdtempSync(join(tmpdir(), "codey-versões e espaço-")));
after(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
export const global = join(base, "gitconfig-global");
writeFileSync(global, "[user]\n\tname = Aluno de Teste\n\temail = aluno@exemplo.invalid\n[core]\n\tautocrlf = false\n");
process.env.GIT_CONFIG_GLOBAL = global;
process.env.GIT_CONFIG_NOSYSTEM = "1";

export const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
export const escrever = (pasta: string, arquivos: Record<string, string | Buffer>) => {
  for (const [nome, corpo] of Object.entries(arquivos)) {
    mkdirSync(dirname(join(pasta, nome)), { recursive: true });
    writeFileSync(join(pasta, nome), corpo);
  }
};
let n = 0;
export const novaPasta = (nome = "Página do João") => {
  const pasta = join(base, `${++n}`, nome);
  mkdirSync(pasta, { recursive: true });
  return pasta;
};
/** Tudo que há na pasta, fora o .git. */
export function conteudo(pasta: string, dentro = ""): Record<string, string> {
  const tudo: Record<string, string> = {};
  for (const nome of readdirSync(join(pasta, dentro))) {
    if (!dentro && nome === ".git") continue;
    const c = dentro ? `${dentro}/${nome}` : nome;
    if (statSync(join(pasta, c)).isDirectory()) Object.assign(tudo, conteudo(pasta, c));
    else tudo[c] = readFileSync(join(pasta, c), "latin1");
  }
  return tudo;
}
// Segredos de mentira, montados em pedaços para nenhuma varredura achar que são de verdade.
export const chaveFalsa = ["sk", "ant", "api03", "q7Zx9Lm2Vb8Nc4Kd1Rt6Yw3Ph5Gj0Fs".repeat(2)].join("-");
