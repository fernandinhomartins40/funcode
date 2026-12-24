// O que a página faz. Coloca os ajustes na tela e responde ao botão.

const elemento = (id) => document.getElementById(id);

document.documentElement.style.setProperty("--destaque", corDeDestaque);
document.documentElement.dataset.tema = tema;
document.title = titulo;
elemento("titulo").textContent = titulo;
elemento("frase").textContent = frase;
elemento("botao").textContent = textoDoBotao;
elemento("lista").hidden = !mostrarLista;

// Troque as ideias pelas suas.
const ideias = [
  "Conte uma história em três frases.",
  "Coloque uma foto sua.",
  "Faça uma lista das cinco coisas que você mais gosta.",
  "Peça a alguém para abrir a página e dizer o que entendeu."
];
let proxima = 0;

elemento("botao").addEventListener("click", () => {
  elemento("ideia").textContent = ideias[proxima];
  proxima = (proxima + 1) % ideias.length; // depois da última, volta à primeira
});
