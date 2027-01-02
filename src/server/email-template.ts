import type { MailMessage } from "@/integrations/mail";

/** Bir yolculuk veya özet kartı. */
export interface EmailCard {
  title: string;
  subtitle?: string;
  places?: { label: string; value: string }[];
  rows?: { label: string; value: string; strong?: boolean }[];
  /** Kartın altındaki koşul metni. */
  note?: { title: string; text: string };
}

interface EmailContent {
  to: string;
  locale: string;
  subject: string;
  heading: string;
  greeting?: string;
  text: string;
  callout?: { title: string; text: string };
  cards?: EmailCard[];
  button: string;
  url: string;
  /** Düğmenin adresini telefona taşıyan kare kod. */
  qr?: { image: Buffer; text: string };
  link?: { text: string; url: string };
  attachments?: MailMessage["attachments"];
  closing?: string;
  note: string;
  /** Üst bölümün sağındaki kısa referans. */
  reference?: string;
  logoUrl: string;
}

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const font = "font-family:Inter,Arial,sans-serif";
const paragraph = (text: string, margin = "0 0 16px") => `<p style="margin:${margin};font-size:16px;line-height:24px">${escape(text)}</p>`;

function cardHtml({ title, subtitle, places = [], rows = [], note }: EmailCard): string {
  const small = "font-size:14px;line-height:20px;color:#485b76";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;background:#eaf0fa;border-radius:8px"><tr><td style="padding:16px">
<p style="margin:0;font-size:22px;line-height:28px;font-weight:600">${escape(title)}</p>${subtitle ? `<p style="margin:0 0 8px;font-size:16px;line-height:24px">${escape(subtitle)}</p>` : ""}
${places.map(({ label, value }) => `<p style="margin:8px 0 0;${small}">${escape(label)}</p><p style="margin:0;font-size:16px;line-height:24px;font-weight:600">${escape(value)}</p>`).join("")}
${rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;border-top:1px solid #d5dde9">${rows.map(({ label, value, strong }) => `<tr><td style="padding-top:10px;${small}">${escape(label)}</td><td align="right" style="padding-top:10px;font-size:16px;line-height:24px${strong ? ";font-weight:600" : ""}">${escape(value)}</td></tr>`).join("")}</table>` : ""}
</td></tr></table>${note ? `<p style="margin:0;font-size:16px;line-height:24px;font-weight:600">${escape(note.title)}</p><p style="margin:0 0 20px;${small}">${escape(note.text)}</p>` : ""}`;
}

const cardText = ({ title, subtitle, places = [], rows = [], note }: EmailCard) =>
  [[title, subtitle].filter(Boolean).join(" · "), ...[...places, ...rows].map(({ label, value }) => `${label}: ${value}`), ...(note ? [`${note.title}: ${note.text}`] : [])].join("\n");

/** F18 ortak e-posta yerleşimi; düz metin sürümü aynı içeriği taşır. */
export function renderEmail({ to, locale, subject, heading, greeting, text, callout, cards = [], button, url, qr, link, attachments = [], closing, note, reference, logoUrl }: EmailContent): MailMessage {
  return {
    to,
    subject,
    text: [heading, greeting, text, callout && `${callout.title}\n${callout.text}`, ...cards.map(cardText), `${button}:\n${url}`, link && `${link.text}:\n${link.url}`, closing, note, "EasyGo Vervoer"].filter(Boolean).join("\n\n"),
    html: `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(subject)}</title></head>
<body style="margin:0;background:#f4f7fc;color:#0b1020;${font}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #d5dde9">
<tr><td style="background:#0b1020;padding:16px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td><img src="${escape(logoUrl)}" width="72" height="72" alt="EasyGo Vervoer" style="display:block;color:#f4f7ff"></td>${reference ? `<td align="right" style="color:#f4f7ff;font-size:14px;font-weight:600">${escape(reference)}</td>` : ""}</tr></table></td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 12px;font-size:22px;line-height:28px;${font}">${escape(heading)}</h1>${greeting ? paragraph(greeting) : ""}${paragraph(text, cards.length || callout ? "0 0 16px" : "0 0 24px")}
${callout ? `<div style="margin:0 0 16px;background:#ffefd2;border-radius:8px;padding:12px 16px;font-size:16px;line-height:24px"><strong>${escape(callout.title)}</strong><br>${escape(callout.text)}</div>` : ""}${cards.map(cardHtml).join("")}
<a href="${escape(url)}" style="display:inline-block;background:#155ac7;color:#ffffff;font-weight:600;font-size:16px;line-height:24px;padding:12px 20px;border-radius:8px;text-decoration:none">${escape(button)}</a>${qr ? `<p style="margin:24px 0 8px;font-size:16px;line-height:24px">${escape(qr.text)}</p><img src="cid:qr@easygo" width="160" height="160" alt="${escape(qr.text)}" style="display:block">` : ""}${link ? `<p style="margin:20px 0 0;font-size:16px;line-height:24px"><a href="${escape(link.url)}" style="color:#155ac7;font-weight:600">${escape(link.text)}</a></p>` : ""}
${closing ? paragraph(closing, "24px 0 0") : `<p style="margin:24px 0 0;font-size:14px;line-height:20px;color:#485b76">${escape(note)}</p>`}</td></tr>
<tr><td style="background:#f4f7fc;padding:16px 24px;font-size:14px;line-height:20px;color:#485b76">${closing ? `${escape(note)}<br>` : ""}EasyGo Vervoer</td></tr></table></td></tr></table></body></html>`,
    ...((qr || attachments.length > 0) && { attachments: [...attachments, ...(qr ? [{ filename: "qr.png", content: qr.image, contentType: "image/png", cid: "qr@easygo" }] : [])] }),
  };
}
