// O GitHub App do Codey. O `clientId` não é segredo; o "client secret" nunca entra aqui, porque o login por código não
// precisa dele. Vazio: a tela diz que entrar pelo GitHub ainda não está ligado, e o resto funciona igual.
// Como criar o App e preencher estes dois valores: docs/GITHUB_APP.md.
const APP = { clientId: "", slug: "" };

export interface GithubApp {
  clientId: string;
  slug: string;
  site: string;
  api: string;
  deTeste: boolean;
}

/** Os endereços são fixos. A troca por variável é dos testes e só aceita este mesmo computador. */
export function githubApp(env: NodeJS.ProcessEnv = process.env): GithubApp {
  const id = env.CODEY_GITHUB_CLIENT_ID ?? APP.clientId;
  const slug = env.CODEY_GITHUB_SLUG ?? APP.slug;
  const pronto = /^[A-Za-z0-9._-]{6,60}$/.test(id) && /^[a-z0-9-]{1,60}$/.test(slug);
  const teste = /^http:\/\/127\.0\.0\.1:\d{2,5}$/.exec(env.CODEY_TESTE_GITHUB ?? "")?.[0];
  return { clientId: pronto ? id : "", slug: pronto ? slug : "", site: teste ?? "https://github.com", api: teste ? `${teste}/api` : "https://api.github.com", deTeste: !!teste };
}
