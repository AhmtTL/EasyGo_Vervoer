import { Bell, CalendarDays, CarFront, ChartColumn, CreditCard, FileText, House, Inbox, LayoutDashboard, Settings, SlidersHorizontal, User, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CalendarItem } from "@/components/patterns/calendar";
import type { PlaceOption } from "@/components/patterns/address-autocomplete";

// Yalnız katalog ve testler için kurgusal örnek veri. Gerçek müşteri bilgisi içermez.
export const NOW = "2027-01-15T10:20:00Z";

export function useSiteNav() {
  const t = useTranslations("nav");
  return [
    { href: "#home", label: t("home") },
    { href: "#diensten", label: t("services") },
    { href: "#tarieven", label: t("fares") },
    { href: "#over-ons", label: t("about") },
    { href: "#contact", label: t("contact") },
  ];
}

export function useFooterGroups() {
  const t = useTranslations("nav");
  return [
    { title: "EasyGo Vervoer", items: [{ href: "#f-home", label: t("home") }, { href: "#f-diensten", label: t("services") }, { href: "#f-tarieven", label: t("fares") }] },
    { title: t("help"), items: [{ href: "#f-faq", label: t("faq") }, { href: "#f-contact", label: t("contact") }, { href: "#f-klachten", label: t("complaints") }] },
    { title: t("conditions"), items: [{ href: "#f-annuleren", label: t("cancelRefund") }, { href: "#f-voorwaarden", label: t("terms") }, { href: "#f-privacy", label: t("privacy") }, { href: "#f-cookies", label: t("cookies") }] },
  ];
}

export function useAdminNav() {
  const t = useTranslations("admin");
  return [
    { href: "#a-overzicht", label: t("overview"), icon: LayoutDashboard },
    { href: "#a-aanvragen", label: t("requests"), icon: Inbox },
    { href: "#a-agenda", label: t("calendar"), icon: CalendarDays },
    { href: "#a-klanten", label: t("customers"), icon: Users },
    { href: "#a-voertuigen", label: t("vehicles"), icon: CarFront },
    { href: "#a-chauffeurs", label: t("drivers"), icon: User },
    { href: "#a-betalingen", label: t("payments"), icon: CreditCard },
    { href: "#a-facturen", label: t("invoices"), icon: FileText },
    { href: "#a-tarieven", label: t("fares"), icon: SlidersHorizontal },
    { href: "#a-rapporten", label: t("reports"), icon: ChartColumn },
    { href: "#a-meldingen", label: t("notifications"), icon: Bell },
    { href: "#a-instellingen", label: t("settings"), icon: Settings },
  ];
}

export function useAccountNav() {
  const t = useTranslations();
  return [
    { href: "#k-home", label: t("nav.home"), icon: House },
    { href: "#k-ritten", label: t("account.rides"), icon: CarFront },
    { href: "#k-documenten", label: t("account.documents"), icon: FileText },
    { href: "#k-profiel", label: t("account.profile"), icon: User },
  ];
}

export const popularPlaces: PlaceOption[] = [
  { id: "utrecht-centraal", label: "Utrecht Centraal", detail: "Station, Utrecht", popular: true },
  { id: "schiphol", label: "Luchthaven Schiphol", detail: "Schiphol", popular: true },
];
const places: PlaceOption[] = [
  ...popularPlaces,
  { id: "baarn-stationsplein", label: "Stationsplein, Baarn", detail: "Baarn, Utrecht" },
  { id: "utrecht-stationsplein", label: "Stationsplein, Utrecht", detail: "Utrecht, Utrecht" },
];

/** Sahte arama: "hata" sağlayıcı arızasını, eşleşmeyen metin boş sonucu gösterir. */
export async function searchPlaces(query: string, signal: AbortSignal): Promise<PlaceOption[]> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  signal.throwIfAborted();
  if (query.toLowerCase().startsWith("hata")) throw new Error("örnek arıza");
  return places.filter((place) => `${place.label} ${place.detail}`.toLowerCase().includes(query.toLowerCase()));
}

export const calendarItems: CalendarItem[] = [
  { id: "1", kind: "confirmed", start: "2027-01-15T08:00:00Z", end: "2027-01-15T09:30:00Z", title: "EG-1042", detail: "Baarn → Utrecht" },
  { id: "2", kind: "buffer", start: "2027-01-15T09:30:00Z", end: "2027-01-15T10:00:00Z", title: "Buffer" },
  { id: "3", kind: "inProgress", start: "2027-01-15T10:00:00Z", end: "2027-01-15T11:30:00Z", title: "EG-1043", detail: "Utrecht → Schiphol" },
  { id: "4", kind: "pending", start: "2027-01-15T13:00:00Z", end: "2027-01-15T14:30:00Z", title: "EG-1047", detail: "Baarn → Utrecht" },
  { id: "5", kind: "conflict", start: "2027-01-15T13:30:00Z", end: "2027-01-15T15:00:00Z", title: "EG-1048", detail: "Hilversum → Baarn" },
  { id: "6", kind: "hold", start: "2027-01-14T12:00:00Z", end: "2027-01-14T13:30:00Z", title: "EG-1046", detail: "Soest → Utrecht" },
  { id: "7", kind: "cancelled", start: "2027-01-13T09:00:00Z", end: "2027-01-13T10:00:00Z", title: "EG-1039", detail: "Baarn → Soest" },
  { id: "8", kind: "completed", start: "2027-01-12T07:00:00Z", end: "2027-01-12T08:30:00Z", title: "EG-1038", detail: "Baarn → Schiphol" },
  { id: "9", kind: "blocked", start: "2027-01-16T08:00:00Z", end: "2027-01-16T16:00:00Z", title: "APK" },
];
