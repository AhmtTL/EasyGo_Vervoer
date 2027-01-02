import { createTransport } from "nodemailer";
import type { Env } from "@/server/env";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Verilmezse işletmenin yanıt adresi kullanılır. */
  replyTo?: string;
  /** cid verilen dosya iletinin içinde gösterilir. */
  attachments?: { filename: string; content: Buffer; contentType: string; cid?: string }[];
}

export interface Mailer {
  send(message: MailMessage): Promise<{ messageId: string }>;
}

type MailEnv = Pick<Env, "MAIL_MODE" | "SMTP_URL" | "MAIL_FROM" | "MAIL_REPLY_TO">;

export function createMailer(env: MailEnv): Mailer {
  // Resend adaptörü canlı hazırlıkla gelir; o zamana kadar sessizce başka kanala düşülmez.
  if (env.MAIL_MODE !== "mailpit" || !env.SMTP_URL) throw new Error(`MAIL_MODE=${env.MAIL_MODE} henüz desteklenmiyor`);

  const transport = createTransport(env.SMTP_URL, { from: env.MAIL_FROM, replyTo: env.MAIL_REPLY_TO });
  return {
    async send(message) {
      const info = await transport.sendMail({ ...message, disableFileAccess: true, disableUrlAccess: true });
      return { messageId: info.messageId };
    },
  };
}
