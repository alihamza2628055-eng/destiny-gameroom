"use client";

import { useState } from "react";
import { Button, Card, Field, Input, Textarea, Toggle } from "@/components/ui";
import type { SettingsValues } from "./page";

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-white/10 px-4 py-3">
      <div>
        <p className="text-sm font-medium text-cream">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

export default function SettingsForm({
  initial,
  tableMissing,
}: {
  initial: SettingsValues;
  tableMissing: boolean;
}) {
  const [values, setValues] = useState<SettingsValues>(initial);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    setSaved(false);
    if (!values.app_name.trim()) {
      setError("App name is required.");
      return;
    }
    if (!values.support_email.trim()) {
      setError("Support email is required.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: values }),
      });
      const data: unknown = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : `Save failed (${res.status})`;
        throw new Error(msg);
      }
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save settings");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h3 className="font-display text-lg font-bold text-cream">
        General settings
      </h3>

      {error && (
        <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {saved && (
        <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          Settings saved.
        </div>
      )}

      <div className="mt-4 flex flex-col gap-3">
        <Field label="App name">
          <Input
            value={values.app_name}
            onChange={(e) => setValues({ ...values, app_name: e.target.value })}
          />
        </Field>
        <Field label="Tagline">
          <Textarea
            value={values.tagline}
            onChange={(e) => setValues({ ...values, tagline: e.target.value })}
            rows={2}
          />
        </Field>
        <Field label="Support email">
          <Input
            type="email"
            value={values.support_email}
            onChange={(e) =>
              setValues({ ...values, support_email: e.target.value })
            }
            placeholder="support@example.com"
          />
        </Field>

        <ToggleRow
          label="Registration open"
          hint="When off, new players cannot register."
          checked={values.registration_open}
          onChange={(v) => setValues({ ...values, registration_open: v })}
        />
        <ToggleRow
          label="Require email verification"
          hint="New accounts must verify their email before signing in."
          checked={values.require_email_verification}
          onChange={(v) =>
            setValues({ ...values, require_email_verification: v })
          }
        />
        <ToggleRow
          label="Notifications enabled"
          hint="Master switch for player notifications."
          checked={values.notifications_enabled}
          onChange={(v) => setValues({ ...values, notifications_enabled: v })}
        />
        <ToggleRow
          label="Maintenance mode"
          hint="When on, the public site shows a maintenance notice. Admins can still sign in here."
          checked={values.maintenance_mode}
          onChange={(v) => setValues({ ...values, maintenance_mode: v })}
        />

        <div className="grid grid-cols-2 gap-3">
          <Field label="Theme gold (hex)" hint="e.g. #d6b35b">
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Theme gold color picker"
                value={values.theme.gold}
                onChange={(e) =>
                  setValues({
                    ...values,
                    theme: { ...values.theme, gold: e.target.value },
                  })
                }
                className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-white/15 bg-charcoal"
              />
              <Input
                value={values.theme.gold}
                onChange={(e) =>
                  setValues({
                    ...values,
                    theme: { ...values.theme, gold: e.target.value },
                  })
                }
                pattern="#[0-9a-fA-F]{6}"
              />
            </div>
          </Field>
          <Field label="Theme navy (hex)" hint="e.g. #0a1628">
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Theme navy color picker"
                value={values.theme.navy}
                onChange={(e) =>
                  setValues({
                    ...values,
                    theme: { ...values.theme, navy: e.target.value },
                  })
                }
                className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-white/15 bg-charcoal"
              />
              <Input
                value={values.theme.navy}
                onChange={(e) =>
                  setValues({
                    ...values,
                    theme: { ...values.theme, navy: e.target.value },
                  })
                }
                pattern="#[0-9a-fA-F]{6}"
              />
            </div>
          </Field>
        </div>

        <div>
          <Button
            disabled={busy || tableMissing}
            loading={busy}
            onClick={() => void save()}
          >
            Save settings
          </Button>
          {tableMissing && (
            <p className="mt-2 text-xs text-amber-200">
              Saving is disabled until the settings table is provisioned.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
