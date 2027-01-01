const paths = { admin: "/admin", setup: "/admin/setup", "two-factor": "/admin/login/code", login: "/admin/login" };
export type NextStep = keyof typeof paths;

/** Tam yenileme: yeni oturum, dil ve tema çerezleri sunucuda okunur; tek kullanımlık adres geçmişte kalmaz. */
export const go = ({ next }: { next: NextStep }) => window.location.replace(paths[next]);
