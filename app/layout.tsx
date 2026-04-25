import type { Metadata } from "next";
import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";

import "@/app/globals.css";
import { cn } from "@/lib/utils";

const headingFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-heading"
});

const monoFont = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono"
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "API Key Health Monitor",
    template: "%s | API Key Health Monitor"
  },
  description:
    "Monitor API key usage and security across Stripe, OpenAI, AWS, and custom services. Detect anomalies early and alert your team before billing spikes or credential leaks.",
  keywords: [
    "api key monitoring",
    "api security",
    "devops observability",
    "usage anomaly detection",
    "stripe webhook monitoring"
  ],
  openGraph: {
    title: "API Key Health Monitor",
    description:
      "Track API key behavior across services, catch leaks, and get real-time billing anomaly alerts before costs explode.",
    url: siteUrl,
    siteName: "API Key Health Monitor",
    type: "website",
    images: [
      {
        url: "/og-image.svg",
        width: 1200,
        height: 630,
        alt: "API Key Health Monitor dashboard preview"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "API Key Health Monitor",
    description:
      "Prevent API key misuse and surprise bills with real-time usage and security monitoring.",
    images: ["/og-image.svg"]
  },
  robots: {
    index: true,
    follow: true
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={cn(
          headingFont.variable,
          monoFont.variable,
          "min-h-screen bg-[#0d1117] text-slate-100 antialiased"
        )}
      >
        {children}
      </body>
    </html>
  );
}
