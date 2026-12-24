// Servidor da ponte: liga o Codey do aluno à tela dele. Quem é quem vem da conexão, nunca da mensagem.
// Situação e pedido ficam só na memória; texto da conversa só passa. Nada disso vai para o banco nem para o log.
import { createServer, STATUS_CODES, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import type { Duplex } from "node:stream";
import {
  chaveAparelho, lerDaTela, lerDoCodey, PROTOCOLO_TELA, VERSAO_PONTE,
  type MensagemDoCodey, type MensagemParaTela,
} from "@funcode/contratos";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import { abrirBanco, codigo, type Aviso } from "./banco.ts";
import { balde, LIMITES, type Limites } from "./limites.ts";

/** Por que a ponte encerrou. O que o Codey e a tela fazem com cada um está em docs/PONTE.md. */
export const FIM = {
  reinicio: 1012,
  semAcesso: 4401,
  suspensa: 4403,
  ociosa: 4408,
  substituida: 4409,
  lenta: 4413,
  excesso: 4429,
} as const;

type Situacao = Extract<MensagemDoCodey, { tipo: "situacao" }>;
type Pedido = Extract<MensagemDoCodey, { tipo: "pedido" }>;
interface Conexao {
  lado: "codey" | "tela";
  ws: WebSocket;
  userId: string;
  /** Do aparelho (codey) ou da sessão do portal (tela). */
  id: string;
  ip: string;
  viva: boolean;
  respondeu: boolean;
  faltas: number;
  pendentes: number;
  ultimaMensagem: number;
  vez: Promise<void>;
  balde: ReturnType<typeof balde>;
}
interface Memoria { situacao: Situacao | null; pedido: Pedido | null; desligadoEm: number | null; aviso?: NodeJS.Timeout }
interface Grupo {
  aparelhos: Map<string, Conexao>;
  telas: Set<Conexao>;
  memoria: Map<string, Memoria>;
}
export type Registro = (evento: string, dados?: Record<string, string | number | null>) => void;

export interface Opcoes {
  bancoUrl: string;
  /** Endereço do portal: o único que pode abrir a tela. */
  portal: string;
  porta: number;
  host?: string;
  limites?: Partial<Limites>;
  registrar?: Registro;
}

export async function iniciar(o: Opcoes) {
  const L: Limites = { ...LIMITES, ...o.limites };
  const registrar = o.registrar ?? (() => {});
  /** Um grupo por aluno. Tudo que é repassado sai de dentro do grupo da própria conexão. */
  const grupos = new Map<string, Grupo>();
  const todas = new Set<Conexao>();
  const tentativas = new Map<string, ReturnType<typeof balde>>();
  let ultimaConferencia = Date.now();
  let encerrando = false;

  const banco = abrirBanco(o.bancoUrl, {
    aoAvisar,
    // Um aviso pode ter se perdido enquanto a escuta estava fora.
    aoVoltar: () => void conferir(),
    aoFalhar: (motivo) => registrar("banco-fora", { motivo }),
  });

  // ---------- Entrada e saída do grupo ----------

  function grupoDe(userId: string): Grupo {
    let g = grupos.get(userId);
    if (!g) grupos.set(userId, (g = { aparelhos: new Map(), telas: new Set(), memoria: new Map() }));
    return g;
  }

  /** Sai do grupo agora; o aviso de fechamento e o corte vêm depois. Nada mais passa por esta conexão. */
  function encerrar(c: Conexao, fim: number, motivo: string, cortar = false): void {
    if (!c.viva) return;
    c.viva = false;
    todas.delete(c);
    const g = grupoDe(c.userId);
    if (c.lado === "tela") {
      g.telas.delete(c);
      // Saiu a última tela com pedido ainda sem resposta.
      if (!g.telas.size && !encerrando) for (const id of g.memoria.keys()) marcarAviso(c.userId, id);
    } else if (g.aparelhos.get(c.id) === c) {
      g.aparelhos.delete(c.id);
      const m = g.memoria.get(c.id);
      if (m) Object.assign(m, { pedido: null, desligadoEm: Date.now() });
      if (!encerrando) {
        banco.marcarDesligado([c.id]).catch((e) => registrar("banco-erro", { motivo: codigo(e) }));
        void mandarAparelhos(c.userId);
      }
    }
    limparGrupo(c.userId);
    registrar("fim", { lado: c.lado, aluno: c.userId, motivo });
    if (cortar) return c.ws.terminate();
    if (c.ws.readyState === WebSocket.OPEN) c.ws.close(fim);
    setTimeout(() => c.ws.terminate(), 2000).unref();
  }

  function limparGrupo(userId: string): void {
    const g = grupos.get(userId);
    if (!g) return;
    for (const [id, m] of g.memoria) if (m.desligadoEm && Date.now() - m.desligadoEm > L.situacaoDesligadoMs) g.memoria.delete(id);
    if (!g.aparelhos.size && !g.telas.size && !g.memoria.size) grupos.delete(userId);
  }

  // ---------- Aviso no celular ----------

  /** Só para o dono do computador, com nenhuma tela dele aberta. Quem manda o push é o portal. */
  function marcarAviso(userId: string, aparelho: string): void {
    const memoria = grupos.get(userId)?.memoria.get(aparelho);
    const pedido = memoria?.pedido?.pedido;
    if (!memoria || !pedido) return;
    clearTimeout(memoria.aviso);
    memoria.aviso = setTimeout(() => {
      const g = grupos.get(userId);
      // Nesse meio tempo: uma tela abriu, o computador saiu ou o pedido acabou.
      if (encerrando || !g || g.telas.size || !g.aparelhos.has(aparelho) || g.memoria.get(aparelho)?.pedido?.pedido !== pedido) return;
      banco
        .avisarPedido(userId, aparelho, pedido)
        .then((r) => registrar("aviso", { aluno: userId, resultado: r }))
        .catch((e) => registrar("banco-erro", { motivo: codigo(e) }));
    }, L.esperaAvisoMs).unref();
  }

  function enviar(c: Conexao, dados: object): void {
    if (!c.viva) return;
    const texto = JSON.stringify(dados);
    // Quem não lê não pode encher a memória dos outros.
    if (c.ws.bufferedAmount + texto.length > L.bytesFila) return encerrar(c, FIM.lenta, "lenta", true);
    c.ws.send(texto);
  }
  const paraTela = (c: Conexao, m: MensagemParaTela) => enviar(c, m);

  /** A lista de aparelhos do aluno, para uma tela ou para todas as dele. */
  async function mandarAparelhos(userId: string, so?: Conexao): Promise<void> {
    if (!so && !grupos.get(userId)?.telas.size) return;
    try {
      const linhas = await banco.aparelhosDe(userId);
      const g = grupos.get(userId);
      if (!g) return;
      limparGrupo(userId);
      // Ligado ou não é lido agora, depois da consulta: uma resposta atrasada não mostra um estado antigo.
      const aparelhos = linhas.map((l) => {
        const m = g.memoria.get(l.id);
        return { ...l, ligado: g.aparelhos.has(l.id), situacao: m?.situacao ?? null, pedido: m?.pedido ?? null };
      });
      for (const t of so ? [so] : g.telas) paraTela(t, { versao: VERSAO_PONTE, tipo: "aparelhos", aparelhos });
    } catch (e) {
      registrar("banco-erro", { motivo: codigo(e) });
    }
  }

  // ---------- Quem perdeu o direito ----------

  function aoAvisar(a: Aviso): void {
    if (a.tipo === "conta") {
      for (const c of [...todas]) if (c.userId === a.id) encerrar(c, FIM.suspensa, "conta-suspensa");
      return;
    }
    const lado = a.tipo === "aparelho" ? "codey" : "tela";
    for (const c of [...todas]) if (c.lado === lado && c.id === a.id) encerrar(c, FIM.semAcesso, a.tipo === "aparelho" ? "revogado" : "sessao-encerrada");
    if (a.tipo === "aparelho") {
      // Também some da memória e da lista, mesmo desligado.
      grupos.get(a.aluno)?.memoria.delete(a.id);
      void mandarAparelhos(a.aluno);
    }
  }

  /** Confere no banco quem ainda vale. É a rede para um aviso perdido, e a única que percebe sessão vencida. */
  async function conferir(so?: Conexao): Promise<void> {
    const alvo = so ? [so] : [...todas];
    const ids = (lado: Conexao["lado"]) => [...new Set(alvo.filter((c) => c.lado === lado).map((c) => c.id))];
    try {
      const [aparelhos, sessoes] = await Promise.all([banco.marcarContato(ids("codey")), banco.sessoesQueValem(ids("tela"))]);
      for (const c of alvo) if (!(c.lado === "codey" ? aparelhos : sessoes).has(c.id)) encerrar(c, FIM.semAcesso, "conferencia");
      if (!so) ultimaConferencia = Date.now();
    } catch (e) {
      registrar("banco-erro", { motivo: codigo(e) });
      // Sem banco não dá para saber quem foi revogado: na dúvida, ninguém comanda computador nenhum.
      if (so) encerrar(so, FIM.reinicio, "sem-conferir");
      else if (Date.now() - ultimaConferencia > L.semConferirMs) for (const c of alvo) encerrar(c, FIM.reinicio, "sem-conferir");
    }
  }

  // ---------- Mensagens ----------

  const texto = (d: RawData): Uint8Array => (Array.isArray(d) ? Buffer.concat(d) : d instanceof ArrayBuffer ? new Uint8Array(d) : d);

  function falta(c: Conexao, motivo: "mensagem-invalida" | "devagar", detalhe: string): void {
    c.faltas += 1;
    registrar("recusada", { lado: c.lado, aluno: c.userId, motivo: detalhe });
    if (c.faltas >= L.faltas) return encerrar(c, FIM.excesso, "faltas");
    if (c.lado === "tela") paraTela(c, { versao: VERSAO_PONTE, tipo: "recusado", envio: null, motivo });
  }

  function doCodey(c: Conexao, m: MensagemDoCodey): void {
    const g = grupoDe(c.userId);
    let memoria = g.memoria.get(c.id);
    if (!memoria) g.memoria.set(c.id, (memoria = { situacao: null, pedido: null, desligadoEm: null }));
    if (m.tipo === "situacao") {
      memoria.situacao = m;
      // Nada avisa que o pedido foi respondido no PC: ele acaba quando a IA sai da espera.
      if (m.ia !== "esperando-permissao") memoria.pedido = null;
    }
    if (m.tipo === "pedido") memoria.pedido = m;
    for (const t of g.telas) paraTela(t, { versao: VERSAO_PONTE, tipo: "do-aparelho", aparelho: c.id, mensagem: m });
    if (m.tipo === "pedido" && !g.telas.size) marcarAviso(c.userId, c.id);
  }

  async function tratar(c: Conexao, bruto: Uint8Array): Promise<void> {
    if (!c.viva) return;
    // Daqui em diante só existe a mensagem já validada: o texto que chegou não é repassado.
    if (c.lado === "codey") {
      const lida = lerDoCodey(bruto);
      if (!lida.ok) return falta(c, "mensagem-invalida", lida.motivo);
      if (lida.mensagem.tipo === "passo-feito") {
        const r = await banco.registrarPasso(c.userId, lida.mensagem);
        if (r !== "gravado" && r !== "repetido") return registrar("passo-recusado", { aluno: c.userId, motivo: r });
        if (!c.viva) return;
      }
      return doCodey(c, lida.mensagem);
    }
    const lida = lerDaTela(bruto);
    if (!lida.ok) return falta(c, "mensagem-invalida", lida.motivo);
    const { envio, aparelho, mensagem } = lida.mensagem;
    const recusar = (motivo: "aparelho-desligado" | "tente-de-novo") => paraTela(c, { versao: VERSAO_PONTE, tipo: "recusado", envio, motivo });
    // O id só escolhe dentro do grupo do aluno desta conexão. De outro aluno é igual a um que não existe.
    if (!grupos.get(c.userId)?.aparelhos.has(aparelho)) return recusar("aparelho-desligado");
    try {
      // Primeiro o registro: comando sem auditoria não sai.
      await banco.registrar(c.userId, aparelho, "comando", mensagem.tipo);
    } catch (e) {
      registrar("banco-erro", { motivo: codigo(e) });
      return recusar("tente-de-novo");
    }
    // A tela ou o aparelho podem ter perdido o direito enquanto o registro era gravado.
    if (!c.viva) return;
    const destino = grupos.get(c.userId)?.aparelhos.get(aparelho);
    if (!destino) return recusar("aparelho-desligado");
    enviar(destino, mensagem);
    paraTela(c, { versao: VERSAO_PONTE, tipo: "enviado", envio });
  }

  function entrar(ws: WebSocket, dados: Pick<Conexao, "lado" | "userId" | "id" | "ip">): Conexao {
    const c: Conexao = { ...dados, ws, viva: true, respondeu: true, faltas: 0, pendentes: 0, ultimaMensagem: Date.now(), vez: Promise.resolve(), balde: balde(L[dados.lado]) };
    const g = grupoDe(c.userId);
    if (c.lado === "tela") g.telas.add(c);
    else {
      const antiga = g.aparelhos.get(c.id);
      g.aparelhos.set(c.id, c);
      if (antiga) encerrar(antiga, FIM.substituida, "substituida");
      const m = g.memoria.get(c.id);
      if (m) m.desligadoEm = null;
    }
    todas.add(c);
    ws.on("error", () => {}); // quadro grande demais ou malformado: o "close" vem em seguida
    ws.on("close", (cod) => encerrar(c, cod, cod === 1009 ? "grande-demais" : "fechou"));
    ws.on("message", (d) => {
      if (!c.viva) return;
      c.ultimaMensagem = Date.now();
      if (!c.balde.tirar() || c.pendentes >= L.pendentes) return falta(c, "devagar", "excesso");
      c.pendentes += 1;
      // Uma de cada vez, na ordem em que chegaram.
      c.vez = c.vez
        .then(() => tratar(c, texto(d)))
        .catch((e) => registrar("banco-erro", { motivo: codigo(e) }))
        .finally(() => void (c.pendentes -= 1));
    });
    // Quadro de controle também gasta a cota, menos a resposta esperada do nosso ping.
    const controle = () => void (c.balde.tirar() || falta(c, "devagar", "excesso"));
    ws.on("pong", () => (c.respondeu ? controle() : (c.respondeu = true)));
    ws.on("ping", controle);
    registrar("entrou", { lado: c.lado, aluno: c.userId });
    return c;
  }

  // ---------- Porta de entrada ----------

  const http = createServer({ requestTimeout: 10_000, headersTimeout: 10_000, maxHeaderSize: 8 * 1024 }, async (req, res) => {
    const responder = (status: number, corpo: object) => res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(corpo));
    if (req.method !== "GET") return responder(405, { ok: false });
    if (req.url !== "/saude") return responder(req.url === "/codey" || req.url === "/tela" ? 426 : 404, { ok: false });
    const ok = !encerrando && (await banco.saudavel());
    responder(ok ? 200 : 503, { ok });
  });
  http.maxConnections = L.conexoes + 100;
  const wss = new WebSocketServer({ noServer: true, clientTracking: false, perMessageDeflate: false, maxPayload: L.bytesMensagem, handleProtocols: () => PROTOCOLO_TELA });

  /** O nginx sobrescreve este cabeçalho, e a porta só escuta na própria máquina. */
  const enderecoDe = (req: IncomingMessage): string => String(req.headers["x-real-ip"] ?? req.socket.remoteAddress ?? "?");

  function tentar(quem: string, medida: { rajada: number; porSegundo: number }): boolean {
    let t = tentativas.get(quem);
    if (!t) tentativas.set(quem, (t = balde(medida)));
    return t.tirar();
  }

  /** Diz quem é, ou o código HTTP da recusa. */
  async function identificar(req: IncomingMessage): Promise<{ lado: "codey" | "tela"; userId: string; id: string } | number> {
    // Endereço exato: nem parâmetro passa, para ninguém pôr chave na URL.
    if (req.url === "/codey") {
      // O Codey não é navegador. Página nenhuma pode tentar por ele.
      if (req.headers.origin !== undefined) return 403;
      const chave = /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1];
      if (!chaveAparelho.safeParse(chave).success) return 401;
      const d = await banco.aparelhoDaChave(chave!);
      if (!d) return 401;
      return d.suspenso ? 403 : { lado: "codey", userId: d.userId, id: d.id };
    }
    if (req.url === "/tela") {
      if (req.headers.origin !== o.portal) return 403;
      const [protocolo, bilhete, ...resto] = (req.headers["sec-websocket-protocol"] ?? "").split(",").map((p) => p.trim());
      const token = /^bilhete\.([A-Za-z0-9_-]{43})$/.exec(bilhete ?? "")?.[1];
      if (protocolo !== PROTOCOLO_TELA || !token || resto.length) return 401;
      const s = await banco.usarBilhete(token);
      if (!s) return 401;
      return { lado: "tela", userId: s.userId, id: s.sessaoId };
    }
    return 404;
  }

  http.on("upgrade", async (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    socket.on("error", () => socket.destroy());
    const recusar = (status: number, motivo: string) => {
      registrar("nao-entrou", { status, motivo });
      socket.end(`HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
      setTimeout(() => socket.destroy(), 2000).unref();
    };
    const ip = enderecoDe(req);
    if (!tentar(`ip:${ip}`, L.tentativasPorEndereco)) return recusar(429, "tentativas");
    const cheia = () => {
      if (encerrando) return "reiniciando";
      if (todas.size >= L.conexoes) return "lotada";
      let doEndereco = 0;
      for (const c of todas) if (c.ip === ip) doEndereco += 1;
      return doEndereco >= L.conexoesPorEndereco ? "endereco" : null;
    };
    try {
      if (cheia()) return recusar(503, cheia()!);
      const quem = await identificar(req);
      if (typeof quem === "number") return recusar(quem, "credencial");
      if (socket.destroyed) return;
      if (cheia()) return recusar(503, cheia()!);
      if (quem.lado === "tela" && (grupos.get(quem.userId)?.telas.size ?? 0) >= L.telasPorAluno) return recusar(429, "telas");
      if (quem.lado === "codey" && !tentar(`aparelho:${quem.id}`, L.entradasPorAparelho)) return recusar(429, "vai-e-volta");
      wss.handleUpgrade(req, socket, head, (ws) => {
        const c = entrar(ws, { ...quem, ip });
        void apresentar(c);
      });
    } catch (e) {
      registrar("banco-erro", { motivo: codigo(e) });
      if (!socket.destroyed) recusar(503, "banco");
    }
  });

  async function apresentar(c: Conexao): Promise<void> {
    // De novo, agora já dentro do grupo: uma revogação entre a primeira consulta e a entrada não escapa.
    await conferir(c);
    if (!c.viva) return;
    if (c.lado === "tela") return mandarAparelhos(c.userId, c);
    banco.registrar(c.userId, c.id, "conectar").catch((e) => registrar("banco-erro", { motivo: codigo(e) }));
    await mandarAparelhos(c.userId);
  }

  // ---------- Relógios ----------

  const relogios = [
    setInterval(() => {
      const agora = Date.now();
      for (const c of [...todas]) {
        if (!c.respondeu) encerrar(c, FIM.ociosa, "sem-resposta", true);
        else if (c.lado === "tela" && agora - c.ultimaMensagem > L.telaOciosaMs) encerrar(c, FIM.ociosa, "ociosa");
        else {
          c.respondeu = false;
          c.ws.ping();
        }
      }
      for (const userId of [...grupos.keys()]) limparGrupo(userId);
      for (const [quem, t] of tentativas) if (t.cheio()) tentativas.delete(quem);
    }, L.pingMs),
    setInterval(() => void Promise.all([banco.sondarEscuta(), conferir()]), L.conferirMs),
  ];

  await new Promise<void>((ok, erro) => {
    http.once("error", erro);
    http.listen(o.porta, o.host ?? "127.0.0.1", () => ok());
  });
  const porta = (http.address() as AddressInfo).port;
  registrar("no-ar", { porta });

  return {
    porta,
    conexoes: () => todas.size,
    /** Avisa todo mundo, grava quem ficou desligado e sai. Quem estava conectado volta sozinho. */
    async parar(): Promise<void> {
      if (encerrando) return;
      encerrando = true;
      for (const r of relogios) clearInterval(r);
      for (const g of grupos.values()) for (const m of g.memoria.values()) clearTimeout(m.aviso);
      const fechado = new Promise<void>((ok) => http.close(() => ok()));
      const ids = [...todas].filter((c) => c.lado === "codey").map((c) => c.id);
      const saindo = [...todas].map((c) => new Promise<void>((ok) => (c.ws.once("close", () => ok()), encerrar(c, FIM.reinicio, "reinicio"))));
      await Promise.allSettled([banco.marcarDesligado(ids), ...saindo]);
      http.closeAllConnections();
      await Promise.all([fechado, banco.fechar()]);
      registrar("parou");
    },
  };
}
