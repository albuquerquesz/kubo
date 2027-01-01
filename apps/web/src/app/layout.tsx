import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import Providers from "@/components/providers";
import { defaultLocale } from "@/i18n/config";
import { LocaleDocument } from "@/i18n/locale-document";
import { siteMetadata } from "@/i18n/site-metadata";

import "./global.css";
import { cn } from "@/lib/utils";

// Self-hosted (Fontsource, latin subset) so the build never fetches from Google Fonts.
const archivo = localFont({
  src: "./fonts/archivo-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-archivo",
});

const ibmPlexMono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-mono-latin-500-normal.woff2", weight: "500" },
    { path: "./fonts/ibm-plex-mono-latin-600-normal.woff2", weight: "600" },
  ],
  variable: "--font-ibm-plex-mono",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin-wght-normal.woff2",
  weight: "100 800",
  variable: "--font-jetbrains-mono",
});

const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-inter",
});

const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk-latin-wght-normal.woff2",
  weight: "300 700",
  variable: "--font-space-grotesk",
});

export const metadata: Metadata = {
  ...siteMetadata(defaultLocale),
  creator: "kubojs",
  publisher: "kubojs",
  formatDetection: {
    email: false,
    telephone: false,
  },
  metadataBase: new URL("https://kubojs.dev"),
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-video-preview": -1,
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/favicon/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1.0,
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <LocaleDocument
      className={cn(
        archivo.variable,
        ibmPlexMono.variable,
        jetbrainsMono.variable,
        inter.variable,
        spaceGrotesk.variable,
        "dark font-sans",
      )}
    >
      <Providers>{children}</Providers>
    </LocaleDocument>
  );
}
