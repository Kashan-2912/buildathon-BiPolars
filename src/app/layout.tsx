import type { Metadata } from "next";
import {
  Urbanist,
  IBM_Plex_Sans_Arabic,
  JetBrains_Mono,
} from "next/font/google";
import { CorbelThemeProvider } from "@/components/CorbelThemeProvider";
import "./globals.css";

const urbanist = Urbanist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-urdu",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Flood Claim Agent — Orbital Flood Dossiers for Crop Insurance",
  description:
    "Turns a farmer's Urdu voice note, field photos, and Sentinel-1 radar pass into an auditable flood claim dossier for human adjusters.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${urbanist.variable} ${ibmPlexArabic.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen antialiased">
        <CorbelThemeProvider>{children}</CorbelThemeProvider>
      </body>
    </html>
  );
}
