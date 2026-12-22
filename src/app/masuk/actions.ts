"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { buatSesi, cabutSatuanSesi, bacaSesi, terbitkanCookieSesi, hapusCookieSesi } from "@/lib/sesi";
import {
  verifikasiKataSandi,
  dekripsiSecretTotp,
  verifikasiTotp,
  cocokkanKodeCadangan,
} from "@/lib/mfa";

// Batch 4.5 — rate limit login sederhana (in-memory sliding window).
// Batch 11 (ADR-047) — autentikasi produksi-shaped: kata sandi scrypt + MFA TOTP
// wajib untuk peran berprivileged (DIREKTUR/FINANCE) yang sudah mengaktifkannya.
// Produksi: rate limit terdistribusi + terkunci per-IP (docs/security).
const UPAYA = new Map<string, number[]>();
const BATAS = 8; // percobaan sandi
const BATAS_MFA = 8; // percobaan TOTP per jendela (jendela 5 menit)
const JENDELA_MS = 5 * 60 * 1000; // 5 menit

function cekRateLimit(kunci: string, batas = BATAS): boolean {
  const now = Date.now();
  const daftar = (UPAYA.get(kunci) ?? []).filter((t) => now - t < JENDELA_MS);
  if (daftar.length >= batas) return false;
  daftar.push(now);
  UPAYA.set(kunci, daftar);
  return true;
}

// Peran berprivileged: wajib MFA bila sudah mengaktifkannya (opt-in per pengguna;
// seeding TIDAK mengaktifkan MFA otomatis agar alur provisioning tetap teruji).
const PERAN_MFA = new Set(["DIREKTUR", "FINANCE"]);

export async function masuk(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const sandi = String(formData.get("password") ?? "");
  const kodeMfa = String(formData.get("kodeMfa") ?? "").trim();

  if (!cekRateLimit(email)) redirect("/masuk?err=rate");

  const user = await db.user.findUnique({ where: { email }, include: { tenant: true } });

  // Pesan gagal generik — tidak membocorkan email terdaftar vs sandi salah.
  if (!user || !user.passwordHash || !user.passwordSalt || user.tenant.status === "suspended") {
    redirect("/masuk?err=kredensial");
  }

  if (!verifikasiKataSandi(sandi, user.passwordSalt, user.passwordHash)) {
    await logAudit(db, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "LOGIN_GAGAL",
      subjectType: "Session",
      subjectId: user.publicId,
      summary: "Percobaan masuk gagal: kata sandi salah",
      meta: { email },
    });
    redirect("/masuk?err=kredensial");
  }

  let aksesMfa: "totp" | "kode_cadangan" | null = null;

  if (PERAN_MFA.has(user.role) && user.mfaEnabled) {
    const secret = user.mfaSecretEncrypted ? dekripsiSecretTotp(user.mfaSecretEncrypted) : null;
    if (!secret) {
      await logAudit(db, {
        tenantId: user.tenantId,
        actorName: user.name,
        actorRole: user.role,
        actionCode: "MFA_STATE_RUSAK",
        subjectType: "User",
        subjectId: user.publicId,
        summary: "Secret MFA tidak dapat didekripsi — akses ditolak (fail-closed)",
      });
      redirect("/masuk?err=mfa");
    }

    if (!kodeMfa) redirect("/masuk?err=mfa_perlu&email=" + encodeURIComponent(email));

    if (!cekRateLimit(`mfa|${email}`, BATAS_MFA)) redirect("/masuk?err=mfa_rate");

    const dipakai =
      user.mfaLastStepUsed != null && user.mfaLastCodeUsed
        ? { langkah: user.mfaLastStepUsed, kode: user.mfaLastCodeUsed }
        : null;
    const hasil = verifikasiTotp(secret, kodeMfa, new Date(), dipakai);

    if (hasil.ok) {
      // Proteksi replay: kode pada langkah ini tak bisa dipakai lagi.
      await db.user.update({
        where: { id: user.id },
        data: { mfaLastStepUsed: hasil.langkah, mfaLastCodeUsed: hasil.kode },
      });
      aksesMfa = "totp";
    } else {
      // Fallback kode cadangan sekali-pakai (hanya bila format kode TIDAK 6 digit
      // murni — kode cadangan berformat XXXX-XXXX).
      let pakaiCadangan = false;
      if (!/^\d{6}$/.test(kodeMfa)) {
        const baris = await db.mfaBackupCode.findMany({
          where: { userId: user.id, usedAt: null },
          select: { id: true, salt: true, codeHash: true, usedAt: true },
        });
        const cocok = cocokkanKodeCadangan(baris, kodeMfa);
        if (cocok.ok && cocok.rowId != null) {
          await db.mfaBackupCode.update({ where: { id: cocok.rowId }, data: { usedAt: new Date() } });
          pakaiCadangan = true;
        }
      }
      if (!pakaiCadangan) {
        await logAudit(db, {
          tenantId: user.tenantId,
          actorName: user.name,
          actorRole: user.role,
          actionCode: "MFA_LOGIN_GAGAL",
          subjectType: "User",
          subjectId: user.publicId,
          summary: `Verifikasi MFA gagal (${hasil.alasan === "replay" ? "kode dipakai ulang" : "kode tidak cocok"})`,
        });
        redirect("/masuk?err=mfa");
      }
      aksesMfa = "kode_cadangan";
    }
  } else if (kodeMfa && PERAN_MFA.has(user.role) && !user.mfaEnabled) {
    redirect("/masuk?err=mfa_tidak_aktif");
  }

  const ua = (await headers()).get("user-agent");

  // Batch 14 (ADR-051) — sesi signed-token: cookie = "v1.<token>.<HMAC>",
  // DB menyimpan hash token saja. Bukan lagi id pengguna mentah.
  const sesi = await buatSesi(
    { id: user.id, tenantId: user.tenantId, name: user.name, role: user.role, publicId: user.publicId },
    { loginVia: aksesMfa === "totp" ? "totp" : aksesMfa === "kode_cadangan" ? "kode_cadangan" : "password", userAgent: ua },
  );
  await terbitkanCookieSesi(sesi.nilai);

  const actionCode =
    aksesMfa === "totp" ? "LOGIN_MFA_TOTP" : aksesMfa === "kode_cadangan" ? "LOGIN_MFA_BACKUP" : "LOGIN_PASSWORD";

  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode,
    subjectType: "Session",
    subjectId: user.publicId,
    summary: `Masuk ${aksesMfa ? "dengan MFA (" + (aksesMfa === "totp" ? "TOTP" : "kode cadangan") + ")" : "kata sandi"} sebagai ${user.role}`,
  });

  // P23 — sandi wajib ganti: tujuan satu-satunya adalah /app/keamanan?wajib=1.
  if (user.mustChangePassword) redirect("/app/keamanan?wajib=1");
  redirect("/app");
}

export async function keluar() {
  // Batch 14 (ADR-051) — keluar = pencabutan server-side (bukan sekadar hapus
  // cookie): token yang sudah dicabut DITOLAK di DB meski cookie direkam ulang.
  const sesi = await bacaSesi();
  if (sesi) {
    await cabutSatuanSesi(sesi.user.id, sesi.sesi.publicId, {
      tenantId: sesi.user.tenantId,
      name: sesi.user.name,
      role: sesi.user.role,
    }, "logout");
  }
  await hapusCookieSesi();
  redirect("/masuk");
}
