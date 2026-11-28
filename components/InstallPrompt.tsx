"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button, Modal } from "@/components/ui";

/** The browser's install-prompt event (not yet in the standard TS DOM lib). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

/**
 * PWA install prompt.
 *
 * - Android / desktop Chrome / Edge: listens for `beforeinstallprompt` and
 *   shows a gold "Install app" banner. Tapping it calls `prompt()` and
 *   reports whether the user accepted or dismissed it.
 * - iPhone / iPad: Safari never fires `beforeinstallprompt`, so an info card
 *   explains Share -> Add to Home Screen instead.
 * - Nothing renders when the app is already installed (standalone mode).
 */
export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [showIOSCard, setShowIOSCard] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setOutcome("Installed. Welcome to the lounge.");
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    if (isIOS()) setShowIOSCard(true);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setOutcome("Thanks, installing now. Look for Destiny on your home screen.");
    } else {
      setOutcome("No problem. You can install anytime from the browser menu.");
    }
    setDeferredPrompt(null);
  };

  if (dismissed) return null;

  return (
    <>
      {/* Android / desktop install banner */}
      {deferredPrompt && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-gold/40 bg-navy-light/95 px-4 py-3 shadow-2xl backdrop-blur"
        >
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gold text-xl font-bold text-charcoal">
                ♠
              </span>
              <div>
                <p className="text-sm font-semibold text-cream">
                  Install Destiny Gameroom
                </p>
                <p className="text-xs text-muted">
                  Add the lounge to your home screen for one-tap access.
                </p>
                {outcome && <p className="text-xs text-gold">{outcome}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="gold" size="sm" onClick={handleInstallClick}>
                <Download size={15} /> Install app
              </Button>
              <button
                type="button"
                onClick={() => setShowHowTo(true)}
                className="text-xs font-medium text-gold underline underline-offset-2 hover:text-gold-light"
              >
                How to install
              </button>
              <button
                type="button"
                aria-label="Dismiss install prompt"
                onClick={() => setDismissed(true)}
                className="rounded-md p-1 text-muted hover:bg-white/5 hover:text-cream"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iOS info card (Safari has no beforeinstallprompt) */}
      {showIOSCard && !deferredPrompt && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-gold/40 bg-navy-light/95 px-4 py-3 shadow-2xl backdrop-blur"
        >
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Share size={20} className="shrink-0 text-gold" />
              <div>
                <p className="text-sm font-semibold text-cream">
                  Add Destiny to your Home Screen
                </p>
                <p className="text-xs text-muted">
                  Tap Share, then Add to Home Screen. See{" "}
                  <button
                    type="button"
                    onClick={() => setShowHowTo(true)}
                    className="font-medium text-gold underline underline-offset-2 hover:text-gold-light"
                  >
                    How to install
                  </button>{" "}
                  for the full steps.
                </p>
                {outcome && <p className="text-xs text-gold">{outcome}</p>}
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss install hint"
              onClick={() => setDismissed(true)}
              className="rounded-md p-1 text-muted hover:bg-white/5 hover:text-cream"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* "How to install" modal: Android + iPhone instructions */}
      <Modal
        open={showHowTo}
        onClose={() => setShowHowTo(false)}
        title="How to install Destiny Gameroom"
      >
        <div className="space-y-5 text-sm text-cream/90">
          <section>
            <h3 className="mb-1 font-semibold text-gold">
              Android (Chrome)
            </h3>
            <ol className="list-decimal space-y-1 pl-5 text-muted">
              <li>Open Destiny Gameroom in Chrome.</li>
              <li>
                Tap the <strong className="text-cream">Install app</strong>{" "}
                banner at the bottom of the screen, or open the browser menu
                (three dots) and tap <strong className="text-cream">Install app</strong>.
              </li>
              <li>Confirm the install. The Destiny icon appears on your home screen.</li>
            </ol>
          </section>
          <section>
            <h3 className="mb-1 font-semibold text-gold">
              iPhone / iPad (Safari)
            </h3>
            <ol className="list-decimal space-y-1 pl-5 text-muted">
              <li>Open Destiny Gameroom in Safari.</li>
              <li>
                Tap the <strong className="text-cream">Share</strong> button
                (the square with an arrow pointing up).
              </li>
              <li>
                Scroll down and tap{" "}
                <strong className="text-cream">Add to Home Screen</strong>,
                then tap <strong className="text-cream">Add</strong>.
              </li>
            </ol>
            <p className="mt-2 text-xs text-muted">
              Note: on iOS, push notifications only work on iOS 16.4 or
              later, and only after the app has been added to the Home Screen.
              There are no floating chat bubbles on iOS.
            </p>
          </section>
          <section>
            <h3 className="mb-1 font-semibold text-gold">
              Desktop (Chrome / Edge)
            </h3>
            <ol className="list-decimal space-y-1 pl-5 text-muted">
              <li>Open Destiny Gameroom in Chrome or Edge.</li>
              <li>
                Click the install icon in the address bar, or open the browser
                menu and choose{" "}
                <strong className="text-cream">Install Destiny Gameroom</strong>.
              </li>
            </ol>
          </section>
        </div>
      </Modal>
    </>
  );
}
