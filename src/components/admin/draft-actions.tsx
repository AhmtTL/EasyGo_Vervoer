"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { useToast } from "@/components/ui/toast";
import { useSubmit } from "./use-submit";

const paths = {
  pricing: { api: "/admin/pricing/versions", page: "/admin/fares" },
  policy: { api: "/admin/cancellation-policies", page: "/admin/settings/cancellation" },
};
type Kind = keyof typeof paths;
export interface DraftRef {
  id: string;
  revision: number;
}

export function DraftButton({ kind, exists }: { kind: Kind; exists: boolean }) {
  const t = useTranslations("versions");
  const errors = useTranslations("errors");
  const router = useRouter();
  const toast = useToast();
  const { submit, pending } = useSubmit();
  const { api, page } = paths[kind];
  if (exists) return <ButtonLink href={`${page}/draft`}>{t("openDraft")}</ButtonLink>;
  const create = async () => {
    if (!(await submit({ method: "POST", path: api }))) return toast({ kind: "error", message: errors("UNEXPECTED") });
    router.push(`${page}/draft`);
    router.refresh();
  };
  return (
    <Button loading={pending} onClick={create}>
      {t("newDraft")}
    </Button>
  );
}

export function DeleteDraft({ kind, draft }: { kind: Kind; draft: DraftRef }) {
  const t = useTranslations();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const [open, setOpen] = useState(false);
  const { api, page } = paths[kind];
  const remove = async () => {
    if (!(await submit({ method: "DELETE", path: `${api}/${draft.id}`, revision: draft.revision }))) return;
    toast({ message: t("versions.deleted") });
    router.push(page);
    router.refresh();
  };
  return (
    <>
      <Button variant="quiet" onClick={() => setOpen(true)}>
        {t("versions.deleteDraft")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        tone="danger"
        busy={pending}
        title={t("versions.deleteTitle")}
        actions={
          <>
            <Button variant="danger" block loading={pending} onClick={remove}>
              {t("versions.deleteDraft")}
            </Button>
            <Button variant="secondary" block onClick={() => setOpen(false)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        {t("versions.deleteText")}
        {message && <Alert tone="danger" live title={message} />}
      </Dialog>
    </>
  );
}

/** Yayın ayrı onay ister. Owner olmayan düğmeyi görmez; sunucu da reddeder. */
export function PublishDraft({ kind, draft, owner, label, title, children, after }: { kind: Kind; draft: DraftRef; owner: boolean; label: string; title: string; children: ReactNode; after: (id: string) => string }) {
  const t = useTranslations();
  const router = useRouter();
  const { submit, pending, message, error } = useSubmit();
  const [open, setOpen] = useState(false);
  const { api, page } = paths[kind];
  const publish = async () => {
    const result = await submit({ method: "POST", path: `${api}/${draft.id}/publish`, revision: draft.revision });
    if (!result) return;
    setOpen(false);
    router.push(after(result.id));
    router.refresh();
  };
  return (
    <div className="grid gap-3">
      {!owner && <p className="text-muted">{t("versions.ownerOnly")}</p>}
      <div className="flex flex-col gap-2 md:flex-row">
        {owner && (
          <Button variant="accent" onClick={() => setOpen(true)}>
            {label}
          </Button>
        )}
        <ButtonLink variant="secondary" href={`${page}/draft`}>
          {t("versions.backToDraft")}
        </ButtonLink>
      </div>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        busy={pending}
        title={title}
        actions={
          <>
            <Button block loading={pending} onClick={publish}>
              {t("versions.publish")}
            </Button>
            <Button variant="secondary" block onClick={() => setOpen(false)}>
              {t("common.back")}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          {children}
          {message && (
            <Alert tone="danger" live title={message}>
              {error?.route?.label}
            </Alert>
          )}
        </div>
      </Dialog>
    </div>
  );
}

/** Formun başındaki hata özeti: alan hatalarında sayı, diğerlerinde iş kuralının metni. */
export function SaveProblem({ error, message }: { error?: { fields?: string[]; field?: string }; message?: string }) {
  const t = useTranslations("versions");
  if (!message) return null;
  if (error?.fields?.length) {
    return (
      <Alert tone="danger" live title={t("check", { count: error.fields.length })}>
        {t("notSaved")}
      </Alert>
    );
  }
  return error?.field ? null : <Alert tone="danger" live title={message} />;
}
