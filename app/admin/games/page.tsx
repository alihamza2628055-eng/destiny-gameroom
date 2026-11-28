import { getService } from "../_helpers";
import GamesManager from "./GamesManager";
import { Card, EmptyState } from "@/components/ui";
import type { Game } from "@/lib/types";

export default async function AdminGamesPage() {
  const service = getService();
  if (!service) {
    return (
      <Card>
        <EmptyState
          title="Supabase is not configured"
          text="Game management needs the Supabase service key on the server."
        />
      </Card>
    );
  }
  const { data, error } = await service
    .from("games")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-xl font-bold text-cream">Games</h2>
        <p className="text-sm text-muted">
          External game links. New games are created inactive by default and
          must be reviewed before they are shown to players. Icons upload to
          the <code className="text-gold">game-icons</code> Storage bucket.
        </p>
      </div>
      {error ? (
        <Card>
          <EmptyState title="Could not load games" text={error.message} />
        </Card>
      ) : (
        <GamesManager games={(data ?? []) as Game[]} />
      )}
    </div>
  );
}
