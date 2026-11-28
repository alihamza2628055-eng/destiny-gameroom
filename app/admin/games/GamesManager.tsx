"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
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
} from "@/components/ui";
import { fmtDate } from "../_format";
import type { Game } from "@/lib/types";

type GameForm = {
  name: string;
  url: string;
  description: string;
  category: string;
  logo_url: string;
  download_url: string;
  play_url: string;
  status: "active" | "inactive" | "disabled";
  sort_order: string;
};

const emptyForm: GameForm = {
  name: "",
  url: "",
  description: "",
  category: "",
  logo_url: "",
  download_url: "",
  play_url: "",
  status: "inactive",
  sort_order: "0",
};

function toForm(g: Game): GameForm {
  return {
    name: g.name,
    url: g.url,
    description: g.description ?? "",
    category: g.category ?? "",
    logo_url: g.logo_url ?? "",
    download_url: g.download_url ?? "",
    play_url: g.play_url ?? "",
    status: g.status,
    sort_order: String(g.sort_order),
  };
}

async function callGames(
  method: "POST" | "PUT" | "DELETE",
  body: Record<string, unknown> | FormData,
) {
  const isForm = body instanceof FormData;
  const res = await fetch("/api/admin/games", {
    method,
    headers: isForm ? undefined : { "Content-Type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as Record<string, unknown>;
}

function statusBadge(status: Game["status"]) {
  if (status === "active") return <Badge variant="green">active</Badge>;
  if (status === "disabled") return <Badge variant="red">disabled</Badge>;
  return <Badge variant="muted">inactive</Badge>;
}

export default function GamesManager({ games }: { games: Game[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState<GameForm>(emptyForm);
  const [editing, setEditing] = useState<Game | null>(null);
  const [editForm, setEditForm] = useState<GameForm>(emptyForm);
  const [deleting, setDeleting] = useState<Game | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [iconFor, setIconFor] = useState<number | null>(null);

  async function submitAdd() {
    setError(null);
    setBusy(true);
    try {
      await callGames("POST", {
        name: addForm.name,
        url: addForm.url,
        description: addForm.description || undefined,
        category: addForm.category || undefined,
        logo_url: addForm.logo_url || undefined,
        download_url: addForm.download_url || undefined,
        play_url: addForm.play_url || undefined,
        sort_order: Number(addForm.sort_order) || 0,
      });
      setAddForm(emptyForm);
      setShowAdd(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add the game");
    } finally {
      setBusy(false);
    }
  }

  async function submitEdit() {
    if (!editing) return;
    setError(null);
    setBusy(true);
    try {
      await callGames("PUT", {
        id: editing.id,
        name: editForm.name,
        url: editForm.url,
        description: editForm.description || null,
        category: editForm.category || null,
        logo_url: editForm.logo_url || null,
        download_url: editForm.download_url || null,
        play_url: editForm.play_url || null,
        status: editForm.status,
        sort_order: Number(editForm.sort_order) || 0,
      });
      setEditing(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the game");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setError(null);
    setBusy(true);
    try {
      await callGames("DELETE", { id: deleting.id });
      setDeleting(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the game");
    } finally {
      setBusy(false);
    }
  }

  async function uploadIcon(gameId: number, file: File) {
    setError(null);
    setUploadingId(gameId);
    try {
      const form = new FormData();
      form.append("id", String(gameId));
      form.append("icon", file);
      await callGames("PUT", form);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Icon upload failed");
    } finally {
      setUploadingId(null);
    }
  }

  function formFields(form: GameForm, setForm: (f: GameForm) => void, showStatus: boolean) {
    return (
      <div className="flex flex-col gap-3">
        <Field label="Name">
          <Input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Game name"
            required
          />
        </Field>
        <Field label="URL" hint="External platform link (http or https).">
          <Input
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
            placeholder="https://…"
            required
          />
        </Field>
        <Field label="Description">
          <Textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={2}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Input
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="e.g. Slots"
            />
          </Field>
          <Field label="Sort order">
            <Input
              type="number"
              value={form.sort_order}
              onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Logo URL">
          <Input
            value={form.logo_url}
            onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
            placeholder="https://… (or upload an icon below)"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Download URL">
            <Input
              value={form.download_url}
              onChange={(e) => setForm({ ...form, download_url: e.target.value })}
              placeholder="https://…"
            />
          </Field>
          <Field label="Play URL">
            <Input
              value={form.play_url}
              onChange={(e) => setForm({ ...form, play_url: e.target.value })}
              placeholder="https://…"
            />
          </Field>
        </div>
        {showStatus && (
          <Field label="Status">
            <Select
              value={form.status}
              onChange={(e) =>
                setForm({
                  ...form,
                  status: e.target.value as GameForm["status"],
                })
              }
            >
              <option value="active">active</option>
              <option value="inactive">inactive</option>
              <option value="disabled">disabled</option>
            </Select>
          </Field>
        )}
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
          <Plus size={16} /> {showAdd ? "Cancel" : "Add game"}
        </Button>
      </div>

      {showAdd && (
        <Card>
          <h3 className="mb-3 font-display text-lg font-bold text-cream">
            Add a game
          </h3>
          {formFields(addForm, setAddForm, false)}
          <p className="mt-3 text-xs text-muted">
            New games are created <strong className="text-cream">inactive</strong> by
            default. Activate them from the table after review.
          </p>
          <div className="mt-4 flex gap-2">
            <Button disabled={busy} loading={busy} onClick={() => void submitAdd()}>
              Add game (inactive)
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

      {games.length === 0 ? (
        <Card>
          <EmptyState title="No games yet" text="Add your first game above." />
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-3">Game</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {games.map((g) => (
                <tr key={g.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {g.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={g.logo_url}
                          alt=""
                          className="h-10 w-10 rounded-lg border border-gold/20 object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-gold/20 bg-navy-light text-lg font-bold text-gold">
                          {(g.name[0] ?? "?").toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-cream">{g.name}</p>
                        <a
                          href={g.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block max-w-64 truncate text-xs text-gold hover:underline"
                        >
                          {g.url}
                        </a>
                        {g.description && (
                          <p className="max-w-64 truncate text-xs text-muted">
                            {g.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted">{g.category ?? "—"}</td>
                  <td className="px-4 py-3">{statusBadge(g.status)}</td>
                  <td className="px-4 py-3 text-muted">{fmtDate(g.updated_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={uploadingId === g.id}
                        loading={uploadingId === g.id}
                        onClick={() => {
                          setIconFor(g.id);
                          fileRef.current?.click();
                        }}
                      >
                        <ImagePlus size={14} /> Icon
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditing(g);
                          setEditForm(toForm(g));
                        }}
                      >
                        <Pencil size={14} /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setDeleting(g)}
                      >
                        <Trash2 size={14} /> Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && iconFor !== null) void uploadIcon(iconFor, file);
          e.target.value = "";
        }}
      />

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? `Edit: ${editing.name}` : undefined}
      >
        {formFields(editForm, setEditForm, true)}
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
        title="Delete game?"
      >
        <p className="text-sm text-muted">
          Delete <strong className="text-cream">{deleting?.name}</strong>? The
          game link and its icon will be removed. This cannot be undone.
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="danger"
            disabled={busy}
            loading={busy}
            onClick={() => void confirmDelete()}
          >
            Delete game
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>
            Cancel
          </Button>
        </div>
      </Modal>
    </>
  );
}
