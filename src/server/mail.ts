import "server-only";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Wysyłka e-mail przez SMTP (SMTP_HOST…). Bez konfiguracji SMTP (praca lokalna)
 * wiadomość trafia do logu serwera, dzięki czemu link logowania jest dostępny w konsoli.
 */
export async function sendMail(msg: MailMessage): Promise<{ delivered: boolean }> {
  const host = process.env.SMTP_HOST;
  if (!host) {
    console.info(`\n[e-mail → ${msg.to}] ${msg.subject}\n${msg.text}\n`);
    return { delivered: false };
  }
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
  });
  await transport.sendMail({
    from: process.env.MAIL_FROM ?? "Master File <no-reply@localhost>",
    to: msg.to,
    subject: msg.subject,
    text: msg.text,
  });
  return { delivered: true };
}
