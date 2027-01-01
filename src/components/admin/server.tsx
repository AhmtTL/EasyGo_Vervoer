import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { ApiError } from "@/server/api-error";

type Translate = Awaited<ReturnType<typeof getTranslations<never>>>;

export const titled = (key: Parameters<Translate>[0]) => async (): Promise<Metadata> => ({ title: (await getTranslations())(key) });

/** Bulunmayan veya biçimi bozuk kimlik sunucu hatası değil, 404 sayfasıdır. */
export async function load<T>(id: string, read: (id: string) => Promise<T>): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  try {
    return await read(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

/** Yetkisiz bölüm: veri hiç okunmaz. */
export async function Forbidden() {
  const t = await getTranslations("forbidden");
  return (
    <div className="grid max-w-xl gap-5">
      <h1 className="sr-only">{t("title")}</h1>
      <Alert tone="warning" title={t("title")}>
        {t("text")}
      </Alert>
      <div>
        <ButtonLink href="/admin/settings" variant="secondary">
          {t("back")}
        </ButtonLink>
      </div>
    </div>
  );
}
