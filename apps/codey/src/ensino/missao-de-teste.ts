// Uma missão de jogo com os quatro jeitos de fechar um passo, só para os testes (o curso ainda não tem a semana 7).
import type { Missao } from "./tipos.js";

export const MISSAO_DE_TESTE: Missao = {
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
