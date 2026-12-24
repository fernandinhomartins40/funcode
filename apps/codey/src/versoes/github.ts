// O que liga as versões do PC ao GitHub: criar e ligar o repositório, e enviar. O endereço é sempre montado aqui, a partir
// de dono e nome conferidos; o token entra só no ambiente do processo do Git que fala com o GitHub, pelo nome da variável.
import { enderecoDoRepositorio, lerRepositorio, nomeDeRepositorio } from "../contratos/index.js";
import type { Conta } from "./conta.js";
import { cabecaDe, commitDe, conferirConteudo, comparar, conferirVersoes, fotografar, VAZIA } from "./fotografia.js";
import type { GithubApp } from "./github-app.js";
import { comRepositorio, ErroVersao, texto, type Opcoes, type Repo, type Saida } from "./git-seguro.js";
import type { Achado, Envio } from "./tipos.js";
import { barrado, repositorioDe, type Versoes } from "./versoes.js";

export type Repositorio = { dono: string; nome: string };
export interface DepsGithub {
  app: GithubApp;
  conta: Conta;
  versoes: Versoes;
  /** Versões que acabaram de chegar ao GitHub, da mais antiga à mais nova. A última é a que está no topo. */
  aoEnviar(projetoId: string, commits: { id: string; quando: number }[]): void;
  aoLigar(projetoId: string, r: Repositorio): void;
}

const FRASES: Record<Exclude<Envio["situacao"], "enviado" | "segredo">, string> = {
  "ja-estava": "O GitHub já tem todas as versões.",
  "sem-login": "Entre no GitHub para enviar. As versões estão salvas neste computador.",
  "sem-repositorio": "Este projeto ainda não tem um repositório no GitHub.",
  "sem-internet": "Não consegui falar com o GitHub. As versões estão salvas neste computador: envie quando a internet voltar.",
  "sem-permissao": "O GitHub não deixou o Codey gravar neste repositório. Dê acesso a ele e envie de novo.",
  "nao-achei": "Não achei este repositório com a sua conta. Confira o endereço e se o Codey tem acesso a ele.",
  "github-na-frente": "O GitHub tem versões que este computador não tem. Não enviei nada, para não apagar o que está lá. Peça à IA para juntar as duas partes e envie de novo.",
  "github-recusou": "O GitHub recusou o envio.",
  falhou: "O envio não terminou. As versões estão salvas neste computador. Tente de novo.",
};
const deu = (situacao: keyof typeof FRASES, texto = FRASES[situacao]): Envio => ({ situacao, texto });

/** O texto do Git nunca vai para a tela nem para o log: só o que ele quer dizer. */
export function lerFalha(s: Pick<Saida, "erro" | "estourou"> & { saida?: Buffer }): Envio {
  const t = `${s.erro}\n${s.saida?.toString("utf8") ?? ""}`;
  if (/GH007|private email/i.test(t)) return deu("github-recusou", "O GitHub recusou porque a versão mostraria seu e-mail particular. Em Início, troque o e-mail das versões pelo que o GitHub dá em Settings, Emails, e peça à IA para refazer a última versão com ele.");
  if (/workflow/i.test(t) && /refusing|scope|permission/i.test(t)) return deu("github-recusou", "O projeto tem automações do GitHub (pasta .github/workflows), que o Codey não envia. Peça à IA para enviar.");
  if (/GH013|GH009|push protection|contains? secrets?/i.test(t)) return deu("github-recusou", "O GitHub recusou: ele achou um segredo ou o repositório tem uma regra que não deixa. Nada foi enviado.");
  if (/GH001|exceeds GitHub's file size/i.test(t)) return deu("github-recusou", "O GitHub não aceita arquivo com mais de 100 MB. Nada foi enviado.");
  if (/non-fast-forward|fetch first|\[rejected\]|cannot lock ref/i.test(t)) return deu("github-na-frente");
  if (/\[remote rejected\]|pre-receive hook declined/i.test(t)) return deu("github-recusou", "O repositório tem uma regra que não deixa enviar para este ramo. Nada foi enviado.");
  if (/Authentication failed|could not read (Username|Password)|returned error: 401|terminal prompts disabled/i.test(t)) return deu("sem-login");
  if (/returned error: 403|Permission to \S+ denied|Write access to repository not granted/i.test(t)) return deu("sem-permissao");
  if (/returned error: 30\d|unable to update url base/i.test(t)) return deu("nao-achei", "Este repositório mudou de nome ou de dono no GitHub. Troque o endereço aqui.");
  if (/returned error: 404|not found/i.test(t)) return deu("nao-achei");
  if (s.estourou || /Could not resolve|unable to access|Failed to connect|timed out|Connection|SSL|RPC failed|hung up|early EOF|returned error: 5\d\d/i.test(t)) return deu("sem-internet");
  return deu("falhou");
}

export function criarGithub(d: DepsGithub) {
  const enviando = new Set<string>();
  const url = (x: Repositorio) => `${d.app.site}/${x.dono}/${x.nome}.git`;

  /** O que o Git precisa para falar só com o nosso endereço, com a nossa credencial, sem gravar nada em lugar nenhum. */
  function rede(destino: string, token: string): Pick<Opcoes, "config" | "env"> {
    return {
      config: [
        `protocol.${d.app.deTeste ? "http" : "https"}.allow=always`,
        // A regra mais longa ganha: um "insteadOf" da configuração do aluno não desvia este endereço.
        `url.${destino}.insteadOf=${destino}`,
        `url.${destino}.pushInsteadOf=${destino}`,
        `http.${destino}.sslVerify=true`,
        `credential.${d.app.site}.helper=!f() { test "$1" = get && printf 'username=x-access-token\\npassword=%s\\n' "$CODEY_SENHA_DO_GIT"; }; f`,
      ],
      env: { CODEY_SENHA_DO_GIT: token },
    };
  }

  async function enviarUmaVez(r: Repo, destino: Repositorio, token: string): Promise<{ envio: Envio; commits: { id: string; quando: number }[] }> {
    const nada = (envio: Envio) => ({ envio, commits: [] });
    const { ramo, commit } = await cabecaDe(r);
    if (!commit) throw new ErroVersao(409, "Ainda não há versão salva para enviar.");
    const endereco = url(destino);
    const acesso = rede(endereco, token);
    const la = await r.limpoCru(["ls-remote", "--", endereco, `refs/heads/${ramo}`], { ...acesso, limiteMs: 45_000 });
    if (la.codigo !== 0) return nada(lerFalha(la));
    const topo = /^([0-9a-f]{40})\t/.exec(texto(la.saida))?.[1];
    if (topo && topo !== commit && (await r.limpoCru(["merge-base", "--is-ancestor", topo, commit])).codigo !== 0) return nada(deu("github-na-frente"));
    const faixa = [commit, ...(topo ? [`^${topo}`] : [])];
    if (topo !== commit) {
      // O que vai ser enviado, e não a pasta: segredo apagado numa versão seguinte ainda está na anterior.
      const achados = await conferirVersoes(r, commit, topo);
      if (achados.length) return nada({ situacao: "segredo", texto: "Achei um segredo em versões que ainda não foram enviadas. Nada foi enviado.", achados: achados.slice(0, 30) });
      const foi = await r.limpoCru(["push", "--no-verify", "--porcelain", "--no-signed", "--", endereco, `${commit}:refs/heads/${ramo}`], { ...acesso, limiteMs: 15 * 60_000 });
      if (foi.codigo !== 0) return nada(lerFalha(foi));
    }
    // O mesmo registro que o Git faria: a tela sabe o que falta, e as missões contam cada versão uma vez só.
    const sabia = await commitDe(r, `refs/remotes/origin/${ramo}`);
    if (sabia !== commit) await r.dele(["update-ref", "--create-reflog", "-m", "update by push", `refs/remotes/origin/${ramo}`, commit]);
    if (!r.config.has(`branch.${ramo}.remote`) && !/["\\\n]/.test(ramo)) {
      await gravarConfig(r, `branch.${ramo}.remote`, "origin");
      await gravarConfig(r, `branch.${ramo}.merge`, `refs/heads/${ramo}`);
    }
    const commits = texto(await r.limpo(["rev-list", "--reverse", "--topo-order", "--no-commit-header", "--format=%H %ct", ...faixa])).split("\n").filter(Boolean)
      .map((l) => ({ id: l.slice(0, 40), quando: Number(l.slice(41)) * 1000 }));
    return { envio: topo === commit ? deu("ja-estava") : { situacao: "enviado", versoes: commits.length }, commits: commits.length ? commits : [{ id: commit, quando: 0 }] };
  }
  const gravarConfig = async (r: Repo, chave: string, valor: string) => {
    const v = await r.dele(["config", "--file", `${r.git}/config`, "--replace-all", chave, valor]);
    if (v.codigo !== 0) throw new ErroVersao(500, "Não consegui guardar o endereço no projeto. Tente de novo.");
  };

  async function enviar(id: string): Promise<Envio> {
    const p = d.versoes.projeto(id);
    if (enviando.has(id)) throw new ErroVersao(409, "Este projeto já está sendo enviado. Espere um instante.");
    enviando.add(id);
    try {
      return await comRepositorio(p.pasta, true, async (r) => {
        if (!r.git) throw new ErroVersao(409, "Ainda não há versão salva para enviar.");
        const destino = repositorioDe(r.config);
        if (!destino || destino === "outro-site") return deu("sem-repositorio");
        let c = await d.conta.credencial();
        if ("falta" in c) return deu(c.falta);
        let feito = await enviarUmaVez(r, destino, c.token);
        if (feito.envio.situacao === "sem-login") {
          c = await d.conta.recusado(c.token);
          if ("falta" in c) return deu(c.falta);
          feito = await enviarUmaVez(r, destino, c.token);
        }
        if (feito.commits.length) d.aoEnviar(id, feito.commits), d.aoLigar(id, destino);
        return feito.envio;
      });
    } finally {
      enviando.delete(id);
    }
  }

  /** Grava o endereço no Git do projeto. Trocar um que já existe pede confirmação. */
  async function ligar(id: string, endereco: unknown, trocar: boolean): Promise<Repositorio> {
    const novo = typeof endereco === "string" ? lerRepositorio(endereco.trim()) : null;
    if (!novo) throw new ErroVersao(400, "O endereço tem que ser assim: https://github.com/seu-nome/nome-do-repositorio");
    await d.versoes.mudar(id, async (p) => {
      await d.versoes.comecar(p.pasta);
      await comRepositorio(p.pasta, true, async (r) => {
        const atual = repositorioDe(r.config);
        const igual = atual && atual !== "outro-site" && enderecoDoRepositorio(atual).toLowerCase() === enderecoDoRepositorio(novo).toLowerCase();
        if (atual && !igual && !trocar) throw new ErroVersao(409, "Este projeto já está ligado a outro repositório.", { jaLigado: true });
        await gravarConfig(r, "remote.origin.url", `${enderecoDoRepositorio(novo)}.git`);
        await gravarConfig(r, "remote.origin.fetch", "+refs/heads/*:refs/remotes/origin/*");
        if (r.config.has("remote.origin.pushurl")) await r.dele(["config", "--file", `${r.git}/config`, "--unset-all", "remote.origin.pushurl"]);
        // O que se sabia do outro repositório não vale para este.
        if (!igual)
          for (const ref of texto((await r.dele(["for-each-ref", "--format=%(refname)", "refs/remotes/origin"])).saida).split("\n").filter(Boolean)) await r.dele(["update-ref", "--no-deref", "-d", ref]);
      });
    });
    d.aoLigar(id, novo);
    return novo;
  }

  async function criar(id: string, pedido: { nome?: unknown; publico?: unknown; confirmo?: unknown; trocar?: unknown }): Promise<Repositorio> {
    const nome = nomeDeRepositorio.safeParse(typeof pedido.nome === "string" ? pedido.nome.trim() : "");
    if (!nome.success) throw new ErroVersao(400, "Use só letras sem acento, números, ponto, traço e sublinhado no nome, sem espaço.", { campo: "nome" });
    const publico = pedido.publico === true;
    if (publico && pedido.confirmo !== true) throw new ErroVersao(400, "Confirme que qualquer pessoa vai poder ver este projeto.", { campo: "publico" });
    d.versoes.projeto(id);
    // Antes de criar lá: um projeto já ligado não ganha um repositório vazio que ninguém usa.
    const e = await d.versoes.estado(id);
    if (e.problema) throw new ErroVersao(409, e.problema.texto);
    if (e.repositorio && pedido.trocar !== true) throw new ErroVersao(409, "Este projeto já está ligado a outro repositório.", { jaLigado: true });
    const r = await d.conta.pedir("POST", "/user/repos", { name: nome.data, private: !publico, auto_init: false });
    if (r.status === 0) throw new ErroVersao(503, "Não consegui falar com o GitHub. Se o repositório foi criado, ele aparece no site: aí é só colar o endereço aqui.", { semInternet: true });
    if (r.status === 401) throw new ErroVersao(409, "Entre no GitHub de novo para criar o repositório.", { semLogin: true });
    if (r.status === 422 && JSON.stringify(r.dados ?? "").includes("already exists")) throw new ErroVersao(409, `Você já tem um repositório chamado ${nome.data}. Escolha outro nome, ou cole o endereço dele.`, { campo: "nome" });
    if (r.status === 422) throw new ErroVersao(400, "O GitHub não aceitou este nome. Tente outro.", { campo: "nome" });
    if (r.status === 403 || r.status === 404) throw new ErroVersao(409, "O GitHub ainda não deixa o Codey criar repositórios na sua conta. Dê o acesso e tente de novo.", { semAcesso: true });
    const novo = r.status === 201 ? lerRepositorio(`https://github.com/${r.dados?.full_name}`) : null;
    if (!novo) throw new ErroVersao(502, "O GitHub não respondeu como esperado. Tente de novo daqui a pouco.");
    return ligar(id, enderecoDoRepositorio(novo), true);
  }

  /** Para o caminho em que a IA envia: confere a pasta de agora e as versões que ainda não foram. */
  async function conferir(id: string): Promise<{ ok: true }> {
    const p = d.versoes.projeto(id);
    const achados = await comRepositorio(p.pasta, false, async (r): Promise<Achado[]> => {
      const { ramo, commit } = await cabecaDe(r);
      const foto = await fotografar(r, commit);
      const la = await commitDe(r, `refs/remotes/origin/${ramo}`);
      return [...(await conferirConteudo(r, await comparar(r, commit ? `${commit}^{tree}` : VAZIA, foto.arvore))), ...(commit ? await conferirVersoes(r, commit, la) : [])];
    });
    if (achados.length) throw barrado(achados, "Tire antes de enviar.");
    return { ok: true };
  }

  return { enviar, ligar, criar, conferir };
}
export type Github = ReturnType<typeof criarGithub>;
