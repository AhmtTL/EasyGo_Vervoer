"use client";

import { ChevronDown, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { TextField } from "@/components/ui/field";

export interface Question {
  key: string;
  q: string;
  a: string;
}

/** Yerel aç/kapa öğesi; klavye ve ekran okuyucu davranışı tarayıcıdan gelir. */
export function Questions({ items }: { items: Question[] }) {
  return (
    <div className="grid gap-3">
      {items.map(({ key, q, a }) => (
        <details key={key} className="group rounded-card border border-hairline bg-surface">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-5 py-3 font-semibold hover:bg-subtle [&::-webkit-details-marker]:hidden">
            {q}
            <ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
          </summary>
          <p className="px-5 pb-4 text-muted">{a}</p>
        </details>
      ))}
    </div>
  );
}

export function QuestionSearch({ groups }: { groups: { title: string; items: Question[] }[] }) {
  const t = useTranslations("site.faq");
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = groups.map(({ title, items }) => ({ title, items: items.filter(({ q, a }) => words.every((word) => `${q} ${a}`.toLowerCase().includes(word))) })).filter(({ items }) => items.length);
  return (
    <div className="grid max-w-3xl gap-8">
      <div>
        <TextField icon={Search} type="search" label={t("search")} placeholder={t("searchHint")} value={query} onChange={(event) => setQuery(event.target.value)} />
        <p aria-live="polite" className="mt-1 min-h-5 text-label text-muted">
          {words.length > 0 && t("count", { count: shown.reduce((sum, { items }) => sum + items.length, 0) })}
        </p>
      </div>
      {shown.map(({ title, items }) => (
        <section key={title}>
          <h2 className="mb-3 text-section">{title}</h2>
          <Questions items={items} />
        </section>
      ))}
    </div>
  );
}
