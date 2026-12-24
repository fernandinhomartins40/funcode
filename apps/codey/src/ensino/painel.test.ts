// O Painel e o ajustes.js: ler sem executar, gravar só o valor e nunca perder o que outro escreveu.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { painel as esquema, type Missao } from "../contratos/index.js";
import { lerConstantes, literal, trocarValor } from "./ajustes.js";
import { mudarArquivo } from "./arquivos.js";
import { carregarCatalogo } from "./conteudo.js";
import { MISSAO_DE_TESTE } from "./missao-de-teste.js";
import { arquivosCompletos, copiarModelo, PRONTOS } from "./modelos.js";
import { criarMotor } from "./motor.js";
import { criarPainel } from "./painel.js";
import type { Controle } from "./tipos.js";

const base = mkdtempSync(join(tmpdir(), "painel-"));
after(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
let n = 0;
function projeto(arquivos: Record<string, string>): string {
  const pasta = join(base, `p${n++}`);
  mkdirSync(pasta, { recursive: true });
  for (const [nome, texto] of Object.entries(arquivos)) writeFileSync(join(pasta, nome), texto);
  return pasta;
}
const controle = (c: object) => ({ chave: "x", rotulo: "X", explicacao: "x", ...c }) as Controle;
const PAINEL = JSON.stringify({
  versao: 1,
  controles: [
    controle({ chave: "velocidade", tipo: "numero", minimo: 1, maximo: 10, passo: 1 }),
    controle({ chave: "cor", tipo: "cor" }),
    controle({ chave: "nome", tipo: "texto", tamanhoMaximo: 80 }),
    controle({ chave: "som", tipo: "liga-desliga" }),
    controle({ chave: "tema", tipo: "escolha", opcoes: ["claro", "escuro"] }),
  ],
});
const AJUSTES = `\uFEFF// meu comentário\r\nconst velocidade = 3; // devagar\r\n\r\nexport const cor = '#FFFFFF';\r\nlet nome = "Ana", som = true;\r\nconst tema = \`claro\`;\r\nconst minha = velocidade * 2; // do aluno\r\n`;

for (const modelo of PRONTOS)
  test(`modelo ${modelo}: painel.json no contrato e cada controle com a sua constante`, async () => {
    const pasta = projeto({});
    await copiarModelo(modelo, pasta, arquivosCompletos(modelo));
    const p = esquema.parse(JSON.parse(readFileSync(join(pasta, "painel.json"), "utf8")));
    const estado = await criarPainel().estado("a", pasta);
    assert.deepEqual([estado.painel, estado.ajustes, estado.controles.length], ["ok", "ok", p.controles.length]);
    for (const c of estado.controles) assert.deepEqual([c.chave, c.problema, c.travado, c.linha! > 0], [c.chave, undefined, undefined, true]);
  });

test("gravar troca só o valor: comentários, ordem, quebras de linha e marca de UTF-8 ficam", async () => {
  const pasta = projeto({ "painel.json": PAINEL, "ajustes.js": AJUSTES });
  const painel = criarPainel();
  for (const [chave, valor] of [["velocidade", 7], ["cor", "#C9FA45"], ["som", false], ["tema", "escuro"], ["nome", "Bia"]] as const) await painel.mudar("a", pasta, chave, valor);
  assert.equal(
    readFileSync(join(pasta, "ajustes.js"), "utf8"),
    AJUSTES.replace("= 3;", "= 7;").replace("'#FFFFFF'", '"#c9fa45"').replace("som = true", "som = false").replace("`claro`", '"escuro"').replace('"Ana"', '"Bia"'),
  );
  assert.deepEqual((await painel.estado("a", pasta)).controles.map((c) => c.valor), [7, "#c9fa45", "Bia", false, "escuro"]);
});

test("o que vem da tela nunca vira código", async () => {
  const pasta = projeto({ "painel.json": PAINEL, "ajustes.js": AJUSTES });
  const painel = criarPainel();
  const veneno = `"; process.exit(1); //\n\u2028</script>\\`;
  await painel.mudar("a", pasta, "nome", veneno);
  const l = lerConstantes(readFileSync(join(pasta, "ajustes.js"), "utf8"));
  assert.ok(l.ok);
  assert.equal(l.constantes.get("nome")!.valor, veneno);
  assert.equal(l.constantes.size, 6, "nenhuma constante nova");
  for (const [chave, valor] of [["velocidade", 11], ["velocidade", "5"], ["velocidade", Infinity], ["velocidade", NaN], ["cor", "red"], ["cor", "#fff"], ["som", "true"], ["tema", "roxo"], ["nome", "x".repeat(81)], ["nome", { toString: () => "a" }], ["__proto__", 1], ["minha", 1]] as const)
    await assert.rejects(painel.mudar("a", pasta, chave, valor), `${chave} = ${String(valor)}`);
  assert.equal(literal(controle({ tipo: "numero", minimo: -5, maximo: 5, passo: 1 }), -0), "0");
});

test("ler não executa o código", async () => {
  const marca = join(base, "executou.txt").replaceAll("\\", "/");
  const pasta = projeto({ "painel.json": PAINEL, "ajustes.js": `require("fs").writeFileSync(${JSON.stringify(marca)}, "x");\nglobalThis.executou = true;\nconst velocidade = 2;\n` });
  const e = await criarPainel().estado("a", pasta);
  assert.equal(e.controles[0].valor, 2);
  assert.equal((globalThis as Record<string, unknown>).executou, undefined);
  assert.throws(() => readFileSync(marca));
});

test("apagada, renomeada, com conta, de outro tipo ou com erro: o controle diz, e nada é mexido", async () => {
  const painel = criarPainel();
  const texto = `const rapidez = 3;\nconst cor = base + "ff";\nconst nome = 42;\nconst tema = "roxo";\n`;
  const pasta = projeto({ "painel.json": PAINEL, "ajustes.js": texto });
  const [velocidade, cor, nome, som, tema] = (await painel.estado("a", pasta)).controles;
  assert.match(velocidade.problema!, /Não achei velocidade/);
  assert.match(cor.problema!, /conta/);
  assert.match(nome.problema!, /espera um texto/);
  assert.equal(nome.travado, undefined, "dá para consertar pelo controle");
  assert.match(som.problema!, /Não achei/);
  assert.match(tema.problema!, /só aceita/);
  for (const [chave, valor] of [["velocidade", 4], ["cor", "#000000"]] as const) await assert.rejects(painel.mudar("a", pasta, chave, valor));
  assert.equal(readFileSync(join(pasta, "ajustes.js"), "utf8"), texto);

  writeFileSync(join(pasta, "ajustes.js"), "const velocidade = 3;\nconst cor = ;\n");
  const quebrado = await painel.estado("a", pasta);
  assert.deepEqual([quebrado.ajustes, quebrado.linhaDoErro, quebrado.controles.every((c) => c.travado)], ["erro", 2, true]);
  await assert.rejects(painel.mudar("a", pasta, "velocidade", 4), /erro de escrita perto da linha 2/);
  assert.equal(readFileSync(join(pasta, "ajustes.js"), "utf8"), "const velocidade = 3;\nconst cor = ;\n");
  assert.throws(() => trocarValor("const a = ;", "a", "1"));

  writeFileSync(join(pasta, "painel.json"), '{"versao":1,"controles":[{"tipo":"script"}]}');
  assert.equal((await painel.estado("a", pasta)).painel, "invalido");
  writeFileSync(join(pasta, "painel.json"), "{");
  assert.equal((await painel.estado("a", pasta)).painel, "invalido");
  assert.equal((await criarPainel().estado("a", projeto({}))).painel, "sem");
});

test("outro grava o valor antigo por cima: o Painel avisa e deixa recolocar", async () => {
  const pasta = projeto({ "painel.json": PAINEL, "ajustes.js": AJUSTES });
  const painel = criarPainel();
  await painel.mudar("a", pasta, "velocidade", 9);
  writeFileSync(join(pasta, "ajustes.js"), AJUSTES); // a IA tinha lido antes
  assert.deepEqual((await painel.estado("a", pasta)).desfeitos, [{ chave: "velocidade", rotulo: "X", valor: 9 }]);
  painel.dispensar("a", "velocidade");
  assert.deepEqual((await painel.estado("a", pasta)).desfeitos, []);
});

test("arquivo em uso por outro programa: espera a vez e não perde a edição dele", { skip: process.platform !== "win32" && "trava do Windows" }, async () => {
  const pasta = projeto({ "ajustes.js": "const a = 1;\n" });
  const arquivo = join(pasta, "ajustes.js");
  // Outro processo abre com a mesma trava, escreve a linha dele e só depois solta.
  const outro = spawn(process.execPath, ["-e", `const fs=require("fs");const fd=fs.openSync(process.argv[1],fs.constants.O_RDWR|0x10000000);process.stdout.write("travei");setTimeout(()=>{fs.writeSync(fd,"const a = 1;\\nconst deOutro = 2;\\n",0);fs.closeSync(fd)},400)`, arquivo], { stdio: ["ignore", "pipe", "inherit"] });
  const saiu = new Promise((r) => outro.once("exit", r));
  await new Promise((r) => outro.stdout!.once("data", r));
  await mudarArquivo(pasta, "ajustes.js", 1000, (t) => trocarValor(t, "a", "5"));
  await saiu;
  assert.equal(readFileSync(arquivo, "utf8"), "const a = 5;\nconst deOutro = 2;\n");
});

test("valor-mudou: só quando o valor muda de verdade depois de a missão começar", async () => {
  const provas = [{ tipo: "valor-mudou", chave: "velocidade" }, { tipo: "marcou" }] as const;
  const missao = { ...MISSAO_DE_TESTE, passos: provas.map((prova) => ({ ...MISSAO_DE_TESTE.passos[0], prova })) } as Missao;
  const pasta = projeto({ "ajustes.js": "const velocidade = 3;\n" });
  const p = { id: "a", nome: "A", pasta };
  const enviados: number[] = [];
  const motor = criarMotor({
    catalogo: carregarCatalogo([{ numero: Number(missao.id.slice(1, 3)), titulo: "t", projeto: "p", missoes: [missao] }]),
    arquivo: join(projeto({}), "missoes.json"), projeto: () => p, aoMudar: () => {},
    passoFeito: (x) => (enviados.push(x.missao.passo), true), envios: async () => [],
  });
  motor.entrou(p);
  const conferir = async (texto?: string) => {
    if (texto !== undefined) writeFileSync(join(pasta, "ajustes.js"), texto);
    await motor.conferir("a");
  };
  await motor.abrirEm("a", missao.id);
  await conferir();
  await conferir("// comentei\nconst velocidade = 3; // igual\n");
  await conferir("const velocidade = ;\n");
  await conferir("const outra = 3;\n");
  await conferir("const velocidade = 3;\n");
  assert.deepEqual(enviados, [], "comentário, erro e voltar ao mesmo valor não contam");
  await conferir("const velocidade = 4;\n");
  assert.deepEqual(enviados, [1]);
});
