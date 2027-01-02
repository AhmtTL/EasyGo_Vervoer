import { getLocale } from "next-intl/server";
import type { Locale } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import { visiblePlaces } from "@/server/locations";

/** Popüler yerlerin seçili dildeki adları. */
export const popularPlaces = async () => visiblePlaces(getDb(), (await getLocale()).toUpperCase() as Locale);
