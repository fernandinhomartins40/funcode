// L3, de ponta a ponta: a lógica da tela do celular falando com portal, ponte e Codey de verdade, neste computador.
// IA de mentira e serviço de avisos de mentira: nada sai para a internet.
import { createDecipheriv, createECDH, hkdfSync, randomBytes, type ECDH } from "node:crypto";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import { setTimeout as esperar } from "node:timers/promises";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { criarConexaoDaTela, type Elo, type Socket } from "../src/components/acompanhar/conexao";
import { INICIAL, reduzir, type Acao, type Estado } from "../src/components/acompanhar/estado";
import { navegadorDe, portaLivre } from "./ambiente";
import { poll, prepararCodey, temCodey, WebSocket } from "./codey-de-teste";

const webpush = createRequire(import.meta.url)("web-push");

/** Abre o que o navegador abriria (RFC 8291), para conferir o que o aviso leva. */
function abrirAviso(corpo: Buffer, chaves: ECDH, segredo: Buffer): unknown {
  const sal = corpo.subarray(0, 16);
  const deles = corpo.subarray(21, 21 + corpo[20]!);
  const hkdf = (ikm: Buffer, s: Buffer, info: Buffer, n: number) => Buffer.from(hkdfSync("sha256", ikm, s, info, n));
  const ikm = hkdf(chaves.computeSecret(deles), segredo, Buffer.concat([Buffer.from("WebPush: info\0"), chaves.getPublicKey(), deles]), 32);
  const cifra = createDecipheriv("aes-128-gcm", hkdf(ikm, sal, Buffer.from("Content-Encoding: aes128gcm\0"), 16), hkdf(ikm, sal, Buffer.from("Content-Encoding: nonce\0"), 12));
  const dados = corpo.subarray(21 + corpo[20]!);
  cifra.setAuthTag(dados.subarray(-16));
  const claro = Buffer.concat([cifra.update(dados.subarray(0, -16)), cifra.final()]);
  return JSON.parse(claro.subarray(0, claro.lastIndexOf(2)).toString("utf8"));
}

describe.skipIf(!temCodey)("acompanhar pelo celular", () => {
  let p: Awaited<ReturnType<typeof prepararCodey>>;
  let servico: Server;
  const chegaram: { para: string; corpo: Buffer }[] = [];
  const inscritos = new Map<string, { chaves: ECDH; segredo: Buffer }>();
  let ana: ReturnType<typeof navegadorDe>;
  let beto: ReturnType<typeof navegadorDe>;
  let anaId = "";

  async function inscrever(n: ReturnType<typeof navegadorDe>, nome: string) {
    const chaves = createECDH("prime256v1");
    chaves.generateKeys();
    const segredo = randomBytes(16);
    inscritos.set(nome, { chaves, segredo });
    const r = await n.json("/api/push/inscrever", { endpoint: `https://fcm.googleapis.com/teste/${nome}`, keys: { p256dh: chaves.getPublicKey("base64url"), auth: segredo.toString("base64url") } });
    expect(r.status).toBe(200);
  }

  beforeAll(async () => {
    const porta = await portaLivre();
    servico = createServer((req, res) => {
      const partes: Buffer[] = [];
      req.on("data", (d) => partes.push(d));
      req.on("end", () => {
        chegaram.push({ para: req.url!.split("/").at(-1)!, corpo: Buffer.concat(partes) });
        res.writeHead(201).end();
      });
    });
    await new Promise<void>((ok) => servico.listen(porta, "127.0.0.1", ok));
    const vapid = webpush.generateVAPIDKeys();
    p = await prepararCodey(({ nodeOptions }) => ({
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      VAPID_SUBJECT: "mailto:teste@exemplo.test",
      PUSH_FALSO: String(porta),
      NODE_OPTIONS: `${nodeOptions} --import=${new URL("push-falso.mjs", import.meta.url).href}`,
    }));
    ({ n: ana, id: anaId } = await p.aluno("Ana Teste", "ana@exemplo.test"));
    ({ n: beto } = await p.aluno("Beto Teste", "beto@exemplo.test"));
    await inscrever(ana, "ana");
    await inscrever(beto, "beto");
  });
  afterAll(async () => {
    await p?.limpar();
    servico?.close();
  });

  /** O celular: a mesma ligação e o mesmo estado que a página usa. */
  function celular(n: ReturnType<typeof navegadorDe>) {
    let estado: Estado = INICIAL;
    let elo: Elo = "conectando";
    const cru: string[] = [];
    let envio = 0;
    const agir = (a: Acao) => void (estado = reduzir(estado, a));
    const conexao = criarConexaoDaTela({
      pedirBilhete: async () => {
        const r = await n.json("/api/ponte/bilhete", {});
        return { status: r.status, corpo: await r.json().catch(() => undefined) };
      },
      abrir: (url, protocolos) => {
        const ws = new WebSocket(url, protocolos, { origin: p.amb.url });
        ws.on("message", (d: Buffer) => cru.push(String(d)));
        return ws as unknown as Socket;
      },
      online: () => true,
      aoMudar: (e) => void (elo = e),
      aoReceber: (mensagem) => agir({ tipo: "chegou", mensagem }),
    });
    return {
      conexao,
      cru,
      elo: () => elo,
      estado: () => estado,
      pc: () => estado.computadores?.[0],
      agir,
      mandar(acao: (envio: number) => Acao, aparelho: string, mensagem: object) {
        const e = ++envio;
        expect(conexao.enviar({ versao: 1, tipo: "comando", envio: e, aparelho, mensagem: { versao: 1, ...mensagem } as never })).toBe(true);
        agir(acao(e));
      },
    };
  }
  const responder = (c: ReturnType<typeof celular>, resposta: "permitir" | "negar", pedido = c.pc()!.pedido!.pedido) =>
    c.mandar((envio) => ({ tipo: "responder", envio, aparelho: c.pc()!.id, pedido, resposta }), c.pc()!.id, { tipo: "responder-pedido", pedido, resposta });
  const pedirNoPc = (comando: string) => p.local("/projetos/nave/agentes/claude/mensagem", { texto: `pedir: ${comando}` });
  const livre = () => poll(async () => (await p.local("/estado")).projetos[0].status).toBe("pronto");

  test("pedido respondido pelo celular anda no PC; aviso só sem tela, uma vez e sem conteúdo; PC desligado aparece; sessão encerrada", async () => {
    await p.abrirCodey();
    await p.parear(ana);
    const cel = celular(ana);
    cel.conexao.ligar();
    await poll(() => cel.pc()?.situacao?.projeto).toBe("Nave");
    expect(cel.pc()).toMatchObject({ nome: "PC da Ana", ligado: true });

    // Mensagem e pedido pelo celular: a IA do PC anda.
    cel.mandar((envio) => ({ tipo: "mandar", envio, aparelho: cel.pc()!.id, texto: "pedir: ls" }), cel.pc()!.id, { tipo: "mandar-mensagem", projeto: "Nave", texto: "pedir: ls" });
    await poll(() => cel.pc()!.pedido?.resumo).toBe("Rodar: ls");
    await poll(() => cel.estado().ops.mensagem).toBeUndefined();
    responder(cel, "permitir");
    expect(cel.estado().ops.resposta).toBeDefined();
    await poll(() => p.vistos().at(-1).permissao).toBe("allow");
    await poll(() => cel.estado().ops.resposta).toBeUndefined();
    expect(cel.estado().nota?.tom).toBe("ok");
    await poll(() => cel.pc()!.falas.at(-1)).toMatchObject({ autor: "ia", texto: "Rodei o comando." });
    await livre();
    expect(chegaram).toHaveLength(0);

    // Celular fechado: o pedido feito no PC vira aviso, só para a Ana e sem nada dele.
    cel.conexao.pausar();
    await pedirNoPc("npm run build");
    await poll(() => chegaram.length, 30_000).toBe(1);
    const aparelho = (await p.banco.dispositivo.findFirstOrThrow({ where: { userId: anaId } })).id;
    expect(chegaram[0]!.para).toBe("ana");
    const { chaves, segredo } = inscritos.get("ana")!;
    expect(abrirAviso(chegaram[0]!.corpo, chaves, segredo)).toEqual({
      titulo: "Fun Code",
      corpo: "Seu computador está esperando uma resposta sua.",
      link: `/app/acompanhar?computador=${aparelho}`,
      assunto: "pedido",
    });

    // Abrir e fechar de novo com o mesmo pedido: não avisa outra vez.
    cel.conexao.retomar();
    await poll(() => cel.pc()?.pedido?.resumo).toBe("Rodar: npm run build (vite build). Isso roda o código do projeto.");
    cel.conexao.pausar();
    await esperar(15_000);
    expect(chegaram).toHaveLength(1);

    // Outro aluno: não vê o computador, não comanda e não recebe nada.
    const outro = celular(beto);
    outro.conexao.ligar();
    await poll(() => outro.estado().computadores).toEqual([]);
    cel.conexao.retomar();
    await poll(() => cel.pc()?.pedido?.resumo).toBe("Rodar: npm run build (vite build). Isso roda o código do projeto.");
    const antes = p.vistos().length;
    outro.mandar((envio) => ({ tipo: "responder", envio, aparelho, pedido: cel.pc()!.pedido!.pedido, resposta: "permitir" }), aparelho, { tipo: "responder-pedido", pedido: cel.pc()!.pedido!.pedido, resposta: "permitir" });
    await poll(() => outro.estado().nota?.texto).toContain("desligado");
    expect(p.vistos()).toHaveLength(antes);
    expect(outro.cru.join()).not.toMatch(/PC da Ana|Nave|npm|Rodar/);
    expect(await (await beto.pedir("/app/acompanhar")).text()).toContain("Nenhum computador conectado");
    outro.conexao.encerrar();

    // Pedido trocado: a resposta para o antigo não vale para o novo.
    const velho = cel.pc()!.pedido!.pedido;
    responder(cel, "negar");
    await poll(() => p.vistos().at(-1).permissao).toBe("deny");
    await livre();
    await pedirNoPc("npm run dev");
    await poll(() => cel.pc()?.pedido?.resumo).toBe("Rodar: npm run dev (vite). Isso roda o código do projeto.");
    responder(cel, "permitir", velho);
    await poll(() => p.saida()).toContain("responder-pedido recusado: pedido-errado");
    expect(p.vistos().at(-1).permissao).toBeUndefined();
    expect(cel.pc()!.pedido?.resumo).toBe("Rodar: npm run dev (vite). Isso roda o código do projeto.");
    responder(cel, "negar");
    await poll(() => p.vistos().at(-1).permissao).toBe("deny");
    await livre();

    // Parar pelo celular.
    await pedirNoPc("npm run lint");
    await poll(() => cel.pc()?.pedido?.resumo).toBe("Rodar: npm run lint (eslint .). Isso roda o código do projeto.");
    cel.mandar((envio) => ({ tipo: "parar", envio, aparelho }), aparelho, { tipo: "parar", projeto: "Nave" });
    await poll(() => cel.estado().ops.parada).toBeUndefined();
    await poll(() => cel.pc()!.pedido).toBeNull();

    // PC desligado aparece como desligado, com o último contato; comando não sai.
    await p.fecharCodey();
    await poll(() => cel.pc()!.ligado).toBe(false);
    expect(cel.pc()!.ultimoContato).toMatch(/^\d{4}-/);
    expect(cel.pc()!.pedido).toBeNull();
    cel.mandar((envio) => ({ tipo: "parar", envio, aparelho }), aparelho, { tipo: "parar", projeto: "Nave" });
    await poll(() => cel.estado().nota?.texto).toContain("desligado");
    expect(await (await ana.pedir("/app/acompanhar")).text()).toContain("O Codey do seu computador");

    // Sessão encerrada: a ponte derruba a tela e o bilhete novo confirma.
    await ana.sair();
    await poll(cel.elo).toBe("sessao");
    expect((await ana.pedir("/app/acompanhar")).headers.get("location")).toContain("/entrar");
    cel.conexao.encerrar();
  }, 240_000);
});
