import { adminDb, getAdminAccess, getService } from "../_helpers";
import SettingsForm from "./SettingsForm";
import AdminAccounts from "./AdminAccounts";
import { Card, EmptyState } from "@/components/ui";
import type { Json, Profile } from "@/lib/types";

export type SettingsValues = {
  app_name: string;
  tagline: string;
  support_email: string;
  registration_open: boolean;
  require_email_verification: boolean;
  notifications_enabled: boolean;
  maintenance_mode: boolean;
  theme: { gold: string; navy: string };
};

const DEFAULTS: SettingsValues = {
  app_name: "Destiny Gameroom",
  tagline: "Premium gaming lounge — play, connect, and get support.",
  support_email: "",
  registration_open: true,
  require_email_verification: false,
  notifications_enabled: true,
  maintenance_mode: false,
  theme: { gold: "#d6b35b", navy: "#0a1628" },
};

export type AdminAccountRow = {
  userId: string;
  username: string | null;
  fullName: string | null;
  role: "admin" | "super_admin";
  grantedAt: string;
};

export default async function AdminSettingsPage() {
  const access = await getAdminAccess();
  const isSuper = access.status === "ok" && access.isSuper;
  const service = getService();

  if (!service) {
    return (
      <Card>
        <EmptyState
          title="Supabase is not configured"
          text="Settings need the Supabase service key on the server."
        />
      </Card>
    );
  }

  // Read the settings table. It is not in the shared Database type (owned
  // by another phase), so this uses the admin-extended client. If the table
  // does not exist yet, fall back to defaults and say so in the UI.
  let values: SettingsValues = DEFAULTS;
  let settingsError: string | null = null;
  const db = adminDb(service);
  const { data, error } = await db.from("settings").select("key, value");
  if (error) {
    settingsError = error.message;
  } else {
    const map = new Map((data ?? []).map((r) => [r.key, r.value as Json]));
    const str = (key: keyof SettingsValues, fallback: string) => {
      const v = map.get(key as string);
      return typeof v === "string" && v !== "" ? v : fallback;
    };
    const bool = (key: keyof SettingsValues, fallback: boolean) => {
      const v = map.get(key as string);
      return typeof v === "boolean" ? v : fallback;
    };
    const themeRaw = map.get("theme");
    const theme =
      themeRaw && typeof themeRaw === "object" && !Array.isArray(themeRaw)
        ? {
            gold:
              typeof (themeRaw as Record<string, unknown>).gold === "string"
                ? (themeRaw as Record<string, string>).gold
                : DEFAULTS.theme.gold,
            navy:
              typeof (themeRaw as Record<string, unknown>).navy === "string"
                ? (themeRaw as Record<string, string>).navy
                : DEFAULTS.theme.navy,
          }
        : DEFAULTS.theme;
    values = {
      app_name: str("app_name", DEFAULTS.app_name),
      tagline: str("tagline", DEFAULTS.tagline),
      support_email: str("support_email", DEFAULTS.support_email),
      registration_open: bool("registration_open", DEFAULTS.registration_open),
      require_email_verification: bool(
        "require_email_verification",
        DEFAULTS.require_email_verification,
      ),
      notifications_enabled: bool(
        "notifications_enabled",
        DEFAULTS.notifications_enabled,
      ),
      maintenance_mode: bool("maintenance_mode", DEFAULTS.maintenance_mode),
      theme,
    };
  }

  // Admin accounts (super-admin section).
  let adminAccounts: AdminAccountRow[] = [];
  if (isSuper) {
    const { data: adminRows } = await service
      .from("admin_users")
      .select("*")
      .order("created_at", { ascending: true });
    const ids = (adminRows ?? []).map((a) => a.user_id);
    const { data: profiles } =
      ids.length > 0
        ? await service.from("profiles").select("*").in("id", ids)
        : { data: [] as Profile[] };
    const profileById = new Map(
      ((profiles ?? []) as Profile[]).map((p) => [p.id, p]),
    );
    adminAccounts = (adminRows ?? []).map((a) => ({
      userId: a.user_id,
      username: profileById.get(a.user_id)?.username ?? null,
      fullName: profileById.get(a.user_id)?.full_name ?? null,
      role: a.role,
      grantedAt: a.created_at,
    }));
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-xl font-bold text-cream">Settings</h2>
        <p className="text-sm text-muted">
          App settings stored in the settings table. Maintenance mode only
          stores the value here; the public home page reads it and shows the
          maintenance notice.
        </p>
      </div>

      {settingsError && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <strong>Settings table not available:</strong> {settingsError}{" "}
          Showing defaults instead. Saving will fail until the settings table
          (key text primary key, value jsonb) is provisioned.
        </div>
      )}

      <SettingsForm initial={values} tableMissing={settingsError !== null} />

      {isSuper && (
        <div id="admin-accounts" className="scroll-mt-6">
          <AdminAccounts
            accounts={adminAccounts}
            currentUserId={access.status === "ok" ? access.userId : ""}
          />
        </div>
      )}
    </div>
  );
}
