"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Pagination } from "@/components/ui/controls";
import { TextField } from "@/components/ui/field";

/** Arama ve filtre adreste durur; geri tuşu ve paylaşılan bağlantı aynı listeyi açar. */
export function useQuery() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  return {
    pending,
    get: (name: string) => params.get(name) ?? "",
    set(values: Record<string, string>) {
      const next = new URLSearchParams(params);
      for (const [name, value] of Object.entries(values)) if (value) next.set(name, value);
      else next.delete(name);
      startTransition(() => router.replace(next.size ? `${path}?${next}` : path, { scroll: false }));
    },
  };
}

export function SearchField({ placeholder }: { placeholder: string }) {
  const t = useTranslations("forms");
  const { get, set, pending } = useQuery();
  const [value, setValue] = useState(get("q"));
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <TextField
      type="search"
      label={t("search")}
      icon={Search}
      placeholder={placeholder}
      value={value}
      loading={pending}
      maxLength={100}
      className="w-full md:w-96"
      onChange={(event) => {
        const text = event.target.value;
        setValue(text);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => set({ q: text.trim(), page: "" }), 300);
      }}
    />
  );
}

export function PageFooter({ page, pages, total, size }: { page: number; pages: number; total: number; size: number }) {
  const t = useTranslations("common");
  const { set } = useQuery();
  const from = (page - 1) * size + 1;
  return (
    <div className="mt-5 flex flex-col items-center justify-between gap-3 md:flex-row">
      <p className="numeric text-muted">{t("rangeNewest", { from, to: Math.min(total, page * size), total })}</p>
      <Pagination page={page} total={pages} onChange={(next) => set({ page: next > 1 ? String(next) : "" })} />
    </div>
  );
}
