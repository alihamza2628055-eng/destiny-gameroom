"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Gift } from "lucide-react";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { Button, Card, Spinner } from "@/components/ui";

/**
 * claim_daily_spin() is defined in supabase/schema.sql but is not declared
 * in the generated Database Functions type, so the RPC is called through a
 * narrowly typed cast instead of the typed client method.
 */
type ClaimSpinResult = {
  data: { points_awarded?: number } | null;
  error: { message: string } | null;
};

async function callClaimDailySpin(
  supabase: NonNullable<ReturnType<typeof getBrowserSupabase>>,
): Promise<ClaimSpinResult> {
  const rpc = (
    supabase as unknown as {
      rpc: (name: string) => Promise<ClaimSpinResult>;
    }
  ).rpc;
  return rpc("claim_daily_spin");
}

/**
 * Daily rewards: shows the signed-in user's points balance from
 * reward_balances and a "Claim daily spin" button that calls the
 * claim_daily_spin RPC (one spin per UTC day, enforced server-side by a
 * unique constraint). Requires login. Points are non-cash entertainment
 * points with no cash or free-play redemption value.
 */
export default function RewardsPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [points, setPoints] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [claiming, setClaiming] = useState(false);

  const loadBalance = useCallback(async () => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setUserId(null);
      setAuthChecked(true);
      return;
    }
    setUserId(user.id);
    setAuthChecked(true);
    const { data, error } = await supabase
      .from("reward_balances")
      .select("points")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!error) setPoints(data?.points ?? 0);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setAuthChecked(true);
      return;
    }
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setAuthChecked(true);
      return;
    }
    loadBalance();
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      loadBalance();
    });
    return () => {
      listener.subscription.unsubscribe();
    };
  }, [loadBalance]);

  async function handleClaim() {
    const supabase = getBrowserSupabase();
    if (!supabase || !userId) return;
    setClaiming(true);
    setNotice("");
    try {
      const { data, error } = await callClaimDailySpin(supabase);
      if (error) {
        setNotice(error.message);
      } else {
        setNotice(
          `You received ${data?.points_awarded ?? 0} points. Come back tomorrow for your next daily spin.`,
        );
        await loadBalance();
      }
    } catch {
      setNotice("The daily spin could not be claimed. Please try again later.");
    } finally {
      setClaiming(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-8">
      <Link
        href="/"
        className="flex items-center gap-2 font-display text-lg font-bold tracking-wide text-cream"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-gold-dark via-gold-light to-gold-dark text-lg text-charcoal">
          ♠
        </span>
        DESTINY GAMEROOM
      </Link>

      <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-gold">
        A little daily luck
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold text-cream sm:text-4xl">
        Daily rewards
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Points are non-cash entertainment points with no cash or free-play
        redemption value.
      </p>

      {!isSupabaseConfigured() ? (
        <Card className="mt-6">
          Set Supabase environment variables to enable daily rewards.
        </Card>
      ) : !authChecked ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-muted">
          <Spinner size={18} /> Checking your account...
        </p>
      ) : !userId ? (
        <Card className="mt-6">
          <h2 className="font-display text-xl font-bold text-cream">
            Sign in to claim your daily spin
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Daily spins are tied to your account, one per UTC day.
          </p>
          <Link href="/auth/login" className="mt-4 inline-block">
            <Button variant="gold">Sign in</Button>
          </Link>
        </Card>
      ) : (
        <Card className="mt-6">
          <div className="flex flex-col items-center gap-6 py-4 text-center sm:flex-row sm:text-left">
            <span className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-2 border-gold/60 bg-gradient-to-br from-gold-dark/30 to-navy-light text-gold">
              <Gift size={28} />
              <span className="text-xs font-bold tracking-wider">SPIN</span>
            </span>
            <div className="flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-gold">
                Your reward balance
              </p>
              <p className="mt-1 font-display text-4xl font-bold text-cream">
                {points === null ? (
                  <Spinner size={28} />
                ) : (
                  <>
                    {points}{" "}
                    <span className="text-lg text-muted">points</span>
                  </>
                )}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                One server-verified spin per account each UTC day. If you
                have already claimed today, the server will say so.
              </p>
              <Button
                variant="gold"
                size="lg"
                className="mt-4"
                onClick={handleClaim}
                loading={claiming}
                disabled={claiming}
              >
                Claim daily spin
              </Button>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                100 points is a progress milestone only. No cash-equivalent
                reward is enabled.
              </p>
            </div>
          </div>
          {notice && (
            <p
              role="status"
              className="mt-4 rounded-lg border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold-light"
            >
              {notice}
            </p>
          )}
        </Card>
      )}
    </main>
  );
}
