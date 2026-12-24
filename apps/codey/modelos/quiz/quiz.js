// O quiz. Guarda onde você está (atual) e quantos acertou, e troca o que aparece na tela.

const elemento = (id) => document.getElementById(id);
document.documentElement.style.setProperty("--principal", corPrincipal);

let fila = [];     // as perguntas desta rodada
let atual = 0;     // a contagem começa no zero
let acertos = 0;
let relogio = null;

function mostrarTela(qual) {
  for (const id of ["inicio", "pergunta", "fim"]) elemento(id).hidden = id !== qual;
}

function comecar() {
  fila = [...perguntas];
  if (embaralhar) fila.sort(() => Math.random() - 0.5);
  atual = 0;
  acertos = 0;
  mostrarTela("pergunta");
  mostrar();
}

function mostrar() {
  const pergunta = fila[atual];
  elemento("conta").textContent = `Pergunta ${atual + 1} de ${fila.length}`;
  elemento("placar").textContent = `${acertos * pontosPorAcerto} pontos`;
  elemento("progresso").style.width = `${(atual / fila.length) * 100}%`;
  elemento("texto").textContent = pergunta.texto;
  elemento("retorno").textContent = "";
  elemento("proxima").hidden = true;

  elemento("opcoes").replaceChildren(
    ...pergunta.opcoes.map((opcao, numero) => {
      const botao = document.createElement("button");
      botao.type = "button";
      botao.textContent = opcao;
      botao.addEventListener("click", () => responder(numero));
      return botao;
    })
  );
  elemento("texto").focus({ preventScroll: true });
  contarTempo();
}

function contarTempo() {
  clearInterval(relogio);
  elemento("tempo").textContent = "";
  if (segundosPorPergunta <= 0) return;
  let restam = segundosPorPergunta;
  elemento("tempo").textContent = `${restam} segundos`;
  relogio = setInterval(() => {
    restam -= 1;
    elemento("tempo").textContent = `${restam} segundos`;
    if (restam <= 0) responder(-1); // o tempo acabou
  }, 1000);
}

function responder(numero) {
  clearInterval(relogio);
  const pergunta = fila[atual];
  const acertou = numero === pergunta.certa; // === compara; um = só guarda
  if (acertou) acertos += 1;

  const botoes = [...elemento("opcoes").children];
  botoes.forEach((botao) => (botao.disabled = true));
  if (numero >= 0) botoes[numero].classList.add(acertou ? "certa" : "errada");
  if (mostrarResposta) botoes[pergunta.certa].classList.add("certa");

  elemento("placar").textContent = `${acertos * pontosPorAcerto} pontos`;
  elemento("retorno").textContent = acertou ? "Você acertou." : numero < 0 ? "O tempo acabou." : "Não foi dessa vez.";
  elemento("proxima").textContent = atual + 1 < fila.length ? "Próxima" : "Ver o resultado";
  elemento("proxima").hidden = false;
  elemento("proxima").focus({ preventScroll: true });
}

function seguinte() {
  atual += 1;
  if (atual < fila.length) return mostrar();
  mostrarTela("fim");
  elemento("resultado").textContent = `Você fez ${acertos * pontosPorAcerto} pontos`;
  elemento("detalhe").textContent = `Acertou ${acertos} de ${fila.length}.`;
  elemento("resultado").focus({ preventScroll: true });
}

elemento("titulo").textContent = tituloDoQuiz;
elemento("resumo").textContent = `${perguntas.length} perguntas. Cada acerto vale ${pontosPorAcerto} pontos.`;
elemento("comecar").addEventListener("click", comecar);
elemento("proxima").addEventListener("click", seguinte);
elemento("de-novo").addEventListener("click", comecar);
// As teclas 1, 2, 3... também escolhem.
addEventListener("keydown", (e) => {
  const botao = elemento("opcoes").children[Number(e.key) - 1];
  if (botao && !elemento("pergunta").hidden && !botao.disabled) botao.click();
});
