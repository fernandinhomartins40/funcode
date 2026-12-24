// O nome da pasta de um projeto novo, com as regras do Windows: sem acento nem sinal, sem nome de dispositivo (CON, NUL,
// COM1), sem ponto ou espaço no fim, curto o bastante para os arquivos caberem no caminho, e nunca o de uma pasta que já existe.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ErroGestao, gerarId } from "../gestao.js";

const DISPOSITIVO = /^(con|prn|aux|nul|com\d|lpt\d)$/;
/** O Windows corta o caminho em 260 letras: sobram pelo menos 100 para os arquivos do projeto. */
const MAXIMO_DO_CAMINHO = 160;

export function nomeDePasta(nome: string): string {
  const base = gerarId(nome).replace(/-+$/, ""); // o corte em 40 letras pode terminar em hífen
  return DISPOSITIVO.test(base) ? `${base}-projeto` : base;
}

/** Cria a pasta e devolve o caminho. Se o nome já está em uso, tenta com -2, -3... Nada que existe é tocado. */
export function criarPastaNova(raiz: string, nome: string): string {
  const cabe = MAXIMO_DO_CAMINHO - raiz.length - 5; // "-999" e a barra
  if (cabe < 8) throw new ErroGestao(400, "A pasta dos projetos tem um caminho comprido demais. Escolha uma mais curta em Ajustes.");
  const base = nomeDePasta(nome).slice(0, cabe).replace(/-+$/, "");
  for (let n = 1; n < 1000; n++) {
    const pasta = join(raiz, n === 1 ? base : `${base}-${n}`);
    try {
      mkdirSync(pasta);
      return pasta;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") continue;
      throw new ErroGestao(400, "O Windows não deixou criar a pasta do projeto. Confira a pasta dos projetos em Ajustes.");
    }
  }
  throw new ErroGestao(409, "Já existem projetos demais com esse nome. Escolha outro.");
}
