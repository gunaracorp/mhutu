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
  themeColor: "#040b1c",
};

export const metadata: Metadata = {
  title: {
    default: "MHUTU — Manajemen Haji & Umrah Terpadu",
    template: "%s | MHUTU",
  },
  description:
    "Prototype Fase 2 MHUTU: platform kerja penyelenggara haji & umrah — CRM, brankas dokumen, paket & keberangkatan, booking, keuangan dengan jurnal double-entry, laporan, kepatuhan, notifikasi, dan audit trail. Data demo bersifat simulasi.",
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
