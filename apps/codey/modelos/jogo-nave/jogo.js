// O jogo. Um jogo é um laço: ler o que foi apertado, mover, desenhar. Os números vêm do ajustes.js.

const tela = document.getElementById("tela");
const lapis = tela.getContext("2d");
const elemento = (id) => document.getElementById(id);

const ALTURA = 640; // o mundo do jogo tem sempre esta altura
let largura = 480;  // a largura acompanha o formato da tela

// As figuras, na pasta figuras/
const figura = (nome) => Object.assign(new Image(), { src: "figuras/" + nome + ".webp" });
const naveImagem = figura(corDaNave === "lima" ? "nave-lima" : "nave");
const asteroideImagem = figura("asteroide");
const estrelaImagem = figura("estrela");

// ---------- O que muda durante o jogo ----------
let situacao = "inicio"; // "inicio", "jogando", "pausa" ou "fim"
const nave = { x: 240, y: ALTURA - 100, raio: 24 };
let pedras = [];
let estrela = null;
let rastro = [];
let pontos = 0;
let restam = vidas;
let tempo = 0;
let protegida = 0; // segundos sem levar outra batida
const apertado = {};

// Pontinhos do céu
const ceu = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), t: Math.random() * 2 + 1 }));
const movimentoReduzido = matchMedia("(prefers-reduced-motion: reduce)").matches;

// O recorde fica guardado no navegador, quando ele deixa.
let recorde = 0;
try { recorde = Number(localStorage.getItem("recorde-da-nave")) || 0; } catch (erro) { /* sem armazenamento */ }

// ---------- Som (só começa depois de um clique) ----------
let somLigado = false;
let audio = null;
function apito(frequencia, duracao) {
  if (!somLigado) return;
  audio = audio || new AudioContext();
  const nota = audio.createOscillator();
  const volume = audio.createGain();
  nota.frequency.value = frequencia;
  volume.gain.setValueAtTime(0.12, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duracao);
  nota.connect(volume).connect(audio.destination);
  nota.start();
  nota.stop(audio.currentTime + duracao);
}

// ---------- Tamanho da tela ----------
function ajustarTamanho() {
  const caixa = tela.getBoundingClientRect();
  const escala = (caixa.height / ALTURA) * devicePixelRatio;
  tela.width = Math.round(caixa.width * devicePixelRatio);
  tela.height = Math.round(caixa.height * devicePixelRatio);
  largura = caixa.width / (caixa.height / ALTURA);
  lapis.setTransform(escala, 0, 0, escala, 0, 0);
  nave.x = Math.min(nave.x, largura - nave.raio);
}

// ---------- Peças ----------
const sorteio = (minimo, maximo) => minimo + Math.random() * (maximo - minimo);
const novaPedra = (y) => ({ x: sorteio(30, largura - 30), y, raio: sorteio(18, 34), ritmo: sorteio(0.8, 1.3), giro: sorteio(0, 6) });
// Bateu é distância: menor que a soma dos dois raios.
const encostou = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < a.raio + b.raio;

function comecar() {
  situacao = "jogando";
  nave.x = largura / 2;
  pontos = 0;
  tempo = 0;
  restam = vidas;
  protegida = 0;
  estrela = null;
  rastro = [];
  pedras = Array.from({ length: asteroides }, (_, i) => novaPedra(-60 - i * (ALTURA / asteroides)));
  elemento("aviso").hidden = true;
  elemento("pausa").hidden = false;
  mostrarPlacar();
  elemento("pausa").focus({ preventScroll: true });
}

function pausar() {
  if (situacao !== "jogando") return;
  situacao = "pausa";
  mostrarAviso("Pausa", "O jogo está parado.", "Continuar");
}

function continuar() {
  situacao = "jogando";
  elemento("aviso").hidden = true;
  elemento("pausa").focus({ preventScroll: true });
}

function acabar() {
  situacao = "fim";
  const total = Math.floor(pontos);
  const novo = total > recorde;
  recorde = Math.max(recorde, total);
  try { localStorage.setItem("recorde-da-nave", recorde); } catch (erro) { /* sem armazenamento */ }
  elemento("pausa").hidden = true;
  mostrarAviso("Fim de jogo", `Você fez ${total} pontos. ${novo ? "É o seu novo recorde." : "Recorde: " + recorde + "."}`, "Jogar de novo");
}

function mostrarAviso(titulo, texto, botao) {
  elemento("aviso-titulo").textContent = titulo;
  elemento("aviso-texto").textContent = texto;
  elemento("jogar").textContent = botao;
  elemento("aviso").hidden = false;
  elemento("jogar").focus({ preventScroll: true });
}

function mostrarPlacar() {
  elemento("pontos").textContent = Math.floor(pontos);
  const bolinhas = Array.from({ length: vidas }, (_, i) => `<i class="${i < restam ? "" : "perdida"}"></i>`);
  elemento("vidas").innerHTML = bolinhas.join("");
  elemento("vidas").setAttribute("aria-label", `${restam} de ${vidas} vidas`);
}

// ---------- Mover ----------
// delta é o tempo desde o último quadro, em segundos: assim o jogo anda igual em qualquer computador.
function mover(delta) {
  tempo += delta;
  pontos += delta * 10;
  protegida -= delta;

  if (apertado.ArrowLeft || apertado.a) nave.x -= 420 * delta;
  if (apertado.ArrowRight || apertado.d) nave.x += 420 * delta;
  nave.x = Math.max(nave.raio, Math.min(largura - nave.raio, nave.x));

  // A dificuldade cresce, mas tem um teto.
  const agora = velocidade + Math.min(160, tempo * aceleracao);

  for (const pedra of pedras) {
    pedra.y += agora * pedra.ritmo * delta;
    pedra.giro += delta * 0.8;
    if (pedra.y > ALTURA + 50) Object.assign(pedra, novaPedra(-50));
    if (protegida <= 0 && encostou(nave, { x: pedra.x, y: pedra.y, raio: pedra.raio * 0.85 })) {
      restam -= 1;
      protegida = 1.5;
      apito(130, 0.3);
      Object.assign(pedra, novaPedra(-50));
      mostrarPlacar();
      if (restam === 0) return acabar();
    }
  }

  if (estrelas) {
    if (!estrela && Math.random() < delta * 0.5) estrela = { x: sorteio(30, largura - 30), y: -40, raio: 22 };
    if (estrela) {
      estrela.y += agora * 0.8 * delta;
      if (encostou(nave, estrela)) {
        pontos += 50;
        estrela = null;
        apito(880, 0.18);
      } else if (estrela.y > ALTURA + 40) estrela = null;
    }
  }

  rastro.unshift({ x: nave.x, y: nave.y + 48 });
  rastro.length = Math.min(rastro.length, 14);
  for (const ponto of rastro) ponto.y += 220 * delta;
  elemento("pontos").textContent = Math.floor(pontos);
}

// ---------- Desenhar ----------
function figuraNoMeio(imagem, x, y, altura, giro = 0) {
  if (!imagem.complete || !imagem.naturalWidth) return;
  const larguraDela = (altura * imagem.naturalWidth) / imagem.naturalHeight;
  lapis.save();
  lapis.translate(x, y);
  lapis.rotate(giro);
  lapis.drawImage(imagem, -larguraDela / 2, -altura / 2, larguraDela, altura);
  lapis.restore();
}

function desenhar() {
  const fundo = lapis.createLinearGradient(0, 0, 0, ALTURA);
  fundo.addColorStop(0, "#140e38");
  fundo.addColorStop(1, "#3a1f9e");
  lapis.fillStyle = fundo;
  lapis.fillRect(0, 0, largura, ALTURA);

  lapis.fillStyle = "#ffffff90";
  const desce = movimentoReduzido ? 0 : tempo * 30;
  for (const s of ceu) lapis.fillRect(s.x * largura, (s.y * ALTURA + desce * s.t) % ALTURA, s.t, s.t);

  lapis.fillStyle = corDoRastro;
  rastro.forEach((ponto, i) => {
    lapis.globalAlpha = 0.8 * (1 - i / rastro.length);
    lapis.beginPath();
    lapis.arc(ponto.x, ponto.y, 10 * (1 - i / rastro.length) + 2, 0, Math.PI * 2);
    lapis.fill();
  });
  lapis.globalAlpha = 1;

  for (const pedra of pedras) figuraNoMeio(asteroideImagem, pedra.x, pedra.y, pedra.raio * 2.3, pedra.giro);
  if (estrela) figuraNoMeio(estrelaImagem, estrela.x, estrela.y, 46);

  // Depois de uma batida, a nave pisca.
  lapis.globalAlpha = protegida > 0 && Math.floor(protegida * 10) % 2 ? 0.3 : 1;
  figuraNoMeio(naveImagem, nave.x, nave.y, 110);
  lapis.globalAlpha = 1;
}

// ---------- O laço ----------
let anterior = performance.now();
function quadro(agora) {
  const delta = Math.min(0.05, (agora - anterior) / 1000);
  anterior = agora;
  if (situacao === "jogando") mover(delta);
  desenhar();
  requestAnimationFrame(quadro);
}

// ---------- Controles ----------
elemento("jogar").addEventListener("click", () => (situacao === "pausa" ? continuar() : comecar()));
elemento("pausa").addEventListener("click", pausar);
elemento("som").addEventListener("click", () => {
  somLigado = !somLigado;
  elemento("som").setAttribute("aria-pressed", somLigado);
  apito(660, 0.12);
});

addEventListener("keydown", (e) => {
  const tecla = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  apertado[tecla] = true;
  if (tecla.startsWith("Arrow")) e.preventDefault();
  if (tecla === "p" || tecla === "Escape") situacao === "pausa" ? continuar() : pausar();
});
addEventListener("keyup", (e) => (apertado[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false));

// Toque e mouse: a nave anda junto com o dedo, sem ficar embaixo dele.
let ultimoToque = null;
tela.addEventListener("pointerdown", (e) => {
  ultimoToque = e.clientX;
  tela.setPointerCapture(e.pointerId);
});
tela.addEventListener("pointermove", (e) => {
  if (ultimoToque === null || situacao !== "jogando") return;
  nave.x += ((e.clientX - ultimoToque) * ALTURA) / tela.clientHeight;
  ultimoToque = e.clientX;
});
tela.addEventListener("pointerup", () => (ultimoToque = null));
tela.addEventListener("pointercancel", () => (ultimoToque = null));

// Saiu da janela ou trocou de aba: pausa em vez de perder sozinho.
document.addEventListener("visibilitychange", () => document.hidden && pausar());
addEventListener("blur", () => {
  for (const tecla in apertado) apertado[tecla] = false;
  pausar();
});

addEventListener("resize", ajustarTamanho);
ajustarTamanho();
nave.x = largura / 2;
mostrarPlacar();
elemento("aviso-titulo").textContent = nomeDoJogo;
elemento("aviso-texto").textContent = "Desvie dos asteroides" + (estrelas ? " e pegue as estrelas." : ".");
requestAnimationFrame(quadro);
