"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { registerCurrentDevice } from "@/lib/devices";
import { Button, Card, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <Card>
          <h1 className="font-display text-2xl font-bold text-cream">
            Set Supabase environment variables to enable accounts
          </h1>
          <p className="mt-2 text-sm text-muted">
            Sign-in is unavailable until the Supabase URL and anon key are
            configured.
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
    setEmailError("");
    setPasswordError("");

    let valid = true;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setEmailError("Enter a valid email address.");
      valid = false;
    }
    if (!password) {
      setPasswordError("Enter your password.");
      valid = false;
    }
    if (!valid) return;

    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setFormError(error.message);
      setLoading(false);
      return;
    }

    const user = data.user;
    if (user) {
      // Suspended accounts cannot sign in.
      const { data: profile } = await supabase
        .from("profiles")
        .select("status")
        .eq("id", user.id)
        .maybeSingle();
      if (profile?.status === "suspended") {
        await supabase.auth.signOut();
        setFormError("This account is suspended. Contact support.");
        setLoading(false);
        return;
      }
      const result = await registerCurrentDevice(supabase, user.id);
      if (result.ok && result.duplicate) {
        setFormError(
          "This device was previously used by another account. An admin has been notified.",
        );
        // Still signed in; the warning is informational, not a block.
      }
    }

    router.push("/");
    router.refresh();
  }

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Card>
        <h1 className="font-display text-2xl font-bold text-cream">Sign in</h1>
        <p className="mt-1 text-sm text-muted">
          Welcome back to Destiny Gameroom.
        </p>
        <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
          {formError && (
            <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {formError}
            </p>
          )}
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
          <Field label="Password" htmlFor="password" error={passwordError}>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Button type="submit" loading={loading} className="w-full">
            Sign in
          </Button>
        </form>
        <div className="mt-4 flex items-center justify-between text-sm">
          <Link href="/auth/forgot-password" className="text-gold hover:underline">
            Forgot password?
          </Link>
          <Link href="/auth/signup" className="text-gold hover:underline">
            Create an account
          </Link>
        </div>
      </Card>
    </main>
  );
}
