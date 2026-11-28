"use client";

import { useEffect, useState } from "react";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { PaymentMethod } from "@/lib/types";
import { Badge, Button, Card, Spinner } from "@/components/ui";

/** Seeded payment methods from supabase/schema.sql, shown when live data
 *  cannot be loaded. All are "Not available" in the seed. */
const FALLBACK_METHODS: PaymentMethod[] = [
  "Cash App",
  "Chime",
  "PayPal",
  "Venmo",
  "Bitcoin (BTC)",
  "Skrill",
  "Bank Deposit",
].map((name) => ({ name, status: "Not available", updated_at: "" }));

const DEPOSIT_NOTICE =
  "Deposits are not available. Deposit and payment features are disabled until legal authorization and payment-provider approval exist.";

function statusVariant(
  status: PaymentMethod["status"],
): "green" | "red" | "muted" {
  if (status === "Available") return "green";
  if (status === "Temporarily disabled") return "red";
  return "muted";
}

/**
 * DepositInfo: lists payment methods with their status labels from
 * Supabase, plus a prominent notice that deposits are not available.
 * The deposit button is always disabled and explains why.
 */
export default function DepositInfo() {
  const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setMethods(FALLBACK_METHODS);
      return;
    }
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setMethods(FALLBACK_METHODS);
      return;
    }
    let cancelled = false;
    supabase
      .from("payment_methods")
      .select("*")
      .order("name", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data || data.length === 0) {
          setMethods(FALLBACK_METHODS);
          return;
        }
        setLive(true);
        setMethods(data);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card className="border-gold/40">
      <div
        role="alert"
        className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm leading-relaxed text-red-200"
      >
        {DEPOSIT_NOTICE}
      </div>

      <h3 className="mt-5 font-display text-lg font-bold text-cream">
        Payment methods
      </h3>
      {!live && (
        <p className="mt-1 text-xs text-muted">
          Live payment status could not be loaded. Showing the default
          listing. No method here accepts a deposit.
        </p>
      )}

      {methods === null ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted">
          <Spinner size={18} /> Loading payment methods...
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-white/10">
          {methods.map((method) => (
            <li
              key={method.name}
              className="flex items-center justify-between gap-3 py-2.5"
            >
              <span className="text-sm font-medium text-cream">
                {method.name}
              </span>
              <Badge variant={statusVariant(method.status)}>
                {method.status}
              </Badge>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5">
        <Button
          variant="gold"
          disabled
          title={DEPOSIT_NOTICE}
          className="w-full sm:w-auto"
        >
          Deposit (not available)
        </Button>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          The deposit button is disabled because deposits are not available.
          Deposit and payment features stay disabled until legal authorization
          and payment-provider approval exist.
        </p>
      </div>
    </Card>
  );
}
