import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getAppUrl } from "@/lib/env";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const appUrl = getAppUrl();

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "OppSync — AI Career & Productivity OS",
    template: "%s | OppSync",
  },
  description:
    "Discover verified internships, hackathons and events. Manage deadlines, build skills and create your professional portfolio with OppSync.",
  applicationName: "OppSync",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/brand/oppsync-icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "OppSync",
    title: "OppSync — AI Career & Productivity OS",
    description:
      "Discover verified internships, hackathons and events. Manage deadlines, build skills and create your professional portfolio with OppSync.",
  },
  twitter: {
    card: "summary_large_image",
    title: "OppSync — AI Career & Productivity OS",
    description:
      "Discover verified internships, hackathons and events. Manage deadlines, build skills and create your professional portfolio with OppSync.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#4F46E5",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-white text-[#0F172A] antialiased">
        {children}
      </body>
    </html>
  );
}
