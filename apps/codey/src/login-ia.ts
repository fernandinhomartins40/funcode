// Login de uma conta dentro do Codey, sem janela de terminal: o programa oficial de cada IA (o que vem com o app) faz o
// login no navegador. O Codey só repassa o link e, no Claude, o código que o aluno colar. Nunca lê o arquivo de login, não
// guarda o código e não escreve link nem código em log. Um login por vez; nada aqui escolhe ou troca conta.
import { spawn, execFile, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import type { ComandoLogin } from "./motores/contrato.js";
import { matarArvore } from "./processos.js";
import { NOME_PROVEDOR } from "./motores/contrato.js";
import type { Perfil } from "./config.js";
import type { EstadoLoginIa } from "./tipos.js";

export const PRAZO_LOGIN_MS = 10 * 60_000;

export interface DepsLoginIa {
  /** Quem entrou, dito pelo próprio programa (e-mail e plano). */
  identidade?(perfil: Perfil): Promise<{ plano?: string; semLogin?: true } | null | undefined>;
  abrirNavegador?(url: string): void;
  prazoMs?: number;
  iniciar?: typeof spawn; // injeção para testes
}

function abrirNoWindows(url: string): void {
  if (process.env.BROWSER) execFile(process.env.BROWSER, [url], { windowsHide: true }, () => {});
  else execFile("rundll32", ["url.dll,FileProtocolHandler", url], { windowsHide: true }, () => {});
}

const SEM_ASSINATURA = "Se o site disse que a conta não tem assinatura, assine um plano ou entre com outra conta.";

export function criarLoginIa(d: DepsLoginIa = {}) {
  let atual: EstadoLoginIa | undefined;
  let sessao: { encerrar(erro?: string): void; codigo?(c: string): void } | undefined;

  function iniciar(perfil: Perfil, comando: ComandoLogin, aoTerminar: () => void): void {
    cancelar();
    const estado: EstadoLoginIa = (atual = { perfil: perfil.id, provedor: perfil.provedor, status: "abrindo" });
    const nome = perfil.provedor === "codex" ? "ChatGPT" : NOME_PROVEDOR[perfil.provedor];
    const codex = perfil.provedor === "codex";
    // codex login -> codex app-server: o mesmo programa, falando o protocolo que devolve o link e avisa o fim.
    const args = codex ? comando.args.map((a) => (a === "login" ? "app-server" : a)) : comando.args;
    const opcoes = { env: comando.env, windowsHide: true };
    const abrir = d.iniciar ?? spawn;
    let proc: ChildProcess;
    let acabou = false;
    let stderr = "";

    const fim = async (erro?: string) => {
      if (acabou) return;
      acabou = true;
      clearTimeout(prazo);
      if (proc?.pid && proc.exitCode === null && proc.signalCode === null) void matarArvore(proc.pid).then((f) => f && console.error(`[login] ${f}`));
      if (sessao === minha) sessao = undefined;
      delete estado.url;
      delete estado.pedeCodigo;
      if (erro === undefined) {
        estado.status = "conferindo";
        const quem = await d.identidade?.(perfil).catch(() => undefined);
        if (quem?.semLogin) Object.assign(estado, { status: "erro", erro: `O ${nome} não confirmou o login. Tente de novo.` });
        else {
          estado.status = "feito";
          if (quem && quem.plano?.toLowerCase() === "free")
            estado.aviso = `Esta conta aparece sem assinatura paga. Se o primeiro pedido for recusado, assine um plano ou entre com outra conta.`;
        }
      } else Object.assign(estado, { status: "erro", erro });
      aoTerminar();
    };
    const minha: NonNullable<typeof sessao> = { encerrar: (erro) => void fim(erro) };
    sessao = minha;
    const prazo = setTimeout(() => void fim("O login demorou demais. Tente de novo."), d.prazoMs ?? PRAZO_LOGIN_MS);
    prazo.unref?.();
    const aoLink = (url: string, pedeCodigo: boolean) => !acabou && Object.assign(estado, { status: "esperando", url, pedeCodigo });

    try {
      // .mjs: programa falso dos testes.
      proc = /\.m?js$/.test(comando.exe) ? abrir(process.execPath, [comando.exe, ...args], opcoes) : abrir(comando.exe, args, opcoes);
    } catch {
      return void fim(`O programa do ${nome} não abriu. Reinstale o Codey.`);
    }
    proc.on("error", () => void fim(`O programa do ${nome} não abriu. Reinstale o Codey.`));
    proc.stdin?.on("error", () => {});
    proc.stderr?.on("data", (b) => (stderr = (stderr + b).slice(-4000)));

    if (!codex) {
      // `claude auth login` abre o navegador sozinho e imprime um link de reserva, cuja página mostra um código para colar.
      let saida = "";
      proc.stdout?.on("data", (b) => {
        saida = (saida + b).slice(-8000);
        const url = /https:\/\/\S+(?=\s)/.exec(saida)?.[0];
        if (url && estado.status === "abrindo") aoLink(url, true);
      });
      proc.on("close", (codigo) =>
        void fim(
          codigo === 0
            ? undefined
            : /code wasn't accepted|invalid code/i.test(stderr)
              ? "O código não foi aceito. Comece de novo e cole o código novo."
              : `O login não terminou. ${SEM_ASSINATURA}`,
        ),
      );
      minha.codigo = (c) => proc.stdin?.writable && proc.stdin.write(`${c}\n`);
      return;
    }

    const enviar = (m: object) => proc.stdin?.writable && proc.stdin.write(`${JSON.stringify(m)}\n`);
    proc.on("close", () => void fim("O programa do ChatGPT fechou antes do fim do login. Tente de novo."));
    createInterface({ input: proc.stdout! }).on("line", (linha) => {
      let m: { id?: number; method?: string; error?: unknown; result?: { authUrl?: string }; params?: { success?: boolean } };
      try {
        m = JSON.parse(linha);
      } catch {
        return;
      }
      if (m.id === 1) {
        enviar({ method: "initialized" });
        enviar({ id: 2, method: "account/login/start", params: { type: "chatgpt" } });
      } else if (m.id === 2) {
        const url = m.result?.authUrl;
        if (!url?.startsWith("https://")) return void fim("O ChatGPT não devolveu o link de login. Feche outros logins abertos e tente de novo.");
        aoLink(url, false);
        (d.abrirNavegador ?? abrirNoWindows)(url);
      } else if (m.method === "account/login/completed") void fim(m.params?.success ? undefined : `O login não terminou. ${SEM_ASSINATURA}`);
    });
    enviar({ id: 1, method: "initialize", params: { clientInfo: { name: "codey", title: "codey", version: "1.0.0" }, capabilities: null } });
  }

  /** Fecha o programa do login e esquece o estado. false se não havia login desta conta. */
  function cancelar(perfilId?: string): boolean {
    if (perfilId !== undefined && atual?.perfil !== perfilId) return false;
    const havia = !!sessao;
    sessao?.encerrar("Login cancelado.");
    sessao = undefined;
    atual = undefined;
    return havia;
  }

  /** O código que a página do Claude mostrou. Só vai para o programa do login. */
  function enviarCodigo(codigo: string): boolean {
    const c = codigo.trim();
    if (!sessao?.codigo || !/^[\w#.~=+/-]{4,600}$/.test(c)) return false;
    sessao.codigo(c);
    return true;
  }

  return { iniciar, cancelar, enviarCodigo, atual: () => atual };
}

export type LoginIa = ReturnType<typeof criarLoginIa>;
