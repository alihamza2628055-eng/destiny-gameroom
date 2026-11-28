"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { registerCurrentDevice } from "@/lib/devices";
import { Button, Card, Field, Input } from "@/components/ui";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

export default function SignupPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  if (!isSupabaseConfigured()) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <Card>
          <h1 className="font-display text-2xl font-bold text-cream">
            Set Supabase environment variables to enable accounts
          </h1>
          <p className="mt-2 text-sm text-muted">
            Account creation is unavailable until the Supabase URL and anon key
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
    setNotice("");
    const next: Record<string, string> = {};

    if (!USERNAME_PATTERN.test(username.trim())) {
      next.username =
        "Username must be 3-20 characters, letters, numbers and underscores only.";
    }
    if (!fullName.trim()) next.fullName = "Enter your full name.";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      next.email = "Enter a valid email address.";
    }
    if (password.length < 8) {
      next.password = "Password must be at least 8 characters.";
    }
    if (confirm !== password) {
      next.confirm = "Passwords do not match.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);

    // 1. Verify the username is available before creating the account.
    try {
      const res = await fetch(
        `/api/auth/check-username?username=${encodeURIComponent(username.trim())}`,
      );
      const data = (await res.json()) as { available?: boolean; error?: string };
      if (!res.ok || !data.available) {
        setErrors((prev) => ({
          ...prev,
          username: data.error ?? "That username is already taken.",
        }));
        setLoading(false);
        return;
      }
    } catch {
      setFormError("Could not check username availability. Try again.");
      setLoading(false);
      return;
    }

    // 2. Create the auth account. The password is handled only by Supabase
    // Auth; it is never stored anywhere by this app.
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { username: username.trim(), full_name: fullName.trim() },
      },
    });

    if (error) {
      if (/already registered|already exists|already in use/i.test(error.message)) {
        setFormError(
          "An account with this email already exists. Try signing in instead.",
        );
      } else {
        setFormError(error.message);
      }
      setLoading(false);
      return;
    }

    // Supabase returns an empty identities array when the email is already
    // registered (to avoid leaking account existence via the API).
    if (data.user && data.user.identities?.length === 0) {
      setFormError(
        "An account with this email already exists. Try signing in instead.",
      );
      setLoading(false);
      return;
    }

    if (data.session?.user) {
      await registerCurrentDevice(supabase, data.session.user.id);
      router.push("/");
      router.refresh();
      return;
    }

    // No session means email verification is required before sign-in.
    setNotice(
      "Account created. Please check your email for a verification link, then sign in.",
    );
    setLoading(false);
  }

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <Card>
        <h1 className="font-display text-2xl font-bold text-cream">
          Create an account
        </h1>
        <p className="mt-1 text-sm text-muted">
          Join Destiny Gameroom to play, connect and get support.
        </p>
        <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
          {formError && (
            <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {formError}
            </p>
          )}
          {notice && (
            <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
              {notice}{" "}
              <Link href="/auth/login" className="text-gold hover:underline">
                Go to sign in
              </Link>
            </p>
          )}
          <Field
            label="Username"
            htmlFor="username"
            error={errors.username}
            hint="3-20 characters, letters, numbers and underscores only."
          >
            <Input
              id="username"
              autoComplete="username"
              placeholder="player_one"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field label="Full name" htmlFor="fullName" error={errors.fullName}>
            <Input
              id="fullName"
              autoComplete="name"
              placeholder="Your full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </Field>
          <Field label="Email" htmlFor="email" error={errors.email}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password} hint="At least 8 characters.">
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label="Confirm password" htmlFor="confirm" error={errors.confirm}>
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="Repeat your password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          <Button type="submit" loading={loading} className="w-full">
            Create account
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-muted">
          Already have an account?{" "}
          <Link href="/auth/login" className="text-gold hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </main>
  );
}
