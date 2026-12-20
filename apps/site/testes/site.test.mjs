// Confere o que costuma quebrar numa landing: arquivo que falta, âncora sem destino e imagem pesada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const P = join(import.meta.dirname, '..', 'publico');
const html = readFileSync(join(P, 'index.html'), 'utf8');
const js = readFileSync(join(P, 'app.js'), 'utf8');
const css = readFileSync(join(P, 'estilo.css'), 'utf8');

test('todo arquivo citado existe', () => {
  const citados = [...(html + js + css).matchAll(/(?:img|fontes)\/[\w-]+\.(?:webp|avif|png|woff2)/g)].map(m => m[0]);
  const nomes = [...js.matchAll(/img: '([\w-]+)'/g)].map(m => `img/${m[1]}.webp`);
  assert.ok(citados.length > 10 && nomes.length === 4);
  for (const a of [...citados, ...nomes]) assert.ok(existsSync(join(P, a)), `falta ${a}`);
});
test('toda âncora tem destino', () => {
  for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) assert.ok(html.includes(`id="${id}"`), `sem destino: #${id}`);
});
test('toda imagem tem texto alternativo', () => {
  for (const [t] of html.matchAll(/<img [^>]+>/g)) assert.match(t, / alt="/);
});
test('nenhuma imagem passa de 200 KB', () => {
  for (const f of readdirSync(join(P, 'img'))) assert.ok(statSync(join(P, 'img', f)).size < 200_000, `pesada: ${f}`);
});
