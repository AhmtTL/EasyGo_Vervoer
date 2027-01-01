"use client";

import { Check, Mail, MapPin, Star, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { FieldNote, frameTone } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/surface";

export interface PlaceOption {
  id: string;
  label: string;
  detail: string;
  popular?: boolean;
}

interface AddressAutocompleteProps {
  label: ReactNode;
  value: PlaceOption | undefined;
  onChange: (value: PlaceOption | undefined) => void;
  popular: PlaceOption[];
  /** Sağlayıcıdan bağımsız arama. Hata fırlatırsa manuel teklif yolu gösterilir. */
  search: (query: string, signal: AbortSignal) => Promise<PlaceOption[]>;
  onRequestQuote?: () => void;
  /** Listeden seçilmemiş yazı da sayfa geçişinde korunur. */
  initialText?: string;
  onText?: (text: string) => void;
  disabled?: boolean;
  disabledHint?: ReactNode;
  error?: ReactNode;
}

const MINIMUM = 3;
const DELAY = 250;
const nameOf = (option: PlaceOption | undefined) => option && `${option.id} ${option.label}`;
type Status = "idle" | "loading" | "ready" | "failed";

export function AddressAutocomplete({ label, value, onChange, popular, search, onRequestQuote, initialText = "", onText, disabled, disabledHint, error }: AddressAutocompleteProps) {
  const t = useTranslations("address");
  const common = useTranslations("common");
  const id = useId();
  const [text, setText] = useState(value?.label ?? initialText);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [results, setResults] = useState<PlaceOption[]>([]);
  const [active, setActive] = useState(-1);
  const request = useRef<AbortController>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Dışarıdan gelen seçim (sıfırlama, yer veya dil değiştirme) giriş metnine yansır.
  const [known, setKnown] = useState(nameOf(value));
  if (known !== nameOf(value)) {
    setKnown(nameOf(value));
    if (value) setText(value.label);
  }

  const cancel = () => {
    clearTimeout(timer.current);
    request.current?.abort();
  };
  useEffect(() => cancel, []);

  const run = (query: string, delay: number) => {
    cancel();
    if (query.trim().length < MINIMUM) {
      setStatus("idle");
      setResults([]);
      return;
    }
    setStatus("loading");
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      try {
        const found = await search(query.trim(), controller.signal);
        if (controller.signal.aborted) return;
        setResults(found);
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("failed");
      }
    }, delay);
  };

  const type = (next: string) => {
    setText(next);
    setOpen(true);
    setActive(-1);
    if (value) {
      setKnown(undefined);
      onChange(undefined);
    }
    onText?.(next);
    run(next, DELAY);
  };
  // Sayfa etkileşime hazır olmadan yazılan metin kaybolmaz; hazır olunca aranır.
  const input = useRef<HTMLInputElement>(null);
  const early = useRef(type);
  useEffect(() => {
    const start = setTimeout(() => {
      const typed = input.current?.value ?? "";
      if (typed && typed !== input.current?.defaultValue) early.current(typed);
    });
    return () => clearTimeout(start);
  }, []);

  const options = status === "ready" ? results : text.trim().length < MINIMUM ? popular : [];
  const groups = [
    { title: t("popular"), items: options.filter((option) => option.popular) },
    { title: t("addresses"), items: options.filter((option) => !option.popular) },
  ].filter((group) => group.items.length > 0);
  const ordered = groups.flatMap((group) => group.items);
  const current = active >= 0 ? ordered[active] : undefined;
  const notFound = !value && status === "ready" && results.length === 0;
  const failed = !value && status === "failed";
  const expanded = open && !disabled && (ordered.length > 0 || status === "loading");

  const select = (option: PlaceOption) => {
    cancel();
    setText(option.label);
    setKnown(nameOf(option));
    setStatus("idle");
    setOpen(false);
    setActive(-1);
    onChange(option);
  };

  const tone = error || notFound ? "error" : value ? "valid" : "default";
  const note = error
    ? error
    : disabled
      ? disabledHint
      : value
        ? t("found")
        : notFound
          ? t("notFound")
          : failed
            ? t("kept")
            : status === "loading"
              ? t("searching")
              : status === "ready"
                ? t("results", { count: results.length })
                : open
                  ? t("choose")
                  : t("minimum");

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-label font-semibold">
        {label}
      </label>
      <div className="relative">
        <div className={cx("field-frame flex min-h-12 items-center gap-2 px-3.5", frameTone(tone), disabled && "bg-disabled text-on-disabled")}>
          <MapPin aria-hidden className="size-5 shrink-0 text-muted" />
          <input
            ref={input}
            id={id}
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={`${id}-list`}
            aria-activedescendant={expanded && current ? `${id}-${current.id}` : undefined}
            aria-invalid={tone === "error" || undefined}
            aria-describedby={`${id}-note`}
            disabled={disabled}
            placeholder={t("placeholder")}
            value={text}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onChange={(event) => type(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setOpen(true);
                if (ordered.length === 0) return;
                const step = event.key === "ArrowDown" ? 1 : -1;
                setActive((index) => (index < 0 ? (step > 0 ? 0 : ordered.length - 1) : (index + step + ordered.length) % ordered.length));
              } else if (event.key === "Enter" && expanded && current) {
                event.preventDefault();
                select(current);
              } else if (event.key === "Escape" && expanded) {
                event.preventDefault();
                setOpen(false);
                setActive(-1);
              }
            }}
            className="w-full min-w-0 flex-1 self-stretch bg-transparent outline-none placeholder:text-muted disabled:placeholder:text-on-disabled"
          />
          {status === "loading" ? <Spinner className="text-muted" /> : tone === "error" ? <TriangleAlert aria-hidden className="size-5 shrink-0 text-danger" /> : value && <Check aria-hidden className="size-5 shrink-0 text-success" />}
        </div>
        {/* Odak girişte kalır; bu yüzden fare basışı odağı almaz. */}
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label={typeof label === "string" ? label : t("addresses")}
          aria-busy={status === "loading" || undefined}
          hidden={!expanded}
          onMouseDown={(event) => event.preventDefault()}
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-auto rounded-card border border-hairline bg-elevated p-2 shadow-menu"
        >
          {status === "loading" ? (
            <div aria-hidden className="grid gap-5 p-3">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-3">
                  <Skeleton className="size-5 rounded-pill" />
                  <Skeleton className="h-3 flex-1" />
                </div>
              ))}
            </div>
          ) : (
            <OptionGroups id={id} groups={groups} current={current} onSelect={select} />
          )}
        </div>
      </div>
      <div aria-live="polite">
        <FieldNote id={`${id}-note`} tone={tone === "error" && !error ? "default" : tone}>
          <span className={tone === "error" ? "text-danger" : undefined}>{note}</span>
        </FieldNote>
      </div>
      {notFound && onRequestQuote && (
        <button type="button" onClick={onRequestQuote} className="mt-2 flex min-h-14 w-full items-center gap-3 rounded-card border border-hairline bg-elevated p-4 text-left shadow-menu hover:bg-subtle">
          <Mail aria-hidden className="size-5 shrink-0 text-muted" />
          <span>
            <span className="block font-semibold">{t("quote")}</span>
            <span className="block text-label text-muted">{t("quoteText")}</span>
          </span>
        </button>
      )}
      {failed && (
        <div role="alert" className="mt-2 rounded-field bg-warning-soft p-3">
          <p className="font-semibold">{t("failed")}</p>
          <p className="text-label">{t("failedText")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => run(text, 0)}>
              {common("retryShort")}
            </Button>
            {onRequestQuote && (
              <Button variant="quiet" onClick={onRequestQuote}>
                {t("quote")}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface OptionGroupsProps {
  id: string;
  groups: { title: string; items: PlaceOption[] }[];
  current: PlaceOption | undefined;
  onSelect: (option: PlaceOption) => void;
}

function OptionGroups({ id, groups, current, onSelect }: OptionGroupsProps) {
  return groups.map((group) => (
    <div key={group.title} role="group" aria-label={group.title}>
      <p aria-hidden className="px-3 py-2 text-label font-semibold text-muted">
        {group.title}
      </p>
      {group.items.map((option) => {
        const Icon = option.popular ? Star : MapPin;
        const highlighted = option.id === current?.id;
        return (
          <div
            key={option.id}
            id={`${id}-${option.id}`}
            role="option"
            aria-selected={highlighted}
            ref={highlighted ? (node) => node?.scrollIntoView({ block: "nearest" }) : undefined}
            onClick={() => onSelect(option)}
            className={cx("flex min-h-14 cursor-pointer items-center gap-3 rounded-field px-3 py-2 hover:bg-subtle", highlighted && "bg-selected")}
          >
            <Icon aria-hidden className={cx("size-5 shrink-0", highlighted ? "text-primary" : "text-muted")} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{option.label}</span>
              <span className="block text-label text-muted">{option.detail}</span>
            </span>
            {highlighted && <Check aria-hidden className="size-5 text-primary" />}
          </div>
        );
      })}
    </div>
  ));
}
