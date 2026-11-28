"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Download,
  Gift,
  LogOut,
  Menu,
  MessageCircle,
  ShieldCheck,
  X,
} from "lucide-react";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Game, Profile } from "@/lib/types";
import { Avatar, Button, Card, EmptyState, Spinner } from "@/components/ui";
import GameCard from "@/components/GameCard";
import PromoBanner from "@/components/PromoBanner";
import DepositInfo from "@/components/DepositInfo";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/games", label: "Games" },
  { href: "/friends", label: "Friends" },
  { href: "/messages", label: "Messages" },
  { href: "/support", label: "Support" },
] as const;

/**
 * get_unread_count() is defined in supabase/schema.sql but is not declared
 * in the generated Database Functions type, so the RPC is called through a
 * narrowly typed cast instead of the typed client method.
 */
async function fetchUnreadCount(
  supabase: NonNullable<ReturnType<typeof getBrowserSupabase>>,
): Promise<number> {
  const rpc = (
    supabase as unknown as {
      rpc: (
        name: string,
      ) => Promise<{ data: number | null; error: { message: string } | null }>;
    }
  ).rpc;
  const { data, error } = await rpc("get_unread_count");
  if (error || typeof data !== "number") return 0;
  return data;
}

export default function Home() {
  const configured = isSupabaseConfigured();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [unread, setUnread] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [games, setGames] = useState<Game[] | null>(null);
  const [gamesError, setGamesError] = useState(false);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    let cancelled = false;

    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setUserEmail(data.session?.user?.email ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!cancelled) setUserEmail(session?.user?.email ?? null);
      },
    );

    supabase
      .from("games")
      .select("*")
      .eq("status", "active")
      .eq("active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true })
      .limit(6)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setGamesError(true);
          setGames([]);
          return;
        }
        setGames(data ?? []);
      });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase || !userEmail) {
      setProfile(null);
      setUnread(0);
      return;
    }
    let cancelled = false;
    supabase.auth.getUser().then(async ({ data }) => {
      const userId = data.user?.id;
      if (!userId || cancelled) return;
      const { data: profileRow } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();
      if (!cancelled) setProfile(profileRow ?? null);
      const count = await fetchUnreadCount(supabase);
      if (!cancelled) setUnread(count);
    });
    return () => {
      cancelled = true;
    };
  }, [userEmail]);

  async function handleSignOut() {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setUnread(0);
  }

  const loggedIn = userEmail !== null;
  const isAdmin =
    profile?.role === "admin" || profile?.role === "super_admin";

  return (
    <main className="min-h-screen">
      {/* Sticky header */}
      <header className="sticky top-0 z-40 border-b border-gold/20 bg-navy/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link
            href="/"
            className="flex items-center gap-2 font-display text-lg font-bold tracking-wide text-cream"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-gold-dark via-gold-light to-gold-dark text-lg text-charcoal">
              ♠
            </span>
            DESTINY GAMEROOM
          </Link>

          <nav
            className="hidden items-center gap-1 md:flex"
            aria-label="Main navigation"
          >
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-md px-3 py-2 text-sm font-medium text-cream/80 transition hover:bg-white/5 hover:text-gold-light"
              >
                {link.label}
              </Link>
            ))}
            {isAdmin && (
              <Link
                href="/admin"
                className="rounded-md px-3 py-2 text-sm font-semibold text-gold transition hover:bg-gold/10"
              >
                Admin dashboard
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {loggedIn && isAdmin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-gold-dark via-gold-light to-gold-dark px-3 py-2 text-sm font-semibold text-charcoal transition hover:brightness-110"
              >
                <ShieldCheck size={16} />
                <span className="hidden sm:inline">Admin dashboard</span>
                <span className="sm:hidden">Admin</span>
              </Link>
            )}
            {loggedIn && (
              <Link
                href="/notifications"
                aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
                className="relative rounded-full p-2 text-cream/80 transition hover:bg-white/5 hover:text-gold-light"
              >
                <Bell size={20} />
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[11px] font-bold text-charcoal">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
            )}
            {loggedIn ? (
              <>
                <Link href="/profile" aria-label="Your profile">
                  <Avatar
                    src={profile?.avatar_url}
                    emoji={profile?.avatar_emoji}
                    name={profile?.full_name || userEmail}
                    size="sm"
                  />
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                >
                  <LogOut size={16} />
                  <span className="hidden sm:inline">Sign out</span>
                </Button>
              </>
            ) : (
              <Link href="/auth/login">
                <Button variant="gold" size="sm">
                  Sign in
                </Button>
              </Link>
            )}
            <button
              type="button"
              className="rounded-md p-2 text-cream/80 transition hover:bg-white/5 md:hidden"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            className="border-t border-white/10 px-4 py-2 md:hidden"
            aria-label="Mobile navigation"
          >
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="block rounded-md px-3 py-2.5 text-sm font-medium text-cream/90 transition hover:bg-white/5 hover:text-gold-light"
              >
                {link.label}
              </Link>
            ))}
            {isAdmin && (
              <Link
                href="/admin"
                onClick={() => setMenuOpen(false)}
                className="block rounded-md px-3 py-2.5 text-sm font-semibold text-gold transition hover:bg-gold/10"
              >
                Admin dashboard
              </Link>
            )}
          </nav>
        )}
      </header>

      {!configured && (
        <div className="mx-auto max-w-6xl px-4 pt-4">
          <div className="rounded-lg border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold-light">
            Set Supabase environment variables to enable accounts, games and
            promotions.
          </div>
        </div>
      )}

      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-12 sm:pt-16 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
            The premium gaming lounge
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-cream sm:text-5xl">
            YOUR NEXT DESTINY STARTS HERE.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-muted">
            Explore the game directory, collect daily reward points, and
            connect with our support team, all in one premium lounge.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/games">
              <Button variant="gold" size="lg">
                Explore games
              </Button>
            </Link>
            <Link href="/rewards">
              <Button variant="outline" size="lg">
                <Gift size={18} /> Daily rewards
              </Button>
            </Link>
          </div>
          <div className="mt-8 flex gap-6 text-sm">
            <span>
              <strong className="block font-display text-lg text-gold-light">
                Daily
              </strong>
              <span className="text-muted">Reward spins</span>
            </span>
            <span>
              <strong className="block font-display text-lg text-gold-light">
                24/7
              </strong>
              <span className="text-muted">Support hub</span>
            </span>
            <span>
              <strong className="block font-display text-lg text-gold-light">
                VIP
              </strong>
              <span className="text-muted">Luxury lounge</span>
            </span>
          </div>
        </div>

        {/* Playing-card visual motif, Tailwind only */}
        <div
          className="relative mx-auto flex h-72 w-full max-w-sm items-center justify-center"
          aria-hidden="true"
        >
          <div className="absolute h-56 w-40 -rotate-12 rounded-xl border border-gold/30 bg-navy-light shadow-xl" />
          <div className="absolute h-56 w-40 rotate-12 rounded-xl border border-gold/30 bg-navy-light shadow-xl" />
          <div className="relative flex h-60 w-44 rotate-3 flex-col items-center justify-between rounded-xl border-2 border-gold/60 bg-gradient-to-b from-panel to-navy-light p-4 shadow-2xl">
            <span className="self-start text-2xl text-gold">♠</span>
            <span className="font-display text-7xl font-bold text-gold-light">
              Q
            </span>
            <span className="self-end rotate-180 text-2xl text-gold">♠</span>
          </div>
        </div>
      </section>

      {/* Promotional banner */}
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
          What is happening
        </p>
        <h2 className="mt-2 font-display text-3xl font-bold text-cream">
          Promotions
        </h2>
        <div className="mt-5">
          <PromoBanner />
        </div>
        <p className="mt-4 text-xs leading-relaxed text-muted">
          Offers are subject to eligibility, jurisdiction restrictions, full
          terms and approvals. This app does not process deposits or wagers.
        </p>
      </section>

      {/* Games library preview */}
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
              Explore the collection
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-cream">
              Games library
            </h2>
            <p className="mt-1 text-sm text-muted">
              External services are independently operated. Listings require
              review before activation.
            </p>
          </div>
          <Link href="/games">
            <Button variant="outline">View all games</Button>
          </Link>
        </div>
        <div className="mt-5">
          {games === null ? (
            <p className="flex items-center gap-2 py-8 text-sm text-muted">
              <Spinner size={18} /> Loading games...
            </p>
          ) : games.length === 0 ? (
            <EmptyState
              title="No games published yet"
              text={
                gamesError
                  ? "The game directory could not be loaded. Please try again later."
                  : "No reviewed game links are currently published. Seed links remain inactive until reviewed."
              }
              action={
                <Link href="/games">
                  <Button variant="outline" size="sm">
                    Browse the library
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {games.map((game) => (
                <GameCard key={game.id} game={game} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Download / PWA install */}
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <Card className="border-gold/40">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gold/15 text-gold">
              <Download size={24} />
            </span>
            <div>
              <h2 className="font-display text-2xl font-bold text-cream">
                Get the app
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Destiny Gameroom is a web app you can install on your phone
                for quick access, just like an app from a store. No download
                from an app store is needed.
              </p>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-muted">
                <li>
                  On iPhone, open this site in Safari, tap Share, then tap
                  Add to Home Screen.
                </li>
                <li>
                  On Android, open this site in Chrome, tap the menu, then
                  tap Install app or Add to Home screen.
                </li>
                <li>
                  Open Destiny Gameroom from your home screen to return to
                  the lounge.
                </li>
              </ol>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Individual games are downloaded from their own external pages
                using the Download button on each game card in{" "}
                <Link href="/games" className="font-medium text-gold underline">
                  the games library
                </Link>
                . Only reviewed, active games can be downloaded.
              </p>
            </div>
          </div>
        </Card>
      </section>

      {/* Support chat entry */}
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <Card className="flex flex-col items-start justify-between gap-4 border-gold/40 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-2xl font-bold text-cream">
              Need a hand?
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              Message the Destiny Gameroom support team. We are here to help
              with the app, the game directory and your account.
            </p>
          </div>
          <Link href="/support" className="shrink-0">
            <Button variant="gold" size="lg">
              <MessageCircle size={18} /> Chat with support
            </Button>
          </Link>
        </Card>
      </section>

      {/* Deposit information */}
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
          Payments
        </p>
        <h2 className="mt-2 font-display text-3xl font-bold text-cream">
          Deposit information
        </h2>
        <div className="mt-5">
          <DepositInfo />
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gold/20 bg-navy/60">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <p className="flex items-center gap-2 font-display text-lg font-bold text-cream">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-gold-dark via-gold-light to-gold-dark text-lg text-charcoal">
              ♠
            </span>
            DESTINY GAMEROOM
          </p>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
            Entertainment directory. External services are not operated by
            Destiny Gameroom.
          </p>
          <p className="mt-4 text-xs text-muted">
            © {new Date().getFullYear()} Destiny Gameroom. All rights
            reserved.
          </p>
        </div>
      </footer>

      {/* Floating support chat button */}
      <Link
        href="/support"
        aria-label="Open support chat"
        className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-gold-dark via-gold-light to-gold-dark text-charcoal shadow-2xl transition hover:brightness-110"
      >
        <MessageCircle size={24} />
      </Link>
    </main>
  );
}
