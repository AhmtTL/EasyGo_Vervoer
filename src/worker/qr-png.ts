import { crc32, deflateSync } from "node:zlib";
import { encode } from "uqr";

const SCALE = 8;

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, sum]);
}

/** E-posta programları SVG göstermez; kare kod 8 bit gri PNG olarak yazılır. */
export function qrPng(text: string): Buffer {
  const { data } = encode(text, { ecc: "M", border: 4 });
  const width = data.length * SCALE;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(width, 4);
  header[8] = 8;
  const rows = data.flatMap((modules) => {
    const row = Buffer.from([0, ...modules.flatMap((dark) => Array<number>(SCALE).fill(dark ? 0 : 255))]);
    return Array<Buffer>(SCALE).fill(row);
  });
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}
