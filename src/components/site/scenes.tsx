import { cx } from "@/components/ui/cx";

/** Fotoğraf yerine çizim: gerçek bir araç veya yer iddiası taşımaz, temaya göre gündüz ya da gece görünür. */
type Scene = "polder" | "airport" | "canal";

const tone = (light: string, dark: string) => ({ fill: `light-dark(${light}, ${dark})` });
const windowLight = tone("#cfe0f5", "#ffca63");

function Wheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 318)`}>
      <circle r="37" fill="#060a14" />
      <circle r="27" fill="#8fa1bd" />
      <circle r="23" fill="#1b2741" />
      {[0, 72, 144, 216, 288].map((angle) => (
        <path key={angle} d="M-4 0 L-7 -25 L7 -25 L4 0 Z" fill="#b7c7e0" transform={`rotate(${angle})`} />
      ))}
      <circle r="6" fill="#e6effc" />
    </g>
  );
}

function Car() {
  return (
    <g>
      <ellipse cx="402" cy="353" rx="292" ry="11" fill="#060a14" opacity="0.35" />
      <path d="M118 306 C112 282 114 258 130 246 C160 234 196 230 222 220 C264 188 318 168 392 168 C464 168 508 190 560 226 C612 232 660 244 682 262 C692 274 692 296 686 314 C680 324 664 328 640 328 L160 328 C136 328 122 322 118 306 Z" fill="#14203a" />
      <path d="M130 246 C160 234 196 230 222 220 L560 226 C612 232 660 244 682 262 L676 266 C560 250 300 246 126 262 Z" fill="#24365a" />
      <path d="M244 220 C280 194 326 180 384 179 L384 223 Z" style={tone("#8fb4dd", "#33507f")} />
      <path d="M396 179 C454 180 492 198 530 226 L396 223 Z" style={tone("#a9c8ea", "#3d5d90")} />
      <path d="M222 220 C264 188 318 168 392 168 C464 168 508 190 560 226" fill="none" stroke="#b7c7e0" strokeWidth="3" />
      <path d="M390 226 L386 322 M244 226 C236 250 240 270 250 284" fill="none" stroke="#0b1020" strokeWidth="2.5" />
      <path d="M346 252 h26 M480 254 h26" stroke="#b7c7e0" strokeWidth="4" strokeLinecap="round" />
      <path d="M516 222 c12 -10 28 -8 30 4 l-2 6 h-26 z" fill="#1f2e4d" />
      <path d="M632 254 L684 268 L680 276 L640 266 Z" fill="#ffffff" />
      <path d="M118 262 L158 258 L156 268 L115 273 Z" fill="#ff7828" />
      <rect x="655" y="292" width="34" height="14" rx="2" fill="#68c6ff" />
      <path d="M262 326 H532" stroke="#68c6ff" strokeWidth="3" strokeLinecap="round" />
      <Wheel x={212} />
      <Wheel x={590} />
    </g>
  );
}

function Windmill({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-20 0 L-12 -66 H12 L20 0 Z" style={tone("#7088aa", "#1f2e4d")} />
      <path d="M-14 -66 Q0 -86 14 -66 Z" style={tone("#485b76", "#2b3a57")} />
      <rect x="-5" y="-16" width="10" height="16" style={windowLight} />
      {[28, 118, 208, 298].map((angle) => (
        <path key={angle} d="M-1.5 0 V-62 H9 V-14 H1.5 V0 Z" style={tone("#485b76", "#43567a")} transform={`translate(0 -68) rotate(${angle})`} />
      ))}
    </g>
  );
}

function Polder() {
  return (
    <>
      <rect width="800" height="400" style={tone("#dbe9fa", "#101a2e")} />
      <circle cx="640" cy="66" r="26" style={tone("#ffd9a8", "#f4f7ff")} />
      <g style={tone("#ffffff", "#1d2a45")}>
        <path d="M70 92 a20 20 0 0 1 36 -14 a26 26 0 0 1 48 6 a16 16 0 0 1 8 30 H80 a16 16 0 0 1 -10 -22 Z" />
        <path d="M420 62 a16 16 0 0 1 30 -10 a22 22 0 0 1 40 6 a13 13 0 0 1 4 24 H430 a13 13 0 0 1 -10 -20 Z" />
      </g>
      <path d="M0 196 Q120 176 240 192 T500 186 T800 192 V260 H0 Z" style={tone("#a9cbb5", "#16293a")} />
      <Windmill x={84} y={206} scale={0.9} />
      <Windmill x={640} y={200} scale={0.8} />
      <Windmill x={738} y={212} scale={1.35} />
      <rect y="206" width="800" height="60" style={tone("#7fb393", "#173140")} />
      <path d="M0 232 H800 V252 H0 Z" style={tone("#b5d3f2", "#22406b")} />
      <path d="M0 252 H800 V330 H0 Z" style={tone("#5f9d78", "#12382c")} />
    </>
  );
}

function Airport() {
  return (
    <>
      <rect width="800" height="400" fill="#1a2b50" />
      <path d="M0 150 H800 V300 H0 Z" fill="#24416f" />
      <g transform="translate(668 0)">
        <path d="M-12 292 L-8 116 H8 L12 292 Z" fill="#8195b5" />
        <path d="M-40 82 H40 L28 116 H-28 Z" fill="#b7c7e0" />
        <path d="M-34 88 H34 L30 99 H-30 Z" fill="#ffca63" />
        <path d="M-28 70 H28 V82 H-28 Z M-2 34 H2 V70 H-2 Z" fill="#8195b5" />
      </g>
      <path d="M0 96 L560 142 V156 L0 118 Z" fill="#b7c7e0" />
      <path d="M0 118 L560 156 V296 H0 Z" fill="#43567a" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <path key={i} d={`M${i * 69 + 8} ${132 + i * 4.4} L${i * 69 + 62} ${135.6 + i * 4.4} V288 H${i * 69 + 8} Z`} fill="#ffca63" opacity={i % 3 === 1 ? 0.55 : 0.85} />
      ))}
      <path d="M560 250 H800 V296 H560 Z" fill="#2b3a57" />
      <path d="M418 60 l70 -12 l34 -26 l10 2 l-16 24 l34 -4 l12 -12 l7 2 l-7 18 l-92 18 l-26 24 l-10 0 l14 -23 l-26 2 z" fill="#f4f7ff" />
    </>
  );
}

const houses = [
  [0, 88, "#7a4a3a", "#2c2a3c"],
  [92, 112, "#a8674c", "#3a3040"],
  [184, 76, "#485b76", "#1f2e4d"],
  [276, 104, "#8c5340", "#32293a"],
  [368, 84, "#b98563", "#403642"],
  [460, 116, "#5b6f8f", "#243453"],
  [552, 92, "#8c5340", "#2f2838"],
] as const;

function Canal() {
  return (
    <>
      <rect width="800" height="400" style={tone("#e6effc", "#101a2e")} />
      <g transform="translate(722 0)">
        <path d="M-20 250 V110 H20 V250 Z M-14 110 V70 H14 V110 Z M-9 70 V46 L0 18 L9 46 V70 Z" style={tone("#9fb2cd", "#2b3a57")} />
        <path d="M-5 120 h10 v24 h-10 z M-4 80 h8 v18 h-8 z" style={windowLight} />
      </g>
      {houses.map(([x, top, light, dark]) => (
        <g key={x}>
          <path d={`M${x} 262 V${top + 26} H${x + 14} V${top + 12} H${x + 28} V${top} H${x + 60} V${top + 12} H${x + 74} V${top + 26} H${x + 88} V262 Z`} style={tone(light, dark)} />
          {[0, 1, 2].map((row) =>
            [14, 38, 62].map((column) => <rect key={`${row}-${column}`} x={x + column} y={top + 38 + row * 38} width="13" height="24" style={(row + column + x) % 3 === 0 ? tone("#cfe0f5", "#24365a") : windowLight} />),
          )}
        </g>
      ))}
      <rect y="252" width="800" height="60" style={tone("#b7c7e0", "#22406b")} />
      <path d="M640 262 Q720 206 800 262 V274 Q720 228 640 274 Z" style={tone("#8c5340", "#43567a")} />
    </>
  );
}

const scenes = { polder: Polder, airport: Airport, canal: Canal };

export function SceneArt({ scene, className }: { scene: Scene; className?: string }) {
  const Background = scenes[scene];
  return (
    <svg aria-hidden viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" className={cx("block w-full", className)}>
      <Background />
      <rect y="296" width="800" height="104" style={scene === "airport" ? { fill: "#151f35" } : tone("#6c7b92", "#151f35")} />
      <path d="M40 380 h110 M250 380 h110 M460 380 h110 M670 380 h110" stroke="#f4f7ff" strokeWidth="5" opacity="0.8" />
      <Car />
    </svg>
  );
}
