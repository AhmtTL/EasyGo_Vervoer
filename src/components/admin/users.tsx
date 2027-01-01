"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { RadioCards, Switch } from "@/components/ui/choice";
import { DataTable } from "@/components/ui/controls";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Card, DetailRow } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { localeNames, locales, type Locale } from "@/i18n/config";
import { useFormat, useRecent } from "@/i18n/use-format";
import type { OpenInvitation, StaffUser } from "@/server/users";
import { OpenLink, RecordCard, TableFrame } from "./record-card";
import { useSubmit } from "./use-submit";

type Role = StaffUser["role"];

export function UserTable({ users }: { users: StaffUser[] }) {
  const t = useTranslations();
  const recent = useRecent();
  const href = (user: StaffUser) => `/admin/settings/users/${user.id}`;
  const details: [string, string, (user: StaffUser) => string][] = [
    ["role", t("users.role"), (user) => t(`users.roles.${user.role}`)],
    ["access", t("users.access"), (user) => t(`users.statuses.${user.status}`)],
    ["login", t("users.lastLogin"), (user) => (user.lastLoginAt ? recent(user.lastLoginAt) : t("common.none"))],
    ["steps", t("users.twoStep"), (user) => t(user.twoFactorEnabled ? "forms.on" : "forms.off")],
  ];
  return (
    <TableFrame>
      <DataTable
        caption={t("users.title")}
        rows={users}
        rowKey={(user) => user.id}
        columns={[
          { key: "name", header: t("forms.name"), cell: (user) => <span className="font-semibold break-words">{user.name}</span> },
          ...details.map(([key, header, cell]) => ({ key, header, cell })),
          { key: "action", header: t("common.action"), cell: (user) => <OpenLink href={href(user)} name={user.name} /> },
        ]}
        card={(user) => (
          <RecordCard title={user.name} rows={details.map(([, label, cell]) => [label, cell(user)])}>
            <OpenLink href={href(user)} name={user.name} block />
          </RecordCard>
        )}
      />
    </TableFrame>
  );
}

const rights = [
  ["confirm", true],
  ["minimum", false],
  ["fares", false],
  ["users", false],
] as const;

export function RoleRights() {
  const t = useTranslations();
  const allowed = (value: boolean) => t(value ? "common.yes" : "common.no");
  return (
    <Card>
      <h2 className="mb-3 text-section">{t("users.rights")}</h2>
      <TableFrame>
        <DataTable
          caption={t("users.rights")}
          rows={[...rights]}
          rowKey={([name]) => name}
          columns={[
            { key: "right", header: t("users.right"), cell: ([name]) => <span className="font-semibold">{t(`users.rightList.${name}`)}</span> },
            { key: "owner", header: t("users.roles.OWNER"), cell: () => allowed(true) },
            { key: "admin", header: t("users.roles.ADMIN"), cell: ([, admin]) => allowed(admin) },
          ]}
          card={([name, admin]) => (
            <RecordCard
              flat
              title={t(`users.rightList.${name}`)}
              rows={[
                [t("users.roles.OWNER"), allowed(true)],
                [t("users.roles.ADMIN"), allowed(admin)],
              ]}
            />
          )}
        />
      </TableFrame>
    </Card>
  );
}

export function Invitations({ invitations }: { invitations: OpenInvitation[] }) {
  const t = useTranslations("users");
  const format = useFormat();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const act = async (id: string, action: "renew" | "revoke") => {
    if (await submit({ method: "POST", path: `/admin/users/invitations/${id}/${action}` })) toast({ message: t(action === "renew" ? "renewed" : "revoked") });
    router.refresh();
  };
  return (
    <Card>
      <h2 className="mb-3 text-section">{t("invitations")}</h2>
      {message && <Alert tone="danger" live title={message} />}
      <ul className="divide-y divide-hairline">
        {invitations.map(({ id, email, role, expiresAt, expired }) => (
          <li key={id} className="flex flex-col gap-3 py-3 md:flex-row md:items-center">
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words">{email}</p>
              <p className="text-label text-muted">
                {t(`roles.${role}`)} · {expired ? t("expired") : `${t("validUntil")} ${format.dateTimeNumeric(expiresAt)}`}
              </p>
            </div>
            <Button variant="secondary" loading={pending} onClick={() => act(id, "renew")} aria-label={`${t("renew")}: ${email}`}>
              {t("renew")}
            </Button>
            <Button variant="quiet" disabled={pending} onClick={() => act(id, "revoke")} aria-label={`${t("revoke")}: ${email}`}>
              {t("revoke")}
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function RoleChoice({ value, onChange }: { value: Role; onChange: (role: Role) => void }) {
  const t = useTranslations("users");
  return (
    <RadioCards
      legend={t("role")}
      value={value}
      onChange={onChange}
      options={[
        { value: "ADMIN", label: t("roles.ADMIN"), hint: t("adminHint") },
        { value: "OWNER", label: t("roles.OWNER"), hint: t("ownerHint") },
      ]}
    />
  );
}

export function InviteForm() {
  const t = useTranslations();
  const current = useLocale();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message, error, fieldError } = useSubmit();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("ADMIN");
  const [locale, setLocale] = useState<Locale>(current);
  const invite = async () => {
    if (!(await submit({ method: "POST", path: "/admin/users/invitations", body: { email: email.trim(), role, locale: locale.toUpperCase() } }))) return;
    toast({ message: t("users.invited", { email: email.trim() }) });
    router.push("/admin/settings/users");
    router.refresh();
  };
  return (
    <Card className="max-w-2xl">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void invite();
        }}
      >
        {message && !error?.field && <Alert tone="danger" live title={message} />}
        <TextField type="email" name="email" label={t("forms.email")} error={fieldError("email")} value={email} onChange={(event) => setEmail(event.target.value)} />
        <RoleChoice value={role} onChange={setRole} />
        <Select label={t("users.emailLanguage")} value={locale} onChange={setLocale} options={locales.map((value) => ({ value, label: localeNames[value] }))} />
        <div className="flex flex-col gap-2 md:flex-row">
          <Button type="submit" loading={pending}>
            {t("users.sendInvite")}
          </Button>
          <ButtonLink variant="quiet" href="/admin/settings/users">
            {t("common.cancel")}
          </ButtonLink>
        </div>
      </form>
    </Card>
  );
}

export function AccessForm({ user }: { user: StaffUser }) {
  const t = useTranslations();
  const recent = useRecent();
  const router = useRouter();
  const toast = useToast();
  const { submit, pending, message } = useSubmit();
  const [role, setRole] = useState(user.role);
  const [active, setActive] = useState(user.status === "ACTIVE");
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  const save = async () => {
    const result = await submit({ method: "PUT", path: `/admin/users/${user.id}/access`, body: { role, status: active ? "ACTIVE" : "DISABLED", reason: reason || undefined }, revision: user.revision });
    setAsking(false);
    if (!result) return;
    toast({ message: t("feedback.saved") });
    router.refresh();
  };
  const closing = !active && user.status === "ACTIVE";
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (closing) setAsking(true);
            else void save();
          }}
        >
          <h2 className="text-section">{t("users.changeAccess")}</h2>
          {message && <Alert tone="danger" live title={message} />}
          <RoleChoice value={role} onChange={setRole} />
          <Switch label={t("users.access")} checked={active} onChange={setActive} />
          <TextField label={t("users.reason")} hint={t("users.reasonHint")} value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
          <p className="text-label text-muted">{t("users.signOutHint")}</p>
          <div>
            <Button type="submit" loading={pending} disabled={role === user.role && active === (user.status === "ACTIVE")}>
              {t("common.save")}
            </Button>
          </div>
        </form>
      </Card>
      <Card>
        <h2 className="mb-2 text-section">{t("customers.details")}</h2>
        <dl className="break-words">
          <DetailRow label={t("users.access")}>{t(`users.statuses.${user.status}`)}</DetailRow>
          <DetailRow label={t("users.lastLogin")}>{user.lastLoginAt ? recent(user.lastLoginAt) : t("common.none")}</DetailRow>
          <DetailRow label={t("users.twoStep")}>{t(user.twoFactorEnabled ? "forms.on" : "forms.off")}</DetailRow>
        </dl>
      </Card>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        tone="danger"
        busy={pending}
        title={t("users.closeTitle", { name: user.name })}
        actions={
          <>
            <Button variant="danger" loading={pending} onClick={save}>
              {t("users.closeAction")}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setAsking(false)}>
              {t("common.cancel")}
            </Button>
          </>
        }
      >
        {t("users.closeText")}
      </Dialog>
    </div>
  );
}
