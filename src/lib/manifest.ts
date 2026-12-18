// F025/F026/F028 — Manifest berversi + konflik deterministik + rantai kustodi bagasi.
// Payload manifest = SNAPSHOT (tidak mengikuti perubahan data setelahnya).
import { createHash } from "crypto";

export type ManifestRow = {
  no: number;
  bookingCode: string;
  pilgrimName: string;
  gender: string | null;
  passengerType: string;
  passportMasked: string | null;
  passportExpiry: string | null;
  docVerified: number;
  docTotal: number;
  phoneMasked: string | null;
};

// Baris manifest dari data booking — dipanggil dengan data yang sudah termasuk tenant.
export function barisManifest(
  bookings: {
    code: string;
    pilgrims: {
      status: string;
      passengerType: string;
      pilgrim: {
        fullName: string;
        gender: string | null;
        passportMasked: string | null;
        passportExpiry: Date | null;
        phone: string | null;
        documents: { status: string }[];
      };
    }[];
  }[]
): ManifestRow[] {
  const rows: ManifestRow[] = [];
  let no = 0;
  for (const b of bookings) {
    for (const bp of b.pilgrims) {
      if (bp.status !== "ikut") continue;
      no += 1;
      rows.push({
        no,
        bookingCode: b.code,
        pilgrimName: bp.pilgrim.fullName,
        gender: bp.pilgrim.gender,
        passengerType: bp.passengerType,
        passportMasked: bp.pilgrim.passportMasked,
        passportExpiry: bp.pilgrim.passportExpiry
          ? bp.pilgrim.passportExpiry.toISOString().slice(0, 10)
          : null,
        docVerified: bp.pilgrim.documents.filter((d) => d.status === "terverifikasi").length,
        docTotal: bp.pilgrim.documents.length,
        phoneMasked: bp.pilgrim.phone
          ? bp.pilgrim.phone.replace(/(\d{4})\d+(\d{2})/, "$1***$2")
          : null,
      });
    }
  }
  return rows;
}

// Konflik deterministik (dianggap konflik bila >= 1):
// C1: paspor kosong/tidak terverifikasi pada dokumen wajib
// C2: dokumen terverifikasi < total dokumen wajib
// C3: paspor kedaluwarsa sebelum tanggal kembali keberangkatan (bila ada)
export function deteksiKonflik(
  rows: ManifestRow[],
  opts: { returnDate?: Date | null }
): { code: string; row: number; detail: string }[] {
  const konflik: { code: string; row: number; detail: string }[] = [];
  for (const r of rows) {
    if (!r.passportMasked) {
      konflik.push({ code: "C1", row: r.no, detail: `${r.pilgrimName}: nomor paspor belum tercatat` });
    }
    if (r.docTotal > 0 && r.docVerified < r.docTotal) {
      konflik.push({ code: "C2", row: r.no, detail: `${r.pilgrimName}: dokumen terverifikasi ${r.docVerified}/${r.docTotal}` });
    }
    if (r.passportExpiry && opts.returnDate) {
      if (new Date(r.passportExpiry) < opts.returnDate) {
        konflik.push({ code: "C3", row: r.no, detail: `${r.pilgrimName}: paspor kedaluwarsa ${r.passportExpiry} sebelum kepulangan` });
      }
    }
  }
  return konflik;
}

// Checksum kanonik — baris digabung dengan pemisah deterministik, lalu sha256.
export function checksumManifest(rows: ManifestRow[], version: number): string {
  const kanonik = rows
    .map((r) =>
      [r.no, r.bookingCode, r.pilgrimName, r.gender ?? "", r.passportMasked ?? "", r.passportExpiry ?? ""].join("|")
    )
    .join("\n");
  return createHash("sha256").update(`mhutu-manifest-v1|${version}|${kanonik}`).digest("hex");
}

// F026 — transisi kustodi bagasi (mirror BAG_TRANSITIONS; dipakai actions + verify).
export const BAG_TRANSITIONS_LIB: Record<string, string[]> = {
  dicetak: ["di_scan_masuk", "hilang"],
  di_scan_masuk: ["dimuat", "hilang"],
  dimuat: ["diserahterima", "hilang"],
  diserahterima: [],
  hilang: [],
};

export const SCAN_KIND_FOR_STATUS: Record<string, string> = {
  di_scan_masuk: "SCAN_MASUK",
  dimuat: "MUAT",
  diserahterima: "SERAH",
};

// F028 — Ekspor format regulator (format umum MHUTU, tanpa meniru berkas resmi):
// peta kolom terdokumentasi; nilai paspor selalu versi ter-mask.
export const REGULATOR_COLUMNS: { key: keyof ManifestRow; header: string }[] = [
  { key: "no", header: "No Urut" },
  { key: "bookingCode", header: "Kode Pesanan" },
  { key: "pilgrimName", header: "Nama Lengkap" },
  { key: "gender", header: "Jenis Kelamin" },
  { key: "passengerType", header: "Kategori" },
  { key: "passportMasked", header: "No Paspor (ter-mask)" },
  { key: "passportExpiry", header: "Paspor Berlaku s.d." },
  { key: "docVerified", header: "Dokumen Terverifikasi" },
  { key: "docTotal", header: "Total Dokumen" },
  { key: "phoneMasked", header: "Telepon (ter-mask)" },
];

export function csvRegulator(rows: ManifestRow[]): string {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [REGULATOR_COLUMNS.map((c) => c.header).join(";")];
  for (const r of rows) {
    lines.push(REGULATOR_COLUMNS.map((c) => esc(r[c.key])).join(";"));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

// Batch 7 (ADR-031) — Parser payload QR bagasi scanner kamera.
// Format kanonik: mhutu-bag-v1|<code>|<publicId>  (diproduksi saat cetak tag).
// Fallback senior-mode: input manual menerima kode tag polos (tanpa prefix).
export function parseQrBagasi(payload: string): { code: string; publicId: string | null } | null {
  const teks = payload.trim();
  if (!teks) return null;
  const bagian = teks.split("|");
  if (bagian[0] === "mhutu-bag-v1" && bagian.length >= 2 && bagian[1].trim()) {
    return { code: bagian[1].trim(), publicId: bagian[2]?.trim() || null };
  }
  // Bukan format kanonik — perlakukan seluruh teks sebagai kode tag (fallback manual).
  if (teks.includes("|")) return null; // format asing → tolak, jangan tebak
  return { code: teks, publicId: null };
}
