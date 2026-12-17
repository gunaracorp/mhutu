"use client";

// Tombol cetak slip komisi — window.print() saja; layout slip dirancang A4 via CSS print.
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn-primary btn-sm print:hidden">
      Cetak Slip
    </button>
  );
}
