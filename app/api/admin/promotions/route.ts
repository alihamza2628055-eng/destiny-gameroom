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
 * POST /api/admin/promotions — create.
 *   { title, description, image_url?, active?, starts_at?, ends_at?,
 *     target_audience?, sort_order? }
 * PUT /api/admin/promotions — update. { id, ...same fields }
 * DELETE /api/admin/promotions — { id }
 * All actions are admin-checked and logged. `active` false = Draft.
 */

function cleanStr(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

function cleanDate(v: unknown): string | null {
  if (typeof v !== "string" || v.trim() === "") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function parseFields(
  body: Record<string, unknown>,
): Database["public"]["Tables"]["promotions"]["Update"] {
  const patch: Database["public"]["Tables"]["promotions"]["Update"] = {};
  if (body.title !== undefined) patch.title = cleanStr(body.title) ?? undefined;
  if (body.description !== undefined)
    patch.description = cleanStr(body.description) ?? undefined;
  if (body.image_url !== undefined) patch.image_url = cleanStr(body.image_url);
  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") {
      throw new Error("active must be true or false.");
    }
    patch.active = body.active;
  }
  if (body.starts_at !== undefined) {
    const d = cleanDate(body.starts_at);
    if (body.starts_at !== null && body.starts_at !== "" && d === null) {
      throw new Error("starts_at must be a valid date/time.");
    }
    patch.starts_at = d;
  }
  if (body.ends_at !== undefined) {
    const d = cleanDate(body.ends_at);
    if (body.ends_at !== null && body.ends_at !== "" && d === null) {
      throw new Error("ends_at must be a valid date/time.");
    }
    patch.ends_at = d;
  }
  if (body.target_audience !== undefined) {
    patch.target_audience = cleanStr(body.target_audience) ?? "all";
  }
  if (body.sort_order !== undefined) {
    if (typeof body.sort_order !== "number" || !Number.isFinite(body.sort_order)) {
      throw new Error("sort_order must be a number.");
    }
    patch.sort_order = Math.trunc(body.sort_order);
  }
  return patch;
}

export async function POST(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service } = ctx;

  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body.");
  let patch: Database["public"]["Tables"]["promotions"]["Update"];
  try {
    patch = parseFields(body);
  } catch (e) {
    return badRequest(e instanceof Error ? e.message : "Invalid fields.");
  }
  if (!patch.title) return badRequest("title is required.");
  if (!patch.description) return badRequest("description is required.");
  if (
    typeof patch.starts_at === "string" &&
    typeof patch.ends_at === "string" &&
    new Date(patch.ends_at) <= new Date(patch.starts_at)
  ) {
    return badRequest("ends_at must be after starts_at.");
  }

  const { data, error } = await service
    .from("promotions")
    .insert({
      title: patch.title,
      description: patch.description,
      image_url: patch.image_url ?? null,
      active: patch.active ?? false,
      starts_at: patch.starts_at ?? null,
      ends_at: patch.ends_at ?? null,
      target_audience: patch.target_audience ?? "all",
      sort_order: patch.sort_order ?? 0,
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logModeration(service, adminId, "promotion_create", {
    targetType: "promotion",
    details: { promotion_id: data.id, title: patch.title },
  });
  return ok({ id: data.id });
}

export async function PUT(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service } = ctx;

  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body.");
  const id = typeof body.id === "number" ? body.id : Number(body.id);
  if (!Number.isFinite(id)) return badRequest("A valid promotion id is required.");
  let patch: Database["public"]["Tables"]["promotions"]["Update"];
  try {
    patch = parseFields(body);
  } catch (e) {
    return badRequest(e instanceof Error ? e.message : "Invalid fields.");
  }
  if (patch.title !== undefined && patch.title.trim() === "")
    return badRequest("title cannot be empty.");
  if (patch.description !== undefined && patch.description.trim() === "")
    return badRequest("description cannot be empty.");
  if (Object.keys(patch).length === 0) return badRequest("Nothing to update.");

  const { error } = await service.from("promotions").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logModeration(service, adminId, "promotion_update", {
    targetType: "promotion",
    details: { promotion_id: id, ...patch },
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
  if (!Number.isFinite(id)) return badRequest("A valid promotion id is required.");

  const { data: promo } = await service
    .from("promotions")
    .select("id, title")
    .eq("id", id)
    .maybeSingle();
  if (!promo) return NextResponse.json({ error: "Promotion not found" }, { status: 404 });

  const { error } = await service.from("promotions").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await logModeration(service, adminId, "promotion_delete", {
    targetType: "promotion",
    details: { promotion_id: id, title: promo.title },
  });
  return ok();
}
