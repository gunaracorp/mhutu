"use client";

// Tombol cetak SPT Masa — window.print(); layout dirancang A4 via CSS print.
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn-primary btn-sm print:hidden">
      Cetak Rekap
    </button>
  );
}
