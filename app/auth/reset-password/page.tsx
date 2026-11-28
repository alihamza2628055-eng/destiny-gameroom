"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { Button, Card, Field, Input } from "@/components/ui";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  // The recovery email link opens this page with a recovery session.
  // Supabase exchanges the code/hash in the URL for a session; we wait for
  // the PASSWORD_RECOVERY auth event (or an existing session) before
  // accepting a new password.
  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        setReady(true);
      }
    };
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) finish();
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") finish();
    });
    // If no recovery session arrives, the link is expired or invalid.
    const timer = window.setTimeout(() => {
      if (!done) {
        done = true;
        setInvalidLink(true);
      }
    }, 8000);
    return () => {
      window.clearTimeout(timer);
      listener.subscription.unsubscribe();
    };
  }, []);

  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <Card>
          <h1 className="font-display text-2xl font-bold text-cream">
            Set Supabase environment variables to enable accounts
          </h1>
          <p className="mt-2 text-sm text-muted">
            Password reset is unavailable until the Supabase URL and anon key
            are configured.
          </p>
          <Link href="/" className="mt-4 inline-block text-sm text-gold">
            Back to home
          </Link>
        </Card>
      </main>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    setPasswordError("");
    setConfirmError("");
    let valid = true;
    if (password.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      valid = false;
    }
    if (confirm !== password) {
      setConfirmError("Passwords do not match.");
      valid = false;
    }
    if (!valid) return;

    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setFormError(error.message);
      setLoading(false);
      return;
    }
    await supabase.auth.signOut();
    router.push("/auth/login");
    router.refresh();
  }

  if (invalidLink) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <Card>
          <h1 className="font-display text-2xl font-bold text-cream">
            Reset link expired or invalid
          </h1>
          <p className="mt-2 text-sm text-muted">
            This password reset link is no longer valid. Request a new one and
            open it promptly.
          </p>
          <Link
            href="/auth/forgot-password"
            className="mt-4 inline-block text-sm text-gold hover:underline"
          >
            Request a new reset link
          </Link>
        </Card>
      </main>
    );
  }

  if (!ready) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <Card>
          <p className="text-sm text-muted">
            Verifying your reset link, please wait…
          </p>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Card>
        <h1 className="font-display text-2xl font-bold text-cream">
          Set a new password
        </h1>
        <p className="mt-1 text-sm text-muted">
          Choose a new password for your account.
        </p>
        <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
          {formError && (
            <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {formError}
            </p>
          )}
          <Field label="New password" htmlFor="password" error={passwordError} hint="At least 8 characters.">
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm" error={confirmError}>
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="Repeat your new password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          <Button type="submit" loading={loading} className="w-full">
            Reset password
          </Button>
        </form>
      </Card>
    </main>
  );
}
