// Liga o assistente de voz ao servidor: Fala, Vad e Cérebro, rotas /api/jarvis e o WebSocket /ws-voz.
import express from "express";
import type { WebSocket } from "ws";
import { type ConfigVoz, lerConfigVoz, lerHistoricoJarvis, migrarVoz, salvarConfigVoz, salvarHistoricoJarvis } from "../config.js";
import type { Transcritor } from "../voz/transcricao.js";
import type { EstadoAssistente, EventoWs, PerfilResumo, PreferenciasAssistente, Provedor, Tarefa } from "../tipos.js";
import { VOZ_PADRAO, VOZES, type MensagemSalva, type Voz } from "./contratos.js";
import { criarFala } from "../voz/fala.js";
import { criarVad } from "../voz/vad.js";
import { criarLocutor, rotasDoLocutor } from "../voz/locutor.js";
import type { Coordenador } from "../coordenador.js";
import { criarCerebro, retrato } from "./cerebro.js";
import { quemConversa } from "./ia-da-esfera.js";
import type { InfoLimite, Motor } from "../motores/contrato.js";
import { perguntar } from "../pergunta.js";
import { criarComandos, criarCodey, type DepsComandos } from "./comandos.js";
import { relatorio } from "./relatorio.js";
import { criarFerramentas, type SessaoFerramentas } from "./ferramentas.js";
import { criarFluxos } from "./fluxos.js";
import type { Memoria } from "../memoria.js";
import { gestaoDoServidor } from "../gestao.js";
import { criarCorretor } from "../voz/corrigir.js";
import { atenderVoz, quadroDeAudio } from "./conversa.js";

const MAX_FALAR = 1000;
const PRAZO_CONVERSA_MS = 120_000; // a primeira abertura do programa da IA, a frio, já passou de 50 s
export const MAX_CONEXOES_VOZ = 4;

export interface DepsJarvis {
  sessoes: Map<string, SessaoFerramentas>;
  resumoPerfis: () => PerfilResumo[];
  liberar: (projetoId: string) => void;
  transmitir: (e: EventoWs) => void;
  transcritor: Transcritor;
  coordenador: Coordenador;
  memoria: Memoria;
  missao?: DepsComandos["missao"];
  motor: (p: Provedor) => Motor | undefined;
  /** Modelo que o aluno escolheu para a IA, em Ajustes. */
  modelo: (p: Provedor) => string | undefined;
  /** Uso da conta visto numa conversa, como o que os projetos informam. */
  aoLimite: (conta: string, info: InfoLimite) => void;
  /** O projeto que a janela abriu; undefined quando ela foi para outra aba. */
  aoAbrirProjeto?: (id: string | undefined) => void;
}

/** Preferências válidas do voz.json; valores estranhos voltam ao padrão. */
function preferencias(): PreferenciasAssistente {
  const c = lerConfigVoz() as ConfigVoz & { sempreOuvindo?: unknown; palavraAtivacao?: unknown; janelaConversaS?: unknown; iaConversa?: unknown };
  const voz = VOZES.includes(c.voz as Voz) ? (c.voz as Voz) : VOZ_PADRAO;
  const velocidade = typeof c.velocidade === "number" && c.velocidade >= 0.5 && c.velocidade <= 2 ? c.velocidade : 1;
  const sempreOuvindo = c.sempreOuvindo !== false;
  const palavraAtivacao = palavraValida(c.palavraAtivacao) ? c.palavraAtivacao.trim() : "Codey";
  const janelaConversaS = janelaValida(c.janelaConversaS) ? c.janelaConversaS : 10;
  return { voz, velocidade, sempreOuvindo, palavraAtivacao, janelaConversaS, ...(typeof c.iaConversa === "string" && c.iaConversa && { iaConversa: c.iaConversa }) };
}

const palavraValida = (p: unknown): p is string => typeof p === "string" && /^[\p{L}' -]{2,30}$/u.test(p.trim());
const janelaValida = (s: unknown): s is number => typeof s === "number" && s >= 5 && s <= 120;

export function montarJarvis(app: express.Express, d: DepsJarvis) {
  const atualizou = migrarVoz();
  const fala = criarFala({ voz: preferencias().voz });
  const locutor = criarLocutor();
  // Trechos de outra voz (TV, gente ao redor) param na espera da palavra, antes da transcrição (conversa.ts, ehDoDono).
  const vad = criarVad();

  const ferramentas = criarFerramentas({ sessoes: d.sessoes, perfis: d.resumoPerfis, liberar: d.liberar, coordenador: d.coordenador });
  // Pedido feito pelo Codey: quando o plano ficar pronto, ele avisa com um cartão (o da tela do projeto já tem os botões dela).
  const esperandoPlano = new Set<string>();
  const pedirAoCoordenador = ferramentas.pedirAoCoordenador!;
  ferramentas.pedirAoCoordenador = (id, texto) => {
    if (!/^ok$/i.test(texto.trim())) esperandoPlano.add(id);
    pedirAoCoordenador(id, texto);
  };
  const fluxos = criarFluxos({ projetos: ferramentas.projetos, perfis: d.resumoPerfis, gestao: gestaoDoServidor, pedir: (id, t) => ferramentas.pedirAoCoordenador!(id, t) });
  ferramentas.fluxos = fluxos;
  ferramentas.sobre = d.memoria.sobre;
  ferramentas.lembrar = d.memoria.lembrar;
  ferramentas.relatorio = () => relatorio(ferramentas.projetos());
  const conversas = new Set<ReturnType<typeof atenderVoz>>();
  function aoPlano(projetoId: string, tarefas: Tarefa[], aguardando: boolean): void {
    if (!aguardando || !esperandoPlano.delete(projetoId)) return;
    const p = ferramentas.projetos().find((x) => x.id === projetoId);
    if (!p) return;
    const { fala } = fluxos.plano(p, tarefas);
    for (const c of conversas) c.avisar(fala, fluxos.atual() ?? null);
  }

  function estado(): EstadoAssistente {
    return {
      modelos: { fala: fala.estado(), vad: vad.estado() },
      preferencias: preferencias(),
      locutor: locutor.estado(),
    };
  }
  const avisar = () => d.transmitir({ tipo: "assistente", estado: estado() });
  let naTela: string | undefined; // projeto aberto no painel
  const registrar = (onde: string) => (e: Error) => console.error(`[jarvis] ${onde}: ${e.message}`);

  // A conversa usa a conta que o aluno escolheu, sempre a mesma: com uma conta só, ela; com várias, ele diz qual.
  const sabeConversar = (p: Provedor) => !!d.motor(p)?.conversa;
  const usarNaConversa = (id: string) => {
    salvarConfigVoz({ iaConversa: id } as Partial<ConfigVoz>);
    avisar();
  };
  const cerebro = criarCerebro({
    ferramentas,
    ia(fala) {
      const quem = quemConversa(d.resumoPerfis(), preferencias().iaConversa, sabeConversar);
      if ("aviso" in quem) return quem;
      if ("escolher" in quem) return { passo: fluxos.qualConversa(quem.escolher, usarNaConversa, fala) };
      const { conta } = quem;
      if (preferencias().iaConversa !== conta.id) usarNaConversa(conta.id); // guardada: entrar em outra conta depois não muda esta
      return {
        perguntar: async (sistema, texto, sinal, aoTexto) => {
          const r = await perguntar({
            motor: d.motor(conta.provedor)!, conta, sistema, texto, sinal, aoTexto,
            prazoMs: PRAZO_CONVERSA_MS,
            modelo: d.modelo(conta.provedor),
            esforco: "low", // conversa curta: gasta pouco do limite e responde logo
            aoLimite: (info) => d.aoLimite(conta.id, info),
          });
          if (r.motivo === "limite") r.erro += " Não troco de conta sozinho: espere ou escolha outra em Ajustes, Voz. Abrir projeto, status e parar continuam funcionando.";
          return r;
        },
      };
    },
    contexto: () => {
      const p = ferramentas.projetos().find((x) => x.id === naTela);
      const sabido = p && d.memoria.cartao(p.id);
      return [retrato(ferramentas), p ? `Projeto aberto na tela: ${p.nome} (id=${p.id}).` : "", sabido ? `O que se sabe do ${p!.nome}:\n${sabido}` : ""].filter(Boolean).join("\n");
    },
    locais: () => ultimasLocais(),
    historicoSalvo: lerHistoricoJarvis<MensagemSalva>(),
    aoSalvarHistorico: salvarHistoricoJarvis,
  });
  // Comandos conhecidos se resolvem aqui, sem IA; só o resto chega ao cérebro.
  const { codey, ultimasLocais } = criarCodey(
    () => cerebro,
    criarComandos({
      projetos: ferramentas.projetos,
      plano: (id) => d.coordenador.estadoPlano(id),
      pedir: ferramentas.pedirAoCoordenador!,
      responderPermissao: ferramentas.responderPermissao,
      parar: ferramentas.parar,
      lembrar: d.memoria.lembrar,
      relatorio: ferramentas.relatorio,
      missao: d.missao,
      naTela: () => naTela,
      fluxos,
    }),
    fluxos,
  );
  rotasDoLocutor(app, locutor, () => avisar());
  // Quem veio da versão anterior já usava voz: baixa a Rafael sozinho (~330 MB); até lá fala a voz do navegador.
  if (atualizou && fala.estado().estado !== "pronto") fala.baixar(avisar).catch(registrar("baixar a voz")).finally(avisar);

  // Carrega sem travar: a primeira fala não paga o carregamento. São ~0,8 GB, então só quando a voz vai ser usada.
  const aquecer = () => {
    if (fala.estado().estado === "pronto") fala.carregar().catch(registrar("fala"));
    if (d.transcritor.estadoModelo().estado === "pronto") d.transcritor.carregar().catch(registrar("transcrição"));
  };
  // R5-03: na subida, só com a escuta contínua ligada; senão, quando o microfone liga (aquecer em conversa.ts).
  if (preferencias().sempreOuvindo) {
    aquecer();
    if (vad.estado().estado === "pronto") vad.carregar().catch(registrar("vad"));
  }

  app.get("/api/jarvis/estado", (_req, res) => {
    res.json(estado());
  });

  app.post("/api/jarvis/preferencias", async (req, res) => {
    const { voz, velocidade, sempreOuvindo, palavraAtivacao, janelaConversaS, iaConversa } = req.body ?? {};
    if (voz !== undefined && !VOZES.includes(voz)) return void res.status(400).json({ erro: "Voz desconhecida." });
    if (velocidade !== undefined && !(typeof velocidade === "number" && velocidade >= 0.5 && velocidade <= 2)) {
      return void res.status(400).json({ erro: "Velocidade deve ficar entre 0,5 e 2." });
    }
    if (sempreOuvindo !== undefined && typeof sempreOuvindo !== "boolean") return void res.status(400).json({ erro: "Valor inválido." });
    if (palavraAtivacao !== undefined && !palavraValida(palavraAtivacao)) {
      return void res.status(400).json({ erro: "A palavra de ativação deve ter de 2 a 30 letras." });
    }
    if (janelaConversaS !== undefined && !janelaValida(janelaConversaS)) {
      return void res.status(400).json({ erro: "O tempo de conversa deve ficar entre 5 e 120 segundos." });
    }
    if (iaConversa !== undefined && !d.resumoPerfis().some((p) => p.id === iaConversa && sabeConversar(p.provedor))) {
      return void res.status(400).json({ erro: "Escolha uma conta do Claude ou do Codex para conversar." });
    }
    // ConfigVoz (config.ts) não lista os campos da ativação; o voz.json guarda o que vier.
    salvarConfigVoz({
      ...(sempreOuvindo !== undefined && { sempreOuvindo }),
      ...(palavraAtivacao !== undefined && { palavraAtivacao: palavraAtivacao.trim() }),
      ...(janelaConversaS !== undefined && { janelaConversaS }),
      ...(voz !== undefined && { voz }),
      ...(velocidade !== undefined && { velocidade }),
      ...(iaConversa !== undefined && { iaConversa }),
    });
    const depois = preferencias();
    if (depois.voz !== fala.vozAtual()) {
      // trocarVoz baixa a voz se faltar; o estado novo vai pelo /ws quando terminar.
      fala.trocarVoz(depois.voz).catch(registrar("trocar voz")).finally(avisar);
    }
    avisar();
    res.json(estado());
  });

  app.post("/api/jarvis/baixar", (_req, res) => {
    for (const m of [fala, vad]) {
      if (m.estado().estado !== "pronto" && m.estado().estado !== "baixando") {
        m.baixar(avisar)
          .then(() => m.carregar())
          .catch(registrar("baixar"))
          .finally(avisar);
      }
    }
    avisar();
    res.status(202).json(estado());
  });

  // Avisos falados com a voz Piper: o servidor sintetiza, o painel toca.
  app.post("/api/jarvis/falar", async (req, res) => {
    const texto = req.body?.texto;
    if (typeof texto !== "string" || !texto.trim() || texto.length > MAX_FALAR) return void res.status(400).json({ erro: "Texto inválido." });
    if (fala.estado().estado !== "pronto") return void res.status(409).json({ erro: "A voz do Codey não está pronta." });
    try {
      const audio = await fala.sintetizar(texto, preferencias().velocidade);
      res.type("application/octet-stream").send(Buffer.from(quadroDeAudio(0, 0, audio)));
    } catch (e) {
      registrar("falar")(e as Error);
      res.status(500).json({ erro: "Falha na síntese de fala." });
    }
  });

  /** Nomes que a transcrição precisa acertar: os projetos do painel e as pastas do computador. */
  const vocabulario = () => ["Codey", "Claude", "Codex", "Antigravity", ...ferramentas.projetos().map((p) => p.nome), ...d.memoria.termos(), ...fluxos.nomesDePastas()];
  const corretor = criarCorretor({ nomes: () => [...ferramentas.projetos().map((p) => p.nome), ...d.memoria.termos(), ...fluxos.nomesDePastas()], pensar: () => undefined }); // consertar cada fala com IA gastaria o limite do aluno sem ele pedir

  // R5-02: cada conexão com microfone custa memória e CPU no laço principal; o uso real é 1 ou 2 (app e navegador).
  let conexoes = 0;
  function conectar(ws: WebSocket): void {
    if (conexoes >= MAX_CONEXOES_VOZ) return void ws.close(1013, "Conexões de voz demais.");
    conexoes++;
    ws.once("close", () => conexoes--);
    const c = atenderVoz({
      enviar: (dados) => {
        if (ws.readyState === ws.OPEN) ws.send(dados);
      },
      vad: () => vad,
      fala: () => fala,
      cerebro: () => codey,
      transcrever: async (a) => (await d.transcritor.transcrever(a, 16000)).texto,
      corrigirNomes: corretor.nomes,
      corrigir: corretor.tudo,
      projetoNaTela: (id) => {
        naTela = id && d.sessoes.has(id) ? id : undefined;
        d.aoAbrirProjeto?.(naTela);
      },
      cartao: () => fluxos.atual(),
      fecharCartao: fluxos.fechar,
      velocidade: () => preferencias().velocidade,
      impedimento: () => undefined, // os comandos locais funcionam sempre; sem conta, é o cérebro que explica como entrar
      ativacao: () => {
        const p = preferencias();
        return { palavra: p.palavraAtivacao, janelaMs: p.janelaConversaS * 1000 };
      },
      aquecer,
      ehDoDono: locutor.aceitar,
      aprenderVoz: (a) => {
        try {
          locutor.aprender(a);
        } catch (e) {
          console.error(`[voz] aprender a voz: ${(e as Error).message}`);
        }
      },
    });
    conversas.add(c);
    ws.on("message", (dados, binario) => c.receber(dados as Buffer, binario));
    ws.on("close", () => {
      conversas.delete(c);
      c.fechar();
      if (!conversas.size) fluxos.fechar(); // ninguém vendo: um cartão esquecido não volta na próxima abertura
    });
  }

  async function encerrar(): Promise<void> {
    await Promise.allSettled([cerebro.encerrar(), fala.descarregar()]);
  }

  return { conectar, encerrar, avisar, aoPlano, corrigir: corretor.tudo };
}
