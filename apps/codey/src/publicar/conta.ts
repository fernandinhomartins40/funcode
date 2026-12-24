// A conta da Cloudflare neste computador: um token que o aluno criou e colou, ou o login pelo site (OAuth com PKCE)
// quando o cadastro do Codey existir. O acesso mora na memória deste processo e no cofre do Windows; não vai para
// arquivo, log, tela, linha de comando nem para o ambiente das IAs. O Codey não procura token de outros programas.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Cofre } from "../portal/cofre.js";
import { criarPedir, type Resposta } from "../portal/http.js";
import { ErroVersao } from "../versoes/git-seguro.js";
import { CRIAR_TOKEN, type CloudflareApp } from "./cloudflare-app.js";
import type { AvisoNuvem, ContaNaNuvem, EstadoNuvem } from "./tipos.js";

const passe = z.string().regex(/^[A-Za-z0-9._~+/=-]{20,4000}$/); // vai num cabeçalho: nada de quebra de linha
const idDaConta = z.string().regex(/^[0-9a-f]{32}$/);
const limpo = (s: string) => s.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 80);
const umaConta = z.object({ id: idDaConta, nome: z.string().max(80) });
const guardado = z.object({ tipo: z.enum(["token", "site"]), acesso: passe, renova: passe.optional(), expira: z.number().optional(), conta: umaConta });
type Guardado = z.infer<typeof guardado>;
type SemConta = Omit<Guardado, "conta">;
const doSite = z.object({ access_token: passe, refresh_token: passe.optional(), expires_in: z.number().int().positive().max(400 * 86_400).optional() });

const FOLGA_MS = 10 * 60_000;
const PRAZO_DO_LOGIN_MS = 10 * 60_000;
export const CABECALHOS = { Accept: "application/json", "User-Agent": "Codey (Fun Code)" };

/** Lê o que o aluno colou. O que tem cara de outra credencial é recusado com o motivo, sem ir a lugar nenhum. */
export function lerToken(x: unknown): string {
  const t = typeof x === "string" ? x.trim() : "";
  const ruim = (texto: string) => new ErroVersao(400, texto, { campo: "token" });
  if (!t) throw ruim("Cole o token que a Cloudflare mostrou.");
  if (/^cfk_/.test(t) || /^[0-9a-f]{37}$/.test(t)) throw ruim("Esta é a chave global, que abre a conta inteira. Não use aqui. Crie um token pelo botão acima.");
  if (/^cfoat_/.test(t)) throw ruim("Este é o acesso de outro programa. Crie um token só para o Codey pelo botão acima.");
  if (!/^(?:cf[ua]t_[A-Za-z0-9_-]{40,80}|[A-Za-z0-9_-]{40})$/.test(t)) throw ruim("Isto não parece um token da Cloudflare. Copie de novo, inteiro e sem espaços.");
  return t;
}

export interface DepsNuvem {
  app: CloudflareApp;
  cofre: Cofre;
  registrar?: (t: string) => void;
}
export type Acesso = { token: string; conta: ContaNaNuvem } | { falta: "sem-login" | "sem-internet" };

export function criarNuvem(d: DepsNuvem) {
  const registrar = d.registrar ?? ((t: string) => console.log(`[cloudflare] ${t}`));
  const api = criarPedir(d.app.api, 30_000, { cabecalhos: CABECALHOS, maximo: 4 * 1024 * 1024 });
  const login = criarPedir(d.app.login, 20_000, { cabecalhos: CABECALHOS });

  let quem: Guardado | undefined;
  let fase: EstadoNuvem["fase"] = "fora";
  let aviso: AvisoNuvem | undefined;
  let vez = 0; // muda a cada entrar, cancelar ou sair: resposta atrasada não vale mais
  let semConta: SemConta | undefined;
  let contas: ContaNaNuvem[] = [];
  let ida: { estado: string; prova: string; ate: number; link: string } | undefined;

  const estado = (): EstadoNuvem => ({
    fase,
    peloSite: !!d.app.clientId,
    criarToken: CRIAR_TOKEN,
    ...(aviso && { aviso }),
    ...(fase === "esperando" && { autorizar: ida!.link }),
    ...(fase === "escolher" && { contas }),
    ...(fase === "dentro" && { nome: quem!.conta.nome, porToken: quem!.tipo === "token" }),
  });
  function fora(motivo?: AvisoNuvem): void {
    vez++;
    semConta = ida = undefined;
    contas = [];
    fase = "fora";
    aviso = motivo;
  }
  function esquecer(motivo?: AvisoNuvem): void {
    quem = undefined;
    fora(motivo);
    try {
      d.cofre.apagar("cloudflare");
    } catch {
      aviso = "cofre";
    }
  }
  /** Guarda e relê: o que o Windows não guardou não vale. */
  function guardar(g: Guardado): boolean {
    try {
      const texto = JSON.stringify(g);
      d.cofre.gravar("cloudflare", texto);
      return d.cofre.ler("cloudflare") === texto;
    } catch {
      return false;
    }
  }
  const revogar = async (t?: string) => !!t && (await login("POST", "/revoke", { corpo: new URLSearchParams({ token: t, client_id: d.app.clientId }) })).status === 200;

  /** O que a Cloudflare diz do próprio token: vale, não vale, ou não deu para saber. */
  async function vale(s: SemConta, conta?: string): Promise<boolean | undefined> {
    if (s.tipo === "site") return undefined;
    const daConta = s.acesso.startsWith("cfat_");
    if (daConta && !conta) return undefined;
    const r = await api("GET", daConta ? `/accounts/${conta}/tokens/verify` : "/user/tokens/verify", { chave: s.acesso });
    if (r.status === 200 && typeof r.dados?.result?.status === "string") return r.dados.result.status === "active";
    return [400, 401, 403].includes(r.status) && r.dados?.success === false ? false : undefined;
  }
  /** O acesso abre o Pages desta conta? */
  const abre = (s: SemConta, conta: string) => api("GET", `/accounts/${conta}/pages/projects`, { chave: s.acesso });
  const semResposta = (r: Resposta) =>
    new ErroVersao(503, r.status === 0 ? "Não consegui falar com a Cloudflare. Confira a internet e tente de novo." : "A Cloudflare não respondeu direito agora. Espere alguns minutos e tente de novo.");
  const SEM_PERMISSAO = "O token não tem a permissão certa. Crie outro pelo botão acima e não mude o que já vem marcado: Cloudflare Pages, Editar.";

  // ---------- Entrar ----------

  async function acharContas(s: SemConta, minha: number): Promise<void> {
    const r = await api("GET", "/accounts?per_page=50", { chave: s.acesso });
    if (minha !== vez) return;
    if (r.status === 0 || r.status === 429 || r.status >= 500) throw semResposta(r);
    const lidas = (Array.isArray(r.dados?.result) ? r.dados.result : []).flatMap((c: any) => {
      const id = idDaConta.safeParse(c?.id);
      return id.success ? [{ id: id.data, nome: limpo(String(c.name ?? "")) || "Conta sem nome" }] : [];
    });
    semConta = s;
    contas = lidas;
    if (lidas.length === 1) return entrarNa(lidas[0]);
    fase = "escolher";
    aviso = undefined;
  }
  async function entrarNa(conta: ContaNaNuvem): Promise<void> {
    const s = semConta!;
    const minha = vez;
    const r = await abre(s, conta.id);
    if (minha !== vez) return;
    if (r.status !== 200 || r.dados?.success !== true) {
      if (r.status === 0 || r.status === 429 || r.status >= 500) throw semResposta(r);
      throw new ErroVersao(403, s.tipo === "token" ? SEM_PERMISSAO : "A Cloudflare não deixou o Codey usar esta conta. Escolha outra ou entre de novo.", { campo: "token" });
    }
    const g: Guardado = { ...s, conta };
    if (!guardar(g)) {
      esquecer("cofre");
      return;
    }
    fora();
    quem = g;
    fase = "dentro";
  }
  /** O token colado: confere na Cloudflare antes de guardar. Se não servir, nada fica no computador. */
  async function colar(x: unknown): Promise<void> {
    if (fase === "dentro") return;
    const s: SemConta = { tipo: "token", acesso: lerToken(x) };
    fora();
    const minha = vez;
    if ((await vale(s)) === false) throw new ErroVersao(400, "A Cloudflare não aceitou este token. Ele pode ter vencido ou vindo cortado. Copie de novo ou crie outro.", { campo: "token" });
    if (minha !== vez) return;
    try {
      await acharContas(s, minha);
    } catch (e) {
      if (minha === vez) semConta = undefined; // token que não serviu não fica nem na memória
      throw e;
    }
  }
  async function escolher(x: unknown): Promise<void> {
    if (fase !== "escolher") return;
    const id = idDaConta.safeParse(typeof x === "string" ? x.trim().toLowerCase() : x);
    if (!id.success) throw new ErroVersao(400, "O código da conta tem 32 letras e números. Ele aparece no endereço do painel da Cloudflare, logo depois de dash.cloudflare.com/.", { campo: "conta" });
    const achada = contas.find((c) => c.id === id.data);
    if (!achada && contas.length) throw new ErroVersao(400, "Escolha uma conta da lista.");
    await entrarNa(achada ?? { id: id.data, nome: `Conta ${id.data.slice(0, 6)}` });
  }

  /** Login pelo site: o Codey nunca vê a senha, só recebe um código que vale uma vez e só com a prova guardada aqui. */
  function irAoSite(): void {
    if (!d.app.clientId || fase === "dentro") return;
    fora();
    const estadoDaIda = randomBytes(24).toString("base64url");
    const prova = randomBytes(48).toString("base64url");
    const busca = new URLSearchParams({
      response_type: "code",
      client_id: d.app.clientId,
      redirect_uri: d.app.volta,
      scope: d.app.escopos,
      state: estadoDaIda,
      code_challenge: createHash("sha256").update(prova).digest("base64url"),
      code_challenge_method: "S256",
    });
    ida = { estado: estadoDaIda, prova, ate: Date.now() + PRAZO_DO_LOGIN_MS, link: `${d.app.login}/auth?${busca}` };
    fase = "esperando";
  }
  /** O navegador voltou da Cloudflare. Devolve se deu certo; o motivo aparece na tela do Codey. */
  async function voltou(busca: { state?: unknown; code?: unknown; error?: unknown }): Promise<boolean> {
    const i = ida;
    const veio = Buffer.from(typeof busca.state === "string" ? busca.state : "");
    const era = Buffer.from(i?.estado ?? "");
    if (!i || Date.now() > i.ate || veio.length !== era.length || !timingSafeEqual(veio, era)) return false;
    ida = { ...i, estado: "" }; // um retorno só
    const minha = vez;
    if (typeof busca.code !== "string" || !/^[\x21-\x7e]{8,2000}$/.test(busca.code)) return fora("negado"), false;
    const r = await login("POST", "/token", { corpo: new URLSearchParams({ grant_type: "authorization_code", code: busca.code, redirect_uri: d.app.volta, client_id: d.app.clientId, code_verifier: i.prova }) });
    const lido = doSite.safeParse(r.dados);
    if (minha !== vez) return void (lido.success && revogar(lido.data.refresh_token ?? lido.data.access_token)), false;
    if (r.status !== 200 || !lido.success) return fora(r.status === 0 ? "sem-internet" : "indisponivel"), false;
    try {
      await acharContas(montar(lido.data), minha);
      return true;
    } catch (e) {
      registrar(`login pelo site não terminou: ${(e as Error).name}`);
      return fora("indisponivel"), false;
    }
  }
  const montar = (r: z.infer<typeof doSite>): SemConta => ({
    tipo: "site",
    acesso: r.access_token,
    ...(r.refresh_token && { renova: r.refresh_token }),
    ...(r.expires_in && { expira: Date.now() + r.expires_in * 1000 }),
  });

  // ---------- Usar ----------

  let renovando: Promise<Acesso> | undefined;
  const renovar = () => (renovando ??= trocar().finally(() => (renovando = undefined)));
  async function trocar(): Promise<Acesso> {
    const antes = quem;
    if (!antes?.renova) return antes && esquecer("expirou"), { falta: "sem-login" };
    const r = await login("POST", "/token", { corpo: new URLSearchParams({ grant_type: "refresh_token", refresh_token: antes.renova, client_id: d.app.clientId }) });
    const lido = doSite.safeParse(r.dados);
    if (quem !== antes) return { falta: "sem-login" };
    if (r.status === 200 && lido.success) {
      quem = { renova: antes.renova, ...montar(lido.data), conta: antes.conta };
      if (!guardar(quem)) aviso = "cofre"; // vale até fechar o app; depois o aluno entra de novo
      return { token: quem.acesso, conta: quem.conta };
    }
    // Só o "não" da Cloudflare apaga a conta: queda de internet deixa tudo como está.
    if (typeof r.dados?.error === "string" && r.status < 500) return esquecer("expirou"), { falta: "sem-login" };
    return { falta: "sem-internet" };
  }
  async function acesso(): Promise<Acesso> {
    if (!quem) return { falta: "sem-login" };
    if (quem.expira !== undefined && quem.expira - Date.now() < FOLGA_MS) return renovar();
    return { token: quem.acesso, conta: quem.conta };
  }
  /** A Cloudflare recusou um pedido: o acesso morreu (e sai do cofre) ou só falta permissão? */
  async function recusado(): Promise<"sem-login" | "sem-permissao" | "sem-internet"> {
    const antes = quem;
    if (!antes) return "sem-login";
    if (antes.tipo === "site") {
      const r = await renovar();
      return "falta" in r ? r.falta : "sem-permissao";
    }
    const v = await vale(antes, antes.conta.id);
    if (v === false && quem === antes) esquecer("expirou");
    return !quem ? "sem-login" : v ? "sem-permissao" : "sem-internet";
  }

  return {
    estado,
    colar,
    escolher,
    irAoSite,
    voltou,
    acesso,
    recusado,
    contaAtual: () => quem?.conta,
    cancelar(): void {
      if (fase === "esperando" || fase === "escolher") fora();
    },
    /** Vale na hora neste computador. O token colado é revogado pelo aluno, no painel; o do login pelo site, daqui mesmo. */
    async sair(): Promise<void> {
      const g = quem;
      if (!g) return;
      esquecer("saiu");
      const minha = vez;
      if (aviso === "saiu" && (g.tipo === "token" || !(await revogar(g.renova ?? g.acesso))) && minha === vez) aviso = "saiu-so-aqui";
    },
    iniciar(): void {
      try {
        const bruto = d.cofre.ler("cloudflare");
        if (!bruto) return;
        const g = guardado.safeParse(JSON.parse(bruto));
        if (!g.success) return esquecer();
        quem = g.data;
        fase = "dentro";
      } catch (e) {
        if (e instanceof SyntaxError) return esquecer();
        aviso = "cofre";
      }
    },
    encerrar(): void {
      vez++;
    },
  };
}
export type Nuvem = ReturnType<typeof criarNuvem>;
