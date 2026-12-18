#!/usr/bin/env python3
# Batch 7 — perbaikan lint: 7 error + import tak terpakai.
# Dipakai sekali; disimpan sebagai jejak perubahan.
import pathlib, re

root = pathlib.Path("/home/z/my-project/mhutu")
log = []

def muat(f):
    return (root / f).read_text(encoding="utf-8")

def simpan(f, t):
    (root / f).write_text(t, encoding="utf-8")

def ganti(f, old, new, count=1, wajib=True):
    t = muat(f)
    if old not in t:
        log.append(f"MISS  {f}: {old[:64]!r}")
        return
    t = t.replace(old, new, count)
    simpan(f, t)
    log.append(f"OK    {f}: {old[:48]!r}")

# ---------- 1. Hilangkan `any` pada generator nomor (booking + keuangan) ----------
POLA = re.compile(
    r"const rows = \(await \(client as any\)\[model\]\.findMany\(\{\n(.*?)\n  \}\)\) as Array<Record<string, string>>;",
    re.S,
)
PENGANTI = (
    "const delegat = (client as unknown as Record<string, { findMany: (args: Record<string, unknown>) => "
    "Promise<Array<Record<string, string>>> }>)[model];\n"
    "  const rows = await delegat.findMany({\n\\1\n  });"
)
for f in ["src/app/app/booking/actions.ts", "src/app/app/keuangan/actions.ts"]:
    t = muat(f)
    t2, n = POLA.subn(lambda m: PENGANTI.replace("\\1", m.group(1)), t)
    simpan(f, t2)
    log.append(f"{'OK   ' if n else 'MISS '} {f}: delegasi typed (n={n})")

# ---------- 2. Escape tanda kutip di JSX ----------
ganti("src/app/app/keberangkatan/[id]/manifest/page.tsx",
      'dicatat sebagai transisi "hilang" (bukan penghapusan).',
      "dicatat sebagai transisi &quot;hilang&quot; (bukan penghapusan).")
ganti("src/app/app/tanya/TanyaClient.tsx",
      'dijawab "tidak yakin"; tidak ada halusinasi.',
      "dijawab &quot;tidak yakin&quot;; tidak ada halusinasi.")

# ---------- 3. ScanClient: setState sinkron dalam effect → setTimeout ----------
ganti("src/app/app/scan-bagasi/ScanClient.tsx",
"""  useEffect(() => {
    const ada = typeof window !== "undefined" && "BarcodeDetector" in window && Boolean(navigator.mediaDevices?.getUserMedia);
    setKameraTersedia(ada);
  }, []);""",
"""  useEffect(() => {
    // Ekstraksi deteksi ke task berikutnya — hindari setState sinkron dalam effect.
    const t = setTimeout(() => {
      setKameraTersedia(typeof window !== "undefined" && "BarcodeDetector" in window && Boolean(navigator.mediaDevices?.getUserMedia));
    }, 0);
    return () => clearTimeout(t);
  }, []);""")

# ---------- 4. Import tak terpakai ----------
ganti("src/app/app/audit/page.tsx", 'import { label } from "@/lib/state";\n', "")
ganti("src/app/app/jamaah/[id]/page.tsx",
      'import { Card, CardHeader, PageHeader, Badge, Alert, Icon } from "@/components/ui";',
      'import { Card, CardHeader, PageHeader, Badge, Icon } from "@/components/ui";')
ganti("src/app/app/jamaah/[id]/page.tsx", 'import { label } from "@/lib/state";\n', "")
ganti("src/app/app/jamaah/page.tsx",
      'import { requireUser, type Role } from "@/lib/auth";',
      'import { requireUser } from "@/lib/auth";')
ganti("src/app/app/jamaah/page.tsx",
      'import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";',
      'import { Card, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";')
ganti("src/app/app/kepatuhan/page.tsx", 'import { label } from "@/lib/state";\n', "")
ganti("src/app/app/komisi/[id]/slip/page.tsx",
      'import { notFound, redirect } from "next/navigation";',
      'import { notFound } from "next/navigation";')
ganti("src/app/app/notifikasi/page.tsx", 'import { label } from "@/lib/state";\n', "")
ganti("src/app/app/page.tsx",
      'import { rupiah, rupiahShort, tanggal, hariLagi } from "@/lib/format";',
      'import { rupiah, tanggal, hariLagi } from "@/lib/format";')
ganti("src/app/app/paket/page.tsx", 'import { label } from "@/lib/state";\n', "")
ganti("src/app/app/survei/page.tsx",
      'import { Card, CardHeader, PageHeader, Badge, Alert, KpiCard, EmptyState, Icon } from "@/components/ui";',
      'import { Card, CardHeader, PageHeader, Alert, KpiCard, EmptyState, Icon } from "@/components/ui";')
ganti("src/app/portal/dashboard/page.tsx", 'import { db } from "@/lib/db";\n', "")
ganti("src/app/portal/dashboard/page.tsx",
      'import { Card, CardHeader, Badge, Alert, Icon, ProgressBar } from "@/components/ui";',
      'import { Card, CardHeader, Badge, Alert, ProgressBar } from "@/components/ui";')
ganti("src/lib/komisi.ts", 'import type { Prisma } from "@prisma/client";\n', "")

# ---------- 5. Variabel lokal tak terpakai (deklarasi murni-await) ----------
# booking/actions.ts:125  const inv = await ...  (query tanpa efek samping lain)
t = muat("src/app/app/booking/actions.ts")
t2, n = re.subn(r"const inv = await (tx\.invoice\.create)", r"await \1", t, count=1)
simpan("src/app/app/booking/actions.ts", t2)
log.append(f"{'OK   ' if n else 'MISS '} booking: inv (n={n})")

t = muat("src/app/app/keuangan/actions.ts")
t2, n = re.subn(r"const receipt = await (tx\.receipt\.create)", r"await \1", t, count=1)
simpan("src/app/app/keuangan/actions.ts", t2)
log.append(f"{'OK   ' if n else 'MISS '} keuangan: receipt (n={n})")

print("\n".join(log))
print("SELESAI")
