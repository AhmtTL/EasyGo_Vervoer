import type { MetadataRoute } from "next";

/** Yüklenen uygulama müşteri panelini açar; oturum yoksa panel girişe yönlendirir. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/mijn",
    name: "EasyGo Vervoer",
    short_name: "EasyGo",
    description: "Vooraf geplande ritten vanuit Baarn en Utrecht.",
    lang: "nl",
    start_url: "/mijn",
    scope: "/",
    display: "standalone",
    background_color: "#0b1020",
    theme_color: "#0b1020",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
