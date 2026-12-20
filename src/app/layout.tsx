import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import SwRegister from "@/components/sw-register";
import "./globals.css";

const jakarta = localFont({
  src: [{ path: "../fonts/plus-jakarta-latin.woff2", weight: "200 800", style: "normal" }],
  variable: "--font-jakarta",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#061B12",
};

export const metadata: Metadata = {
  title: {
    default: "MHUTU — Manajemen Haji & Umrah Terpadu",
    template: "%s | MHUTU",
  },
  description:
    "Evidence-First Operating System untuk penyelenggara haji & umrah — CRM, jamaah, booking anti-oversell, keuangan double-entry, Tanya Data dengan sitasi record, kepatuhan, MFA TOTP, dan audit tamper-evident. 469 verifikasi otomatis PASS. Data demo bersifat simulasi.",
  openGraph: {
    title: "MHUTU — Manajemen Haji & Umrah Terpadu",
    description:
      "Evidence-First Operating System penyelenggara haji & umrah: CRM, booking anti-oversell, keuangan double-entry, Tanya Data ber-sitasi, audit tamper-evident.",
    images: [{ url: "/og-mhutu.jpg", width: 1200, height: 630, alt: "MHUTU — Manajemen Haji & Umrah Terpadu" }],
    type: "website",
    locale: "id_ID",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body className="min-h-screen">
    {children}
    <SwRegister />
  </body>
    </html>
  );
}
