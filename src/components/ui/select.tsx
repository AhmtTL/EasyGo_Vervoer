"use client";

import { Check, ChevronDown, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Select as Primitive } from "radix-ui";
import { cx } from "./cx";
import { FieldNote, frameTone, useField, type FieldMessage } from "./field";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> extends Omit<FieldMessage, "valid"> {
  options: SelectOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  disabled?: boolean;
  name?: string;
  className?: string;
}

export function Select<T extends string>({ label, hint, error, options, value, onChange, disabled, name, className }: SelectProps<T>) {
  const t = useTranslations("common");
  const field = useField({ hint, error });
  return (
    <div className={className}>
      <label htmlFor={field.inputId} className="mb-1 block text-label font-semibold">
        {label}
      </label>
      <Primitive.Root value={value ?? ""} onValueChange={(next) => next && onChange(next as T)} disabled={disabled} name={name}>
        <Primitive.Trigger
          id={field.inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={field.messageId}
          className={cx(
            "field-frame group flex min-h-12 w-full items-center gap-2 px-3.5 text-left outline-none disabled:bg-disabled disabled:text-on-disabled data-placeholder:text-muted",
            frameTone(field.tone),
          )}
        >
          <span className="min-w-0 flex-1 truncate">
            <Primitive.Value placeholder={t("choose")} />
          </span>
          {error && <TriangleAlert aria-hidden className="size-5 shrink-0 text-danger" />}
          <ChevronDown aria-hidden className="size-5 shrink-0 text-muted group-data-[state=open]:rotate-180" />
        </Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content position="popper" sideOffset={4} className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-auto rounded-card border border-hairline bg-elevated p-2 shadow-menu">
            <Primitive.Viewport>
              {options.map((option) => (
                <Primitive.Item
                  key={option.value}
                  value={option.value}
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-field border-2 border-transparent px-3 outline-none data-highlighted:border-focus data-[state=checked]:bg-selected data-[state=checked]:font-semibold data-[state=checked]:text-primary"
                >
                  <span className="flex-1">
                    <Primitive.ItemText>{option.label}</Primitive.ItemText>
                  </span>
                  <Primitive.ItemIndicator>
                    <Check aria-hidden className="size-5" />
                  </Primitive.ItemIndicator>
                </Primitive.Item>
              ))}
            </Primitive.Viewport>
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
      {field.message && (
        <FieldNote id={field.messageId} tone={field.tone}>
          {field.message}
        </FieldNote>
      )}
    </div>
  );
}
