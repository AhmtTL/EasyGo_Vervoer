import Image from "next/image";
import logo from "../../../public/brand/easygo-logo.png";

/** Resmî görsel: 1:1 oran, özgün zemin ve renkler. 72 pikselin altında kullanılmaz. */
export function Logo({ size = 96, priority = false }: { size?: 72 | 96 | 120 | 192; priority?: boolean }) {
  return <Image src={logo} alt="EasyGo Vervoer" width={size} height={size} priority={priority} className="shrink-0" />;
}
