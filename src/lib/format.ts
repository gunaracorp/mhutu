// Utilitas format — Bahasa Indonesia
const bulan = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];
const bulanPanjang = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function rupiah(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return "Rp " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(amount);
}

export function rupiahShort(amount: number | null | undefined): string {
  if (amount == null) return "—";
  if (Math.abs(amount) >= 1_000_000_000) return `Rp ${(amount / 1_000_000_000).toFixed(1).replace(".", ",")} M`;
  if (Math.abs(amount) >= 1_000_000) return `Rp ${Math.round(amount / 1_000_000).toLocaleString("id-ID")} jt`;
  return rupiah(amount);
}

export function tanggal(d: Date | string | null | undefined, panjang = false): string {
  if (!d) return "—";
  const dt = typeof d === "string" ? new Date(d) : d;
  return `${dt.getDate()} ${panjang ? bulanPanjang[dt.getMonth()] : bulan[dt.getMonth()]} ${dt.getFullYear()}`;
}

export function tanggalWaktu(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const dt = typeof d === "string" ? new Date(d) : d;
  const jam = String(dt.getHours()).padStart(2, "0");
  const menit = String(dt.getMinutes()).padStart(2, "0");
  return `${tanggal(dt)} • ${jam}:${menit}`;
}

export function hariLagi(d: Date | string | null | undefined): number | null {
  if (!d) return null;
  const dt = typeof d === "string" ? new Date(d) : d;
  const now = new Date();
  const diff = Math.floor((dt.getTime() - now.getTime()) / 86_400_000);
  return diff;
}

export function isoDate(d: Date | string | null | undefined): string {
  if (!d) return "";
  const dt = typeof d === "string" ? new Date(d) : d;
  return dt.toISOString().slice(0, 10);
}

export function persen(bilangan: number, pembagi: number): number {
  if (!pembagi) return 0;
  return Math.round((bilangan / pembagi) * 100);
}
