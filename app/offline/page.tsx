"use client";

import Link from "next/link";
import { Button } from "@/components/ui";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border border-gold/40 bg-navy-light text-4xl text-gold">
        ♠
      </div>
      <h1 className="font-display text-3xl font-bold text-cream">
        You are offline
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
        Destiny Gameroom needs an internet connection to load games, messages,
        and your profile. Check your connection and try again. Anything you
        were doing will be right where you left it once you are back online.
      </p>
      <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
        <Button
          variant="gold"
          size="lg"
          onClick={() => window.location.reload()}
        >
          Try again
        </Button>
        <Link href="/">
          <Button variant="outline" size="lg">
            Back home
          </Button>
        </Link>
      </div>
      <p className="mt-8 text-xs text-muted">
        Tip: once you have visited the lounge while online, the app shell and
        recent pages are cached, so the app still opens when you lose signal.
      </p>
    </main>
  );
}
