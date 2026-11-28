"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  Textarea,
  Toggle,
} from "@/components/ui";
import { fmtDate, toDatetimeLocal } from "../_format";
import type { Promotion } from "@/lib/types";

type PromoForm = {
  title: string;
  description: string;
  image_url: string;
  active: boolean;
  starts_at: string;
  ends_at: string;
  target_audience: string;
  sort_order: string;
};

const emptyForm: PromoForm = {
  title: "",
  description: "",
  image_url: "",
  active: false,
  starts_at: "",
  ends_at: "",
  target_audience: "all",
  sort_order: "0",
};

function toForm(p: Promotion): PromoForm {
  return {
    title: p.title,
    description: p.description,
    image_url: p.image_url ?? "",
    active: p.active,
    starts_at: toDatetimeLocal(p.starts_at),
    ends_at: toDatetimeLocal(p.ends_at),
    target_audience: p.target_audience ?? "all",
    sort_order: String(p.sort_order),
  };
}

async function callPromotions(
  method: "POST" | "PUT" | "DELETE",
  body: Record<string, unknown>,
) {
  const res = await fetch("/api/admin/promotions", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
}

function promoState(p: Promotion): { label: string; variant: "green" | "gold" | "muted" } {
  if (!p.active) return { label: "Draft", variant: "muted" };
  const now = Date.now();
  if (p.starts_at && new Date(p.starts_at).getTime() > now) {
    return { label: "Scheduled", variant: "gold" };
  }
  if (p.ends_at && new Date(p.ends_at).getTime() < now) {
    return { label: "Expired", variant: "muted" };
  }
  return { label: "Active", variant: "green" };
}

export default function PromotionsManager({
  promotions,
}: {
  promotions: Promotion[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState<PromoForm>(emptyForm);
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [editForm, setEditForm] = useState<PromoForm>(emptyForm);
  const [deleting, setDeleting] = useState<Promotion | null>(null);

  function payload(form: PromoForm) {
    return {
      title: form.title,
      description: form.description,
      image_url: form.image_url || null,
      active: form.active,
      starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
      ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
      target_audience: form.target_audience,
      sort_order: Number(form.sort_order) || 0,
    };
  }

  async function submitAdd() {
    setError(null);
    setBusy(true);
    try {
      await callPromotions("POST", payload(addForm));
      setAddForm(emptyForm);
      setShowAdd(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add the promotion");
    } finally {
      setBusy(false);
    }
  }

  async function submitEdit() {
    if (!editing) return;
    setError(null);
    setBusy(true);
    try {
      await callPromotions("PUT", { id: editing.id, ...payload(editForm) });
      setEditing(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the promotion");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setError(null);
    setBusy(true);
    try {
      await callPromotions("DELETE", { id: deleting.id });
      setDeleting(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the promotion");
    } finally {
      setBusy(false);
    }
  }

  function formFields(form: PromoForm, setForm: (f: PromoForm) => void) {
    return (
      <div className="flex flex-col gap-3">
        <Field label="Title">
          <Input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Promotion title"
            required
          />
        </Field>
        <Field label="Description">
          <Textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={3}
          />
        </Field>
        <Field label="Image URL">
          <Input
            value={form.image_url}
            onChange={(e) => setForm({ ...form, image_url: e.target.value })}
            placeholder="https://…"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts at">
            <Input
              type="datetime-local"
              value={form.starts_at}
              onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
            />
          </Field>
          <Field label="Ends at">
            <Input
              type="datetime-local"
              value={form.ends_at}
              onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Target audience">
            <Select
              value={form.target_audience}
              onChange={(e) =>
                setForm({ ...form, target_audience: e.target.value })
              }
            >
              <option value="all">All players</option>
              <option value="online">Online players</option>
              <option value="admins">Admins</option>
              <option value="custom">Custom (see notes)</option>
            </Select>
          </Field>
          <Field label="Sort order">
            <Input
              type="number"
              value={form.sort_order}
              onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
            />
          </Field>
        </div>
        <div className="flex items-center gap-3">
          <Toggle
            checked={form.active}
            onChange={(v) => setForm({ ...form, active: v })}
            label="Active"
          />
          <span className="text-sm text-cream">
            {form.active ? "Active — visible to players" : "Draft — hidden from players"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <>
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={() => setShowAdd((v) => !v)}>
          <Plus size={16} /> {showAdd ? "Cancel" : "Add promotion"}
        </Button>
      </div>

      {showAdd && (
        <Card>
          <h3 className="mb-3 font-display text-lg font-bold text-cream">
            Add a promotion
          </h3>
          {formFields(addForm, setAddForm)}
          <div className="mt-4 flex gap-2">
            <Button disabled={busy} loading={busy} onClick={() => void submitAdd()}>
              Save promotion
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setAddForm(emptyForm);
                setShowAdd(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {promotions.length === 0 ? (
        <Card>
          <EmptyState
            title="No promotions yet"
            text="Add your first promotion above. Keep it a draft until it is reviewed."
          />
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-3">Promotion</th>
                <th className="px-4 py-3">Audience</th>
                <th className="px-4 py-3">Window</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {promotions.map((p) => {
                const state = promoState(p);
                return (
                  <tr key={p.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-cream">{p.title}</p>
                      <p className="max-w-md truncate text-xs text-muted">
                        {p.description}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted">{p.target_audience}</td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {p.starts_at ? fmtDate(p.starts_at) : "—"}
                      {" → "}
                      {p.ends_at ? fmtDate(p.ends_at) : "no end"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={state.variant}>{state.label}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditing(p);
                            setEditForm(toForm(p));
                          }}
                        >
                          <Pencil size={14} /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => setDeleting(p)}
                        >
                          <Trash2 size={14} /> Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? `Edit: ${editing.title}` : undefined}
      >
        {formFields(editForm, setEditForm)}
        <div className="mt-4 flex gap-2">
          <Button disabled={busy} loading={busy} onClick={() => void submitEdit()}>
            Save changes
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => setEditing(null)}>
            Cancel
          </Button>
        </div>
      </Modal>

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete promotion?"
      >
        <p className="text-sm text-muted">
          Delete <strong className="text-cream">{deleting?.title}</strong>? This
          cannot be undone.
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="danger"
            disabled={busy}
            loading={busy}
            onClick={() => void confirmDelete()}
          >
            Delete promotion
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>
            Cancel
          </Button>
        </div>
      </Modal>
    </>
  );
}
