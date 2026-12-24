// A ligação deste computador com o portal: parear, conectar, contar o que acontece e atender a lista fechada.
// Sem conta, sem internet ou com o portal fora do ar, o resto do Codey funciona igual.
import { createHash, randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { z } from "zod";
import { gravarAtomico, lerJsonDeDados } from "../config.js";
import { chaveAparelho, lerCodigo, pedidoDePareamento, VALIDADE_DO_CODIGO_MS, type RespostaDeExercicio } from "../contratos/index.js";
import type { ProjetoSessoes } from "../sessoes.js";
import type { EntradaLinha } from "../tipos.js";
import { criarAula, type AulaNaTela, type RITMO_DA_AULA } from "./aula.js";
import type { Cofre } from "./cofre.js";
import { criarConexao, type SituacaoConexao, type TEMPOS } from "./conexao.js";
import { criarEntrada } from "./da-nuvem.js";
import { criarExercicios } from "./exercicios.js";
import type { Pedir } from "./http.js";
import { falaDe, pedidoDe, situacaoDe, type PedidoDoPc, type PedidoResumido } from "./para-nuvem.js";
import { criarPasse } from "./passe.js";
import { criarFilaDePassos, type PassoFeito } from "./passos.js";
import { criarFilaDePublicados, criarFilaDeRepositorios } from "./repositorio.js";

export type AvisoPortal =
  | "vencido" // o código passou de 10 minutos
  | "revogado" // desconectado pelo portal, ou a senha mudou
  | "sem-internet"
  | "indisponivel" // o portal ainda não aceita computadores
  | "muitos-pedidos"
  | "cofre" // o Windows não guardou ou não leu a chave
  | "saiu"
  | "saiu-so-aqui"; // sem internet na hora de sair: falta remover no portal

/** O que a tela mostra. A chave nunca entra aqui. */
export interface EstadoPortal {
  fase: "fora" | "pedindo" | "codigo" | "dentro";
  aviso?: AvisoPortal;
  nomePc: string;
  codigo?: string;
  expiraEm?: number; // pelo relógio deste PC
  semInternet?: boolean; // com o código na tela, a pergunta ao portal não está passando
  nome?: string; // primeiro nome de quem está conectado
  conexao: SituacaoConexao;
  passos: number; // passos de missão esperando envio
  acessoAte?: number; // até quando o passe vale sem internet
  missao?: { id: string; versao: number; titulo?: string }; // pedido do portal; sem título: este Codey não tem a missão
  aula?: AulaNaTela; // a missão que o professor abriu na aula ao vivo
}

export interface DepsAparelho {
  ponte: string;
  pedir: Pedir;
  cofre: Cofre;
  pasta: string; // data/
  sessoes: Map<string, ProjetoSessoes>;
  cancelarPlano: (projetoId: string) => void;
  /** As missões deste PC. O portal manda só id e versão: o título sai daqui, e a missão que não existe fica sem ele. */
  missoes?: {
    titulo(id: string, versao: number): string | undefined;
    lugar(projetoId: string): { id: string; versao: number; passo: number } | undefined;
  };
  aoMudar: (e: EstadoPortal) => void;
  /** O que a tela de Exercícios mostra mudou: chegou do portal, ou a conta deste PC trocou. */
  aoResolver?: () => void;
  publica?: string; // chave do passe, nos testes
  tempos?: Partial<typeof TEMPOS> & { perguntar?: number; juntar?: number; suspensa?: number; aula?: Partial<typeof RITMO_DA_AULA> };
  registrar?: (t: string) => void;
}

const contaOpaca = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);
const salvo = z.object({ nomePc: z.string().max(60).optional(), nome: z.string().max(60).optional(), conta: contaOpaca.optional().catch(undefined) });
const CUIDAR_MS = 5 * 60_000;

/** Nome do PC em uma linha, do tamanho que o portal aceita. */
export const nomeDoPc = (x: unknown): string => {
  const t = (typeof x === "string" ? x : "").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 60).trim();
  return pedidoDePareamento.shape.nomePc.safeParse(t).success ? t : "Meu computador";
};
const primeiroNome = (x: unknown): string | undefined => (typeof x === "string" && x.trim() ? nomeDoPc(x).slice(0, 40) : undefined);

export function criarAparelho(d: DepsAparelho) {
  const registrar = d.registrar ?? ((t: string) => console.log(`[portal] ${t}`));
  const perguntar = d.tempos?.perguntar ?? 3_000;
  const juntar = d.tempos?.juntar ?? 80;
  const arquivo = `${d.pasta}/portal.json`;
  const info = salvo.safeParse(lerJsonDeDados(arquivo)).data ?? {};

  let chave: string | undefined; // só em memória e no cofre
  let nova: string | undefined; // a do código na tela: vai para o cofre quando o aluno confirmar
  let fase: EstadoPortal["fase"] = "fora";
  let aviso: AvisoPortal | undefined;
  let nomePc = nomeDoPc(info.nomePc ?? hostname());
  let nome = info.nome;
  let conta = info.conta; // identificador opaco que o portal deu; marca os passos
  let codigo: string | undefined;
  let expiraEm: number | undefined;
  let semInternet = false;
  let missao: EstadoPortal["missao"];
  let relogio: ReturnType<typeof setTimeout> | undefined;
  let vez = 0; // muda a cada conectar, cancelar ou sair: resposta atrasada não vale mais
  let encerrado = false;

  const passos = criarFilaDePassos(`${d.pasta}/passos.json`, registrar);
  const exercicios = criarExercicios(d.pasta, registrar);
  const repositorios = criarFilaDeRepositorios(`${d.pasta}/repositorios.json`, registrar);
  const publicados = criarFilaDePublicados(`${d.pasta}/publicados.json`, registrar);
  const passe = criarPasse({ cofre: d.cofre, chave: () => chave, publica: d.publica });

  const aula = criarAula({
    pedir: d.pedir,
    chave: () => chave,
    titulo: (id, versao) => d.missoes?.titulo(id, versao),
    aoMudar: () => mudou(),
    chaveRecusada: () => void conferir(),
    // Na aula o professor espera ver o passo: o envio que falhou não fica para a ronda de 5 minutos.
    respondeu: () => void (faltouInternet && cuidar()),
    ritmo: d.tempos?.aula,
  });

  // ---------- De quem são os passos ----------

  /** Sem saber a conta (sem internet, portal antigo), a marca é a da própria chave, trocada quando a conta chegar. */
  const marcaDaChave = (c: string) => `chave:${createHash("sha256").update(c).digest("hex").slice(0, 32)}`;
  const dono = () => (chave ? (conta ?? marcaDaChave(chave)) : undefined);
  /** Passos e exercícios feitos sem conta (ou com a marca provisória) passam a ser desta. */
  function adotar(para: string, antes?: string): void {
    passos.adotar(para, antes);
    exercicios.adotar(para, antes);
    repositorios.adotar(para, antes);
    publicados.adotar(para, antes);
    d.aoResolver?.();
  }
  /** Diz se a conta era desconhecida e passou a ser conhecida. */
  function lembrarConta(x: unknown): boolean {
    const lida = contaOpaca.safeParse(x);
    if (!chave || !lida.success || lida.data === conta) return false;
    conta = lida.data;
    adotar(conta, marcaDaChave(chave));
    lembrar();
    return true;
  }

  // ---------- O que a tela vê ----------

  function estado(): EstadoPortal {
    const acessoAte = fase === "dentro" ? passe.valeAte() : undefined;
    const naAula = fase === "dentro" ? aula.estado() : undefined;
    return {
      fase,
      nomePc,
      conexao: conexao.situacao(),
      passos: passos.tamanho(dono()),
      ...(aviso && { aviso }),
      ...(fase === "codigo" && { codigo, expiraEm, semInternet }),
      ...(fase === "dentro" && nome && { nome }),
      ...(acessoAte && { acessoAte }),
      ...(missao && { missao }),
      ...(naAula && { aula: naAula }),
    };
  }
  let anterior = "";
  function mudou(): void {
    if (encerrado) return;
    const e = estado();
    const agora = JSON.stringify(e);
    if (agora !== anterior) d.aoMudar(e);
    anterior = agora;
  }
  const lembrar = () => {
    try {
      gravarAtomico(arquivo, JSON.stringify({ nomePc, ...(nome && { nome }), ...(conta && { conta }) }));
    } catch (e) {
      registrar(`data/portal.json não foi gravado: ${(e as NodeJS.ErrnoException).code}`);
    }
  };

  // ---------- Codey para a nuvem ----------

  let abertoId: string | undefined;
  let ultimaSituacao = "";
  let noAr: PedidoResumido | undefined;
  let marcado: ReturnType<typeof setTimeout> | undefined;
  const aberto = () => (abertoId ? d.sessoes.get(abertoId) : undefined);
  /** O resumo do pedido com o disco de agora: o script, o atalho e a pasta podem ter mudado. */
  function resumir(p: ProjetoSessoes, x: PedidoDoPc): PedidoResumido {
    const agente = p.agentes.find((a) => a.temPermissao(x.id));
    return pedidoDe(x, agente?.pastaEfetiva ?? p.projeto.pasta, { turnoDeLonge: p.agentes.some((a) => a.pedePermissaoSempre), provedor: agente?.provedor });
  }

  /** Situação antes do pedido: ao receber uma sem espera, a ponte apaga o pedido que guardava. */
  function publicar(): void {
    clearTimeout(marcado);
    marcado = undefined;
    if (conexao.situacao() !== "ligada") return;
    const p = aberto();
    const resumo = p?.resumo();
    const s = situacaoDe(resumo, abertoId ? d.missoes?.lugar(abertoId) : undefined);
    const bruto = JSON.stringify([abertoId, s]);
    if (bruto !== ultimaSituacao && conexao.mandar(s)) {
      ultimaSituacao = bruto;
      noAr = undefined;
    }
    const pendente = s.ia === "esperando-permissao" ? resumo?.permissoes[0] : undefined;
    if (!pendente) noAr = undefined;
    else if (noAr?.mensagem.pedido !== pendente.id) {
      const novo = resumir(p!, pendente);
      noAr = conexao.mandar(novo.mensagem) ? novo : undefined;
    }
  }
  const marcar = () => (marcado ??= setTimeout(publicar, juntar));

  // ---------- Nuvem para o Codey ----------

  const entrada = criarEntrada({
    aberto,
    pedido: () => {
      const visto = noAr;
      const p = aberto();
      const pendente = visto && p?.resumo().permissoes.find((x) => x.id === visto.mensagem.pedido);
      if (!p || !pendente) return undefined;
      const conferir = () => {
        const agora = resumir(p, pendente);
        if (agora.deLonge && agora.mensagem.resumo === visto.mensagem.resumo) return true;
        noAr = undefined; // mostra de novo, com o que vale agora
        marcar();
        return false;
      };
      return { id: pendente.id, deLonge: visto.deLonge, conferir };
    },
    cancelarPlano: d.cancelarPlano,
    convidar: (m) => {
      const titulo = d.missoes?.titulo(m.id, m.versao);
      missao = { ...m, ...(titulo && { titulo }) };
      mudou();
    },
  });

  const conexao = criarConexao({
    ponte: d.ponte,
    chave: () => chave,
    tempos: d.tempos,
    registrar,
    aoMudar: () => mudou(),
    aoAbrir: () => {
      // A ponte pode ter reiniciado: ela não lembra de nada.
      ultimaSituacao = "";
      noAr = undefined;
      publicar();
      void cuidar();
      aula.agora();
    },
    aoReceber: (m) => {
      const r = entrada(m);
      if (r !== "feito") registrar(`${m.tipo} recusado: ${r}`);
    },
    conferirChave: async () => (await conferir()) !== "revogado",
  });

  // ---------- Chave ----------

  function esquecer(motivo?: AvisoPortal): void {
    vez++;
    clearTimeout(relogio);
    chave = nova = codigo = expiraEm = nome = conta = missao = undefined;
    semInternet = false;
    fase = "fora";
    aviso = motivo;
    conexao.desligar();
    aula.desligar();
    for (const apagar of [() => d.cofre.apagar("aparelho"), () => passe.esquecer()]) {
      try {
        apagar();
      } catch {
        aviso = "cofre";
      }
    }
    lembrar();
    mudou();
    d.aoResolver?.();
  }

  /** Pergunta ao portal se a chave ainda vale. Só "revogado", dito por ele, apaga a chave. */
  async function conferir(): Promise<"pareado" | "revogado" | "nao-sei"> {
    const minha = chave;
    if (!minha) return "nao-sei";
    const r = await d.pedir("GET", "/api/codey/parear", { chave: minha });
    if (chave !== minha) return "nao-sei";
    if (r.status === 200 && r.dados?.situacao === "revogado") {
      esquecer("revogado");
      return "revogado";
    }
    if (r.status !== 200 || r.dados?.situacao !== "pareado") return "nao-sei";
    const n = primeiroNome(r.dados.nome);
    if (n && n !== nome) {
      nome = n;
      lembrar();
      mudou();
    }
    if (lembrarConta(r.dados.conta)) void Promise.resolve(cuidando).then(cuidar);
    return "pareado";
  }

  /** Passos pendentes e passe: ao conectar, a cada passo novo e de tempos em tempos. */
  let cuidando: Promise<void> | undefined;
  let faltouInternet = false; // o último envio de passos ficou sem resposta
  let calarAte = 0; // o portal pediu calma, ou a conta está suspensa
  const cuidar = () => (cuidando ??= cuidarAgora().catch((e: Error) => registrar(`falha ao cuidar da ligação: ${e.name}`)).finally(() => (cuidando = undefined)));
  async function cuidarAgora(): Promise<void> {
    const minha = chave;
    if (!minha || encerrado || Date.now() < calarAte) return;
    faltouInternet = false;
    const calma = (ms: number) => void (calarAte = Date.now() + ms);
    const de = dono()!;
    if (passos.tamanho(de)) {
      const r = await passos.enviar(d.pedir, minha, de);
      mudou();
      if (r === "chave-recusada") return void (await conferir());
      if (r === "suspensa") return calma(d.tempos?.suspensa ?? 10 * 60_000);
      if (r === "aguardar") calma(60_000);
      faltouInternet = r === "sem-resposta";
      if (faltouInternet) return;
    }
    if (chave === minha && exercicios.fila.tamanho(dono()!)) {
      // Portal sem resposta aqui não impede o resto: um portal antigo ainda não tem a rota dos exercícios.
      const r = await exercicios.fila.enviar(d.pedir, minha, dono()!);
      if (r === "chave-recusada") return void (await conferir());
      if (r === "suspensa") return calma(d.tempos?.suspensa ?? 10 * 60_000);
      if (r === "aguardar") calma(60_000);
    }
    for (const links of [repositorios, publicados]) {
      if (chave !== minha || Date.now() < calarAte || !links.tamanho(dono()!)) continue;
      const r = await links.enviar(d.pedir, minha, dono()!);
      if (r === "chave-recusada") return void (await conferir());
      if (r === "suspensa") return calma(d.tempos?.suspensa ?? 10 * 60_000);
      if (r === "aguardar") calma(60_000);
    }
    await puxar();
    if (chave === minha && passe.precisaRenovar()) {
      const r = await d.pedir("GET", "/api/codey/passe", { chave: minha });
      if (r.status === 200 && r.dados?.passe && chave === minha) passe.receber(r.dados.passe, r.dados.agora);
    }
    passe.anotarHora();
    mudou();
  }
  /** Traz do portal o que a conta resolveu no site ou em outro computador. */
  async function puxar(): Promise<void> {
    const minha = chave;
    if (!minha || encerrado || Date.now() < calarAte) return;
    const r = await d.pedir("GET", "/api/codey/exercicios", { chave: minha });
    // A conta pode ter trocado enquanto a resposta vinha: ela não vale para a outra.
    if (chave !== minha) return;
    if (r.status === 401) return void (await conferir());
    if (r.status === 200 && exercicios.receber(dono()!, r.dados?.resolvidos)) d.aoResolver?.();
  }
  const ronda = setInterval(() => void cuidar(), CUIDAR_MS);
  ronda.unref();

  // ---------- Parear ----------

  async function conectar(nomePedido?: unknown): Promise<void> {
    if (fase !== "fora") return;
    const minha = ++vez;
    nomePc = nomeDoPc(nomePedido ?? nomePc);
    lembrar();
    fase = "pedindo";
    aviso = undefined;
    mudou();
    const c = `fcd_${randomBytes(32).toString("base64url")}`;
    const r = await d.pedir("POST", "/api/codey/parear", { corpo: { nomePc, chaveHash: createHash("sha256").update(c).digest("hex") } });
    if (minha !== vez) return;
    const lido = typeof r.dados?.codigo === "string" ? lerCodigo(r.dados.codigo) : null;
    if (r.status !== 201 || !lido) {
      fase = "fora";
      aviso = r.status === 0 ? "sem-internet" : r.status === 429 ? "muitos-pedidos" : "indisponivel";
      return mudou();
    }
    nova = c;
    codigo = lido;
    // A validade conta por este relógio: o do portal pode marcar outra hora.
    expiraEm = Date.now() + VALIDADE_DO_CODIGO_MS;
    fase = "codigo";
    mudou();
    relogio = setTimeout(() => void esperar(minha), perguntar);
  }

  async function esperar(minha: number): Promise<void> {
    const r = await d.pedir("GET", "/api/codey/parear", { chave: nova });
    if (minha !== vez) return;
    const s = r.status === 200 ? r.dados?.situacao : undefined;
    if (s === "pareado") return pareou(primeiroNome(r.dados.nome), r.dados.conta);
    // Passou do prazo sem internet para confirmar: o código não serve mais de qualquer jeito.
    if (s === "vencido" || s === "revogado" || Date.now() > expiraEm! + 60_000) return esquecer("vencido");
    semInternet = s === undefined;
    mudou();
    relogio = setTimeout(() => void esperar(minha), r.status === 429 ? perguntar * 10 : perguntar);
  }

  async function pareou(quem?: string, deQuem?: unknown): Promise<void> {
    const c = nova!;
    try {
      d.cofre.gravar("aparelho", c);
      if (d.cofre.ler("aparelho") !== c) throw new Error("não confere");
    } catch {
      // Chave que não se guarda não fica valendo no portal.
      esquecer("cofre");
      void d.pedir("DELETE", "/api/codey/parear", { chave: c });
      return;
    }
    chave = c;
    nome = quem;
    nova = codigo = expiraEm = undefined;
    semInternet = false;
    calarAte = 0;
    fase = "dentro";
    conta = undefined;
    lembrarConta(deQuem);
    adotar(dono()!);
    lembrar();
    conexao.ligar();
    aula.ligar();
    void cuidar(); // o progresso vai por HTTP, com ou sem a ponte
    mudou();
  }

  /** Vale na hora neste PC. Sem internet, o portal continua mostrando o computador até o aluno remover lá. */
  async function sair(): Promise<void> {
    const c = chave;
    if (!c) return;
    esquecer("saiu");
    const minha = vez;
    const r = await d.pedir("DELETE", "/api/codey/parear", { chave: c });
    if (r.status !== 200 && minha === vez && aviso === "saiu") {
      aviso = "saiu-so-aqui";
      mudou();
    }
  }

  return {
    estado,
    conectar,
    cancelar(): void {
      if (fase === "codigo" || fase === "pedindo") esquecer();
    },
    sair,
    tentarAgora: () => conexao.tentarAgora(),
    /** Resposta do aluno ao pedido de abrir missão. Quem abre é a tela. */
    responderMissao(): void {
      missao = undefined;
      mudou();
    },
    aula,
    exercicios: {
      /** `id@versao` do que a conta deste PC (ou ninguém, sem conta) já resolveu. */
      resolvidos: () => exercicios.resolvidos(dono() ?? ""),
      acertou(id: string, versao: number, resposta: RespostaDeExercicio): void {
        exercicios.acertou(id, versao, resposta, dono());
        void Promise.resolve(cuidando).then(cuidar);
      },
      /** A tela de Exercícios abriu: mandar o que espera e perguntar de novo ao portal, sem esperar a ronda. */
      async puxar(): Promise<void> {
        await cuidando; // a rodada que já ia pode ter perguntado antes
        await cuidar();
      },
    },
    /** Passo concluído. Sem conta conectada ele espera na fila, e o progresso no PC segue normal. */
    passoFeito(p: Omit<PassoFeito, "versao" | "tipo">): boolean {
      const ok = passos.adicionar(p, dono());
      if (ok) void Promise.resolve(cuidando).then(cuidar);
      mudou();
      return ok;
    },
    /** O projeto tem um repositório no GitHub: a página dele no portal mostra o link. */
    repositorio(projeto: string, github: string): void {
      if (repositorios.adicionar({ versao: 1, tipo: "projeto-no-github", projeto, github }, dono())) void Promise.resolve(cuidando).then(cuidar);
    },
    /** O projeto está no ar neste endereço, ou saiu (nulo). */
    publicado(projeto: string, endereco: string | null): void {
      if (publicados.adicionar({ versao: 1, tipo: "projeto-publicado", projeto, endereco }, dono())) void Promise.resolve(cuidando).then(cuidar);
    },
    /** O projeto na tela. Sair dele para outra aba não muda qual está em uso. */
    abriu(id: string | undefined): void {
      if (!id || id === abertoId || !d.sessoes.has(id)) return;
      abertoId = id;
      marcar();
    },
    projetoMudou(id: string): void {
      if (id === abertoId) marcar();
    },
    projetoRemovido(id: string): void {
      if (id !== abertoId) return;
      abertoId = undefined;
      marcar();
    },
    linha(id: string, e: EntradaLinha): void {
      if (id !== abertoId || conexao.situacao() !== "ligada") return;
      const f = falaDe(e);
      if (!f) return;
      publicar(); // a fala não diz de qual projeto é: a situação vai antes
      conexao.mandar(f);
    },
    iniciar(): void {
      try {
        const c = d.cofre.ler("aparelho");
        if (!c) return;
        if (!chaveAparelho.safeParse(c).success) return esquecer();
        chave = c;
        // Fila de antes desta marca: é de quem já está conectado.
        adotar(dono()!);
      } catch {
        aviso = "cofre";
        return;
      }
      fase = "dentro";
      conexao.ligar();
      aula.ligar();
      void conferir();
      void cuidar();
    },
    encerrar(): void {
      encerrado = true;
      vez++;
      clearTimeout(relogio);
      clearTimeout(marcado);
      clearInterval(ronda);
      conexao.desligar();
      aula.desligar();
    },
  };
}
export type Aparelho = ReturnType<typeof criarAparelho>;
