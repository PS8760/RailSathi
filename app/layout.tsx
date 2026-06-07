import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Providers from "./providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#2563EB",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: "RailSathi AI — Autonomous Railway Incident Intelligence",
  description:
    "RailSathi AI transforms railway operations from reactive to proactive with autonomous incident intelligence and decision support.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "RailSathi",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: "/RailSathi_logo.png",
    apple: "/RailSathi_logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="relative min-h-full flex flex-col bg-[#F8FAFC] text-[#0F172A]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
