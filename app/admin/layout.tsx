import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getAdminAccess } from "./_helpers";
import AdminNav from "./AdminNav";
import { Button, Card } from "@/components/ui";

export const metadata = {
  title: "Admin — Destiny Gameroom",
  description: "Destiny Gameroom admin dashboard.",
};

/**
 * Admin shell. No user -> redirect to sign-in. Signed-in non-admin ->
 * access-denied panel (no redirect loop). Admins get the sidebar/top nav.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await getAdminAccess();

  if (access.status === "no-session") {
    redirect("/auth/login");
  }

  if (access.status === "forbidden") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-2xl items-center justify-center px-4 py-10">
        <Card className="w-full text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-300">
            <ShieldAlert size={24} />
          </div>
          <h1 className="font-display text-2xl font-bold text-cream">
            Access denied
          </h1>
          <p className="mt-2 text-sm text-muted">
            This area is for Destiny Gameroom admins only. Your account
            {access.email ? ` (${access.email})` : ""} does not have admin
            access. If you believe this is a mistake, ask a super-admin to
            grant you access.
          </p>
          <div className="mt-6">
            <Link href="/">
              <Button variant="outline">Back to the main site</Button>
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  const name =
    access.profile?.full_name ||
    access.profile?.username ||
    "Admin";
  const roleLabel =
    access.profile?.role === "super_admin" ? "Super admin" : "Admin";

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-6 sm:px-6">
      <AdminNav name={name} roleLabel={roleLabel} isSuper={access.isSuper} />
      <main className="mt-6 flex-1">{children}</main>
      <footer className="mt-10 border-t border-white/10 pt-4 text-center text-xs text-muted">
        Destiny Gameroom admin · Payment collection is disabled. Deposits,
        withdrawals and wagering require legal authorization and
        payment-provider approval.
      </footer>
    </div>
  );
}
