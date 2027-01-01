import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Componenten" };

/** Geliştirme kataloğu; canlı profilde yayımlanmaz. */
export default async function DesignSystemLayout({ children }: { children: ReactNode }) {
  await connection();
  if (process.env.APP_ENV === "production") notFound();
  return children;
}
