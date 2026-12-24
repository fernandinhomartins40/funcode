// A prévia: serve os arquivos de um projeto para o iframe da Oficina. O código do projeto é NÃO CONFIÁVEL, então:
//  - servidor à parte, em porta própria e só em 127.0.0.1: origem diferente da do Codey;
//  - cada projeto atrás de um endereço com um segredo sorteado a cada abertura do app;
//  - a página roda em sandbox sem a própria origem (não lê cookie, armazenamento nem a janela de fora), e a política de
//    conteúdo dela não deixa pedir nada a http:, o que inclui o servidor do Codey;
//  - só o painel do Codey pode colocá-la num iframe; arquivo oculto, segredo e atalho para fora não são servidos.
import { randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { homedir } from "node:os";
import { extname, isAbsolute, parse, relative, resolve } from "node:path";
import { arquivoReal, decodificar } from "./arquivos.js";

export const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".mp3": "audio/mpeg",
  ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".webm": "video/webm", ".woff": "font/woff",
  ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8", ".xml": "text/xml; charset=utf-8", ".pdf": "application/pdf", ".wasm": "application/wasm",
};
const MAXIMO_HTML = 2 * 1024 * 1024;

/**
 * Vai antes de qualquer script do projeto. Conta os erros para a tela do Codey (que só os mostra como texto), troca o
 * armazenamento do navegador (que o sandbox recusa) por um em memória e transforma alert() em aviso da prévia.
 */
const PONTE = `(()=>{
const mandar=(d)=>{try{parent.postMessage(Object.assign({codey:"previa"},d),"*")}catch(e){}};
const limpo=(u)=>String(u||"").replace(/^https?:\\/\\/127\\.0\\.0\\.1:\\d+\\/[0-9a-f]+\\//,"").slice(0,200);
let quantos=0;
const erro=(mensagem,arquivo,linha,tipo)=>{if(quantos++<20)mandar({tipo:tipo||"erro",mensagem:limpo(mensagem).slice(0,300),arquivo:limpo(arquivo),linha:linha||0})};
addEventListener("error",(e)=>{const t=e.target;if(t&&t!==window&&t.tagName){const u=t.getAttribute("src")||t.getAttribute("href");if(u)erro("",t.src||t.href,0,"faltou")}else erro(e.message,e.filename,e.lineno)},true);
addEventListener("unhandledrejection",(e)=>erro((e.reason&&e.reason.message)||e.reason,"",0));
addEventListener("securitypolicyviolation",(e)=>erro("",e.blockedURI,0,"bloqueado"));
const anterior=console.error;console.error=function(){erro([].map.call(arguments,(x)=>(x&&x.message)||x).join(" "),"",0);return anterior.apply(console,arguments)};
for(const nome of ["localStorage","sessionStorage"]){try{window[nome].length}catch(e){const m=new Map();Object.defineProperty(window,nome,{configurable:true,value:{getItem:(k)=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>{m.set(String(k),String(v))},removeItem:(k)=>{m.delete(String(k))},clear:()=>m.clear(),key:(i)=>[...m.keys()][i]??null,get length(){return m.size}}})}}
window.alert=(m)=>mandar({tipo:"aviso",mensagem:String(m).slice(0,300)});
})();`;

/** A política da página do projeto. `base` é o endereço dele, com o segredo: nem os outros projetos entram. */
function politica(base: string, painel: string[]): string {
  return [
    `default-src ${base} https: data: blob:`,
    `script-src ${base} https: blob: 'unsafe-inline' 'unsafe-eval'`,
    `style-src ${base} https: 'unsafe-inline'`,
    `connect-src ${base} https: wss: data: blob:`,
    `form-action ${base}`,
    `base-uri ${base}`,
    "object-src 'none'",
    `frame-ancestors ${painel.join(" ")}`,
    "sandbox allow-scripts allow-forms",
  ].join("; ");
}

/** Raiz de disco, a pasta do usuário ou uma que contenha os dados do Codey não viram site. */
export function pastaGrandeDemais(pasta: string, proibidas: string[] = []): boolean {
  const p = resolve(pasta).toLowerCase();
  if (p === parse(p).root) return true;
  return [homedir(), ...proibidas].some((x) => {
    const r = relative(p, resolve(x).toLowerCase());
    return !r.startsWith("..") && !isAbsolute(r);
  });
}

export interface DepsPrevia {
  pasta(projetoId: string): string | undefined;
  /** Origens do painel do Codey, as únicas que podem mostrar a prévia. */
  painel: string[];
  proibidas?: string[];
}

export async function abrirPrevia(d: DepsPrevia): Promise<{ origem: string; endereco(projetoId: string): string; fechar(): Promise<void>; servidor: Server }> {
  const porId = new Map<string, string>();
  const porSegredo = new Map<string, string>();
  let porta = 0;

  async function atender(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const negar = (status: number, texto = "Não encontrado.") =>
      void res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }).end(texto);
    // Host exato: um domínio que aponte para 127.0.0.1 (DNS rebinding) não passa.
    if (req.headers.host !== `127.0.0.1:${porta}`) return negar(403, "Endereço recusado.");
    if (req.method !== "GET" && req.method !== "HEAD") return negar(405, "Só leitura.");
    const [caminho, busca] = (req.url ?? "/").split("?", 2) as [string, string?];
    const [, segredo = "", ...resto] = caminho.split("/");
    const id = porSegredo.get(segredo);
    const pasta = id === undefined ? undefined : d.pasta(id);
    if (!pasta || pastaGrandeDemais(pasta, d.proibidas)) return negar(404);
    let partes: string[];
    try {
      partes = resto.map(decodeURIComponent);
    } catch {
      return negar(404);
    }
    if (partes.some((x) => x.includes("/"))) return negar(404);
    if (!partes.length) return void res.writeHead(302, { Location: `/${segredo}/${busca ? `?${busca}` : ""}` }).end();
    if (partes.at(-1) === "") partes[partes.length - 1] = "index.html";
    const relativo = partes.join("/");

    const base = `http://127.0.0.1:${porta}/${segredo}/`;
    const cabecalhos: Record<string, string> = {
      "Content-Security-Policy": politica(base, d.painel),
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
      // A página em sandbox pede os próprios arquivos com Origin "null". Quem protege é o segredo no endereço.
      "Access-Control-Allow-Origin": "null",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), clipboard-read=()",
    };
    const responder = (tipo: string, corpo: string | Buffer) => {
      res.writeHead(200, { ...cabecalhos, "Content-Type": tipo, "Content-Length": Buffer.byteLength(corpo) });
      res.end(req.method === "HEAD" ? undefined : corpo);
    };
    if (relativo === "__codey.js") return responder(TIPOS[".js"], PONTE);

    const arquivo = await arquivoReal(pasta, relativo);
    if (!arquivo) return negar(404);
    const extensao = extname(relativo).toLowerCase();
    const tipo = TIPOS[extensao] ?? "application/octet-stream";
    if ((extensao === ".html" || extensao === ".htm") && arquivo.tamanho <= MAXIMO_HTML) {
      const bytes = await readFile(arquivo.caminho);
      return responder(tipo, prepararHtml(decodificar(bytes)?.texto ?? bytes.toString("latin1"), segredo));
    }
    res.writeHead(200, { ...cabecalhos, "Content-Type": tipo, "Content-Length": arquivo.tamanho });
    if (req.method === "HEAD") return void res.end();
    createReadStream(arquivo.caminho).on("error", () => res.destroy()).pipe(res);
  }

  const servidor = createServer((req, res) => {
    atender(req, res).catch((e: Error) => {
      console.error(`[prévia] ${e.message}`);
      if (!res.headersSent) res.writeHead(500).end();
      else res.destroy();
    });
  });
  await new Promise<void>((ok, falhou) => {
    servidor.once("error", falhou);
    servidor.listen(0, "127.0.0.1", ok);
  });
  porta = (servidor.address() as { port: number }).port;
  const origem = `http://127.0.0.1:${porta}`;

  return {
    origem,
    servidor,
    endereco(projetoId) {
      let segredo = porId.get(projetoId);
      if (!segredo) {
        segredo = randomBytes(24).toString("hex");
        porId.set(projetoId, segredo);
        porSegredo.set(segredo, projetoId);
      }
      return `${origem}/${segredo}/`;
    },
    fechar: () =>
      new Promise((ok) => {
        servidor.close(() => ok());
        servidor.closeAllConnections();
      }),
  };
}

/**
 * Coloca a ponte antes dos scripts, sem quebra de linha (o número das linhas dos erros continua o do arquivo), e pede os
 * scripts com CORS: sem isso o navegador esconde a mensagem de erro de uma página em sandbox.
 */
export function prepararHtml(html: string, segredo: string): string {
  const texto = html.replace(/^\ufeff/, "").replace(/<script\b(?![^>]*\bcrossorigin\b)(?=[^>]*\ssrc\s*=)/gi, '<script crossorigin="anonymous"');
  const ponte = `<script src="/${segredo}/__codey.js" crossorigin="anonymous"></script>`;
  const alvo = /<head\b[^>]*>/i.exec(texto) ?? /<!doctype[^>]*>/i.exec(texto);
  const onde = alvo ? alvo.index + alvo[0].length : 0;
  return texto.slice(0, onde) + ponte + texto.slice(onde);
}
