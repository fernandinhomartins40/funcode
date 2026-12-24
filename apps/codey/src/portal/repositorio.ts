// O endereço do repositório e o do site publicado de cada projeto, esperando o portal, na fila de `fila.ts`. Só o link
// sai do PC.
import { projetoNoGithub, projetoPublicado, type ProjetoNoGithub, type ProjetoPublicado } from "../contratos/index.js";
import { criarFila, type Destino } from "./fila.js";
import type { Resposta } from "./http.js";

const decidir = (oQue: string, registrar: (t: string) => void) => (r: Resposta): Destino<never> => {
  if (r.status === 200) return "tirar";
  // O projeto nasce no portal com o primeiro passo de missão: até lá, o link espera.
  if (r.status === 409) return "adiar";
  if (r.status === 400) return registrar(`${oQue} recusado pelo portal: formato`), "tirar";
  return undefined; // inclui o 404 de um portal que ainda não tem a rota
};

export const criarFilaDeRepositorios = (arquivo: string, registrar: (t: string) => void) =>
  criarFila<ProjetoNoGithub>(
    arquivo,
    {
      rota: "/api/codey/projeto",
      ler: (x) => projetoNoGithub.safeParse(x).data,
      mesmo: (a, b) => a.projeto === b.projeto && a.github === b.github,
      decidir: decidir("endereço de repositório", registrar),
    },
    registrar,
  );

/** Sair do ar também é notícia, com endereço nulo. De cada projeto só interessa a última. */
export const criarFilaDePublicados = (arquivo: string, registrar: (t: string) => void) =>
  criarFila<ProjetoPublicado>(
    arquivo,
    {
      rota: "/api/codey/publicado",
      ler: (x) => projetoPublicado.safeParse(x).data,
      mesmo: (a, b) => a.projeto === b.projeto && a.endereco === b.endereco,
      troca: (antigo, novo) => antigo.projeto === novo.projeto,
      decidir: decidir("endereço do site", registrar),
    },
    registrar,
  );
