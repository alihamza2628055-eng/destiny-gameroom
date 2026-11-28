"use client";

import type { Game } from "@/lib/types";
import { Badge } from "@/components/ui";
import Link from "next/link";

/**
 * GameCard: logo (or gold crown fallback), name, description, category and
 * status badges, plus DOWNLOAD and PLAY actions. Nothing auto-plays.
 * Non-active games cannot be downloaded: the button is disabled and reads
 * "Coming soon". PLAY opens play_url in a new tab when set, otherwise it
 * links to support ("Play via support").
 */
export default function GameCard({ game }: { game: Game }) {
  const isActive = game.status === "active";
  const downloadHref = game.download_url || game.url;
  const statusVariant =
    game.status === "active"
      ? "green"
      : game.status === "disabled"
        ? "red"
        : "muted";

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-gold/20 bg-panel shadow-lg">
      <div className="flex items-start gap-3 p-4">
        {game.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={game.logo_url}
            alt={`${game.name} logo`}
            className="h-14 w-14 shrink-0 rounded-lg border border-gold/30 object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-gold/30 bg-gradient-to-br from-gold-dark via-gold-light to-gold-dark text-2xl text-charcoal"
          >
            ♛
          </span>
        )}
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold leading-tight text-cream">
            {game.name}
          </h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {game.category && <Badge variant="gold">{game.category}</Badge>}
            <Badge variant={statusVariant}>
              {game.status === "active"
                ? "Active"
                : game.status === "disabled"
                  ? "Disabled"
                  : "Coming soon"}
            </Badge>
          </div>
        </div>
      </div>

      {game.description && (
        <p className="flex-1 px-4 pb-3 text-sm leading-relaxed text-muted">
          {game.description}
        </p>
      )}

      <div className="flex gap-2 border-t border-white/10 p-4">
        {isActive ? (
          <a
            href={downloadHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-gold-dark via-gold-light to-gold-dark px-4 py-2.5 text-sm font-semibold text-charcoal transition hover:brightness-110"
          >
            Download
          </a>
        ) : (
          <button
            type="button"
            disabled
            title="This game is not available yet."
            className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-white/5 px-4 py-2.5 text-sm font-semibold text-muted opacity-60"
          >
            Coming soon
          </button>
        )}
        {game.play_url ? (
          <a
            href={game.play_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-gold/40 px-4 py-2.5 text-sm font-semibold text-gold transition hover:border-gold hover:bg-gold/10"
          >
            Play
          </a>
        ) : (
          <Link
            href="/support"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-gold/40 px-4 py-2.5 text-sm font-semibold text-gold transition hover:border-gold hover:bg-gold/10"
          >
            Play via support
          </Link>
        )}
      </div>
    </article>
  );
}
