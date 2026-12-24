// A conta do GitHub neste computador, pelo login por código (device flow). O token mora na memória deste processo e no
// cofre do Windows; não vai para arquivo, log, tela nem para o ambiente das IAs.
import { z } from "zod";
import { donoDoGithub } from "../contratos/index.js";
import type { Cofre } from "../portal/cofre.js";
import { criarPedir, type Resposta } from "../portal/http.js";
import type { GithubApp } from "./github-app.js";
import type { AvisoConta, EstadoConta } from "./tipos.js";

const token = z.string().regex(/^[A-Za-z0-9_.-]{20,600}$/); // vai num cabeçalho e no protocolo de senha do Git: nada de quebra de linha
const segundos = z.number().int().positive().max(400 * 86_400);
const doGithub = z.object({ access_token: token, expires_in: segundos.optional(), refresh_token: token.optional(), refresh_token_expires_in: segundos.optional() });
const guardado = z.object({ acesso: token, renova: token.optional(), expira: z.number().optional(), login: donoDoGithub });
type Guardado = z.infer<typeof guardado>;
const pedido = z.object({ device_code: z.string().min(8).max(300), user_code: z.string().regex(/^[A-Z0-9]{4}-?[A-Z0-9]{4}$/), expires_in: segundos, interval: z.number().int().min(1).max(120).default(5) });

/** Renova antes de vencer: um envio grande não pode acabar com a chave no meio. */
const FOLGA_MS = 10 * 60_000;
const CABECALHOS = { Accept: "application/json", "User-Agent": "Codey", "X-GitHub-Api-Version": "2022-11-28" };

export interface DepsConta {
  app: GithubApp;
  cofre: Cofre;
  segundo?: number; // quanto dura um segundo de espera, nos testes
  registrar?: (t: string) => void;
}
export type Credencial = { token: string } | { falta: "sem-login" | "sem-internet" };

export function criarConta(d: DepsConta) {
  const registrar = d.registrar ?? ((t: string) => console.log(`[github] ${t}`));
  const segundo = d.segundo ?? 1000;
  const site = criarPedir(d.app.site, 15_000, { cabecalhos: CABECALHOS });
  const api = criarPedir(d.app.api, 20_000, { cabecalhos: CABECALHOS, maximo: 1024 * 1024 });

  let quem: Guardado | undefined;
  let fase: EstadoConta["fase"] = d.app.clientId ? "fora" : "sem-app";
  let aviso: AvisoConta | undefined;
  let codigo: string | undefined;
  let expiraEm: number | undefined;
  let semInternet = false;
  let autorizado: boolean | undefined;
  let vez = 0; // muda a cada entrar, cancelar ou sair: resposta atrasada não vale mais
  let relogio: ReturnType<typeof setTimeout> | undefined;

  const linkDeAcesso = `${d.app.site}/apps/${d.app.slug}/installations/new`;
  const estado = (): EstadoConta => ({
    fase,
    ...(aviso && { aviso }),
    ...(fase === "codigo" && { codigo, expiraEm, semInternet }),
    ...(fase === "dentro" && { nome: quem!.login, linkDeAcesso, ...(autorizado !== undefined && { autorizado }) }),
  });

  function fora(motivo?: AvisoConta): void {
    vez++;
    clearTimeout(relogio);
    codigo = expiraEm = autorizado = undefined;
    semInternet = false;
    fase = d.app.clientId ? "fora" : "sem-app";
    aviso = motivo;
  }
  function esquecer(motivo?: AvisoConta): void {
    quem = undefined;
    fora(motivo);
    try {
      d.cofre.apagar("github");
    } catch {
      aviso = "cofre";
    }
  }
  /** Guarda e relê: o que o Windows não guardou não vale. */
  function guardar(g: Guardado): boolean {
    try {
      const texto = JSON.stringify(g);
      d.cofre.gravar("github", texto);
      return d.cofre.ler("github") === texto;
    } catch {
      return false;
    }
  }
  const montar = (r: z.infer<typeof doGithub>, login: string): Guardado => ({
    acesso: r.access_token,
    ...(r.refresh_token && { renova: r.refresh_token }),
    ...(r.expires_in && { expira: Date.now() + r.expires_in * 1000 }),
    login,
  });
  /** Tira a validade do token no próprio GitHub. Quem tem o token pode fazer isso, sem outra senha. */
  const revogar = async (tokens: (string | undefined)[]) => (await api("POST", "/credentials/revoke", { corpo: { credentials: tokens.filter(Boolean) } })).status === 202;

  // ---------- Entrar ----------

  async function entrar(): Promise<void> {
    if (fase !== "fora") return;
    fora();
    const minha = vez;
    fase = "pedindo";
    const r = await site("POST", "/login/device/code", { corpo: { client_id: d.app.clientId, scope: "offline_access" } });
    if (minha !== vez) return;
    const lido = pedido.safeParse(r.dados);
    if (r.status !== 200 || !lido.success) {
      if (r.status) registrar(`o GitHub recusou o pedido de código: ${typeof r.dados?.error === "string" ? r.dados.error.replace(/\W/g, "_").slice(0, 60) : r.status}`);
      return fora(r.status === 0 ? "sem-internet" : "indisponivel");
    }
    codigo = lido.data.user_code;
    expiraEm = Date.now() + lido.data.expires_in * segundo;
    fase = "codigo";
    perguntarDepois(minha, lido.data.device_code, lido.data.interval);
  }
  function perguntarDepois(minha: number, segredo: string, espera: number): void {
    relogio = setTimeout(() => void perguntar(minha, segredo, espera).catch((e: Error) => registrar(`falha ao entrar: ${e.name}`)), espera * segundo);
  }
  async function perguntar(minha: number, segredo: string, espera: number): Promise<void> {
    const r = await site("POST", "/login/oauth/access_token", { corpo: { client_id: d.app.clientId, device_code: segredo, grant_type: "urn:ietf:params:oauth:grant-type:device_code" } });
    const lido = doGithub.safeParse(r.dados);
    if (minha !== vez) {
      // Cancelado enquanto a resposta vinha: a chave que chegou não fica valendo.
      if (lido.success) void revogar([lido.data.access_token, lido.data.refresh_token]);
      return;
    }
    if (lido.success) return entrou(minha, lido.data);
    const erro = r.dados?.error;
    if (erro === "access_denied") return fora("negado");
    if (erro === "expired_token" || Date.now() > expiraEm!) return fora("venceu");
    if (typeof erro === "string" && !["authorization_pending", "slow_down"].includes(erro)) return fora("indisponivel");
    semInternet = typeof erro !== "string";
    // "slow_down" pede cinco segundos a mais dali em diante, ou o intervalo que vier junto.
    const nova = erro === "slow_down" ? Math.max(espera + 5, Number.isInteger(r.dados.interval) ? Math.min(r.dados.interval, 120) : 0) : espera;
    perguntarDepois(minha, segredo, nova);
  }
  async function entrou(minha: number, t: z.infer<typeof doGithub>): Promise<void> {
    const desfazer = () => void revogar([t.access_token, t.refresh_token]);
    let r = await api("GET", "/user", { chave: t.access_token });
    if (r.status === 0) r = await api("GET", "/user", { chave: t.access_token });
    const login = donoDoGithub.safeParse(r.dados?.login);
    if (minha !== vez) return desfazer();
    if (r.status !== 200 || !login.success) return desfazer(), fora(r.status === 0 ? "sem-internet" : "indisponivel");
    const g = montar(t, login.data);
    if (!guardar(g)) return desfazer(), esquecer("cofre");
    fora();
    quem = g;
    fase = "dentro";
    await conferir();
  }

  // ---------- Usar ----------

  let renovando: Promise<Credencial> | undefined;
  /** Uma troca por vez: o GitHub aceita cada chave de renovação uma vez só. */
  const renovar = () => (renovando ??= trocar().finally(() => (renovando = undefined)));
  async function trocar(): Promise<Credencial> {
    const antes = quem;
    if (!antes) return { falta: "sem-login" };
    if (!antes.renova) return esquecer("expirou"), { falta: "sem-login" };
    const r = await site("POST", "/login/oauth/access_token", { corpo: { client_id: d.app.clientId, grant_type: "refresh_token", refresh_token: antes.renova } });
    const lido = doGithub.safeParse(r.dados);
    if (quem !== antes) {
      if (lido.success) void revogar([lido.data.access_token, lido.data.refresh_token]);
      return { falta: "sem-login" };
    }
    if (lido.success) {
      quem = montar(lido.data, antes.login);
      // Sem guardar, vale até fechar o app; depois o aluno entra de novo.
      if (!guardar(quem)) aviso = "cofre";
      return { token: quem.acesso };
    }
    // Só o "não" do GitHub apaga a conta: queda de internet e erro do servidor deixam tudo como está.
    if (typeof r.dados?.error === "string" && r.status < 500) return esquecer("expirou"), { falta: "sem-login" };
    return { falta: "sem-internet" };
  }
  async function credencial(): Promise<Credencial> {
    if (!quem) return { falta: "sem-login" };
    if (quem.expira === undefined || quem.expira - Date.now() > FOLGA_MS) return { token: quem.acesso };
    const r = await renovar();
    return "falta" in r && r.falta === "sem-internet" && quem && quem.expira! > Date.now() ? { token: quem.acesso } : r;
  }
  /** O GitHub não aceitou este token: troca uma vez. Se outro pedido já trocou, usa o novo. */
  const recusado = async (velho: string): Promise<Credencial> => (quem && quem.acesso !== velho ? { token: quem.acesso } : renovar());

  /** Um pedido à API com a conta do aluno. status 401: precisa entrar de novo; 0: sem internet. */
  async function pedir(metodo: "GET" | "POST", caminho: string, corpo?: unknown): Promise<Resposta> {
    const semConta = (c: Credencial & { falta: string }): Resposta => ({ status: c.falta === "sem-login" ? 401 : 0, dados: undefined });
    let c = await credencial();
    if ("falta" in c) return semConta(c);
    const r = await api(metodo, caminho, { chave: c.token, corpo });
    if (r.status !== 401) return r;
    c = await recusado(c.token);
    if ("falta" in c) return semConta(c);
    const de = await api(metodo, caminho, { chave: c.token, corpo });
    if (de.status === 401) esquecer("expirou");
    return de;
  }

  /** O aluno deu ao Codey o acesso aos repositórios dele? */
  async function conferir(): Promise<void> {
    const minha = vez;
    if (fase !== "dentro") return;
    const r = await pedir("GET", "/user/installations?per_page=100");
    if (minha !== vez || r.status !== 200 || !Array.isArray(r.dados?.installations)) return;
    autorizado = r.dados.installations.some((i: any) => !i?.suspended_at && String(i?.account?.login).toLowerCase() === quem!.login.toLowerCase());
  }

  return {
    estado,
    entrar,
    cancelar(): void {
      if (fase === "codigo" || fase === "pedindo") fora();
    },
    conferir,
    credencial,
    recusado,
    pedir,
    /** Vale na hora neste PC, e o GitHub é avisado para o token não servir mais. */
    async sair(): Promise<void> {
      const g = quem;
      if (!g) return;
      esquecer("saiu");
      const minha = vez;
      if (!(await revogar([g.acesso, g.renova])) && minha === vez && aviso === "saiu") aviso = "saiu-so-aqui";
    },
    iniciar(): void {
      if (!d.app.clientId) return;
      let bruto: string | undefined;
      try {
        bruto = d.cofre.ler("github");
      } catch {
        aviso = "cofre";
        return;
      }
      if (!bruto) return;
      let g: Guardado | undefined;
      try {
        g = guardado.parse(JSON.parse(bruto));
      } catch {
        return esquecer();
      }
      quem = g;
      fase = "dentro";
      void conferir();
    },
    encerrar(): void {
      vez++;
      clearTimeout(relogio);
    },
  };
}
export type Conta = ReturnType<typeof criarConta>;
