// ============================================================
// Verifikasi Batch 4.5 — HTTP-level (butuh dev server berjalan)
// Jalankan: npm run dev di terminal lain, lalu node scripts/verify-batch45-http.mjs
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
  // Resolusi ID user demo langsung dari database (id autoincrement berubah antar re-seed)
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
  const _idOps = byRole("OPERASIONAL");
  const idKep = byRole("KEPATUHAN");
  if (!idDirektur || !idFinance || !idSales) { console.error("User demo tidak ditemukan — jalankan seed dulu."); process.exit(1); }
  const cookieOf = (userId) => mintSesiUji(userId);

  // ---- Security headers ----
  const home = await cek("/", null);
  const xfo = home.headers.get("x-frame-options");
  const XCTO = home.headers.get("x-content-type-options");
  const RP = home.headers.get("referrer-policy");
  uji("H-1 X-Frame-Options DENY", xfo === "DENY", `nilai: ${xfo}`);
  uji("H-2 X-Content-Type-Options nosniff", XCTO === "nosniff", `nilai: ${XCTO}`);
  uji("H-3 Referrer-Policy", RP === "strict-origin-when-cross-origin", `nilai: ${RP}`);

  // ---- RBAC halaman baru ----
  const halaman = [
    ["/app/tanya", "Tanya Data"],
    ["/app/pemasok", "Pemasok"],
    ["/app/kasus", "Kasus"],
    ["/app/proyeksi", "Proyeksi Kas"],
    ["/app/audit", "Audit + rantai hash"],
    ["/app/kepatuhan", "Kepatuhan + policy registry"],
  ];
  for (const [path, nama] of halaman) {
    const res = await cek(path, await cookieOf(idDirektur));
    const body = res.status === 200 ? await res.text() : "";
    const adaKonten = res.status === 200 && body.length > 2000;
    uji(`H-4 ${nama} render untuk DIREKTUR`, adaKonten, `status ${res.status}, panjang ${body.length}`);
  }

  // ---- Rantai hash tampil di halaman audit ----
  const auditBody = await (await cek("/app/audit", await cookieOf(idDirektur))).text();
  uji("H-4b Halaman audit menampilkan status rantai", auditBody.includes("RANTAI UTUH"), "badge integritas tampak");

  // ---- Tanpa sesi => redirect ke /masuk ----
  const tanpa = await cek("/app/tanya", null);
  uji("H-5 Tanpa sesi ditolak (redirect masuk)", [302, 307, 308].includes(tanpa.status), `status ${tanpa.status}`);

  // ---- Ekspor bundel portabilitas (FINANCE) ----
  const eks = await cek("/api/export?jenis=bundel", await cookieOf(idFinance));
  if (eks.status === 200) {
    const json = await eks.json();
    const manifest = json.manifest ?? {};
    const entitas = Object.keys(manifest.entities ?? {}).length;
    uji("H-6 Ekspor bundel: manifest ada", manifest.format === "mhutu-export-v1", `sha256 ${(manifest.sha256 ?? "").slice(0, 12)}…`);
    uji("H-7 Ekspor bundel: entri entitas memadai", entitas >= 20, `${entitas} entitas`);
    uji("H-8 Ekspor bundel: data utuh terkirim", Array.isArray(json.data?.policies) && Array.isArray(json.data?.suppliers) && Array.isArray(json.data?.cases), `kebijakan=${json.data?.policies?.length} pemasok=${json.data?.suppliers?.length} kasus=${json.data?.cases?.length}`);
  } else {
    uji("H-6 Ekspor bundel dapat diakses FINANCE", false, `status ${eks.status}`);
  }

  // ---- SALES ditolak dari modul uang & pemasok, boleh tanya ----
  const salesKeuangan = await cek("/app/keuangan", await cookieOf(idSales));
  uji("H-9 SALES ditolak di Keuangan", salesKeuangan.status === 307 || salesKeuangan.status === 302, `status ${salesKeuangan.status}`);
  const salesProyeksi = await cek("/app/proyeksi", await cookieOf(idSales));
  uji("H-10 SALES ditolak di Proyeksi Kas", salesProyeksi.status === 307 || salesProyeksi.status === 302, `status ${salesProyeksi.status}`);
  const salesTanya = await cek("/app/tanya", await cookieOf(idSales));
  uji("H-11 SALES boleh akses Tanya Data (menolak metrik uang di dalam)", salesTanya.status === 200, `status ${salesTanya.status}`);

  // ---- OPS (id) ditolak di Tanya? OPS punya tanya; KEPATUHAN tanpa pemasok ----
  const kepPemasok = await cek("/app/pemasok", await cookieOf(idKep));
  uji("H-12 KEPATUHAN ditolak di Pemasok", kepPemasok.status === 307 || kepPemasok.status === 302, `status ${kepPemasok.status}`);

  await bersihkanSesiUji();

  await db.$disconnect();
  console.log("=== HASIL VERIFIKASI BATCH 4.5 (HTTP) ===");
  for (const h of hasil) console.log(h);
  console.log(`TOTAL: ${hasil.length - gagal}/${hasil.length} PASS`);
  if (gagal > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
