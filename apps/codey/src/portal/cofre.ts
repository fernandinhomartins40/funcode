// O que a ligação com o portal e as contas do GitHub e da Cloudflare guardam no Gerenciador de Credenciais do Windows. Nunca vai para arquivo, log ou tela.
import { Entry } from "@napi-rs/keyring";

export type NoCofre = "aparelho" | "passe" | "github" | "cloudflare";
export interface Cofre {
  /** Lança se o cofre falhar: "sem chave" e "não deu para ler" são coisas diferentes. */
  ler(nome: NoCofre): string | undefined;
  gravar(nome: NoCofre, valor: string): void;
  apagar(nome: NoCofre): void;
}

export const SERVICO = "funcode-codey";

/** Nos testes o serviço é outro, sempre começando com "funcode-teste-". */
export function servicoDoCofre(env: NodeJS.ProcessEnv = process.env): string {
  const teste = env.CODEY_TESTE_COFRE;
  return teste && /^funcode-teste-[a-z0-9-]{1,40}$/.test(teste) ? teste : SERVICO;
}

export function cofreDoWindows(servico = servicoDoCofre()): Cofre {
  const entrada = (nome: NoCofre) => new Entry(servico, nome);
  return {
    ler: (nome) => entrada(nome).getPassword() ?? undefined,
    gravar: (nome, valor) => entrada(nome).setPassword(valor),
    apagar: (nome) => void entrada(nome).deletePassword(),
  };
}
