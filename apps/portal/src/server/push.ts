import webpush from "web-push";
import { prisma } from "@funcode/db";

// Push para os aparelhos autorizados. Sem as chaves VAPID no ambiente, fica desligado.
// Este arquivo não é "use server": nada aqui pode ser chamado direto pelo navegador.

export const chavePublicaPush = (): string | null => process.env.VAPID_PUBLIC_KEY || null;

/** Os serviços de aviso dos navegadores. O servidor faz um POST para o endereço guardado: nenhum outro é aceito. */
const SERVICOS = [/^(fcm|android)\.googleapis\.com$/, /^jmt17\.google\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
export function enderecoDePush(endpoint: string): boolean {
  if (endpoint.length > 1000 || !URL.canParse(endpoint)) return false;
  const u = new URL(endpoint);
  return u.protocol === "https:" && !u.port && !u.username && !u.password && SERVICOS.some((s) => s.test(u.hostname));
}

export async function enviarPush(userId: string, aviso: { titulo: string; corpo: string; link?: string | null; assunto: string }, opcoes: { validadeSegundos?: number; urgente?: boolean } = {}) {
  const { VAPID_PUBLIC_KEY: publica, VAPID_PRIVATE_KEY: privada, VAPID_SUBJECT: contato, PUBLIC_APP_URL } = process.env;
  if (!publica || !privada) return;
  webpush.setVapidDetails(contato || PUBLIC_APP_URL || "https://funcode.com.br", publica, privada);

  const aparelhos = (await prisma.pushSubscription.findMany({ where: { userId } })).filter((a) => enderecoDePush(a.endpoint));
  const carga = JSON.stringify({ ...aviso, link: aviso.link ?? "/app" });
  await Promise.all(
    aparelhos.map(async (a) => {
      try {
        await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, carga, { TTL: opcoes.validadeSegundos ?? 86_400, timeout: 10_000, ...(opcoes.urgente && { urgency: "high" as const }) });
        await prisma.pushSubscription.update({ where: { id: a.id }, data: { ultimoEnvioEm: new Date() } });
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // 404 e 410: a inscrição morreu.
        if (status === 404 || status === 410) await prisma.pushSubscription.deleteMany({ where: { id: a.id } });
        else console.error("Falha no push:", status ?? "?");
      }
    }),
  );
}
