import { NextRequest, NextResponse } from "next/server";
import {
  adminApiContext,
  badRequest,
  logModeration,
  ok,
  readJsonBody,
} from "@/app/admin/_helpers";

/**
 * POST /api/admin/reports — moderation queue actions. Admin only.
 *   { action: "review", report_id }   -> status reviewed
 *   { action: "dismiss", report_id }  -> status dismissed
 *   { action: "action", report_id }   -> suspend the reported user,
 *                                        status actioned, moderation log row
 * Every action records reviewed_by / reviewed_at.
 */
export async function POST(req: NextRequest) {
  const ctx = await adminApiContext();
  if (ctx instanceof NextResponse) return ctx;
  const { userId: adminId, service } = ctx;

  const body = await readJsonBody(req);
  if (!body) return badRequest("Expected a JSON body.");
  const action = body.action;
  const reportId = typeof body.report_id === "string" ? body.report_id : "";
  if (action !== "review" && action !== "dismiss" && action !== "action") {
    return badRequest("action must be review, dismiss or action.");
  }
  if (!reportId) return badRequest("report_id is required.");

  const { data: report, error: reportError } = await service
    .from("reports")
    .select("id, reporter_id, reported_user_id, reason, status")
    .eq("id", reportId)
    .maybeSingle();
  if (reportError) {
    return NextResponse.json({ error: reportError.message }, { status: 500 });
  }
  if (!report) return NextResponse.json({ error: "Report not found" }, { status: 404 });
  if (report.status !== "open") {
    return badRequest(`This report is already ${report.status}.`);
  }

  const now = new Date().toISOString();

  if (action === "action") {
    if (!report.reported_user_id) {
      return badRequest("This report has no reported user to act on.");
    }
    if (report.reported_user_id === adminId) {
      return badRequest("You cannot suspend yourself from a report.");
    }
    const { error: suspendError } = await service
      .from("profiles")
      .update({ status: "suspended" })
      .eq("id", report.reported_user_id);
    if (suspendError) {
      return NextResponse.json({ error: suspendError.message }, { status: 500 });
    }
    await logModeration(service, adminId, "suspend", {
      targetUserId: report.reported_user_id,
      targetType: "profile",
      details: { via: "report", report_id: reportId, reason: report.reason },
    });
  }

  const newStatus =
    action === "review" ? "reviewed" : action === "dismiss" ? "dismissed" : "actioned";
  const { error } = await service
    .from("reports")
    .update({ status: newStatus, reviewed_by: adminId, reviewed_at: now })
    .eq("id", reportId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logModeration(service, adminId, `report_${newStatus}`, {
    targetUserId: report.reported_user_id,
    targetType: "report",
    details: { report_id: reportId, reason: report.reason },
  });
  return ok({ status: newStatus });
}
