(() => {
const $ = i => document.getElementById(i);
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- dados da página (trocar aqui; ver docs/LANDING.md) ---------- */
const ETAPAS = [
  { img: 'notebook', alt: 'Notebook com um editor de código', sem: 'Semanas 1 a 3', t: 'Começar e publicar', r: 'Sua primeira página no ar e um quiz que você sabe consertar quando quebra.',
    w: ['Primeiro projeto salvo no GitHub', 'Do seu computador para a internet', 'Pensar em passos e achar o erro'] },
  { img: 'editor', alt: 'Janela de um editor de código', sem: 'Semanas 4 a 6', t: 'Criar aplicativos', r: 'Um aplicativo com login, que guarda os dados de cada pessoa em segurança.',
    w: ['Telas que respondem ao toque', 'Login e banco de dados', 'Cada um só vê o que é seu'] },
  { img: 'monitor', alt: 'Monitor mostrando um mundo em 3D', sem: 'Semanas 7 a 9', t: 'Criar jogos', r: 'Um jogo completo em 2D ou 3D, com fases, placar e gente de verdade testando.',
    w: ['Primeiro jogo em 2D', 'Um mundo em 3D para explorar', 'Placar online e testes com jogadores'] },
  { img: 'foguete', alt: 'Foguete roxo e verde', sem: 'Semanas 10 a 12', t: 'Cuidar do seu servidor', r: 'Seu projeto final em um servidor seu, com domínio próprio e atualização automática.',
    w: ['Como um sistema funciona por dentro', 'Servidor, domínio e cadeado de segurança', 'Atualização automática e apresentação'] }
];
const CIDADES = [
  { n: 'Palmital', d: 'Terças, 19h. Começa em 9 de março', v: '12 vagas', b: 'Garantir vaga' },
  { n: 'Assis', d: 'Turma em formação', v: '8 na lista', b: 'Entrar na lista' },
  { n: 'Outra cidade', d: 'A lista mostra onde abrir a próxima', v: '', b: 'Pedir na minha cidade' }
];
const PASSOS = [
  ['Pedir', 'espera', 'Diga o que muda, quando muda e até onde. Vale escrever ou falar.'],
  ['Planejar', 'pensa', 'O Codey lê o projeto e mostra os passos. Você tira o que não pediu.'],
  ['Criar', 'pensa', 'Com o seu ok, ele muda os arquivos e marca cada linha que mexeu.'],
  ['Testar', 'pensa', 'Ele confere se tudo ainda funciona. Se falhar, vocês leem o erro juntos.'],
  ['Salvar', 'fala', 'A versão vai para o seu GitHub. Se algo quebrar amanhã, você volta para ela.']
];
/* cada pedido muda o jogo de verdade, e mostra a linha que mudou */
const PEDIDOS = [
  { k: 'rapido', t: 'Deixa os asteroides mais rápidos', on: 'Troquei a velocidade de 130 para 230. Um número decide se o jogo é calmo ou difícil.', off: 'Voltei a velocidade para 130.' },
  { k: 'estrela', t: 'Coloca estrelas que valem 10 pontos', on: 'Criei uma estrela que cai. Quando a nave encosta nela, o placar soma 10.', off: 'Tirei as estrelas do jogo.' },
  { k: 'escudo', t: 'Me dá um escudo contra uma batida', on: 'Agora a primeira batida gasta o escudo. Só a segunda acaba o jogo.', off: 'Sem escudo: bateu, acabou.' },
  { k: 'neon', t: 'Muda a cor da nave para verde-limão', on: 'Cor, para o computador, também é um código: #C9FA45.', off: 'A nave voltou a ser branca.' }
];

/* ---------- blocos montados por dados ---------- */
$('etapas').innerHTML = ETAPAS.map(e => `<li><div class="porta"><img src="img/${e.img}.webp" alt="${e.alt}" loading="lazy"></div><div><p class="sem">${e.sem}</p><h3>${e.t}</h3><p class="res">${e.r}</p><ul class="semanas">${e.w.map((w, i) => `<li><b>Semana ${ETAPAS.indexOf(e) * 3 + i + 1}</b><span>${w}</span></li>`).join('')}</ul></div></li>`).join('');
$('cidades').insertAdjacentHTML('beforeend', CIDADES.map((c, i) => `<label class="cid"><input type="radio" name="cid" value="${i}"${i ? '' : ' checked'}><span><b>${c.n}</b><small>${c.d}</small></span><em>${c.v}</em></label>`).join(''));
const cidade = () => CIDADES[document.querySelector('[name=cid]:checked').value];
$('cidades').onchange = () => { $('vaga').textContent = cidade().b; };
const avisa = t => { $('aviso-p').textContent = t; $('aviso').showModal(); };
$('vaga').onclick = () => { const c = cidade(); avisa(`Você escolheu o curso presencial${c.v ? ' em ' + c.n : ', em uma cidade nova'}. Este site ainda está em preparação, então nenhum dado foi enviado.`); };
$('online').onclick = () => avisa('Você escolheu o curso só online. Este site ainda está em preparação, então nenhum dado foi enviado.');
const menu = v => { $('menu').classList.toggle('on', v); $('abre').setAttribute('aria-expanded', v); };
$('abre').onclick = () => menu(!$('menu').classList.contains('on'));
$('menu').onclick = e => { if (e.target.closest('a')) menu(false); };
addEventListener('keydown', e => { if (e.key === 'Escape' && $('menu').classList.contains('on')) { menu(false); $('abre').focus(); } });

/* ---------- jogo ---------- */
const cv = $('jogo'), g = cv.getContext('2d'), W = 720, A = 450, NY = 378;
const dpr = Math.min(2, devicePixelRatio || 1); cv.width = W * dpr; cv.height = A * dpr; g.scale(dpr, dpr);
const liga = { rapido: false, estrela: false, escudo: false, neon: false };
const ceu = [...Array(70)].map(() => [Math.random() * W, Math.random() * A, Math.random() * 2 + .5]);
const pedra = y => ({ x: 30 + Math.random() * (W - 60), y, r: 17 + Math.random() * 18, f: .75 + Math.random() * .7, a: Math.random() * 6 });
let x = W / 2, pontos = 0, recorde = 0, jogando = false, antes = 0, estrela = null, escudo = false, imune = 0, marca = '';
let pedras = [[120, 90], [300, 190], [470, 80], [610, 230], [200, 300]].map(([a, b]) => ({ ...pedra(b), x: a }));
const tecla = {};
/* figuras do jogo: nave do kit da marca; asteroide, estrela e nave lima geradas no mesmo estilo */
const FIG = {};
for (const n of ['nave', 'nave-lima', 'asteroide', 'estrela']) { const i = new Image(); i.onload = () => { FIG[n] = i; if (!jogando) pinta(); }; i.src = `img/${n}.webp`; }
const figura = (n, X, Y, alt, a = 0) => { const i = FIG[n]; if (!i) return; const l = alt * i.naturalWidth / i.naturalHeight; g.save(); g.translate(X, Y); g.rotate(a); g.drawImage(i, -l / 2, -alt / 2, l, alt); g.restore(); };
const pinta = () => {
  const f = g.createLinearGradient(0, 0, 0, A); f.addColorStop(0, '#2a1574'); f.addColorStop(1, '#6339F5'); g.fillStyle = f; g.fillRect(0, 0, W, A);
  g.fillStyle = '#ffffffb0'; for (const s of ceu) g.fillRect(s[0], s[1], s[2], s[2]);
  for (const p of pedras) figura('asteroide', p.x, p.y, p.r * 2.3, p.a);
  if (liga.estrela) jogando && estrela ? figura('estrela', estrela.x, estrela.y, 50) : !jogando && figura('estrela', 390, 285, 50);
  g.globalAlpha = jogando && imune > 0 && Math.floor(imune * 12) % 2 ? .35 : 1;
  figura(liga.neon ? 'nave-lima' : 'nave', x, NY, 112); g.globalAlpha = 1;
  if (liga.escudo && (!jogando || escudo)) { g.strokeStyle = '#C9FA45'; g.lineWidth = 3; g.beginPath(); g.arc(x, NY, 62, 0, 7); g.stroke(); }
};
const acaba = () => {
  jogando = false; recorde = Math.max(recorde, Math.floor(pontos)); $('pontos').textContent = `Bateu com ${Math.floor(pontos)} pontos`; $('recorde').textContent = `Recorde: ${recorde}`;
  $('jogar').textContent = 'Jogar de novo'; $('jogar').hidden = false; pinta();
};
const quadro = t => {
  if (!jogando) return;
  const d = Math.min(.05, (t - antes) / 1000); antes = t; imune -= d; pontos += d * 5;
  if (tecla.ArrowLeft) x -= 380 * d; if (tecla.ArrowRight) x += 380 * d; x = Math.max(34, Math.min(W - 34, x));
  for (const s of ceu) s[1] = (s[1] + 45 * s[2] * d) % A;
  const v = liga.rapido ? 230 : 130;
  pedras = pedras.map(p => { p.y += p.f * v * d; p.a += d * .6; return p.y > A + 45 ? pedra(-45) : p; });
  if (liga.estrela) { estrela ??= { x: 50 + Math.random() * (W - 100), y: -60 }; estrela.y += 125 * d; if (Math.hypot(estrela.x - x, estrela.y - NY) < 46) { pontos += 10; estrela = null; } else if (estrela.y > A + 30) estrela = null; }
  $('pontos').textContent = 'Pontos: ' + Math.floor(pontos);
  if (imune <= 0 && pedras.some(p => Math.hypot(p.x - x, p.y - NY) < p.r + 19)) { if (escudo) { escudo = false; imune = 1.5; } else return acaba(); }
  pinta(); requestAnimationFrame(quadro);
};
$('jogar').onclick = () => {
  x = W / 2; pontos = 0; estrela = null; escudo = liga.escudo; imune = 0; pedras = [...Array(6)].map((_, i) => pedra(-60 - i * 95));
  jogando = true; $('jogar').hidden = true; antes = performance.now(); requestAnimationFrame(quadro);
};
cv.onpointermove = e => { if (jogando) x = e.offsetX / cv.clientWidth * W; };
addEventListener('keydown', e => { if (jogando && /^Arrow(Left|Right)$/.test(e.key)) { tecla[e.key] = true; e.preventDefault(); } });
addEventListener('keyup', e => { tecla[e.key] = false; });
/* fora da tela, o jogo para em vez de acabar sozinho */
new IntersectionObserver(e => { if (!e.at(-1).isIntersecting && jogando) { jogando = false; $('jogar').textContent = 'Jogar de novo'; $('jogar').hidden = false; $('pontos').textContent = 'Jogo parado'; } }).observe(cv);

const codigo = () => {
  const L = [['rapido', `const velocidade = ${liga.rapido ? 230 : 130}`], ['neon', `const corDaNave = "${liga.neon ? '#C9FA45' : '#F5F3FC'}"`]];
  if (liga.escudo) L.push(['escudo', 'let escudo = 1']);
  L.push(['', '']);
  if (liga.estrela) L.push(['estrela', 'if (encostou(nave, estrela)) {'], ['estrela', '  pontos += 10'], ['estrela', '}']);
  L.push(['', 'if (encostou(nave, asteroide)) {']);
  L.push(...(liga.escudo ? [['escudo', '  if (escudo > 0) escudo -= 1'], ['escudo', '  else fimDeJogo()']] : [['', '  fimDeJogo()']]), ['', '}']);
  $('cod').innerHTML = L.map(([k, t]) => `<span class="${k && k === marca ? 'm' : ''}">${t || ' '}</span>`).join('');
};
$('ops').innerHTML = PEDIDOS.map(p => `<button data-k="${p.k}" aria-pressed="false">${p.t}<i>Pedir</i></button>`).join('');
$('ops').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const p = PEDIDOS.find(q => q.k === b.dataset.k), v = liga[p.k] = !liga[p.k];
  if (p.k === 'escudo') escudo = v; if (!v && p.k === 'estrela') estrela = null;
  marca = p.k; b.setAttribute('aria-pressed', v); b.lastChild.textContent = v ? 'Desfazer' : 'Pedir'; $('fala').textContent = v ? p.on : p.off; codigo(); if (!jogando) pinta();
};
codigo(); pinta();

/* ---------- esfera do Codey (mesma ideia da tela do programa) ---------- */
const COR = { espera: [226, 218, 255], pensa: [150, 112, 255], fala: [201, 250, 69] };
const PT = [...Array(1000)].map((_, i) => { const y = 1 - 2 * (i + .5) / 1000, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r, (i * 7.13) % 6.28, .6 + (i * .618 % 1) * .8]; });
const es = $('esfera'), q = es.getContext('2d'); let passo = 0, giro = 0, cor = [...COR.espera], visivel = false, pedido = 0;
const esfera = ms => {
  pedido = 0; const w = es.clientWidth, h = es.clientHeight; if (es.width !== Math.round(w * dpr) || es.height !== Math.round(h * dpr)) { es.width = Math.round(w * dpr); es.height = Math.round(h * dpr); }
  const t = ms / 1000, modo = PASSOS[passo][1], X = w * .57, Y = h * .44, R = w * .235, G = R * 1.38, amp = modo === 'espera' ? .06 : .17 + .05 * Math.sin(t * 3);
  COR[modo].forEach((v, i) => { cor[i] += (v - cor[i]) * (calmo ? 1 : .08); }); giro += modo === 'pensa' ? .014 : .005; const c = cor.map(Math.round).join();
  q.setTransform(dpr, 0, 0, dpr, 0, 0); q.clearRect(0, 0, w, h); q.lineCap = 'round';
  for (let i = 0; i < 5; i++) { const a = -1.5708 + i * 1.2566 + .07; q.lineWidth = i <= passo ? 6 : 3; q.strokeStyle = i <= passo ? '#C9FA45' : '#ffffff40'; q.beginPath(); q.arc(X, Y, G, a, a + 1.1166); q.stroke(); }
  const cs = Math.cos(giro), sn = Math.sin(giro);
  for (const p of PT) { const o = 1 + amp * .35 * Math.sin(t * 2.4 * p[4] + p[3] + p[1] * 4), X1 = (p[0] * cs - p[2] * sn) * o, Z = p[0] * sn + p[2] * cs, Y1 = (p[1] * .94 - Z * .34) * o, Z1 = p[1] * .34 + Z * .94, f = 2.2 / (2.2 + Z1); q.fillStyle = `rgba(${c},${Math.max(.14, (1 - Z1) / 2)})`; const s = 2.1 * f * Math.max(.75, R / 130); q.fillRect(X + X1 * R * f, Y + Y1 * R * f, s, s); }
  if (visivel && !calmo) acorda();
};
const acorda = () => { if (!pedido) pedido = requestAnimationFrame(esfera); };
new IntersectionObserver(e => { visivel = e.at(-1).isIntersecting; if (visivel) acorda(); }).observe(es);
new ResizeObserver(acorda).observe(es);
const escolhe = i => { passo = i; [...$('passos').children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); $('passo-txt').textContent = PASSOS[i][2]; acorda(); };
$('passos').innerHTML = PASSOS.map(p => `<button>${p[0]}</button>`).join(''); [...$('passos').children].forEach((b, i) => { b.onclick = () => escolhe(i); }); escolhe(0);
})();
