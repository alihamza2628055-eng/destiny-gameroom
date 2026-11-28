import type { Metadata, Viewport } from "next";
import "./globals.css";
import InstallPrompt from "@/components/InstallPrompt";
import PushInit from "@/components/PushInit";
import PresenceHeartbeat from "@/components/PresenceHeartbeat";

export const metadata: Metadata = {
  title: "Destiny Gameroom",
  description: "Premium gaming lounge — play, connect, and get support.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Destiny Gameroom",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A1628",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        {children}
        <PushInit />
        <PresenceHeartbeat />
        <InstallPrompt />
      </body>
    </html>
  );
}
