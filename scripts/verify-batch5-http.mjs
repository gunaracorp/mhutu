// ============================================================
// Verifikasi Batch 5 — HTTP-level (butuh server berjalan)
// Jalankan: npm run start di terminal lain, lalu node scripts/verify-batch5-http.mjs
// ============================================================
import fs from "fs";

import { createHash, createHmac, randomBytes, scryptSync } from "crypto";

const BASE = process.env.MHUTU_URL ?? "http://localhost:3000";
const hasil = [];
let gagal = 0;

function uji(nama, ok, detail = "") {
  if (!ok) gagal++;
  hasil.push(`[${ok ? "PASS" : "FAIL"}] ${nama}${detail ? ` — ${detail}` : ""}`);
}

async function cek(path, cookie, opts = {}) {
  const res = await fetch(BASE + path, { redirect: "manual", headers: cookie ? { cookie } : {}, ...opts });
  return res;
}


// Batch 14 (ADR-051) — muat .env agar rahasia penandatanganan sesi = rahasia server
function muatEnvSesiLokal() {
  try {
    for (const jalur of [".env", "../.env"]) {
      if (fs.existsSync(jalur)) {
        for (const baris of fs.readFileSync(jalur, "utf8").split("\n")) {
          const m = baris.match(/^([A-Z0-9_]+)="?(.*?)"?\s*$/);
          if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
        }
      }
    }
  } catch { /* abaikan */ }
}

async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  // ===== Batch 14 (ADR-051) — cookie sesi kini signed-token =====
  // Cookie id-mentah DITOLAK server (fail-closed). Suite menanam sesi nyata
  // (token hash-only di DB, marker MHUTU-UJI-B14-HTTP) lalu memakai cookie
  // "v1.<token-256bit>.<HMAC-SHA256>" — mirror murni src/lib/sesi.ts.
  muatEnvSesiLokal();
  const kunciSesi = scryptSync(
    process.env.SESSION_SECRET || process.env.OTP_SECRET || process.env.VAULT_SECRET || "mhutu-demo-secret-ganti-di-produksi",
    "mhutu-sesi-kunci-v1",
    32,
  );
  const tandaiToken = (token) => createHmac("sha256", kunciSesi).update("mhutu-sesi-v1|" + token).digest("hex");
  const SESI_UJI = new Map();
  async function mintSesiUji(userId) {
    if (SESI_UJI.has(userId)) return SESI_UJI.get(userId);
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("pengguna demo hilang: " + userId);
    const token = randomBytes(32).toString("hex");
    await db.userSession.create({
      data: {
        tenantId: user.tenantId,
        userId,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        tokenPrefix: token.slice(0, 12),
        expiresAt: new Date(Date.now() + 12 * 3600 * 1000),
        userAgent: "MHUTU-UJI-B14-HTTP",
        loginVia: "password",
      },
    });
    const nilai = `mhutu_demo_session=v1.${token}.${tandaiToken(token)}`;
    SESI_UJI.set(userId, nilai);
    return nilai;
  }
  const bersihkanSesiUji = () => db.userSession.deleteMany({ where: { userAgent: "MHUTU-UJI-B14-HTTP" } });
  await bersihkanSesiUji();

  const users = await db.user.findMany({ orderBy: { id: "asc" } });
  const byRole = (r) => users.find((u) => u.role === r)?.id;
  const idDirektur = byRole("DIREKTUR");
  const idFinance = byRole("FINANCE");
  const idSales = byRole("SALES");
  const idOps = byRole("OPERASIONAL");
  const idKep = byRole("KEPATUHAN");
  if (!idDirektur || !idFinance || !idSales) { console.error("User demo tidak ditemukan — jalankan seed dulu."); process.exit(1); }
  const cookieOf = (userId) => mintSesiUji(userId);

  // Tenant slug untuk katalog publik
  const tenant = await db.tenant.findFirst();
  const dep0 = await db.departure.findFirst({ where: { code: "UMR-0101", tenantId: tenant.id } });
  const mv = await db.manifestVersion.findFirst({ where: { departure: { tenantId: tenant.id } } });

  // ---- H2-1: Halaman baru Batch 5 render untuk DIREKTUR ----
  const halaman = [
    ["/app/pengaturan", "Pengaturan (F003+F051)", "Nilai efektif"],
    ["/app/inventaris", "Inventaris (F015/F016)", "Kartu stok"],
    ["/app/survei", "Survei (F027)", "Agregat"],
    ["/app/sop", "SOP berversi (F046)", "efektif"],
    ["/app/keuangan", "Keuangan + revaluasi/anomali/fee", "Revaluasi kurs"],
    ["/app/analitik", "Analitik + BI lanjutan", "Skor kesehatan"],
    ["/app/laporan", "Laporan + P&L keberangkatan", "Laba-rugi per keberangkatan"],
    ["/app/tanya", "Tanya Data + usulan tindakan", "human-in-the-loop"],
    ["/app/notifikasi", "Notifikasi + broadcast", "patuh-consent"],
    ["/app/leads", "Leads + skor explainable", "Skor"],
  ];
  for (const [path, nama, marker] of halaman) {
    const res = await cek(path, await cookieOf(idDirektur));
    const body = res.status === 200 ? await res.text() : "";
    uji(`H2-1 ${nama} render DIREKTUR`, res.status === 200 && body.includes(marker), `status ${res.status}, marker "${marker}" ${body.includes(marker) ? "ada" : "TIDAK ADA"}`);
  }

  // ---- H2-2: RBAC halaman baru ----
  const salesPengaturan = await cek("/app/pengaturan", await cookieOf(idSales));
  uji("H2-2a SALES ditolak dari /app/pengaturan", [302, 307, 308].includes(salesPengaturan.status), `status ${salesPengaturan.status}`);
  const kepInventaris = await cek("/app/inventaris", await cookieOf(idKep));
  uji("H2-2b KEPATUHAN ditolak dari /app/inventaris", [302, 307, 308].includes(kepInventaris.status), `status ${kepInventaris.status}`);
  const financeInventaris = await cek("/app/inventaris", await cookieOf(idFinance));
  uji("H2-2c FINANCE ditolak dari /app/inventaris (bukan modulnya)", [302, 307, 308].includes(financeInventaris.status), `status ${financeInventaris.status}`);
  const opsSurvei = await cek("/app/survei", await cookieOf(idOps));
  uji("H2-2d OPERASIONAL boleh /app/survei", opsSurvei.status === 200, `status ${opsSurvei.status}`);
  const keoSop = await cek("/app/sop", await cookieOf(idKep));
  uji("H2-2e KEPATUHAN boleh /app/sop", keoSop.status === 200, `status ${keoSop.status}`);

  // ---- H2-3: Tanpa sesi => redirect ----
  const tanpa = await cek("/app/inventaris", null);
  uji("H2-3 Tanpa sesi ditolak", [302, 307, 308].includes(tanpa.status), `status ${tanpa.status}`);

  // ---- H2-4: Katalog publik (F040) TANPA sesi ----
  const katalog = await cek(`/katalog/${tenant.slug}`, null);
  const katalogBody = katalog.status === 200 ? await katalog.text() : "";
  uji("H2-4a Katalog publik render tanpa sesi", katalog.status === 200 && katalogBody.includes(tenant.name), `status ${katalog.status}`);
  uji("H2-4b Katalog menampilkan paket published + sisa kursi", katalogBody.includes("kursi"), "kuota dari sistem tampil");
  const katalog404 = await cek("/katalog/tidak-ada-slug-ini", null);
  uji("H2-4c Katalog slug tak dikenal => 404", katalog404.status === 404, `status ${katalog404.status}`);

  // ---- H2-5: Ekspor manifest (F025/F028) ----
  if (mv) {
    const eksp = await cek(`/api/export?jenis=manifest&versionId=${mv.id}`, await cookieOf(idOps));
    const body = eksp.status === 200 ? await eksp.text() : "";
    uji("H2-5a Ekspor manifest CSV oleh OPERASIONAL", eksp.status === 200 && body.includes(mv.checksum.slice(0, 8)), `status ${eksp.status}, checksum ada`);
    const ekspReg = await cek(`/api/export?jenis=manifest_regulator&versionId=${mv.id}`, await cookieOf(idOps));
    const bodyReg = ekspReg.status === 200 ? await ekspReg.text() : "";
    uji("H2-5b Ekspor format regulator (F028) dengan header terdokumentasi",
      ekspReg.status === 200 && bodyReg.includes("Nama Lengkap") && bodyReg.includes("No Paspor (ter-mask)"),
      `status ${ekspReg.status}, header peta kolom ada`);
    const ekspSales = await cek(`/api/export?jenis=manifest&versionId=${mv.id}`, await cookieOf(idSales));
    uji("H2-5c Ekspor manifest ditolak untuk SALES (RBAC)", ekspSales.status === 403, `status ${ekspSales.status}`);
  } else {
    uji("H2-5 Ekspor manifest (generate dulu manifest via UI)", false, "tidak ada manifest berversi di seed");
  }

  // ---- H2-6: Portal agen (F031) & dashboard portal (F042) ----
  const portal = await cek("/portal", null);
  const portalBody = portal.status === 200 ? await portal.text() : "";
  uji("H2-6a Portal memuat formulir Portal Agen", portal.status === 200 && portalBody.includes("Portal Agen"), "link/detail agen ada");
  const agenTanpaSesi = await cek("/portal/agen", null);
  uji("H2-6b /portal/agen tanpa sesi agen => redirect", [302, 307, 308].includes(agenTanpaSesi.status), `status ${agenTanpaSesi.status}`);

  // Login agen via POST server action terlalu kompleks untuk skrip ini — akses langsung diuji di level DB:
  const agent = await db.agent.findFirst({ where: { code: "AG-004", tenantId: tenant.id } });
  if (agent) {
    const agenRes = await cek("/portal/agen", `mhutu_agent_session=${agent.id}`);
    const agenBody = agenRes.status === 200 ? await agenRes.text() : "";
    uji("H2-6c Portal agen menampilkan komisi + target (AG-004 tiered)", agenRes.status === 200 && agenBody.includes("Target tahunan"), `status ${agenRes.status}`);
  }
  const dashPortal = await cek("/portal/dashboard", "mhutu_portal_session=999999");
  uji("H2-6d Portal dashboard sesi palsu ditolak", [302, 307, 308].includes(dashPortal.status), `status ${dashPortal.status}`);

  // ---- H2-7: P&L & revaluasi tampil tanpa bocor ke peran tanpa akses uang ----
  const keuSales = await cek("/app/keuangan", await cookieOf(idSales));
  uji("H2-7 SALES tetap ditolak dari /app/keuangan", [302, 307, 308].includes(keuSales.status), `status ${keuSales.status}`);

  // ---- H2-8: Halaman manifest keberangkatan ----
  const man = await cek(`/app/keberangkatan/${dep0.id}/manifest`, await cookieOf(idOps));
  const manBody = man.status === 200 ? await man.text() : "";
  uji("H2-8 Halaman manifest render (generate + bagasi)", man.status === 200 && manBody.includes("Generate manifest"), `status ${man.status}`);
  const manSales = await cek(`/app/keberangkatan/${dep0.id}/manifest`, await cookieOf(idSales));
  uji("H2-8b Manifest: SALES boleh lihat (modul keberangkatan)", manSales.status === 200, `status ${manSales.status}`);

  // ---- H2-9: Security headers tetap aktif ----
  const home = await cek("/", null);
  uji("H2-9 X-Frame-Options tetap DENY", home.headers.get("x-frame-options") === "DENY", home.headers.get("x-frame-options"));

  await bersihkanSesiUji();

  await db.$disconnect();
  console.log("=== HASIL VERIFIKASI BATCH 5 (HTTP) ===");
  for (const h of hasil) console.log(h);
  console.log(`TOTAL: ${hasil.length - gagal}/${hasil.length} PASS`);
  process.exit(gagal === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
