"use client";

// Batch 6 (ADR-029) — Registrasi service worker untuk PWA offline penuh.
// Hanya di browser, aman di-SSR; kesalahan registrasi tidak mengganggu UI.
import { useEffect } from "react";

export default function SwRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    const daftar = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* offline-first tetap berjalan tanpa SW; biarkan diam */
      });
    };
    if (document.readyState === "complete") daftar();
    else window.addEventListener("load", daftar, { once: true });
  }, []);
  return null;
}
