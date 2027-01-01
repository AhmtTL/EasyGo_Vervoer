export const CONSENT_COOKIE = "easygo_consent";
export interface Consent {
  preferences: boolean;
  statistics: boolean;
}

/** Seçim yoksa undefined; o durumda bant gösterilir ve isteğe bağlı çerez kullanılmaz. */
export function parseConsent(value: string | undefined): Consent | undefined {
  const match = /^p([01])s([01])$/.exec(value ?? "");
  return match ? { preferences: match[1] === "1", statistics: match[2] === "1" } : undefined;
}

export const rememberConsent = ({ preferences, statistics }: Consent) => {
  document.cookie = `${CONSENT_COOKIE}=p${Number(preferences)}s${Number(statistics)}; Path=/; Max-Age=15552000; SameSite=Lax`;
};
