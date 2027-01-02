import path from "node:path";
import PDFDocument from "pdfkit";

export interface PdfContent {
  title: string;
  locale: string;
  reference: string;
  issuedAt: Date;
  /** Gönderen; sağ üstte durur. */
  company: string[];
  recipient?: { title: string; lines: string[] };
  facts: [label: string, value: string][];
  /** Kalem tablosu; sağ sütun tutardır. */
  lines: { text: string; detail?: string; amount: string }[];
  totals: { label: string; amount: string; strong?: boolean }[];
  note?: string;
  footer: string;
}

const file = (...parts: string[]) => path.join(process.cwd(), ...parts);
const INK = "#0b1020";
const MUTED = "#485b76";
const LINE = "#d5dde9";
const LEFT = 48;
const WIDTH = 595.28 - 2 * LEFT;
const BOTTOM = 841.89 - 72;

/** A4, tek yerleşim. Inter Türkçe harfleri ve avro işaretini taşır; yazılar seçilebilir metindir. */
export function renderPdf(content: PdfContent): Promise<Buffer> {
  const pdf = new PDFDocument({ size: "A4", margin: LEFT, bufferPages: true, lang: content.locale, displayTitle: true, font: file("assets/fonts/Inter-Regular.ttf"), info: { Title: content.title, Author: "EasyGo Vervoer", Subject: content.reference, CreationDate: content.issuedAt } });
  pdf.registerFont("regular", file("assets/fonts/Inter-Regular.ttf"));
  pdf.registerFont("strong", file("assets/fonts/Inter-SemiBold.ttf"));
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  const text = (value: string, x: number, y: number, { width, size = 10, strong = false, color = INK, align = "left" }: { width: number; size?: number; strong?: boolean; color?: string; align?: "left" | "right" }) => {
    pdf.font(strong ? "strong" : "regular").fontSize(size).fillColor(color).text(value, x, y, { width, align, lineGap: 3 });
    return pdf.y;
  };
  const rule = (y: number) => pdf.moveTo(LEFT, y).lineTo(LEFT + WIDTH, y).lineWidth(0.75).strokeColor(LINE).stroke();
  const room = (y: number, height: number) => {
    if (y + height <= BOTTOM) return y;
    pdf.addPage();
    return LEFT;
  };

  pdf.rect(0, 0, 595.28, 112).fill(INK);
  pdf.image(file("public/brand/easygo-logo.png"), LEFT, 16, { fit: [80, 80] });
  text(content.reference, LEFT + WIDTH / 2, 48, { width: WIDTH / 2, size: 11, strong: true, color: "#f4f7ff", align: "right" });
  let y = text(content.title, LEFT, 140, { width: WIDTH, size: 20, strong: true }) + 14;

  const half = WIDTH / 2 - 12;
  let left = y;
  if (content.recipient) {
    left = text(content.recipient.title, LEFT, left, { width: half, size: 9, color: MUTED });
    for (const line of content.recipient.lines) left = text(line, LEFT, left + 1, { width: half });
  }
  let right = y;
  content.company.forEach((line, index) => (right = text(line, LEFT + WIDTH - half, right + 1, { width: half, strong: index === 0, color: index === 0 ? INK : MUTED, size: index === 0 ? 10 : 9 })));
  y = Math.max(left, right) + 18;
  rule(y);
  y += 12;
  for (const [label, value] of content.facts) {
    y = room(y, 20);
    const top = y;
    const first = text(label, LEFT, top, { width: 150, color: MUTED });
    y = Math.max(first, text(value, LEFT + 160, top, { width: WIDTH - 160 })) + 5;
  }
  if (content.lines.length) {
    y += 8;
    rule(y);
    y += 12;
    for (const line of content.lines) {
      y = room(y, 44);
      const top = y;
      text(line.amount, LEFT + WIDTH - 120, top, { width: 120, align: "right" });
      y = text(line.text, LEFT, top, { width: WIDTH - 140, strong: true });
      if (line.detail) y = text(line.detail, LEFT, y + 1, { width: WIDTH - 140, size: 9, color: MUTED });
      y += 8;
    }
  }
  y = room(y + 4, 24 * content.totals.length + 16);
  rule(y);
  y += 10;
  for (const { label, amount, strong } of content.totals) {
    const size = strong ? 13 : 10;
    text(amount, LEFT + WIDTH - 140, y, { width: 140, align: "right", strong, size });
    y = text(label, LEFT, y, { width: WIDTH - 150, strong, size, color: strong ? INK : MUTED }) + 5;
  }
  if (content.note) text(content.note, LEFT, room(y + 14, 40), { width: WIDTH, size: 9, color: MUTED });

  const { count } = pdf.bufferedPageRange();
  for (let index = 0; index < count; index++) {
    pdf.switchToPage(index);
    // Alt bilgi kenar boşluğunun içindedir; yeni sayfa açtırmaz.
    pdf.page.margins.bottom = 0;
    text(content.footer, LEFT, 800, { width: WIDTH - 60, size: 8, color: MUTED });
    if (count > 1) text(`${index + 1} / ${count}`, LEFT + WIDTH - 50, 800, { width: 50, size: 8, color: MUTED, align: "right" });
  }
  pdf.end();
  return done;
}
