import { getAdminAccess, getService, escapeIlike } from "../_helpers";
import PlayersTable from "./PlayersTable";
import { Card, EmptyState } from "@/components/ui";
import type { Profile } from "@/lib/types";

export default async function AdminPlayersPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const q = (await searchParams)?.q?.trim() ?? "";
  const access = await getAdminAccess();
  const isSuper = access.status === "ok" && access.isSuper;
  const service = getService();

  if (!service) {
    return (
      <Card>
        <EmptyState
          title="Supabase is not configured"
          text="Player management needs the Supabase service key on the server."
        />
      </Card>
    );
  }

  let query = service
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (q) {
    const pattern = `%${escapeIlike(q)}%`;
    query = query.or(`username.ilike.${pattern},full_name.ilike.${pattern}`);
  }
  const { data, error } = await query;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-xl font-bold text-cream">Players</h2>
        <p className="text-sm text-muted">
          Search by username or display name. Email addresses live in the auth
          system, not in profiles, so email search is not available here.
          {isSuper
            ? " As a super-admin you can also change player roles."
            : " Only a super-admin can change player roles."}
        </p>
      </div>

      <form method="get" className="flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search username or display name…"
          className="w-full max-w-md rounded-lg border border-white/15 bg-charcoal px-3 py-2.5 text-sm text-cream placeholder:text-muted/60 outline-none focus:border-gold/60 focus:ring-1 focus:ring-gold/40"
        />
        <button
          type="submit"
          className="rounded-lg bg-gradient-to-r from-gold-dark via-gold-light to-gold-dark px-4 py-2.5 text-sm font-semibold text-charcoal hover:brightness-110"
        >
          Search
        </button>
        {q && (
          <a
            href="/admin/players"
            className="rounded-lg border border-gold/40 px-4 py-2.5 text-sm text-gold hover:bg-gold/10"
          >
            Clear
          </a>
        )}
      </form>

      {error ? (
        <Card>
          <EmptyState
            title="Could not load players"
            text={error.message}
          />
        </Card>
      ) : (
        <PlayersTable
          players={(data ?? []) as Profile[]}
          isSuper={isSuper}
          query={q}
        />
      )}
    </div>
  );
}
