import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { cx } from "@/components/ui/cx";

const steps = ["step1", "step2", "step3"] as const;

export function Progress({ step }: { step: 1 | 2 | 3 }) {
  const t = useTranslations("trip");
  return <Steps step={step} labels={steps.map((key) => t(key))} />;
}

export function Steps({ step, labels }: { step: number; labels: string[] }) {
  const t = useTranslations("trip");
  return (
    <div className="mb-6">
      <ol className="hidden items-center gap-2 md:flex lg:gap-4">
        {labels.map((key, index) => (
          <li key={key} aria-current={index + 1 === step ? "step" : undefined} className={cx("flex items-center gap-2 lg:gap-3", index > 0 && "flex-1 before:h-px before:flex-1 before:bg-hairline")}>
            <span aria-hidden className={cx("numeric flex size-8 items-center justify-center rounded-pill border text-label font-semibold", index + 1 <= step ? "border-transparent bg-primary text-on-primary" : "border-outline text-muted")}>
              {index + 1 < step ? <Check className="size-4" strokeWidth={3} /> : index + 1}
            </span>
            <span className={index + 1 === step ? "font-semibold" : "text-muted"}>{key}</span>
          </li>
        ))}
      </ol>
      <div className="md:hidden">
        <p className="flex justify-between text-label">
          <span className="font-semibold">{labels[step - 1]}</span>
          <span className="text-muted">{t("progress", { step, total: labels.length })}</span>
        </p>
        <div aria-hidden className="mt-2 flex gap-1">
          {labels.map((key, index) => (
            <span key={key} className={cx("h-1 flex-1 rounded-pill", index < step ? "bg-primary" : "bg-pressed")} />
          ))}
        </div>
      </div>
    </div>
  );
}
