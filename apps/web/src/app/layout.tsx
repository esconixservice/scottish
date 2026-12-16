import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { Providers } from "@/components/Providers";
import { BRAND } from "@/lib/brand";
import { THEME_COLOR_INK } from "@/lib/theme";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
  axes: ["opsz", "SOFT"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${BRAND.name} · ${BRAND.games}`,
    template: `%s · ${BRAND.name}`,
  },
  description: `${BRAND.name}, ${BRAND.region}: snooker, pool and PS5. ${BRAND.tagline} Check live table availability and book in seconds.`,
  applicationName: BRAND.name,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: BRAND.shortName,
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: THEME_COLOR_INK,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" suppressHydrationWarning className={`${fraunces.variable} ${inter.variable} antialiased`}>
      <body className="bg-ink font-sans text-text">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
