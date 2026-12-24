// Faz o papel do serviço de avisos do navegador nos testes: o envio para o endereço do Google vai para um servidor
// neste computador (porta em PUSH_FALSO). Nada sai para a internet.
import http from "node:http";
import https from "node:https";

const porta = Number(process.env.PUSH_FALSO);
if (porta) {
  const original = https.request;
  https.request = (opcoes, ...resto) =>
    opcoes?.hostname === "fcm.googleapis.com" ? http.request({ ...opcoes, protocol: "http:", hostname: "127.0.0.1", port: porta, agent: undefined }, ...resto) : original(opcoes, ...resto);
}
