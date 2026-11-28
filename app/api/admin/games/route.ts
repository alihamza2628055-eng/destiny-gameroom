import { NextRequest, NextResponse } from "next/server";
import {
  adminApiContext,
  badRequest,
  logModeration,
  ok,
  readJsonBody,
} from "@/app/admin/_helpers";
import type { Database } from "@/lib/types";

/**
 * POST /api/admin/games — create. New games are always created inactive.
 *   { name, url, description?, category?, logo_url?, download_url?, play_url?,
 *     sort_order? }
 * PUT /api/admin/games — update (JSON) or icon upload (multipart FormData).
 *   JSON: { id, name?, url?, description?, category?, logo_url?,
 *           download_url?, play_url?, sort_order?,
 *           status?: "active" | "inactive" | "disabled" }
 *   FormData: { id, icon: File } -> uploads to Storage bucket `game-icons`
 *           at `games/<id>/icon.<ext>` and updates logo_url.
 * DELETE /api/admin/games — { id }. Also removes the icon file best-effort.
 * All actions are admin-checked and logged.
 */

const GAME_STATUSES = ["active", "inactive", "disabled"] as const;

function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function cleanStr(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

export async function POST(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service } = ctx;

  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body.");
  const name = cleanStr(body.name);
  const url = cleanStr(body.url);
  if (!name) return badRequest("name is required.");
  if (!url || !isValidHttpUrl(url)) {
    return badRequest("url must be a valid http(s) URL.");
  }
  const sortOrder =
    typeof body.sort_order === "number" && Number.isFinite(body.sort_order)
      ? Math.trunc(body.sort_order)
      : 0;

  const { data, error } = await service
    .from("games")
    .insert({
      name,
      url,
      description: cleanStr(body.description),
      category: cleanStr(body.category),
      logo_url: cleanStr(body.logo_url),
      download_url: cleanStr(body.download_url),
      play_url: cleanStr(body.play_url),
      sort_order: sortOrder,
      // New games are created inactive by default, whatever the caller sends.
      status: "inactive",
      active: false,
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logModeration(service, adminId, "game_create", {
    targetType: "game",
    details: { game_id: data.id, name, url },
  });
  return ok({ id: data.id });
}

export async function PUT(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service } = ctx;

  const contentType = req.headers.get("content-type") ?? "";

  // ---- Icon upload (multipart) ----
  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return badRequest("Could not read the uploaded file.");
    }
    const idRaw = form.get("id");
    const file = form.get("icon");
    const id = typeof idRaw === "string" ? Number(idRaw) : NaN;
    if (!Number.isFinite(id)) return badRequest("A valid game id is required.");
    if (!(file instanceof File) || file.size === 0) {
      return badRequest("An icon file is required.");
    }
    if (!file.type.startsWith("image/")) {
      return badRequest("The icon must be an image file.");
    }
    if (file.size > 2 * 1024 * 1024) {
      return badRequest("The icon must be smaller than 2 MB.");
    }
    const ext = (file.name.split(".").pop() ?? "png")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "png";
    const path = `games/${id}/icon.${ext}`;
    const { error: uploadError } = await service.storage
      .from("game-icons")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (uploadError) {
      return NextResponse.json(
        {
          error: `Icon upload failed: ${uploadError.message}. Make sure the public Storage bucket "game-icons" exists.`,
        },
        { status: 500 },
      );
    }
    const {
      data: { publicUrl },
    } = service.storage.from("game-icons").getPublicUrl(path);
    const { error } = await service
      .from("games")
      .update({ logo_url: publicUrl })
      .eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await logModeration(service, adminId, "game_icon_upload", {
      targetType: "game",
      details: { game_id: id, path },
    });
    return ok({ logo_url: publicUrl });
  }

  // ---- JSON update ----
  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body or multipart FormData.");
  const id = typeof body.id === "number" ? body.id : Number(body.id);
  if (!Number.isFinite(id)) return badRequest("A valid game id is required.");

  const patch: Database["public"]["Tables"]["games"]["Update"] = {};
  if (body.name !== undefined) {
    const name = cleanStr(body.name);
    if (!name) return badRequest("name cannot be empty.");
    patch.name = name;
  }
  if (body.url !== undefined) {
    const url = cleanStr(body.url);
    if (!url || !isValidHttpUrl(url)) {
      return badRequest("url must be a valid http(s) URL.");
    }
    patch.url = url;
  }
  if (body.description !== undefined) patch.description = cleanStr(body.description);
  if (body.category !== undefined) patch.category = cleanStr(body.category);
  if (body.logo_url !== undefined) patch.logo_url = cleanStr(body.logo_url);
  if (body.download_url !== undefined) patch.download_url = cleanStr(body.download_url);
  if (body.play_url !== undefined) patch.play_url = cleanStr(body.play_url);
  if (body.sort_order !== undefined) {
    if (typeof body.sort_order !== "number" || !Number.isFinite(body.sort_order)) {
      return badRequest("sort_order must be a number.");
    }
    patch.sort_order = Math.trunc(body.sort_order);
  }
  if (body.status !== undefined) {
    if (
      typeof body.status !== "string" ||
      !(GAME_STATUSES as readonly string[]).includes(body.status)
    ) {
      return badRequest("status must be active, inactive or disabled.");
    }
    patch.status = body.status as (typeof GAME_STATUSES)[number];
    // Keep the legacy `active` boolean in sync with status.
    patch.active = body.status === "active";
  }
  if (Object.keys(patch).length === 0) {
    return badRequest("Nothing to update.");
  }

  const { error } = await service.from("games").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logModeration(service, adminId, "game_update", {
    targetType: "game",
    details: { game_id: id, ...patch },
  });
  return ok();
}

export async function DELETE(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service } = ctx;

  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body.");
  const id = typeof body.id === "number" ? body.id : Number(body.id);
  if (!Number.isFinite(id)) return badRequest("A valid game id is required.");

  const { data: game } = await service
    .from("games")
    .select("id, name, logo_url")
    .eq("id", id)
    .maybeSingle();
  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

  const { error } = await service.from("games").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Best-effort icon cleanup: derive the storage path from logo_url.
  try {
    if (game.logo_url && game.logo_url.includes("/game-icons/")) {
      const path = game.logo_url.split("/game-icons/")[1];
      if (path) {
        await service.storage.from("game-icons").remove([decodeURIComponent(path)]);
      }
    }
  } catch {
    // Icon cleanup is best-effort; the game row is already deleted.
  }

  await logModeration(service, adminId, "game_delete", {
    targetType: "game",
    details: { game_id: id, name: game.name },
  });
  return ok();
}
