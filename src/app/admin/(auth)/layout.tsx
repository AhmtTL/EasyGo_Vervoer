import type { ReactNode } from "react";
import { LanguageMenu, ThemeMenu } from "@/components/patterns/preferences";
import { Logo } from "@/components/ui/logo";
import { Card } from "@/components/ui/surface";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="page-gutter flex min-h-dvh flex-col py-4">
      <div className="flex justify-end gap-2">
        <LanguageMenu />
        <ThemeMenu />
      </div>
      <main id="inhoud" className="mx-auto my-auto w-full max-w-md py-6">
        <Card className="grid gap-5 md:p-8">
          <Logo size={96} priority />
          {children}
        </Card>
      </main>
    </div>
  );
}
