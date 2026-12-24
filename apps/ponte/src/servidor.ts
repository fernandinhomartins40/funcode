// Entrada do serviço: lê o ambiente, sobe a ponte e sai limpo quando o Docker pede.
import { iniciar, type Registro } from "./ponte.ts";

const falhar = (m: string): never => {
  console.error(`A ponte não subiu: ${m}`);
  process.exit(1);
};
const { DATABASE_URL = falhar("falta DATABASE_URL."), PORTAL_ORIGEM = "", HOST = "127.0.0.1", PORT = "3161" } = process.env;
let origem = "";
try {
  origem = new URL(PORTAL_ORIGEM).origin;
} catch {}
if (!origem || origem !== PORTAL_ORIGEM) falhar("PORTAL_ORIGEM precisa ser só o endereço do portal, como https://app.funcode.com.br.");

/** Uma linha por evento. Chave, bilhete, cabeçalho e texto de mensagem nunca chegam aqui. */
const registrar: Registro = (evento, dados) => console.log(JSON.stringify({ em: new Date().toISOString(), evento, ...dados }));

const ponte = await iniciar({ bancoUrl: DATABASE_URL, portal: origem, porta: Number(PORT), host: HOST, registrar }).catch((e) => falhar(String(e?.code ?? "erro ao abrir a porta")));
for (const sinal of ["SIGTERM", "SIGINT"] as const) {
  process.once(sinal, () => {
    // Se algo prender a saída, o processo termina mesmo assim, antes de o Docker cortar.
    setTimeout(() => process.exit(1), 8000).unref();
    void ponte.parar().then(() => process.exit(0));
  });
}
