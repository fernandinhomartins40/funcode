// MISSÃO DE EXEMPLO. Só serve para mostrar as telas: nada daqui é conferido nem gravado.
// Pontos de encaixe: a E1 troca MISSAO_EXEMPLO pela missão carregada e o passo atual pelo progresso guardado;
// a E2 troca PAINEL_EXEMPLO e VALORES_EXEMPLO pelo painel.json e o ajustes.js do projeto;
// a E3 troca EXERCICIOS_EXEMPLO pelos exercícios do conteúdo (os ids da missão apontam para eles).
import type { Exercicio, Missao, Painel } from "./tipos.js";

export const MISSAO_EXEMPLO: Missao = {
  id: "s07-m1",
  versao: 1,
  titulo: "Sua nave no espaço",
  modelo: "jogo-nave",
  passos: [
    {
      titulo: "Jogue uma vez",
      fazer: "Aperte Jogar. Use as setas do teclado ou arraste a nave.",
      porque: "Conhecer o jogo antes de mudar evita pedir às cegas.",
      dica: "Depois de apertar Jogar, o teclado já está no jogo. Esc para.",
      pedidoPronto: null,
      prova: { tipo: "abriu", onde: "projeto" },
    },
    {
      titulo: "Mude a velocidade",
      fazer: "No Painel, mexa em Velocidade e jogue de novo.",
      porque: "Um número no código decide como o jogo se comporta.",
      dica: "Procure o controle Velocidade.",
      pedidoPronto: null,
      prova: { tipo: "valor-mudou", chave: "velocidade" },
    },
    {
      titulo: "Ache a linha",
      fazer: "Abra Código e procure a linha marcada com o que você mudou.",
      porque: "O controle do Painel só escreve nessa linha. Você pode escrever direto nela.",
      dica: "A linha começa com export const velocidade.",
      pedidoPronto: null,
      prova: { tipo: "abriu", onde: "codigo" },
    },
    {
      titulo: "Peça estrelas",
      fazer: "Peça para a IA colocar estrelas que valem pontos.",
      porque: "Um pedido bom diz o que criar, para quem e como conferir.",
      dica: "Copie o pedido pronto e troque o que quiser antes de enviar.",
      pedidoPronto: "Coloque estrelas que caem junto com os asteroides. Cada estrela pega vale 10 pontos. Pronto quando o placar somar os pontos.",
      prova: { tipo: "arquivo-contem", arquivo: "jogo.js", texto: "estrela" },
    },
    {
      titulo: "Salve no GitHub",
      fazer: "Salve a versão que funciona na sua conta do GitHub.",
      porque: "Com uma versão salva, dá para voltar quando algo quebrar.",
      dica: "O botão de salvar chega em uma próxima versão do Codey.",
      pedidoPronto: null,
      prova: { tipo: "salvou-github" },
    },
  ],
  exercicios: ["s07-e1", "s07-e2", "s07-e3", "s07-e4"],
};

export const PAINEL_EXEMPLO: Painel = {
  versao: 1,
  controles: [
    { chave: "velocidade", rotulo: "Velocidade", explicacao: "Quantos pontos da tela um asteroide desce por segundo.", tipo: "numero", minimo: 60, maximo: 320, passo: 10 },
    { chave: "asteroides", rotulo: "Asteroides", explicacao: "Quantos asteroides ficam na tela ao mesmo tempo.", tipo: "numero", minimo: 2, maximo: 10, passo: 1 },
    { chave: "corDoRastro", rotulo: "Cor do rastro", explicacao: "A cor do fogo que sai da nave.", tipo: "cor" },
  ],
};

export type Valores = { velocidade: number; asteroides: number; corDoRastro: string };
export const VALORES_EXEMPLO: Valores = { velocidade: 120, asteroides: 5, corDoRastro: "#c9fa45" };

/** As linhas do ajustes.js do exemplo, uma por controle. */
export const linhasDeAjustes = (v: Valores): { chave: keyof Valores; texto: string }[] =>
  (Object.keys(VALORES_EXEMPLO) as (keyof Valores)[]).map((chave) => ({ chave, texto: `export const ${chave} = ${JSON.stringify(v[chave])};` }));

export const EXERCICIOS_EXEMPLO: Exercicio[] = [
  {
    id: "s07-e1",
    versao: 1,
    tipo: "caca-ao-erro",
    enunciado: "O jogo acaba assim que começa, mesmo sem batida. Qual linha está errada?",
    codigo: "for (const a of asteroides) {\n  if (!bateu(nave, a)) {\n    fimDeJogo();\n  }\n}",
    linhaErrada: 2,
    dica: "Leia a condição em voz alta. O ponto de exclamação quer dizer não.",
    explicacao: "O ! inverte a pergunta: o jogo acabava quando a nave não batia. Sem ele, só acaba na batida.",
  },
  {
    id: "s07-e2",
    versao: 1,
    tipo: "preveja-o-resultado",
    enunciado: "Quantos pontos aparecem no fim?",
    codigo: "let pontos = 0;\nfor (let estrela = 0; estrela < 3; estrela++) {\n  pontos = pontos + 10;\n}\nconsole.log(pontos);",
    opcoes: ["10", "30", "40"],
    correta: "30",
    dica: "Conte quantas vezes o trecho dentro das chaves roda: estrela vale 0, depois 1, depois 2.",
    explicacao: "O trecho roda três vezes e soma 10 em cada uma. Com estrela valendo 3, o laço para.",
  },
  {
    id: "s07-e3",
    versao: 1,
    tipo: "complete",
    enunciado: "Os asteroides precisam descer. O que entra na lacuna?",
    codigo: "for (const a of asteroides) {\n  a.y = a.y ____ velocidade * tempo;\n}",
    opcoes: ["+", "-", "="],
    correta: "+",
    dica: "Na tela, o y cresce de cima para baixo.",
    explicacao: "Somar ao y leva o asteroide para baixo. Com menos, ele subiria.",
  },
  {
    id: "s07-e4",
    versao: 1,
    tipo: "ordene",
    enunciado: "Coloque em ordem o ciclo de um pedido para a IA.",
    itens: ["Pedir o que você quer", "Ler o plano antes de começar", "Deixar a IA criar", "Testar no jogo", "Salvar a versão"],
    dica: "Antes de a IA mexer em qualquer arquivo, existe uma conferência.",
    explicacao: "Pedir, planejar, criar, testar e salvar. É o ciclo que o anel da esfera mostra.",
  },
];
