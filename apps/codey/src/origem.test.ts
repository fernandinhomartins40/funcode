import { test } from "node:test";
import assert from "node:assert/strict";
import { CABECALHOS_DO_PAINEL, deOutroSite, pedidoLocal } from "./origem.js";

test("pedidoLocal aceita o painel e clientes sem Origin, recusa outros sites e DNS rebinding", () => {
  const p = 4780;
  assert.equal(pedidoLocal({ host: "127.0.0.1:4780" }, p), true); // curl
  assert.equal(pedidoLocal({ host: "localhost:4780", origin: "http://localhost:4780" }, p), true);
  assert.equal(pedidoLocal({ host: "127.0.0.1:4780", origin: "http://127.0.0.1:4780" }, p), true);
  assert.equal(pedidoLocal({ host: "127.0.0.1:4780", origin: "https://exemplo.com" }, p), false);
  assert.equal(pedidoLocal({ host: "127.0.0.1:4780", origin: "null" }, p), false);
  assert.equal(pedidoLocal({ host: "127.0.0.1:4780", origin: "http://127.0.0.1:5173" }, p), false);
  assert.equal(pedidoLocal({ host: "exemplo.com:4780", origin: "http://exemplo.com:4780" }, p), false);
  assert.equal(pedidoLocal({ host: "exemplo.com:4780" }, p), false);
  assert.equal(pedidoLocal({}, p), false);
  assert.equal(pedidoLocal({ host: "127.0.0.1:4795", origin: "http://127.0.0.1:4795" }, 4795), true);
});

test("o painel não entra em outro site nem roda script de fora", () => {
  const csp = CABECALHOS_DO_PAINEL["Content-Security-Policy"];
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /default-src 'self'/);
  assert.doesNotMatch(csp.split(";").find((x) => x.includes("script-src"))!, /unsafe|https?:/);
  assert.deepEqual(["cross-site", "same-site", "same-origin", "none", undefined].map(deOutroSite), [true, true, false, false, false]);
});
