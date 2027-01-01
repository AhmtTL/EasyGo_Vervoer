import type { MailMessage } from "@/integrations/mail";

interface EmailContent {
  to: string;
  locale: string;
  subject: string;
  heading: string;
  text: string;
  button: string;
  url: string;
  note: string;
  logoUrl: string;
}

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** F18 ortak e-posta yerleşimi; düz metin sürümü aynı içeriği taşır. */
export function renderEmail({ to, locale, subject, heading, text, button, url, note, logoUrl }: EmailContent): MailMessage {
  const font = "font-family:Inter,Arial,sans-serif";
  return {
    to,
    subject,
    text: `${heading}\n\n${text}\n\n${button}:\n${url}\n\n${note}\n\nEasyGo Vervoer`,
    html: `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(subject)}</title></head>
<body style="margin:0;background:#f4f7fc;color:#0b1020;${font}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #d5dde9">
<tr><td style="background:#0b1020;padding:16px 24px"><img src="${escape(logoUrl)}" width="72" height="72" alt="EasyGo Vervoer" style="display:block;color:#f4f7ff"></td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 12px;font-size:22px;line-height:28px;${font}">${escape(heading)}</h1><p style="margin:0 0 24px;font-size:16px;line-height:24px">${escape(text)}</p>
<a href="${escape(url)}" style="display:inline-block;background:#155ac7;color:#ffffff;font-weight:600;font-size:16px;line-height:24px;padding:12px 20px;border-radius:8px;text-decoration:none">${escape(button)}</a>
<p style="margin:24px 0 0;font-size:14px;line-height:20px;color:#485b76">${escape(note)}</p></td></tr>
<tr><td style="background:#f4f7fc;padding:16px 24px;font-size:14px;line-height:20px;color:#485b76">EasyGo Vervoer</td></tr></table></td></tr></table></body></html>`,
  };
}
