import nodemailer from "nodemailer";

/** Envio por SMTP, configurado por SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS e SMTP_FROM. */
export async function enviarEmail(para: string, assunto: string, texto: string): Promise<boolean> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    // O corpo pode levar link de redefinição de senha: nunca vai para o log.
    console.warn(`E-mail não enviado (SMTP não configurado): ${assunto}`);
    return false;
  }
  const porta = Number(SMTP_PORT ?? 587);
  try {
    await nodemailer
      .createTransport({ host: SMTP_HOST, port: porta, secure: porta === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } })
      .sendMail({ from: SMTP_FROM ?? SMTP_USER, to: para, subject: assunto, text: texto });
    return true;
  } catch (e) {
    console.error("Falha ao enviar e-mail:", e instanceof Error ? e.message : e);
    return false;
  }
}
