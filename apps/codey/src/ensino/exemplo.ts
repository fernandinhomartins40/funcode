// EXERCÍCIOS DE EXEMPLO. Só servem para mostrar a tela: nada daqui é conferido nem gravado.
// Ponto de encaixe: a E3 troca EXERCICIOS_EXEMPLO pelos exercícios do conteúdo (os ids da missão apontam para eles).
import type { Exercicio } from "./tipos.js";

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
