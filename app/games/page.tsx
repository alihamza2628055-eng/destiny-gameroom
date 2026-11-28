"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Gamepad2, Search } from "lucide-react";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Game } from "@/lib/types";
import { Button, EmptyState, Input, Spinner } from "@/components/ui";
import GameCard from "@/components/GameCard";

/**
 * Full games library: search by name, category filter chips built from the
 * distinct categories in the data, and a grid of GameCards. Only
 * status='active' games are playable. Inactive and disabled games live in a
 * separate "Coming soon" section, hidden behind a toggle that defaults to
 * hidden.
 */
export default function GamesPage() {
  const [games, setGames] = useState<Game[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [showComingSoon, setShowComingSoon] = useState(false);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setGames([]);
      return;
    }
    let cancelled = false;
    supabase
      .from("games")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setLoadError(true);
          setGames([]);
          return;
        }
        setGames(data ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    for (const game of games ?? []) {
      if (game.category) seen.add(game.category);
    }
    return [...seen].sort((a, b) => a.localeCompare(b));
  }, [games]);

  const query = search.trim().toLowerCase();
  const matches = (game: Game) =>
    (category === null || game.category === category) &&
    (query === "" || game.name.toLowerCase().includes(query));

  const playable = (games ?? []).filter(
    (game) => game.status === "active" && game.active && matches(game),
  );
  const comingSoon = (games ?? []).filter(
    (game) => !(game.status === "active" && game.active) && matches(game),
  );

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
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
        Explore the collection
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold text-cream sm:text-4xl">
        Games library
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        External services are independently operated. Only active games are
        playable. Listings require review before activation.
      </p>

      {!isSupabaseConfigured() && (
        <div className="mt-5 rounded-lg border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold-light">
          Set Supabase environment variables to load the game directory.
        </div>
      )}

      <div className="mt-6 flex flex-col gap-4">
        <div className="relative max-w-md">
          <Search
            size={18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search games by name..."
            aria-label="Search games by name"
            className="pl-10"
          />
        </div>

        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
            <button
              type="button"
              onClick={() => setCategory(null)}
              aria-pressed={category === null}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                category === null
                  ? "border-gold bg-gold/20 text-gold-light"
                  : "border-white/15 text-muted hover:border-gold/40 hover:text-cream"
              }`}
            >
              All categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                aria-pressed={category === cat}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  category === cat
                    ? "border-gold bg-gold/20 text-gold-light"
                    : "border-white/15 text-muted hover:border-gold/40 hover:text-cream"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {games === null ? (
        <p className="flex items-center gap-2 py-12 text-sm text-muted">
          <Spinner size={18} /> Loading games...
        </p>
      ) : playable.length === 0 && comingSoon.length === 0 ? (
        <EmptyState
          icon={<Gamepad2 size={36} />}
          title={query || category ? "No games match your search" : "No games published yet"}
          text={
            loadError
              ? "The game directory could not be loaded. Please try again later."
              : query || category
                ? "Try a different name or category."
                : "No reviewed game links are currently published. Seed links remain inactive until reviewed."
          }
          action={
            (query || category) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setCategory(null);
                }}
              >
                Clear search and filters
              </Button>
            )
          }
        />
      ) : (
        <>
          {playable.length > 0 && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {playable.map((game) => (
                <GameCard key={game.id} game={game} />
              ))}
            </div>
          )}
          {playable.length === 0 && (
            <p className="mt-6 text-sm text-muted">
              No active games match your search.
            </p>
          )}

          <section className="mt-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold text-cream">
                Coming soon
              </h2>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowComingSoon((show) => !show)}
                aria-expanded={showComingSoon}
              >
                {showComingSoon
                  ? "Hide coming soon"
                  : `Show coming soon (${comingSoon.length})`}
              </Button>
            </div>
            {showComingSoon &&
              (comingSoon.length === 0 ? (
                <p className="mt-4 text-sm text-muted">
                  No upcoming games match your search.
                </p>
              ) : (
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {comingSoon.map((game) => (
                    <GameCard key={game.id} game={game} />
                  ))}
                </div>
              ))}
          </section>
        </>
      )}
    </main>
  );
}
