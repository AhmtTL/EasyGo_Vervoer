/** Onaylı PNG'lerdeki kutular: [x, y, genişlik, yükseklik], 1 CSS pikseli = 1 PNG pikseli. */
type Box = [number, number, number, number];
export interface Reference {
  specimen: string;
  locale: "nl" | "en" | "tr";
  theme: "light" | "dark";
  /** Boşsa 390 ve 1440 */
  widths?: number[];
  file: string;
  frame: string;
  box: Box;
}

const NL = "12.1 Components v2.png";
const OTHER = "12.2 Components EN & TR.png";
const wide = [1440];

const size = {
  "button-primary": [[147, 48], [152, 48], [168, 48]],
  "ride-status": [[228, 32], [234, 32], [182, 32]],
  "payment-status": [[226, 32], [208, 32], [220, 32]],
  "refund-status": [[267, 32], [245, 32], [177, 32]],
  "ride-card-pending": [[358, 310], [358, 310], [358, 310]],
  "ride-card-confirmed": [[358, 330], [358, 330], [358, 370]],
  "alert-info": [[440, 82], [440, 82], [440, 82]],
  "toast-success": [[460, 66], [460, 66], [460, 66]],
  "notification-new": [[440, 80], [440, 80], [440, 80]],
} as const;
type Name = keyof typeof size;
const narrowHidden: Name[] = ["alert-info", "toast-success", "notification-new"];

// Ad: [NL açık, NL koyu, EN satırı y, TR satırı y, sütun içi x]
const position: Record<Name, [[number, number], [number, number], number, number, number]> = {
  "button-primary": [[72, 812], [1164, 812], 154, 154, 48],
  "ride-status": [[3320, 6844], [4326, 6844], 17187, 17233, 48],
  "payment-status": [[3320, 7068], [4309, 7068], 17291, 17337, 48],
  "refund-status": [[3320, 7292], [4344, 7292], 17395, 17441, 48],
  "ride-card-pending": [[3320, 7516], [4506, 7516], 17499, 17545, 48],
  "ride-card-confirmed": [[4084, 7516], [5270, 7516], 17499, 17545, 812],
  "alert-info": [[5932, 6844], [6900, 6844], 22431, 22509, 48],
  "toast-success": [[5932, 7168], [6456, 7168], 22585, 22663, 48],
  "notification-new": [[5932, 7550], [6436, 7550], 22723, 22801, 48],
};
const column = { en: { light: 0, dark: 2640 }, tr: { light: 5600, dark: 8240 } };

export const references: Reference[] = (Object.keys(size) as Name[]).flatMap((specimen) => {
  const [light, dark, enY, trY, x] = position[specimen];
  const common = { specimen, widths: narrowHidden.includes(specimen) ? wide : undefined };
  return (["light", "dark"] as const).flatMap((theme): Reference[] => [
    { ...common, theme, locale: "nl", file: NL, frame: "F12.1", box: [...(theme === "light" ? light : dark), ...size[specimen][0]] as Box },
    { ...common, theme, locale: "en", file: OTHER, frame: "F12.2", box: [column.en[theme] + x, enY, ...size[specimen][1]] },
    { ...common, theme, locale: "tr", file: OTHER, frame: "F12.2", box: [column.tr[theme] + x, trY, ...size[specimen][2]] },
  ]);
});
for (const theme of ["light", "dark"] as const) {
  const x = theme === "light" ? 72 : 1576;
  references.push(
    { specimen: "header", theme, locale: "nl", widths: [1440], file: NL, frame: "F12.1", box: [x, 7658, 1440, 121] },
    { specimen: "header", theme, locale: "nl", widths: [390], file: NL, frame: "F12.1", box: [x, 7948, 390, 89] },
  );
}

/** Uygulamada olup PNG kutusu henüz eşlenmemiş örnekler raporda açıkça görünür. */
export const unmapped = ["header EN/TR (F12.2)", "theme-switcher (seçili tema farklı)", "form alanları", "adres, tarih ve saat", "takvim görünümleri", "fiyat özeti", "diyalog, sidebar ve footer", "F20 durum panelleri"];
