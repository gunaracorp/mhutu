"use client";

// Scanner bagasi kamera (Batch 7, ADR-031) — BarcodeDetector API bila tersedia
// (Chrome/Edge/Android; konteks aman HTTPS/localhost), dengan FALLBACK INPUT MANUAL
// yang selalu tampil. Senior mode: huruf & tombol besar untuk kenyamanan jamaah/ops tua.
import { useEffect, useRef, useState } from "react";
import { pindaiQrBagasi } from "./actions";

type BarcodeDetectorLike = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

const LABEL_TARGET: Record<string, string> = {
  di_scan_masuk: "Scan masuk (gudang/pangkalan)",
  dimuat: "Dimuat ke bus (muat kapasitas)",
  diserahterima: "Serah terima ke jamaah",
};

export default function ScanClient() {
  const [senior, setSenior] = useState(false);
  const [payload, setPayload] = useState("");
  const [statusKamera, setStatusKamera] = useState<"idle" | "hidup" | "mati">("idle");
  const [kameraTersedia, setKameraTersedia] = useState<boolean | null>(null); // null = masih memeriksa
  const [terakhir, setTerakhir] = useState<string>("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<number | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);

  // Deteksi dukungan kamera HANYA di sisi klien (hindari mismatch SSR).
  useEffect(() => {
    // Ekstraksi deteksi ke task berikutnya — hindari setState sinkron dalam effect.
    const t = setTimeout(() => {
      setKameraTersedia(typeof window !== "undefined" && "BarcodeDetector" in window && Boolean(navigator.mediaDevices?.getUserMedia));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const ukuran = senior ? "text-lg py-3" : "text-sm py-2";

  async function hidupkanKamera() {
    if (!kameraTersedia || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      detectorRef.current = new window.BarcodeDetector!({ formats: ["qr_code"] });
      setStatusKamera("hidup");
      const video = videoRef.current;
      if (!video) return;
      loopRef.current = window.setInterval(async () => {
        if (!detectorRef.current || video.readyState < 2) return;
        try {
          const hasil = await detectorRef.current.detect(video);
          if (hasil.length > 0) {
            const nilai = hasil[0].rawValue;
            setPayload(nilai);
            setTerakhir(nilai);
            if (navigator.vibrate) navigator.vibrate(80);
          }
        } catch {
          // deteksi gagal sesaat — abaikan, loop berjalan lagi
        }
      }, 350);
    } catch {
      setStatusKamera("mati");
    }
  }

  function matikanKamera() {
    if (loopRef.current) window.clearInterval(loopRef.current);
    loopRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStatusKamera("idle");
  }

  useEffect(() => () => matikanKamera(), []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-bold ring-1 ring-slate-200">
          <input type="checkbox" checked={senior} onChange={(e) => setSenior(e.target.checked)} className="h-4 w-4" />
          Mode senior (huruf & tombol besar)
        </label>
        {kameraTersedia === true ? (
          statusKamera === "hidup" ? (
            <button type="button" onClick={matikanKamera} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-500">Matikan kamera</button>
          ) : (
            <button type="button" onClick={hidupkanKamera} className="rounded-xl bg-pine-900 px-4 py-2 text-sm font-bold text-white hover:bg-pine-800">Hidupkan kamera</button>
          )
        ) : kameraTersedia === false ? (
          <span className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
            Kamera tidak tersedia di konteks/browser ini — gunakan input manual (tetap terekam penuh).
          </span>
        ) : null}
      </div>

      <video
        ref={videoRef}
        playsInline
        muted
        className={`w-full max-w-md rounded-2xl bg-black object-cover ${statusKamera === "hidup" ? "block" : "hidden"} ${senior ? "h-72" : "h-56"}`}
      />
      {statusKamera === "idle" && kameraTersedia && (
        <p className="max-w-md rounded-2xl bg-slate-100 px-4 py-8 text-center text-xs font-semibold text-slate-500">
          Kamera mati — tekan “Hidupkan kamera” lalu arahkan ke QR bagasi.
        </p>
      )}

      <form action={pindaiQrBagasi} className={`grid gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 ${senior ? "sm:grid-cols-1" : "sm:grid-cols-2"}`}>
        <label className={`block ${senior ? "sm:col-span-1" : "sm:col-span-2"}`}>
          <span className={`mb-1 block font-bold uppercase text-slate-500 ${senior ? "text-base" : "text-xs"}`}>Hasil pindai / kode tag</span>
          <input
            name="payload"
            required
            value={payload}
            onChange={(e) => setPayload(e.target.value)}
            placeholder="mhutu-bag-v1|BAG-…-01|…  atau  BAG-UMR-0101-01"
            className={`w-full rounded-xl border-slate-300 font-mono ${ukuran}`}
          />
          {terakhir && <span className="mt-1 block text-xs font-semibold text-emerald-700">Terdeteksi dari kamera: {terakhir}</span>}
        </label>
        <label className="block">
          <span className={`mb-1 block font-bold uppercase text-slate-500 ${senior ? "text-base" : "text-xs"}`}>Aksi kustodi</span>
          <select name="target" required defaultValue="di_scan_masuk" className={`w-full rounded-xl border-slate-300 ${ukuran}`}>
            {Object.entries(LABEL_TARGET).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={`mb-1 block font-bold uppercase text-slate-500 ${senior ? "text-base" : "text-xs"}`}>Catatan (opsional)</span>
          <input name="note" className={`w-full rounded-xl border-slate-300 ${ukuran}`} placeholder="mis. kontainer 3" />
        </label>
        <button type="submit" className={`rounded-xl bg-emerald-600 font-bold text-white hover:bg-emerald-500 ${senior ? "py-4 text-xl" : "py-2.5 text-sm"} ${senior ? "" : "sm:col-span-2"}`}>
          Catat pindai
        </button>
        <p className={`text-slate-500 ${senior ? "text-base" : "text-xs"} ${senior ? "" : "sm:col-span-2"}`}>
          Rantai kustodi: dicetak → di_scan_masuk → dimuat → diserahterima. Loncat tahap ditolak server; tag hilang dicatat, tidak dihapus.
        </p>
      </form>
    </div>
  );
}
