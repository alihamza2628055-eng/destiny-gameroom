import { getService } from "../_helpers";
import PromotionsManager from "./PromotionsManager";
import { Card, EmptyState } from "@/components/ui";
import type { Promotion } from "@/lib/types";

export default async function AdminPromotionsPage() {
  const service = getService();
  if (!service) {
    return (
      <Card>
        <EmptyState
          title="Supabase is not configured"
          text="Promotion management needs the Supabase service key on the server."
        />
      </Card>
    );
  }
  const { data, error } = await service
    .from("promotions")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-xl font-bold text-cream">Promotions</h2>
        <p className="text-sm text-muted">
          Promotional information only. Draft promotions are not shown to
          players; active ones are shown inside their start/end window.
        </p>
      </div>
      {error ? (
        <Card>
          <EmptyState title="Could not load promotions" text={error.message} />
        </Card>
      ) : (
        <PromotionsManager promotions={(data ?? []) as Promotion[]} />
      )}
    </div>
  );
}
