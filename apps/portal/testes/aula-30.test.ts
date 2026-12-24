// Trinta celulares de verdade (30 contas, o mesmo código de consulta da tela) numa aula em que o professor avança,
// volta, abre votação, parte da sala fica sem internet e o professor reabre em outro navegador.
// Curto na checagem (cerca de 40 s). Longo, com 4 minutos: pnpm --filter @funcode/portal aula:longa
import { afterAll, beforeAll, expect, test } from "vitest";
import { lerConteudo } from "@funcode/db/conteudo";
import { criarConsulta, INTERVALO_DO_CELULAR, type Situacao } from "../src/components/aula/conexao";
import type { EstadoDoAluno } from "../src/components/aula/tipos";
import { montarTurma, type Navegador } from "./aula-apoio";

const LONGA = process.env.MODE === "longa";
const DURACAO_MS = (LONGA ? 240 : 30) * 1000;
/** Tempo entre um comando do professor e o seguinte. */
const PASSO_MS = LONGA ? 7000 : 4000;
const QUEDA_MS = LONGA ? 20_000 : 7000;
const CELULARES = 30;

let t: Awaited<ReturnType<typeof montarTurma>>;
beforeAll(async () => {
  t = await montarTurma(CELULARES);
});
afterAll(() => t?.parar());

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Espera a condição valer, até o limite. Devolve se valeu. */
async function ate(vale: () => boolean, limite = 10_000) {
  const fim = performance.now() + limite;
  while (!vale() && performance.now() < fim) await dormir(100);
  return vale();
}
const percentil = (v: number[], p: number) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor((v.length * p) / 100))] ?? 0;

type Pedido = { ms: number; status: number; bytes: number };

test(
  `${CELULARES} celulares acompanham sem erro e o professor retoma em outro navegador`,
  async () => {
    const pedidos: Pedido[] = [];
    const inesperados: string[] = [];
    let semRedeDePropósito = 0;
    const roteiro = lerConteudo()[0]!.roteiro;

    type Aparelho = { i: number; navegador: Navegador; caiu: boolean; estado: EstadoDoAluno | null; situacao: Situacao; chegou: Map<string, number>; consulta: ReturnType<typeof criarConsulta<EstadoDoAluno>> };
    const celulares: Aparelho[] = [];
    for (const [i, a] of t.alunos.entries()) {
      const navegador = await t.entrar(a.email);
      const c: Aparelho = { i, navegador, caiu: false, estado: null, situacao: "ligada", chegou: new Map(), consulta: null as unknown as Aparelho["consulta"] };
      c.consulta = criarConsulta<EstadoDoAluno>(
        {
          buscar: async (url, init) => {
            if (c.caiu) {
              semRedeDePropósito++;
              throw new Error("sem rede");
            }
            const inicio = performance.now();
            const r = await navegador.pedir(url, init);
            const corpo = await r.arrayBuffer();
            pedidos.push({ ms: performance.now() - inicio, status: r.status, bytes: corpo.byteLength });
            if (r.status !== 200 && r.status !== 304) inesperados.push(`celular ${i}: ${r.status}`);
            return new Response(r.status === 304 ? null : corpo, { status: r.status, headers: r.headers });
          },
          // Três com a aba escondida: continuam certos, perguntando menos.
          visivel: () => i % 10 !== 9,
          sortear: Math.random,
          agendar: (f, ms) => setTimeout(f, ms),
          cancelar: (x) => clearTimeout(x as NodeJS.Timeout),
        },
        {
          url: () => `/api/aula/${t.encontro}`,
          intervalo: INTERVALO_DO_CELULAR,
          escondida: 8000,
          aoReceber: (e) => {
            c.estado = e;
            if (e.situacao === "ao-vivo" && !c.chegou.has(`${e.passo}`)) c.chegou.set(`${e.passo}`, performance.now());
          },
          aoMudarSituacao: (s) => (c.situacao = s),
        },
      );
      celulares.push(c);
    }

    let professor = await t.entrar("prof@exemplo.test");
    let mandar = t.comandoDe(professor);
    let estado = await mandar({ acao: "comecar", semana: 1 });
    const sessao: string = estado.sessao;
    // Cada um abre a tela em um instante diferente, como na sala.
    for (const c of celulares) void dormir(Math.random() * 2000).then(() => c.consulta.ligar());
    await dormir(3000);

    const atrasos: number[] = [];
    const voltas: number[] = [];
    let passo = 1;
    let votos = 0;
    let comandos = 0;
    let reaberturas = 0;
    let quedas = 0;
    const fim = performance.now() + DURACAO_MS;

    /** Vai para um slide e mede em quanto tempo cada celular visível e com internet o mostrou. */
    async function ir(para: number) {
      for (const c of celulares) c.chegou.delete(`${para}`);
      const inicio = performance.now();
      estado = await mandar({ acao: "ir", sessao, de: passo, para });
      expect(estado.passo).toBe(para);
      passo = para;
      comandos++;
      const espera = dormir(PASSO_MS);
      await ate(() => celulares.every((c) => c.caiu || c.i % 10 === 9 || c.chegou.has(`${para}`)));
      await espera;
      for (const c of celulares) if (!c.caiu && c.i % 10 !== 9 && c.chegou.has(`${para}`)) atrasos.push(c.chegou.get(`${para}`)! - inicio);
      const atrasados = celulares.filter((c) => !c.caiu && c.i % 10 !== 9 && !c.chegou.has(`${para}`));
      expect(atrasados.map((c) => c.i), `não viram o slide ${para}`).toEqual([]);
    }

    async function votacao() {
      await mandar({ acao: "abrir-votacao", sessao, passo });
      comandos++;
      await dormir(Math.max(PASSO_MS, 4200));
      const votantes = celulares.filter((c) => !c.caiu && c.estado?.situacao === "ao-vivo" && c.estado.votacao?.situacao === "aberta");
      expect(votantes.length).toBeGreaterThanOrEqual(15);
      const respostas = await Promise.all(votantes.map((c) => c.navegador.json(`/api/aula/${t.encontro}/voto`, { sessao, passo, opcao: c.i % 3 })));
      expect(respostas.map((r) => r.status)).toEqual(votantes.map(() => 200));
      votos += votantes.length;
      // Todos tentam de novo: nenhum voto a mais.
      const repetidas = await Promise.all(votantes.slice(0, 5).map((c) => c.navegador.json(`/api/aula/${t.encontro}/voto`, { sessao, passo, opcao: 0 })));
      expect(repetidas.map((r) => r.status)).toEqual([409, 409, 409, 409, 409]);
      estado = await mandar({ acao: "encerrar-votacao", sessao, passo });
      comandos++;
      const v = estado.votacoes.find((x: { passo: number }) => x.passo === passo);
      expect(v.totais.reduce((a: number, b: number) => a + b, 0)).toBe(votantes.length);
      const fechada = (c: Aparelho) => c.estado?.situacao === "ao-vivo" && c.estado.votacao?.situacao === "encerrada";
      await ate(() => celulares.every((c) => c.caiu || c.i % 10 === 9 || fechada(c)));
      await dormir(PASSO_MS / 2);
      for (const c of celulares) if (!c.caiu && c.i % 10 !== 9) expect(c.estado, `celular ${c.i}`).toMatchObject({ votacao: { situacao: "encerrada", votos: votantes.length } });
    }

    async function quedaDeInternet() {
      const fora = celulares.filter((c) => c.i % 3 === 0);
      for (const c of fora) c.caiu = true;
      quedas++;
      await dormir(QUEDA_MS);
      expect(fora.filter((c) => c.situacao !== "sem-rede" && c.i % 10 !== 9).map((c) => c.i)).toEqual([]);
      await ir(passo + 1);
      const volta = performance.now();
      for (const c of fora) {
        c.caiu = false;
        c.chegou.delete(`${passo}`);
        c.estado = null;
      }
      const esperados = fora.filter((c) => c.i % 10 !== 9);
      // Sem o aviso de "voltou" do navegador: a própria consulta tem de se recuperar.
      while (!esperados.every((c) => c.situacao === "ligada" && c.chegou.has(`${passo}`))) {
        expect(performance.now() - volta).toBeLessThan(15_000);
        await dormir(100);
      }
      for (const c of esperados) voltas.push(c.chegou.get(`${passo}`)! - volta);
    }

    async function reabrirEmOutroNavegador() {
      // O navegador antigo some sem aviso; nada é encerrado.
      professor = await t.entrar("prof@exemplo.test");
      mandar = t.comandoDe(professor);
      estado = await (await professor.pedir(`/api/aula/${t.encontro}/professor`)).json();
      expect(estado).toMatchObject({ situacao: "ao-vivo", sessao, passo });
      const retomada = await mandar({ acao: "comecar", semana: 1 });
      expect([retomada.sessao, retomada.passo]).toEqual([sessao, passo]);
      reaberturas++;
    }

    const proximaVotacao = () => roteiro.findIndex((s, i) => i + 1 > passo && s.votacao) + 1;
    let volta = 0;
    while (performance.now() < fim || !(quedas && reaberturas && votos)) {
      volta++;
      if (volta === 1) await ir(2);
      else if (volta === 2) {
        const alvo = proximaVotacao();
        await ir(alvo);
        await votacao();
      } else if (volta === 3) await quedaDeInternet();
      else if (volta === 4) {
        await reabrirEmOutroNavegador();
        await ir(passo - 1);
      } else if (volta % 5 === 0 && proximaVotacao()) {
        await ir(proximaVotacao());
        await votacao();
      } else if (volta % 7 === 0) await ir(passo - 1);
      else if (volta % 11 === 0) await quedaDeInternet();
      else await ir(Math.min(passo + 1, roteiro.length));
    }

    await dormir(9000);
    for (const c of celulares) c.consulta.desligar();
    await dormir(300);

    const ms = pedidos.map((p) => p.ms);
    const cheias = pedidos.filter((p) => p.status === 200).map((p) => p.bytes);
    const numeros = {
      modo: LONGA ? "longo" : "curto",
      segundos: Math.round(DURACAO_MS / 1000),
      celulares: CELULARES,
      comandos,
      pedidos: pedidos.length,
      semMudanca304: pedidos.filter((p) => p.status === 304).length,
      erros: inesperados.length,
      falhasDeRedeProvocadas: semRedeDePropósito,
      votos,
      tempoMedianoMs: Math.round(percentil(ms, 50)),
      tempoP95Ms: Math.round(percentil(ms, 95)),
      tempoMaximoMs: Math.round(Math.max(...ms)),
      respostaMedianaBytes: percentil(cheias, 50),
      respostaMaiorBytes: Math.max(...cheias),
      atrasoMedianoMs: Math.round(percentil(atrasos, 50)),
      atrasoP95Ms: Math.round(percentil(atrasos, 95)),
      atrasoMaximoMs: Math.round(Math.max(...atrasos)),
      voltaDaRedeMaximaMs: Math.round(Math.max(...voltas)),
    };
    console.log(JSON.stringify(numeros));

    expect(inesperados).toEqual([]);
    expect(await t.banco.voto.count()).toBe(votos);
    expect(await t.banco.liveSession.count()).toBe(1);
    // Todo mundo, inclusive as abas escondidas, termina no mesmo slide do professor.
    expect(celulares.map((c) => (c.estado?.situacao === "ao-vivo" ? c.estado.passo : null))).toEqual(celulares.map(() => passo));
    expect(numeros.respostaMaiorBytes).toBeLessThan(5000);
    expect(numeros.atrasoP95Ms).toBeLessThan(6000);
  },
  DURACAO_MS + 120_000,
);
