// Carregado antes de tudo, nos testes e no portal que eles sobem: só deixa conectar no próprio PC.
// Quem tentar sair recebe erro, e a tentativa fica no registro, que os testes conferem.
import net from "node:net";

const LOCAL = new Set(["127.0.0.1", "::1", "localhost", "0.0.0.0", ""]);
export const tentativas = (globalThis.__tentativasDeRede ??= []);

if (!globalThis.__semRede) {
  globalThis.__semRede = true;
  const original = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    const a = Array.isArray(args[0]) ? args[0][0] : args[0];
    const host = typeof a === "object" && a !== null ? (a.path ? "" : (a.host ?? "")) : typeof args[1] === "string" ? args[1] : "";
    if (LOCAL.has(String(host))) return original.apply(this, args);
    tentativas.push(String(host));
    console.error(`REDE BLOQUEADA: ${host}`);
    process.nextTick(() => this.destroy(new Error("Rede bloqueada nos testes")));
    return this;
  };
}
