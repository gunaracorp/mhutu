// F019/F045 — Broadcast patuh-consent.
// Audiens dihitung DETERMINISTIK saat kirim: hanya penerima yang lolos consent +
// bukan suppressed. Yang tidak lolos masuk suppressedCount (tercatat, tidak diam).
export type AudiensPenerima = { jenis: "lead" | "pilgrim"; name: string; contact: string | null };

export function pilihPenerima(
  kandidat: {
    jenis: "lead" | "pilgrim";
    name: string;
    contact: string | null;
    consentPemasaran: boolean; // consent purposeCode=pemasaran status=disetujui aktif
    suppressed: boolean; // recordStatus arsip / lead hilang / ditarik
  }[]
): { penerima: AudiensPenerima[]; suppressed: number } {
  const penerima: AudiensPenerima[] = [];
  let suppressed = 0;
  for (const k of kandidat) {
    if (k.suppressed || !k.consentPemasaran || !k.contact) {
      suppressed += 1;
      continue;
    }
    penerima.push({ jenis: k.jenis, name: k.name, contact: k.contact });
  }
  return { penerima, suppressed };
}

// Filter audiens → predikat deterministik (dipakai actions + verify).
export const AUDIENS_LABEL: Record<string, string> = {
  lead_aktif: "Lead aktif (belum hilang)",
  jamaah_keberangkatan: "Jamaah keberangkatan tertentu",
  alumni: "Alumni (pernah berangkat)",
};
