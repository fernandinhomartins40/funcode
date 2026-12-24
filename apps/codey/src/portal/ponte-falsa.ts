// Só para testes: uma ponte de mentira que obedece ao teste, inclusive para atacar o Codey.
import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import type { Cofre, NoCofre } from "./cofre.js";

export const esperar = async (oQue: string, cond: () => unknown, ms = 5000) => {
  for (const fim = Date.now() + ms; Date.now() < fim; ) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`não chegou: ${oQue}`);
};
export const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function ponteFalsa() {
  const http = createServer((_q, r) => r.writeHead(426).end());
  const wss = new WebSocketServer({ noServer: true });
  const p = {
    entradas: [] as { quando: number; chave?: string; origem?: string; caminho?: string }[],
    chegou: [] as any[],
    ws: undefined as WebSocket | undefined,
    /** Responde o HTTP com este status em vez de abrir o socket. */
    recusar: 0,
    aoAbrir: undefined as ((ws: WebSocket) => void) | undefined,
    url: "",
    mandar: (m: unknown) => p.ws!.send(typeof m === "string" || Buffer.isBuffer(m) ? m : JSON.stringify(m)),
    de: (tipo: string) => p.chegou.filter((m) => m.tipo === tipo),
    fechar: async () => {
      for (const c of wss.clients) c.terminate();
      http.closeAllConnections();
      await new Promise((r) => http.close(r));
    },
  };
  http.on("upgrade", (req: IncomingMessage, socket, cabeca) => {
    socket.on("error", () => {}); // o Codey derruba o socket recusado, e no Windows isso às vezes chega aqui como ECONNRESET
    p.entradas.push({ quando: Date.now(), chave: req.headers.authorization, origem: req.headers.origin, caminho: req.url });
    if (p.recusar) return void socket.end(`HTTP/1.1 ${p.recusar} Nao\r\nLocation: ws://127.0.0.1:1/roubo\r\nConnection: close\r\n\r\n`);
    wss.handleUpgrade(req, socket, cabeca, (ws) => {
      p.ws = ws;
      ws.on("message", (d) => p.chegou.push(JSON.parse(String(d))));
      ws.on("error", () => {});
      p.aoAbrir?.(ws);
    });
  });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  p.url = `ws://127.0.0.1:${(http.address() as AddressInfo).port}`;
  return p;
}

/** Um cofre de memória: os testes não tocam no do Windows. */
export const cofreFalso = (): Cofre & { dados: Map<NoCofre, string> } => {
  const dados = new Map<NoCofre, string>();
  return { dados, ler: (n) => dados.get(n), gravar: (n, v) => void dados.set(n, v), apagar: (n) => void dados.delete(n) };
};
