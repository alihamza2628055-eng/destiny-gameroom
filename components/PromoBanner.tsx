"use client";

import { useEffect, useState } from "react";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Promotion } from "@/lib/types";
import { Badge, Card, Spinner } from "@/components/ui";

/**
 * Display-only promotional texts. These are never redeemable from this UI:
 * each card carries a "Not active" badge and the note that it is display
 * only until legal and payment-provider approval exist.
 */
const DISPLAY_PROMOS = [
  { title: "$5 Redeemable Freeplay", text: "A freeplay offer shown for display." },
  { title: "200% Signup Bonus", text: "A signup bonus offer shown for display." },
  { title: "100% Regular Bonus", text: "A regular bonus offer shown for display." },
  { title: "100% Referral Bonus", text: "A referral bonus offer shown for display." },
] as const;

const DISPLAY_NOTE =
  "Display only. Not active until legal and payment-provider approval.";
const INACTIVE_NOTICE = "This promotion is not active.";

/**
 * PromoBanner: fetches active promotions from Supabase (active=true and
 * within starts_at/ends_at when those dates are set) and renders them as
 * gold cards. When none are active, renders the four configurable promo
 * texts as display cards, each with a clear "Not active" badge. No claim
 * button here performs any action.
 */
export default function PromoBanner() {
  const [promotions, setPromotions] = useState<Promotion[] | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setPromotions([]);
      return;
    }
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setPromotions([]);
      return;
    }
    let cancelled = false;
    supabase
      .from("promotions")
      .select("*")
      .eq("active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          setPromotions([]);
          return;
        }
        const now = new Date();
        const current = data.filter((promo) => {
          if (promo.starts_at && new Date(promo.starts_at) > now) return false;
          if (promo.ends_at && new Date(promo.ends_at) < now) return false;
          if (promo.expires_at && new Date(promo.expires_at) < now) return false;
          return true;
        });
        setPromotions(current);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (promotions === null) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted">
        <Spinner size={18} /> Loading promotions...
      </div>
    );
  }

  if (promotions.length > 0) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {promotions.map((promo) => (
          <Card
            key={promo.id}
            className="border-gold/40 bg-gradient-to-br from-gold-dark/25 via-panel to-panel"
          >
            {promo.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={promo.image_url}
                alt={promo.title}
                className="mb-3 h-32 w-full rounded-lg object-cover"
              />
            )}
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">
              Destiny offer
            </p>
            <h3 className="mt-1 font-display text-xl font-bold text-cream">
              {promo.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {promo.description}
            </p>
            {promo.ends_at && (
              <p className="mt-2 text-xs text-muted">
                Ends {new Date(promo.ends_at).toLocaleDateString()}
              </p>
            )}
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div>
      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold-light"
        >
          {notice}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {DISPLAY_PROMOS.map((promo) => (
          <Card
            key={promo.title}
            className="border-gold/40 bg-gradient-to-br from-gold-dark/25 via-panel to-panel"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                Destiny special
              </p>
              <Badge variant="muted">Not active</Badge>
            </div>
            <h3 className="mt-2 font-display text-xl font-bold text-cream">
              {promo.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {promo.text}
            </p>
            <p className="mt-3 text-xs leading-relaxed text-muted">{DISPLAY_NOTE}</p>
            <button
              type="button"
              onClick={() => setNotice(INACTIVE_NOTICE)}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-gold/40 px-3 py-2 text-xs font-semibold text-gold transition hover:border-gold hover:bg-gold/10"
            >
              View details
            </button>
          </Card>
        ))}
      </div>
    </div>
  );
}
