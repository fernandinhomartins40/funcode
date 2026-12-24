// O motor de missões: qual missão cada projeto faz, quais passos já fecharam e o que fecha o próximo.
//
// O passo fecha quando o aluno FAZ (PLANO, seção 7). Dois tipos de prova o motor olha sozinho, de tempos em tempos
// (`conferir`): `arquivo-contem`, `valor-mudou` e
// `salvou-github`. As outras chegam por um lugar só, `sinal`:
//   abriu            a tela, ao mostrar o projeto, o Painel, o Código ou o Histórico
//   valor-mudou      visto aqui mesmo, em `conferir`: o valor no ajustes.js saiu do que era (pelo Painel ou pelo arquivo)
//   portao-verde     src/versoes, ao salvar uma versão que passou na barreira de segredos e nos testes do projeto
//   salvou-github    src/versoes, com o commit enviado (o mesmo commit visto pelos dois caminhos conta uma vez)
//   publicou         src/publicar, quando o endereço publicado responde (uma vez por publicação)
//
// Ordem: cada passo fecha quando é feito, mesmo antes do anterior. O aluno que fez o 3 antes do 2 fez o 3: cobrar de novo
// seria fechar por clique. O passo "de agora" é sempre o primeiro que falta. Um sinal fecha um passo só, o primeiro
// aberto que o espera: dois passos de salvar pedem duas versões salvas.
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import type { Missao, Prova } from "../contratos/index.js";
import type { Catalogo } from "./conteudo.js";
import { enviosAoGithub } from "./envios.js";
import { valoresDeAjustes } from "./painel.js";
import { abrirProgresso, type DoProjeto, type Progresso, type Registro } from "./progresso.js";
import { acharTexto } from "./provas.js";
import type { Andamento, EstadoMissoes } from "./tipos.js";

export type Sinal =
  | { tipo: "abriu"; onde: Extract<Prova, { tipo: "abriu" }>["onde"] }
  | { tipo: "valor-mudou"; chave: string }
  | { tipo: "salvou-github"; commit: string }
  | { tipo: "portao-verde" | "publicou" };

export interface ProjetoDaMissao {
  id: string;
  nome: string;
  pasta: string;
}
export interface DepsMotor {
  catalogo: Catalogo;
  arquivo: string; // data/missoes.json
  projeto(id: string): ProjetoDaMissao | undefined;
  /** A fila do portal (L2). Devolve false se não aceitou: o motor tenta de novo depois. */
  passoFeito(p: { projeto: string; missao: { id: string; versao: number; passo: number }; comGuia: boolean; feitoEm: string }): boolean;
  /** O progresso mudou; `projetoId` diz onde. */
  aoMudar(projetoId?: string): void;
  envios?: typeof enviosAoGithub;
}

export class ErroMissao extends Error {}

const marcaDe = (p: Missao["passos"][number]) =>
  createHash("sha256").update(JSON.stringify([p.prova, p.prova.tipo === "marcou" ? p.titulo : ""])).digest("hex").slice(0, 16);
const chaveDaPasta = (pasta: string) => resolve(pasta).toLowerCase();
const agora = () => new Date().toISOString();

export function criarMotor(d: DepsMotor) {
  const envios = d.envios ?? enviosAoGithub;
  const progresso = abrirProgresso(d.arquivo);

  const atualDe = (p: DoProjeto | undefined) => (p ? { p, id: p.atual, r: p.missoes[p.atual].at(-1)! } : undefined);
  /** A missão aberta do projeto, se este Codey a tem na mesma versão e ainda falta passo. */
  function emCurso(projetoId: string) {
    const x = atualDe(progresso.ler().projetos[projetoId]);
    const m = x && !x.r.terminou ? d.catalogo.achar(x.id, x.r.versao) : undefined;
    return x && m ? { ...x, m } : undefined;
  }
  const abertos = (m: Missao, r: Registro) => m.passos.flatMap((p, i) => (r.feitos[i + 1] ? [] : [{ n: i + 1, prova: p.prova }]));

  // ---------- Portal ----------

  /** Manda para a fila cada passo que ainda não entrou nela, uma vez. Cobre também o app que fechou no meio. */
  function enfileirar(projetoId: string): void {
    const projeto = d.projeto(projetoId);
    const dele = progresso.ler().projetos[projetoId];
    if (!projeto || !dele) return;
    const foram: [string, number, string][] = [];
    for (const [id, registros] of Object.entries(dele.missoes))
      for (const [i, r] of registros.entries())
        for (const [n, f] of Object.entries(r.feitos))
          if (!f.naFila && d.passoFeito({ projeto: projeto.nome, missao: { id, versao: r.versao, passo: Number(n) }, comGuia: f.comGuia, feitoEm: f.em })) foram.push([id, i, n]);
    if (foram.length)
      progresso.mudar((p) => {
        for (const [id, i, n] of foram) p.projetos[projetoId].missoes[id][i].feitos[n].naFila = true;
      });
  }
  /** Depois de gravado, falhar ao avisar o portal não desfaz nada: tenta de novo na próxima vez. */
  function tentarEnfileirar(projetoId: string): void {
    try {
      enfileirar(projetoId);
    } catch (e) {
      console.error(`[missões] passo ainda não foi para a fila do portal: ${(e as Error).message}`);
    }
  }

  // ---------- Fechar um passo ----------

  function fechar(projetoId: string, n: number, commit?: string): void {
    progresso.mudar((p) => {
      const dele = p.projetos[projetoId];
      const r = dele.missoes[dele.atual].at(-1)!;
      const em = agora();
      r.feitos[n] = { em, comGuia: p.guia };
      dele.mexeu = em;
      if (commit) r.envios.push(commit);
      if (r.marcas.every((_, i) => r.feitos[i + 1])) r.terminou = em;
    });
    tentarEnfileirar(projetoId);
    d.aoMudar(projetoId);
  }

  const espera = (prova: Prova, s: Sinal) =>
    prova.tipo === s.tipo && (prova.tipo !== "abriu" || prova.onde === (s as { onde: string }).onde) && (prova.tipo !== "valor-mudou" || prova.chave === (s as { chave: string }).chave);

  /** O único caminho por onde uma prova que o motor não vê sozinho fecha um passo. Diz se fechou. */
  function sinal(projetoId: string, s: Sinal): boolean {
    const x = emCurso(projetoId);
    if (!x || (s.tipo === "salvou-github" && x.r.envios.includes(s.commit))) return false;
    const passo = abertos(x.m, x.r).find((a) => espera(a.prova, s));
    if (!passo) return false;
    fechar(projetoId, passo.n, s.tipo === "salvou-github" ? s.commit : undefined);
    return true;
  }

  const rodando = new Map<string, Promise<void>>();
  async function conferirAgora(projetoId: string): Promise<void> {
    const x = emCurso(projetoId);
    const projeto = d.projeto(projetoId);
    if (!x || !projeto) return;
    const mesmo = () => {
      const y = emCurso(projetoId);
      return y?.id === x.id && y.r.comecou === x.r.comecou ? y : undefined;
    };
    for (const { n, prova } of abertos(x.m, x.r)) {
      if (prova.tipo !== "arquivo-contem") continue;
      const marca = await acharTexto(projeto.pasta, prova.arquivo, prova.texto);
      const y = mesmo(); // enquanto lia, o aluno pode ter trocado de missão
      if (!y) return;
      if (marca && marca !== y.r.antes[prova.arquivo] && !y.r.feitos[n]) fechar(projetoId, n);
    }
    await conferirValores(projetoId, projeto.pasta, mesmo);
    if (!mesmo() || !abertos(x.m, x.r).some((a) => a.prova.tipo === "salvou-github")) return;
    for (const commit of await envios(projeto.pasta, x.r.envios)) if (mesmo()) sinal(projetoId, { tipo: "salvou-github", commit });
  }
  const chavesDe = (m: Missao) => m.passos.flatMap((p) => (p.prova.tipo === "valor-mudou" ? [p.prova.chave] : []));
  /**
   * `valor-mudou`: só conta mudança feita depois de a missão começar. Constante que ainda não existia é anotada quando
   * aparece (criar não é mudar), e depois de fechar um passo o valor novo vira a referência do próximo.
   */
  async function conferirValores(projetoId: string, pasta: string, mesmo: () => ReturnType<typeof emCurso>): Promise<void> {
    const x = mesmo();
    const chaves = x ? abertos(x.m, x.r).flatMap((a) => (a.prova.tipo === "valor-mudou" ? [a.prova.chave] : [])) : [];
    if (!chaves.length) return;
    const agoraEstao = await valoresDeAjustes(pasta, chaves);
    for (const [chave, valor] of Object.entries(agoraEstao)) {
      const y = mesmo();
      if (!y) return;
      const antes = y.r.valores && Object.hasOwn(y.r.valores, chave) ? y.r.valores[chave] : undefined;
      if (antes === valor) continue;
      progresso.mudar((p) => {
        const dele = p.projetos[projetoId];
        const r = dele.missoes[dele.atual].at(-1)!;
        r.valores = { ...r.valores, [chave]: valor };
      });
      if (antes !== undefined) sinal(projetoId, { tipo: "valor-mudou", chave });
    }
  }

  /** Uma conferência por vez em cada projeto. */
  function conferir(projetoId: string): Promise<void> {
    let r = rodando.get(projetoId);
    if (!r)
      rodando.set(
        projetoId,
        (r = conferirAgora(projetoId)
          .catch((e: Error) => console.error(`[missões] falha ao conferir: ${e.message}`))
          .finally(() => rodando.delete(projetoId))),
      );
    return r;
  }

  // ---------- Começar ----------

  /** O que já existia na pasta não é trabalho desta missão: fica anotado e não fecha passo. */
  async function novoRegistro(m: Missao, pasta: string): Promise<Registro> {
    const antes: Registro["antes"] = {};
    for (const { prova } of m.passos) {
      const marca = prova.tipo === "arquivo-contem" ? await acharTexto(pasta, prova.arquivo, prova.texto) : undefined;
      if (prova.tipo === "arquivo-contem" && marca) antes[prova.arquivo] = marca;
    }
    const jaEnviados = m.passos.some((p) => p.prova.tipo === "salvou-github") ? await envios(pasta) : [];
    const valores = await valoresDeAjustes(pasta, chavesDe(m));
    return { versao: m.versao, comecou: agora(), marcas: m.passos.map(marcaDe), feitos: {}, antes, envios: jaEnviados, ...(Object.keys(valores).length && { valores }) };
  }
  function exigir(missaoId: unknown): Missao {
    const m = d.catalogo.achar(missaoId);
    if (!m) throw new ErroMissao("Este Codey ainda não tem esta missão. Atualize o app e tente de novo.");
    return m;
  }

  /** Antes de o projeto existir no painel: se o app fechar entre uma coisa e outra, o projeto já volta com a missão. */
  async function preparar(pasta: string, missaoId: string): Promise<void> {
    const m = exigir(missaoId);
    const r = await novoRegistro(m, pasta);
    progresso.mudar((p) => void (p.fora[chaveDaPasta(pasta)] = { atual: m.id, mexeu: r.comecou, missoes: { [m.id]: [r] } }));
  }
  function desistir(pasta: string): void {
    progresso.mudar((p) => void delete p.fora[chaveDaPasta(pasta)]);
  }

  /** Começa a missão num projeto que já existe, ou volta a ela se já tinha começado. Nunca zera nada. */
  async function abrirEm(projetoId: string, missaoId: string): Promise<void> {
    const projeto = d.projeto(projetoId);
    if (!projeto) throw new ErroMissao("Projeto não encontrado.");
    const m = exigir(missaoId);
    const novo = progresso.ler().projetos[projetoId]?.missoes[m.id] ? undefined : await novoRegistro(m, projeto.pasta);
    progresso.mudar((p) => {
      const dele = p.projetos[projetoId];
      const mexeu = agora();
      if (dele) Object.assign(dele, { atual: m.id, mexeu });
      const alvo = dele ?? (p.projetos[projetoId] = { atual: m.id, mexeu, missoes: {} });
      if (novo) alvo.missoes[m.id] ??= [novo];
      atualizarVersao(alvo);
    });
    d.aoMudar(projetoId);
    void conferir(projetoId);
  }

  // ---------- Projeto que entra e sai do painel, e missão que mudou de versão ----------

  /**
   * O Codey atualizou e a missão pela metade tem outra versão: começa um registro novo, com os passos que continuam
   * iguais já feitos. O registro antigo fica guardado. Missão terminada não reabre.
   */
  function atualizarVersao(dele: DoProjeto): boolean {
    const registros = dele.missoes[dele.atual];
    const r = registros.at(-1)!;
    const m = d.catalogo.achar(dele.atual);
    if (!m || r.terminou || m.versao === r.versao) return false;
    const livres = r.marcas.flatMap((marca, i) => (r.feitos[i + 1] ? [{ marca, feito: r.feitos[i + 1] }] : []));
    const feitos: Registro["feitos"] = {};
    const marcas = m.passos.map(marcaDe);
    for (const [i, marca] of marcas.entries()) {
      const k = livres.findIndex((x) => x.marca === marca);
      if (k >= 0) feitos[i + 1] = { em: livres[k].feito.em, comGuia: livres.splice(k, 1)[0].feito.comGuia };
    }
    const terminou = marcas.every((_, i) => feitos[i + 1]) && agora();
    registros.push({ versao: m.versao, comecou: r.comecou, marcas, feitos, antes: r.antes, envios: r.envios, ...(r.valores && { valores: r.valores }), ...(terminou && { terminou }) });
    return true;
  }

  /** Projeto aberto no painel, na subida ou recém-criado: acha o progresso dele, mesmo que tenha saído e voltado. */
  function entrou({ id, pasta }: Omit<ProjetoDaMissao, "nome">): void {
    const chave = chaveDaPasta(pasta);
    const { projetos, fora } = progresso.ler();
    const dele = projetos[id] ?? fora[chave];
    if (!dele) return;
    if (projetos[id] && !atualizarVersao(structuredClone(dele))) return;
    progresso.mudar((p: Progresso) => {
      if (!p.projetos[id]) {
        p.projetos[id] = p.fora[chave];
        delete p.fora[chave];
      }
      atualizarVersao(p.projetos[id]);
    });
  }
  /** Saiu do painel: o progresso espera pela mesma pasta. Outro projeto com o mesmo id não o herda. */
  function saiu({ id, pasta }: Omit<ProjetoDaMissao, "nome">): void {
    if (!progresso.ler().projetos[id]) return;
    progresso.mudar((p) => {
      p.fora[chaveDaPasta(pasta)] = p.projetos[id];
      delete p.projetos[id];
    });
    d.aoMudar();
  }

  // ---------- O que os outros leem ----------

  function estado(): EstadoMissoes {
    const { guia, projetos } = progresso.ler();
    const andamentos = Object.entries(projetos).flatMap(([projetoId, dele]) =>
      !d.projeto(projetoId)
        ? []
        : Object.entries(dele.missoes).flatMap(([missao, registros]): Andamento[] => {
            const m = d.catalogo.achar(missao);
            const r = registros.at(-1)!;
            if (!m) return [];
            const todos = m.passos.map((_, i) => i);
            // Parada em outra missão do projeto e a versão mudou: conta certo quando o aluno voltar a ela.
            const feitos = r.terminou ? todos : todos.filter((i) => r.feitos[i + 1]);
            return [{ projetoId, missao, aberta: dele.atual === missao, feitos, atual: todos.find((i) => !feitos.includes(i)) ?? -1, terminou: !!r.terminou, mexeu: dele.mexeu }];
          }),
    );
    return { guia, andamentos };
  }

  return {
    catalogo: d.catalogo,
    estado,
    sinal,
    conferir,
    preparar,
    desistir,
    abrirEm,
    entrou,
    saiu,
    enfileirar: tentarEnfileirar,
    /** O modelo do projeto desta missão já existe neste Codey. */
    disponivel: (id: string): boolean => d.catalogo.semanas.some((s) => s.missoes.some((m) => m.id === id && m.disponivel)),
    /** Projetos com passo esperando prova: os únicos que valem a pena olhar. */
    emAndamento: (): string[] => Object.keys(progresso.ler().projetos).filter((id) => emCurso(id)),
    /** "Já fiz", só nos passos que não dão para medir. */
    marcar(projetoId: string, missaoId: string, n: number): void {
      const x = emCurso(projetoId);
      if (!x || x.id !== missaoId) throw new ErroMissao("Esta missão não está aberta neste projeto.");
      if (x.r.feitos[n]) return;
      if (x.m.passos[n - 1]?.prova.tipo !== "marcou") throw new ErroMissao("Este passo fecha sozinho, quando você fizer.");
      fechar(projetoId, n);
    },
    guia(ligado: boolean): void {
      if (progresso.ler().guia === ligado) return;
      progresso.mudar((p) => void (p.guia = ligado));
    },
    /** Quando a missão aberta começou: versão feita antes dela não é trabalho dela. */
    comecouEm: (projetoId: string): number | undefined => {
      const x = emCurso(projetoId);
      return x && Date.parse(x.r.comecou);
    },
    /** Onde o aluno está, para a tela remota. Passo a partir de 1; sem passo faltando, nada. */
    lugar(projetoId: string): { id: string; versao: number; passo: number } | undefined {
      const x = emCurso(projetoId);
      const falta = x && abertos(x.m, x.r)[0];
      return falta && { id: x.id, versao: x.r.versao, passo: falta.n };
    },
    /** Para "próximo passo", sem IA: o projeto da tela, ou o último em que ele mexeu. */
    agora(naTela?: string): PassoDeAgora | undefined {
      const vivos = Object.entries(progresso.ler().projetos).filter(([id]) => emCurso(id) && d.projeto(id));
      const [id] = vivos.find(([x]) => x === naTela) ?? vivos.sort((a, b) => b[1].mexeu.localeCompare(a[1].mexeu))[0] ?? [];
      if (!id) return undefined;
      const { m, r } = emCurso(id)!;
      const { n } = abertos(m, r)[0];
      return { projetoId: id, projeto: d.projeto(id)!.nome, missao: m.titulo, passo: n, total: m.passos.length, titulo: m.passos[n - 1].titulo, fazer: m.passos[n - 1].fazer };
    },
    /** A primeira missão da trilha que ainda não foi terminada em nenhum projeto. */
    proxima(): Missao | undefined {
      const prontas = new Set(estado().andamentos.filter((a) => a.terminou).map((a) => a.missao));
      return d.catalogo.semanas.flatMap((s) => s.missoes).find((m) => m.disponivel && !prontas.has(m.id));
    },
  };
}
export interface PassoDeAgora {
  projetoId: string;
  projeto: string;
  missao: string;
  passo: number;
  total: number;
  titulo: string;
  fazer: string;
}
export type Motor = ReturnType<typeof criarMotor>;
