import { NextRequest, NextResponse } from "next/server";
import {
  adminApiContext,
  badRequest,
  logModeration,
  ok,
  readJsonBody,
} from "@/app/admin/_helpers";

/**
 * POST /api/admin/payments — change the DISPLAYED status of a payment method.
 *   { name, status: "Available" | "Not available" | "Temporarily disabled" }
 *
 * Display-only configuration. Payment collection is DISABLED: there is no
 * deposit, withdrawal or wagering code anywhere in this app, and this
 * endpoint cannot process or collect a payment.
 */
const STATUSES = ["Available", "Not available", "Temporarily disabled"] as const;

export async function POST(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service } = ctx;

  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body.");
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const status = body.status;
  if (!name) return badRequest("name is required.");
  if (typeof status !== "string" || !(STATUSES as readonly string[]).includes(status)) {
    return badRequest(
      "status must be Available, Not available or Temporarily disabled.",
    );
  }

  const { data, error } = await service
    .from("payment_methods")
    .update({
      status: status as "Available" | "Not available" | "Temporarily disabled",
    })
    .eq("name", name)
    .select("name")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Payment method not found" }, { status: 404 });

  await logModeration(service, adminId, "payment_method_update", {
    targetType: "payment_method",
    details: { name, status },
  });
  return ok();
}
