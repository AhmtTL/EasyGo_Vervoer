import { encode } from "uqr";

/** QR sayfada çizilir; adres başka servise gönderilmez. Koyu temada da açık zemin gerekir. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { data, size } = encode(value, { border: 4 });
  const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="mx-auto size-52 rounded-field border border-hairline">
      <path fill="#fff" d={`M0 0h${size}v${size}H0z`} />
      <path fill="#0b1020" d={path} />
    </svg>
  );
}
