// ============================================================
// Verifikasi Batch 8 — HTTP-level (butuh server produksi berjalan)
// Approval workflow struktur (ADR-034), laporan kepatuhan MLM,
// auto-assign kamar & duplikasi rooming (ADR-035), SPT cetak (ADR-036),
// ekspor baru + RBAC + bundel portabilitas.
// Jalankan: npm start, lalu node scripts/verify-batch8-http.mjs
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
  return fetch(BASE + path, { redirect: "manual", headers: cookie ? { cookie } : {}, ...opts });
}

// POST server action via progressive enhancement: ambil $ACTION_ID_* dari HTML form
// yang memuat marker tertentu, lalu POST multipart ke URL halaman.
async function ambilActionId(path, cookie, marker) {
  const res = await cek(path, cookie);
  if (res.status !== 200) return null;
  const html = await res.text();
  const forms = html.split("<form").slice(1).map((f) => f.split("</form>")[0]);
  for (const f of forms) {
    if (!f.includes(marker)) continue;
    const m = f.match(/\$ACTION_ID_[0-9a-f]+/);
    if (m) return m[0];
  }
  return null;
}

async function aksi(path, cookie, actionId, fields) {
  const fd = new FormData();
  fd.append(actionId, "");
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  return fetch(BASE + path, { redirect: "manual", method: "POST", headers: { cookie, origin: BASE }, body: fd });
}

function lokasi(res) {
  const loc = res.headers.get("location") ?? "";
  return `${res.status} ${loc}`;
}

const OK_STATUS = [301, 302, 303, 307, 308];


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
  const cookieOf = (userId) => mintSesiUji(userId);
  const tenantId = (await db.user.findUnique({ where: { id: idFinance } })).tenantId;
  const agents = await db.agent.findMany({ where: { tenantId } });
  const ag = Object.fromEntries(agents.map((a) => [a.code, a.id]));

  // Re-run safety: usulan AG-004 L2 yang menunggu dari run gagal sebelumnya dihapus.
  await db.commissionChangeRequest.deleteMany({ where: { tenantId, agentId: ag["AG-004"], level: 2, status: "menunggu" } });

  // ---- Akses & RBAC halaman struktur (ADR-034) ----
  const r1 = await cek("/app/komisi/struktur", null);
  uji("H8-1 /app/komisi/struktur tanpa sesi → redirect /masuk", [301, 302, 307, 308].includes(r1.status) && (r1.headers.get("location") ?? "").includes("/masuk"), lokasi(r1));

  const r2 = await cek("/app/komisi/struktur", await cookieOf(idFinance));
  const b2 = r2.status === 200 ? await r2.text() : "";
  uji("H8-2 struktur render FINANCE: usulan + antrean + kepatuhan", r2.status === 200 && b2.includes("Usulkan perubahan (ADR-034)") && b2.includes("Antrean usulan") && b2.includes("Laporan kepatuhan MLM"), `status ${r2.status}`);
  uji("H8-3 FINANCE tidak melihat tombol keputusan (bukan DIREKTUR)", !b2.includes(">Setujui</button>"), "tanpa tombol Setujui untuk FINANCE");

  const r3 = await cek("/app/komisi/struktur", await cookieOf(idDirektur));
  const b3 = r3.status === 200 ? await r3.text() : "";
  const adaMenunggu = b3.includes("menunggu");
  uji("H8-4 struktur render DIREKTUR: tombol keputusan tampil saat ada usulan menunggu", r3.status === 200 && adaMenunggu && b3.includes(">Setujui</button>") && b3.includes(">Tolak</button>"), `status ${r3.status}`);

  const r4 = await cek("/app/komisi/struktur", await cookieOf(idSales));
  uji("H8-5 SALES ditolak dari struktur (deny-by-default)", [302, 307].includes(r4.status) && (r4.headers.get("location") ?? "").includes("ditolak=struktur"), lokasi(r4));

  // ---- e2e usulan → keputusan (server action, no-JS) ----
  // FINANCE mengusulkan AG-004 L2 → AG-002 (40 bps) — usulan baru per run (yang lama sudah diputuskan).
  // Marker unik per form: tombol "Kirim usulan ke DIREKTUR" hanya ada di form usulan
  // (halaman struktur punya 2 form ber-field agentId — atur & usulkan).
  const idUsul = await ambilActionId("/app/komisi/struktur", await cookieOf(idFinance), "Kirim usulan ke DIREKTUR");
  const r5 = idUsul
    ? await aksi("/app/komisi/struktur", await cookieOf(idFinance), idUsul, { agentId: ag["AG-004"], uplineAgentId: ag["AG-002"], level: 2, bps: 40, note: "Uji HTTP Batch 8" })
    : null;
  uji("H8-6 usulan FINANCE via form → redirect ok=usulan", r5 && OK_STATUS.includes(r5.status) && lokasi(r5).includes("ok=usulan"), r5 ? lokasi(r5) : "action tidak ditemukan");

  const usulanBaru = await db.commissionChangeRequest.findFirst({
    where: { tenantId, agentId: ag["AG-004"], level: 2, status: "menunggu" },
    orderBy: { id: "desc" },
  });
  uji("H8-7 DB: usulan tersimpan status menunggu (pengusul FINANCE)", Boolean(usulanBaru && usulanBaru.requestedByRole === "FINANCE"), `id=${usulanBaru?.id ?? "—"}`);

  // Duplikat usulan (sama downline+level masih menunggu) → err=sudah_ada
  const r6 = idUsul
    ? await aksi("/app/komisi/struktur", await cookieOf(idFinance), idUsul, { agentId: ag["AG-004"], uplineAgentId: ag["AG-002"], level: 2, bps: 40, note: "duplikat" })
    : null;
  uji("H8-8 usulan duplikat ditolak err=sudah_ada", r6 && lokasi(r6).includes("err=sudah_ada"), r6 ? lokasi(r6) : "—");

  // FINANCE mencoba memutuskan → err=peran. Action id diambil dari halaman DIREKTUR
  // (FINANCE tidak punya tombol keputusan — ini justru menguji guard sisi server).
  const idKeputusanDir = await ambilActionId("/app/komisi/struktur", await cookieOf(idDirektur), ">Setujui</button>");
  const r7 = idKeputusanDir && usulanBaru
    ? await aksi("/app/komisi/struktur", await cookieOf(idFinance), idKeputusanDir, { requestId: usulanBaru.id, decideNote: "" })
    : null;
  uji("H8-9 FINANCE memutuskan ditolak err=peran (hanya DIREKTUR)", r7 && lokasi(r7).includes("err=peran"), r7 ? lokasi(r7) : "—");

  // DIREKTUR menyetujui → ok=setujui; struktur baru aktif.
  const _strukturSebelum = await db.commissionStructure.findUnique({
    where: { tenantId_agentId_level: { tenantId, agentId: ag["AG-004"], level: 2 } },
  });
  const r8 = idKeputusanDir && usulanBaru
    ? await aksi("/app/komisi/struktur", await cookieOf(idDirektur), idKeputusanDir, { requestId: usulanBaru.id, decideNote: "Setuju — uji Batch 8" })
    : null;
  uji("H8-10 DIREKTUR menyetujui → redirect ok=setujui", r8 && OK_STATUS.includes(r8.status) && lokasi(r8).includes("ok=setujui"), r8 ? lokasi(r8) : "—");
  const strukturSesudah = await db.commissionStructure.findUnique({
    where: { tenantId_agentId_level: { tenantId, agentId: ag["AG-004"], level: 2 } },
  });
  uji("H8-11 DB: struktur AG-004 L2→AG-002 aktif pasca-approval (bps 40)", Boolean(strukturSesudah?.active) && strukturSesudah?.bps === 40 && Boolean(strukturSesudah?.note?.includes("via usulan")));
  const reqFinal = await db.commissionChangeRequest.findUnique({ where: { id: usulanBaru?.id ?? 0 } });
  uji("H8-12 DB: usulan berstatus disetujui + penyetuju DIREKTUR ≠ pengusul", reqFinal?.status === "disetujui" && reqFinal?.decidedByRole === "DIREKTUR" && reqFinal?.decidedByUserId !== reqFinal?.requestedByUserId);
  const auditApproved = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "STRUKTUR_REQUEST_APPROVED", subjectId: reqFinal?.publicId ?? "" } });
  uji("H8-13 audit STRUKTUR_REQUEST_APPROVED tercatat (hash-chain)", Boolean(auditApproved?.hash));
  const auditCreated = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "STRUKTUR_REQUEST_CREATED", subjectId: reqFinal?.publicId ?? "" } });
  uji("H8-14 audit STRUKTUR_REQUEST_CREATED tercatat (hash-chain)", Boolean(auditCreated?.hash));

  // Siklus via form → err=siklus (usulan AG-001 L1 → AG-003 membentuk siklus AG-001→AG-003→AG-002→AG-001)
  const idUsulDir = await ambilActionId("/app/komisi/struktur", await cookieOf(idDirektur), "Kirim usulan ke DIREKTUR");
  const r9 = idUsulDir
    ? await aksi("/app/komisi/struktur", await cookieOf(idFinance), idUsulDir, { agentId: ag["AG-001"], uplineAgentId: ag["AG-003"], level: 1, bps: 30, note: "siklus" })
    : null;
  uji("H8-15 usulan siklus ditolak err=siklus", r9 && lokasi(r9).includes("err=siklus"), r9 ? lokasi(r9) : "—");
  const siklusBaris = await db.commissionChangeRequest.findFirst({ where: { tenantId, agentId: ag["AG-001"], status: "menunggu" } });
  uji("H8-16 DB: tidak ada usulan siklus yang tersisa", !siklusBaris);

  // Self-approval: DIREKTUR mengusulkan lalu memutuskan usulannya sendiri → err=sendiri.
  const r10 = idUsulDir
    ? await aksi("/app/komisi/struktur", await cookieOf(idDirektur), idUsulDir, { agentId: ag["AG-004"], uplineAgentId: ag["AG-003"], level: 3, bps: 10, note: "uji self" })
    : null;
  const selfReq = await db.commissionChangeRequest.findFirst({
    where: { tenantId, agentId: ag["AG-004"], level: 3, status: "menunggu" },
    orderBy: { id: "desc" },
  });
  const r11 = r10 && OK_STATUS.includes(r10.status) && selfReq
    ? await aksi("/app/komisi/struktur", await cookieOf(idDirektur), idKeputusanDir, { requestId: selfReq.id, decideNote: "" })
    : null;
  uji("H8-17 pengusul DIREKTUR memutuskan sendiri ditolak err=sendiri", r11 && lokasi(r11).includes("err=sendiri"), r11 ? lokasi(r11) : "—");
  // bersih-bersih usulan uji self (tak dapat diputuskan siapa pun selain pengusul)
  if (selfReq) await db.commissionChangeRequest.delete({ where: { id: selfReq.id } });

  // ---- Rooming: auto-assign & duplikasi (ADR-035) ----
  const dep = await db.departure.findFirst({ where: { code: "UMR-0101" } });
  const r12 = await cek(`/app/rooming?departure=${dep.id}`, await cookieOf(idOps));
  const b12 = r12.status === 200 ? await r12.text() : "";
  uji("H8-18 rooming render OPERASIONAL: form auto-assign + duplikasi", r12.status === 200 && b12.includes("Auto-assign kamar per gender (ADR-035)") && b12.includes("Duplikasi rooming antar keberangkatan (ADR-035)"), `status ${r12.status}`);
  const r12f = await cek(`/app/rooming?departure=${dep.id}`, await cookieOf(idFinance));
  uji("H8-19 rooming FINANCE ditolak (RBAC deny-by-default)", [302, 307].includes(r12f.status) && (r12f.headers.get("location") ?? "").includes("ditolak=rooming"), lokasi(r12f));

  // Marker unik: field "prefix" hanya ada di form auto-assign (form manual juga punya roomType).
  const idAuto = await ambilActionId(`/app/rooming?departure=${dep.id}`, await cookieOf(idOps), 'name="prefix"');
  const r13 = idAuto
    ? await aksi(`/app/rooming?departure=${dep.id}`, await cookieOf(idOps), idAuto, { departureId: dep.id, roomType: "quad", prefix: "K-", hotelName: "" })
    : null;
  // Semua pax UMR-0101 sudah berkamar (seed) → auto-assign harus no-op deterministik.
  uji("H8-20 auto-assign pada keberangkatan penuh = no-op (tempatkan=0, lewati=0)", r13 && OK_STATUS.includes(r13.status) && lokasi(r13).includes("ok=auto&tempatkan=0&lewati=0"), r13 ? lokasi(r13) : "—");
  const auditAuto = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "ROOM_AUTO_RUN", subjectId: String(dep.id), summary: { contains: "0 jamaah ditempatkan" } }, orderBy: { id: "desc" } });
  uji("H8-21 audit ROOM_AUTO_RUN tercatat (0 ditempatkan)", Boolean(auditAuto));

  const idDup = await ambilActionId(`/app/rooming?departure=${dep.id}`, await cookieOf(idOps), 'name="fromDepartureId"');
  const r14 = idDup
    ? await aksi(`/app/rooming?departure=${dep.id}`, await cookieOf(idOps), idDup, { toDepartureId: dep.id, fromDepartureId: dep.id, sertakanBus: "1" })
    : null;
  const r22 = r14 && OK_STATUS.includes(r14.status);
  uji("H8-22 duplikasi ke diri sendiri ditolak err=sama", r22 && lokasi(r14).includes("err=sama"), r14 ? lokasi(r14) : "—");

  // ---- SPT cetak (ADR-036) ----
  const r15 = await cek("/app/pajak/spt23/cetak", await cookieOf(idFinance));
  const b15 = r15.status === 200 ? await r15.text() : "";
  uji("H8-23 cetak SPT render FINANCE: disclaimer + TOTAL + tombol cetak", r15.status === 200 && b15.includes("BUKAN FORMAT RESMI DJP") && b15.includes("TOTAL") && b15.includes("Cetak Rekap"), `status ${r15.status}`);
  const r16 = await cek("/app/pajak/spt23/cetak", await cookieOf(idOps));
  uji("H8-24 cetak SPT OPERASIONAL ditolak (modul pajak)", [302, 307].includes(r16.status) && (r16.headers.get("location") ?? "").includes("ditolak=pajak"), lokasi(r16));
  const r17 = await cek("/app/pajak/spt23/cetak?masa=12", await cookieOf(idFinance));
  uji("H8-25 parameter masa diterima (200, header masa tercantum)", r17.status === 200 && (await r17.text()).includes("SPT MASA PPh 23"));

  // ---- Ekspor baru + bundel portabilitas ----
  const r18 = await cek("/api/export?jenis=struktur_compliance", await cookieOf(idFinance));
  const buf18 = r18.status === 200 ? await r18.arrayBuffer() : new Uint8Array();
  const teks18 = Buffer.from(buf18).toString("utf8");
  uji("H8-26 ekspor struktur_compliance FINANCE: CSV + BOM + disclaimer + TOTAL", r18.status === 200 && Buffer.from(buf18.slice(0, 3)).toString("utf8") === "\uFEFF" && teks18.includes("DISCLAIMER") && teks18.includes("TOTAL"), `${r18.status}, ${buf18.byteLength} byte`);
  const r19 = await cek("/api/export?jenis=struktur_compliance", await cookieOf(idSales));
  uji("H8-27 ekspor struktur_compliance SALES ditolak 403", r19.status === 403, `status ${r19.status}`);

  const r20 = await cek("/api/export?jenis=bundel", await cookieOf(idFinance));
  const b20 = r20.status === 200 ? await r20.json() : null;
  const entities = b20?.manifest?.entities ?? {};
  uji("H8-28 bundel memuat entitas Batch 7–8 (rooming/bus/struktur/usulan)", Boolean(entities.roomAssignments !== undefined && entities.busAssignments !== undefined && entities.commissionStructures !== undefined && entities.commissionChangeRequests !== undefined), `room=${entities.roomAssignments}, bus=${entities.busAssignments}, struktur=${entities.commissionStructures}, usulan=${entities.commissionChangeRequests}`);
  uji("H8-29 bundel manifest sha256 + format mhutu-export-v1 utuh", b20?.manifest?.format === "mhutu-export-v1" && typeof b20?.manifest?.sha256 === "string" && b20.manifest.sha256.length === 64);
  const entitasKunci = Object.keys(entities).length;
  uji("H8-30 bundel memuat ≥ 44 kumpulan entitas", entitasKunci >= 44, `entitas=${entitasKunci}`);

  // cleanup — struktur hasil approval uji dipulihkan agar suite Batch 7 (S10: n=3)
  // tetap deterministik; jejak keputusan (request disetujui + audit) dipertahankan.
  await db.commissionStructure.deleteMany({
    where: { tenantId, agentId: ag["AG-004"], level: 2, note: { contains: "via usulan" } },
  });
  const nStrukturAkhir = await db.commissionStructure.count({ where: { tenantId } });
  uji("H8-31 pasca-uji: struktur kembali ke posisi seed (3 baris) — bps kumulatif ≤ 100%", nStrukturAkhir === 3, `n=${nStrukturAkhir}`);

  await bersihkanSesiUji();

  console.log(hasil.join("\n"));
  console.log(`TOTAL: ${hasil.length - gagal}/${hasil.length} PASS`);
  await db.$disconnect();
  if (gagal > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
