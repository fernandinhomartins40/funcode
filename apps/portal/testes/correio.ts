// Servidor de e-mail de mentira, para conferir o que sairia sem mandar nada para fora.
import { createServer } from "node:net";

export async function correioFalso() {
  const cartas: string[] = [];
  const servidor = createServer((s) => {
    let carta: string | null = null;
    let resto = "";
    s.on("error", () => {});
    s.write("220 teste\r\n");
    s.on("data", (d) => {
      const linhas = (resto + d).split("\r\n");
      resto = linhas.pop()!;
      for (const l of linhas) {
        if (carta !== null) {
          if (l !== ".") carta += `${l}\n`;
          else {
            cartas.push(carta);
            carta = null;
            s.write("250 ok\r\n");
          }
        } else if (/^EHLO/i.test(l)) s.write("250-teste\r\n250 AUTH PLAIN\r\n");
        else if (/^AUTH/i.test(l)) s.write("235 ok\r\n");
        else if (/^DATA/i.test(l)) {
          carta = "";
          s.write("354 manda\r\n");
        } else if (/^QUIT/i.test(l)) s.end("221 tchau\r\n");
        else s.write("250 ok\r\n");
      }
    });
  });
  await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
  const { port } = servidor.address() as { port: number };
  return {
    cartas,
    env: { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(port), SMTP_USER: "teste", SMTP_PASS: "teste", SMTP_FROM: "teste@exemplo.test" },
    parar: () => new Promise((ok) => servidor.close(ok)),
  };
}
