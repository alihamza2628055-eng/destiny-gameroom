"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { Button, Card, Field, Input } from "@/components/ui";

const SENT_MESSAGE = "If an account exists, a reset link was sent.";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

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
    setEmailError("");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setEmailError("Enter a valid email address.");
      return;
    }
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setLoading(true);
    // The same message is shown whether or not the email exists, so the
    // response never reveals whether an account uses that address.
    await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });
    setLoading(false);
    setSent(true);
  }

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Card>
        <h1 className="font-display text-2xl font-bold text-cream">
          Forgot your password?
        </h1>
        <p className="mt-1 text-sm text-muted">
          Enter the email you signed up with and we will send you a reset link.
        </p>
        {sent ? (
          <p role="status" className="mt-6 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            {SENT_MESSAGE}
          </p>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
            <Field label="Email" htmlFor="email" error={emailError}>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Button type="submit" loading={loading} className="w-full">
              Send reset link
            </Button>
          </form>
        )}
        <p className="mt-4 text-center text-sm text-muted">
          <Link href="/auth/login" className="text-gold hover:underline">
            Back to sign in
          </Link>
        </p>
      </Card>
    </main>
  );
}
