"use client";

import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, ChevronsUpDown, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { IconButton } from "./button";
import { cx } from "./cx";

interface SegmentedProps<T extends string> {
  label: string;
  options: { value: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
}

/** Tek seçimli bölme: görünüm ve tema seçimi. Yerel radyo klavye davranışını kullanır. */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full flex-wrap gap-0.5 rounded-card bg-subtle p-1">
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <label
          key={option}
          className={cx(
            "flex min-h-11 cursor-pointer items-center gap-2 rounded-field border px-3.5 text-label font-semibold has-focus-visible:outline-3 has-focus-visible:outline-focus",
            option === value ? "border-outline bg-surface text-ink" : "border-transparent text-muted hover:bg-pressed",
          )}
        >
          <input type="radio" name={name} value={option} checked={option === value} onChange={() => onChange(option)} className="sr-only" />
          {Icon && <Icon aria-hidden className="size-4" />}
          {text}
        </label>
      ))}
    </div>
  );
}

export function FilterChip({ selected, onToggle, disabled, children }: { selected: boolean; onToggle: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onToggle}
      className={cx(
        "inline-flex min-h-11 items-center gap-2 rounded-pill border px-4 text-label font-semibold",
        disabled ? "border-transparent bg-disabled text-on-disabled" : selected ? "border-selected-line bg-selected text-primary shadow-[0_0_0_1px_var(--selected-line)]" : "border-outline bg-surface hover:bg-subtle active:bg-pressed",
      )}
    >
      {selected && <Check aria-hidden className="size-4" />}
      {children}
    </button>
  );
}

export function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  const t = useTranslations("common");
  return (
    <div className="flex items-center gap-2">
      <IconButton icon={ChevronLeft} label={t("previousPage")} disabled={page <= 1} onClick={() => onChange(page - 1)} />
      <span aria-live="polite" className="numeric">
        {t("pagination", { page, total })}
      </span>
      <IconButton icon={ChevronRight} label={t("nextPage")} disabled={page >= total} onClick={() => onChange(page + 1)} />
    </div>
  );
}

export interface Column<Row> {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  align?: "right";
  sortable?: boolean;
}
export interface Sort {
  key: string;
  direction: "asc" | "desc";
}

interface DataTableProps<Row> {
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  /** Dar ekranda satırın yerini alan kart. */
  card: (row: Row) => ReactNode;
  sort?: Sort;
  onSort?: (sort: Sort) => void;
  selected?: string;
}

export function DataTable<Row>({ caption, columns, rows, rowKey, card, sort, onSort, selected }: DataTableProps<Row>) {
  const t = useTranslations("common");
  return (
    <>
      <table className="hidden w-full border-collapse md:table">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-subtle text-label">
          <tr>
            {columns.map((column) => {
              const direction = sort?.key === column.key ? sort.direction : undefined;
              const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ChevronsUpDown;
              return (
                <th key={column.key} scope="col" aria-sort={direction ? (direction === "asc" ? "ascending" : "descending") : undefined} className={cx("border-b border-hairline px-2 font-semibold lg:px-3 xl:px-4", column.align === "right" ? "text-right" : "text-left")}>
                  {column.sortable && onSort ? (
                    <button type="button" aria-label={t("sortBy", { column: column.header })} onClick={() => onSort({ key: column.key, direction: direction === "asc" ? "desc" : "asc" })} className="inline-flex min-h-12 items-center gap-1.5">
                      {column.header}
                      <Icon aria-hidden className="size-4 text-muted" />
                    </button>
                  ) : (
                    <span className="inline-flex min-h-12 items-center">{column.header}</span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={cx("border-b border-hairline", rowKey(row) === selected ? "bg-selected" : "bg-surface hover:bg-subtle")}>
              {columns.map((column) => (
                <td key={column.key} className={cx("numeric h-16 px-2 py-2 lg:px-3 xl:px-4", column.align === "right" && "text-right font-semibold")}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul aria-label={caption} className="grid gap-3 md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)}>{card(row)}</li>
        ))}
      </ul>
    </>
  );
}
