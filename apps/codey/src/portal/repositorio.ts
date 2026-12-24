// O endereço do repositório de cada projeto, esperando o portal, na fila de `fila.ts`. Só o link sai do PC.
import { projetoNoGithub, type ProjetoNoGithub } from "../contratos/index.js";
import { criarFila } from "./fila.js";

export const criarFilaDeRepositorios = (arquivo: string, registrar: (t: string) => void) =>
  criarFila<ProjetoNoGithub>(
    arquivo,
    {
      rota: "/api/codey/projeto",
      ler: (x) => projetoNoGithub.safeParse(x).data,
      mesmo: (a, b) => a.projeto === b.projeto && a.github === b.github,
      decidir(r) {
        if (r.status === 200) return "tirar";
        // O projeto nasce no portal com o primeiro passo de missão: até lá, o link espera.
        if (r.status === 409) return "adiar";
        if (r.status === 400) return registrar("endereço de repositório recusado pelo portal: formato"), "tirar";
        return undefined; // inclui o 404 de um portal que ainda não tem a rota
      },
    },
    registrar,
  );
