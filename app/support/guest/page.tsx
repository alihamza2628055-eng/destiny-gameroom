"use client";

import { useState } from "react";
import Link from "next/link";
import { LifeBuoy } from "lucide-react";
import { Button, Card, Field, Input, Textarea } from "@/components/ui";

/** Guest support: no login required. Honeypot field "website" must stay empty. */
export default function GuestSupportPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/support/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, subject, message, website: honeypot }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again later.");
        return;
      }
      setToken(data.guest_token as string);
    } catch {
      setError("Could not reach the server. Please try again later.");
    } finally {
      setSubmitting(false);
    }
  }

  if (token) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Card>
          <h1 className="mb-2 font-display text-2xl font-bold text-cream">
            Request received
          </h1>
          <p className="mb-4 text-sm text-cream/80">
            Thank you. Our team will reply as soon as they can — responses may
            take some time, especially outside business hours. Keep the link
            below safe: it is the only way to follow up on this request.
          </p>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-gold">
            Your follow-up code
          </p>
          <p className="mb-4 break-all rounded-lg border border-white/15 bg-charcoal px-3 py-2 font-mono text-sm text-cream">
            {token}
          </p>
          <Link
            href={`/support/guest/${token}`}
            className="text-sm font-semibold text-gold underline"
          >
            Open your follow-up page →
          </Link>
          <p className="mt-4 text-xs text-muted">
            Never share your password with anyone, including support staff.
            We will never ask for it.
          </p>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Card>
        <h1 className="mb-1 flex items-center gap-2 font-display text-2xl font-bold text-cream">
          <LifeBuoy size={24} className="text-gold" /> Guest support
        </h1>
        <p className="mb-6 text-sm text-muted">
          No account needed. Tell us what happened and we will get back to you
          on your follow-up page. Responses may take some time. Never include
          your password — support will never ask for it.
        </p>
        {error && (
          <p className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
            {error}
          </p>
        )}
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Your name" htmlFor="guest-name">
            <Input
              id="guest-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              maxLength={100}
              required
            />
          </Field>
          <Field label="Email address" htmlFor="guest-email">
            <Input
              id="guest-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={254}
              required
            />
          </Field>
          <Field label="Subject" htmlFor="guest-subject">
            <Input
              id="guest-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="What do you need help with?"
              maxLength={200}
              required
            />
          </Field>
          <Field label="Message" htmlFor="guest-message">
            <Textarea
              id="guest-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe the issue in as much detail as you can."
              maxLength={5000}
              required
            />
          </Field>
          {/* Honeypot: hidden from real users; bots that fill it are rejected. */}
          <div aria-hidden="true" className="hidden">
            <label htmlFor="guest-website">Website</label>
            <input
              id="guest-website"
              type="text"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
            />
          </div>
          <Button type="submit" loading={submitting}>
            Send support request
          </Button>
        </form>
      </Card>
    </main>
  );
}
