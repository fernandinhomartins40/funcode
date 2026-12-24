// Os endereços da Cloudflare e o cadastro do Codey nela. O `clientId` não é segredo, e o Codey não usa "client secret".
// Vazio: o aluno entra com um token criado por ele, que não depende de cadastro nenhum.
// Como criar o cadastro e preencher estes dois valores: docs/CLOUDFLARE.md.
const CADASTRO = { clientId: "", escopos: "" };

/** Cloudflare Pages em modo de edição é a única permissão que o Codey pede. O formato do link é documentado pela Cloudflare. */
const PERMISSOES = JSON.stringify([{ key: "page", type: "edit" }]);
export const CRIAR_TOKEN = `https://dash.cloudflare.com/profile/api-tokens?${new URLSearchParams({ permissionGroupKeys: PERMISSOES, accountId: "*", zoneId: "all", name: "Codey" })}`;

export interface CloudflareApp {
  clientId: string;
  escopos: string;
  api: string;
  /** Onde o aluno autoriza, no navegador, e onde o Codey troca o código pelo acesso. */
  login: string;
  /** Para onde o navegador volta depois de autorizar: sempre este computador. */
  volta: string;
  /** Só nos testes: onde os sites publicados respondem, no lugar de https://nome.pages.dev. */
  teste?: string;
}

/** Os endereços são fixos. A troca por variável é dos testes e só aceita este mesmo computador. */
export function cloudflareApp(porta: number, env: NodeJS.ProcessEnv = process.env): CloudflareApp {
  const id = env.CODEY_CLOUDFLARE_CLIENT_ID ?? CADASTRO.clientId;
  const escopos = env.CODEY_CLOUDFLARE_ESCOPOS ?? CADASTRO.escopos;
  const pronto = /^[A-Za-z0-9._-]{8,80}$/.test(id) && /^[a-z0-9._: -]{3,300}$/i.test(escopos);
  const teste = /^http:\/\/127\.0\.0\.1:\d{2,5}$/.exec(env.CODEY_TESTE_CLOUDFLARE ?? "")?.[0];
  return {
    clientId: pronto ? id : "",
    escopos: pronto ? escopos : "",
    api: teste ? `${teste}/client/v4` : "https://api.cloudflare.com/client/v4",
    login: `${teste ?? "https://dash.cloudflare.com"}/oauth2`,
    volta: `http://127.0.0.1:${porta}/cloudflare/volta`,
    ...(teste && { teste }),
  };
}
