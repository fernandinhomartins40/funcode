import { describe, expect, test } from "vitest";
import { destinoSeguro, inicioDoPapel, temPermissao } from "../src/permissao";
import { ipDe, liberar, permitir } from "../src/limite";
import { conferirSenha, gerarHashSenha } from "../src/senha";
import { cadastro } from "../src/validacao";
import { sessaoValida } from "../src/sessao";

test("sessão sem usuário, sem id ou sem sessão não conta como entrada", () => {
  for (const ruim of [null, undefined, {}, { user: undefined }, { user: {} }, { user: { id: undefined, sessaoId: "s" } }, { user: { id: "", sessaoId: "s" } }, { user: { id: "u" } }, { user: { id: 1, sessaoId: "s" } }]) expect(sessaoValida(ruim)).toBe(false);
  expect(sessaoValida({ user: { id: "u", sessaoId: "s" } })).toBe(true);
});

describe("permissão por papel", () => {
  test("cada papel alcança o seu nível e os de baixo", () => {
    expect(temPermissao("ALUNO", "ALUNO")).toBe(true);
    expect(temPermissao("ALUNO", "INSTRUTOR")).toBe(false);
    expect(temPermissao("INSTRUTOR", "INSTRUTOR")).toBe(true);
    expect(temPermissao("INSTRUTOR", "ADMIN")).toBe(false);
    expect(temPermissao("ADMIN", "ADMIN")).toBe(true);
    expect(temPermissao(undefined, "ALUNO")).toBe(false);
  });
  test("início de cada papel", () => {
    expect([inicioDoPapel("ALUNO"), inicioDoPapel("INSTRUTOR"), inicioDoPapel("ADMIN")]).toEqual([
      "/app",
      "/professor",
      "/admin",
    ]);
  });
  test("o destino depois de entrar nunca sai do portal", () => {
    for (const ruim of ["https://mau.exemplo", "//mau.exemplo", "/\\mau.exemplo", "javascript:alert(1)", "/\tx", ""]) {
      expect(destinoSeguro(ruim)).toBe("/entrar/destino");
    }
    expect(destinoSeguro("/app/trilha?x=1")).toBe("/app/trilha?x=1");
  });
});

test("limite de tentativas: barra depois do máximo, volta depois da janela", () => {
  const passou = [1, 2, 3, 4].map(() => permitir("k", 3, 1000, 0));
  expect(passou).toEqual([true, true, true, false]);
  expect(permitir("k", 3, 1000, 1001)).toBe(true);
  liberar("k");
  expect(permitir("k", 1, 1000, 1002)).toBe(true);
});

test("o IP vem do proxy, não do primeiro item que o cliente inventa", () => {
  expect(ipDe(new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }))).toBe("2.2.2.2");
  expect(ipDe(new Headers({ "x-real-ip": "3.3.3.3", "x-forwarded-for": "1.1.1.1" }))).toBe("3.3.3.3");
});

test("senha vira resumo e confere só com a certa", async () => {
  const hash = await gerarHashSenha("uma senha de teste");
  expect(hash).not.toContain("teste");
  expect(await conferirSenha("uma senha de teste", hash)).toBe(true);
  expect(await conferirSenha("outra senha", hash)).toBe(false);
});

test("cadastro exige 18 anos, senha igual e de 8 a 72 caracteres", () => {
  const base = { nome: "Pessoa Teste", email: "A@Exemplo.com ", senha: "12345678", confirmarSenha: "12345678", maior: true };
  expect(cadastro.parse(base).email).toBe("a@exemplo.com");
  for (const ruim of [{ maior: false }, { confirmarSenha: "x" }, { senha: "1234567", confirmarSenha: "1234567" }]) {
    expect(cadastro.safeParse({ ...base, ...ruim }).success).toBe(false);
  }
});
