import { getService } from "../_helpers";
import PaymentsManager from "./PaymentsManager";
import { Card, EmptyState } from "@/components/ui";
import type { PaymentMethod } from "@/lib/types";

export default async function AdminPaymentsPage() {
  const service = getService();
  if (!service) {
    return (
      <Card>
        <EmptyState
          title="Supabase is not configured"
          text="Payment information needs the Supabase service key on the server."
        />
      </Card>
    );
  }
  const { data, error } = await service
    .from("payment_methods")
    .select("*")
    .order("name", { ascending: true });

  return (
    <div className="flex flex-col gap-4">
      <div
        role="alert"
        className="rounded-xl border border-amber-500/50 bg-amber-500/10 px-5 py-4"
      >
        <h2 className="font-display text-lg font-bold text-amber-200">
          Payment collection is DISABLED.
        </h2>
        <p className="mt-1 text-sm text-amber-100/90">
          Deposits, withdrawals and wagering require legal authorization and
          payment-provider approval. These controls only change the displayed
          information. There is no payment processing code in this app.
        </p>
      </div>

      <div>
        <h2 className="font-display text-xl font-bold text-cream">
          Payment methods
        </h2>
        <p className="text-sm text-muted">
          Displayed payment information only. Changing a status changes what
          players see listed, nothing else.
        </p>
      </div>

      {error ? (
        <Card>
          <EmptyState title="Could not load payment methods" text={error.message} />
        </Card>
      ) : (
        <PaymentsManager methods={(data ?? []) as PaymentMethod[]} />
      )}
    </div>
  );
}
