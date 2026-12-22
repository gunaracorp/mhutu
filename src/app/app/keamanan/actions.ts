"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import {
  evaluasiKebijakanKataSandi,
  hashKataSandi,
  saltSandiBaru,
  verifikasiKataSandi,
  buatSecretTotp,
  enkripsiSecretTotp,
  dekripsiSecretTotp,
  verifikasiTotp,
  buatKodeCadangan,
  hashKodeCadangan,
  cocokkanKodeCadangan,
} from "@/lib/mfa";
import { cabutSatuanSesi, cabutSesiLainnya, rotasiSesi, terbitkanCookieSesi } from "@/lib/sesi";

// ============================================================
// Batch 11 (ADR-047) — Pusat Keamanan Akun: ganti sandi (P23) + MFA TOTP.
// Semua keputusan divalidasi SERVER; UI hanya mengirim data. MFA provisioning
// opt-in per pengguna (DIREKTUR/FINANCE); secret TOTP selalu terenkripsi at-rest.
// ============================================================

const PERAN_MFA = new Set(["DIREKTUR", "FINANCE"]);

export type StatusMfa = {
  ok: boolean;
  err?: "peran" | "mulai" | "aktif" | "rusak" | "format" | "tidak_cocok" | "replay";
  kodeCadangan?: string[];
};

function dipakaiDari(row: {
  mfaLastStepUsed: number | null;
  mfaLastCodeUsed: string | null;
}): { langkah: number; kode: string } | null {
  return row.mfaLastStepUsed != null && row.mfaLastCodeUsed
    ? { langkah: row.mfaLastStepUsed, kode: row.mfaLastCodeUsed }
    : null;
}

// ----- P23: ganti kata sandi (semua peran) -----
export async function gantiKataSandi(formData: FormData) {
  const user = await requireUser("keamanan");
  const sandiLama = String(formData.get("sandiLama") ?? "");
  const sandiBaru = String(formData.get("sandiBaru") ?? "");
  const konfirmasi = String(formData.get("konfirmasi") ?? "");

  const row = await db.user.findUnique({ where: { id: user.id } });
  if (!row?.passwordHash || !row.passwordSalt) redirect("/app/keamanan?err=akun");

  if (!verifikasiKataSandi(sandiLama, row.passwordSalt, row.passwordHash)) {
    redirect("/app/keamanan?err=sandi_lama");
  }
  if (sandiBaru !== konfirmasi) redirect("/app/keamanan?err=konfirmasi");

  const kebijakan = evaluasiKebijakanKataSandi(sandiBaru, { email: row.email, nama: row.name });
  if (!kebijakan.ok) {
    redirect("/app/keamanan?err=kebijakan&rincian=" + encodeURIComponent(kebijakan.masalah.join("; ")));
  }

  // Anti pakai-ulang: sandi aktif + 3 riwayat terakhir (scrypt timing-safe).
  const riwayat = await db.passwordHistory.findMany({
    where: { userId: row.id },
    orderBy: { changedAt: "desc" },
    take: 3,
    select: { passwordSalt: true, passwordHash: true },
  });
  if (verifikasiKataSandi(sandiBaru, row.passwordSalt, row.passwordHash)) {
    redirect("/app/keamanan?err=pakai_ulang");
  }
  for (const h of riwayat) {
    if (verifikasiKataSandi(sandiBaru, h.passwordSalt, h.passwordHash)) {
      redirect("/app/keamanan?err=pakai_ulang");
    }
  }

  const saltBaru = saltSandiBaru();
  const hashBaru = hashKataSandi(sandiBaru, saltBaru);
  await db.$transaction(async (tx) => {
    await tx.passwordHistory.create({
      data: {
        tenantId: row.tenantId,
        userId: row.id,
        passwordHash: row.passwordHash!,
        passwordSalt: row.passwordSalt!,
        passwordAlgo: row.passwordAlgo,
      },
    });
    await tx.user.update({
      where: { id: row.id },
      data: {
        passwordHash: hashBaru,
        passwordSalt: saltBaru,
        passwordAlgo: "scrypt",
        passwordUpdatedAt: new Date(),
        mustChangePassword: false,
      },
    });
  });

  // Batch 14 (ADR-051) — hardening sesi saat kredensial berubah:
  // (1) token sesi perangkat ini DIROTASI (token lama mati, perangkat tetap masuk);
  // (2) SEMUA sesi perangkat lain dicabut (pencuri token lama kehilangan akses).
  if (user.sesiId != null) {
    const nilaiBaru = await rotasiSesi(user.sesiId, {
      tenantId: row.tenantId,
      name: row.name,
      role: row.role,
    });
    if (nilaiBaru) await terbitkanCookieSesi(nilaiBaru);
  }
  await cabutSesiLainnya(row.id, user.sesiId ?? null, {
    tenantId: row.tenantId,
    name: row.name,
    role: row.role,
  }, "rotasi_sandi");

  await logAudit(db, {
    tenantId: row.tenantId,
    actorName: row.name,
    actorRole: row.role,
    actionCode: "PASSWORD_CHANGED",
    subjectType: "User",
    subjectId: row.publicId,
    summary: "Kata sandi diganti — kebijakan P23 terpenuhi, sandi lama ke riwayat (append-only)",
  });
  redirect("/app/keamanan?ok=sandi");
}

// ----- MFA: mulai provisioning (generate secret + QR di halaman) -----
export async function mulaiMfa() {
  const user = await requireUser("keamanan");
  if (!PERAN_MFA.has(user.role)) redirect("/app/keamanan?err=peran");
  const row = await db.user.findUnique({ where: { id: user.id } });
  if (!row) redirect("/masuk");
  if (row.mfaEnabled) redirect("/app/keamanan?err=aktif");

  const secret = buatSecretTotp();
  await db.user.update({
    where: { id: row.id },
    data: { mfaSecretEncrypted: enkripsiSecretTotp(secret), mfaEnabled: false },
  });
  await logAudit(db, {
    tenantId: row.tenantId,
    actorName: row.name,
    actorRole: row.role,
    actionCode: "MFA_SETUP_STARTED",
    subjectType: "User",
    subjectId: row.publicId,
    summary: "Provisioning MFA TOTP dimulai — secret dibuat & terenkripsi, belum aktif sampai konfirmasi",
  });
  redirect("/app/keamanan?mfa=siap");
}

// ----- MFA: konfirmasi kode pertama → aktif + kode cadangan sekali-tampil -----
// useActionState (client) — kode cadangan HANYA ada di hasil respons ini,
// DB menyimpan hash; respons TIDAK di-cache (action POST).
export async function konfirmasiMfa(_prev: StatusMfa, formData: FormData): Promise<StatusMfa> {
  const session = await requireUser("keamanan");
  if (!PERAN_MFA.has(session.role)) return { ok: false, err: "peran" };
  const row = await db.user.findUnique({ where: { id: session.id } });
  if (!row?.mfaSecretEncrypted) return { ok: false, err: "mulai" };
  if (row.mfaEnabled) return { ok: false, err: "aktif" };
  const secret = dekripsiSecretTotp(row.mfaSecretEncrypted);
  if (!secret) return { ok: false, err: "rusak" };

  const hasil = verifikasiTotp(secret, String(formData.get("kode") ?? ""), new Date(), null);
  if (!hasil.ok) return { ok: false, err: hasil.alasan };

  const kodeCadangan = buatKodeCadangan();
  await db.$transaction(async (tx) => {
    await tx.mfaBackupCode.deleteMany({ where: { userId: row.id } });
    for (const k of kodeCadangan) {
      const salt = saltSandiBaru();
      await tx.mfaBackupCode.create({
        data: { tenantId: row.tenantId, userId: row.id, salt, codeHash: hashKodeCadangan(salt, k) },
      });
    }
    await tx.user.update({
      where: { id: row.id },
      data: {
        mfaEnabled: true,
        mfaConfirmedAt: new Date(),
        mfaLastStepUsed: hasil.langkah,
        mfaLastCodeUsed: hasil.kode,
      },
    });
  });
  await logAudit(db, {
    tenantId: row.tenantId,
    actorName: row.name,
    actorRole: row.role,
    actionCode: "MFA_ENABLED",
    subjectType: "User",
    subjectId: row.publicId,
    summary: "MFA TOTP diaktifkan + 8 kode cadangan sekali-pakai dibuat (hash-only di DB)",
  });
  return { ok: true, kodeCadangan };
}

// ----- MFA: buat ulang kode cadangan (butuh kode TOTP valid saat ini) -----
export async function buatUlangKodeCadangan(_prev: StatusMfa, formData: FormData): Promise<StatusMfa> {
  const session = await requireUser("keamanan");
  if (!PERAN_MFA.has(session.role)) return { ok: false, err: "peran" };
  const row = await db.user.findUnique({ where: { id: session.id } });
  if (!row?.mfaEnabled) return { ok: false, err: "mulai" };
  const secret = row.mfaSecretEncrypted ? dekripsiSecretTotp(row.mfaSecretEncrypted) : null;
  if (!secret) return { ok: false, err: "rusak" };

  const hasil = verifikasiTotp(secret, String(formData.get("kode") ?? ""), new Date(), dipakaiDari(row));
  if (!hasil.ok) return { ok: false, err: hasil.alasan };

  const kodeCadangan = buatKodeCadangan();
  await db.$transaction(async (tx) => {
    await tx.mfaBackupCode.deleteMany({ where: { userId: row.id } });
    for (const k of kodeCadangan) {
      const salt = saltSandiBaru();
      await tx.mfaBackupCode.create({
        data: { tenantId: row.tenantId, userId: row.id, salt, codeHash: hashKodeCadangan(salt, k) },
      });
    }
    await tx.user.update({
      where: { id: row.id },
      data: { mfaLastStepUsed: hasil.langkah, mfaLastCodeUsed: hasil.kode },
    });
  });
  await logAudit(db, {
    tenantId: row.tenantId,
    actorName: row.name,
    actorRole: row.role,
    actionCode: "MFA_BACKUP_REGENERATED",
    subjectType: "User",
    subjectId: row.publicId,
    summary: "Kode cadangan MFA dibuat ulang — kode lama dinonaktifkan seluruhnya",
  });
  return { ok: true, kodeCadangan };
}

// ----- MFA: matikan (butuh TOTP valid atau kode cadangan belum terpakai) -----
export async function matikanMfa(formData: FormData) {
  const user = await requireUser("keamanan");
  if (!PERAN_MFA.has(user.role)) redirect("/app/keamanan?err=peran");
  const row = await db.user.findUnique({ where: { id: user.id } });
  if (!row) redirect("/masuk");
  if (!row.mfaEnabled) redirect("/app/keamanan?err=belum_aktif");
  const secret = row.mfaSecretEncrypted ? dekripsiSecretTotp(row.mfaSecretEncrypted) : null;
  if (!secret) redirect("/app/keamanan?err=rusak");

  const kode = String(formData.get("kode") ?? "");
  const hasil = verifikasiTotp(secret, kode, new Date(), dipakaiDari(row));
  let pakaiCadangan = false;
  if (hasil.ok) {
    await db.user.update({
      where: { id: row.id },
      data: { mfaLastStepUsed: hasil.langkah, mfaLastCodeUsed: hasil.kode },
    });
  } else if (!/^\d{6}$/.test(kode)) {
    const baris = await db.mfaBackupCode.findMany({
      where: { userId: row.id, usedAt: null },
      select: { id: true, salt: true, codeHash: true, usedAt: true },
    });
    const cocok = cocokkanKodeCadangan(baris, kode);
    if (cocok.ok && cocok.rowId != null) {
      await db.mfaBackupCode.update({ where: { id: cocok.rowId }, data: { usedAt: new Date() } });
      pakaiCadangan = true;
    }
  }
  if (!hasil.ok && !pakaiCadangan) redirect("/app/keamanan?err=kode");

  await db.$transaction(async (tx) => {
    await tx.mfaBackupCode.deleteMany({ where: { userId: row.id } });
    await tx.user.update({
      where: { id: row.id },
      data: {
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaConfirmedAt: null,
        mfaLastStepUsed: null,
        mfaLastCodeUsed: null,
      },
    });
  });
  await logAudit(db, {
    tenantId: row.tenantId,
    actorName: row.name,
    actorRole: row.role,
    actionCode: "MFA_DISABLED",
    subjectType: "User",
    subjectId: row.publicId,
    summary: "MFA TOTP dimatikan setelah verifikasi kode — secret & seluruh kode cadangan dihapus",
  });
  redirect("/app/keamanan?ok=mfa_matikan");
}

// ============================================================
// Batch 14 (ADR-051) — Daftar perangkat & sesi aktif.
// Pencabutan selalu tervalidasi kepemilikan di server (anti-IDOR):
// publicId sesi yang bukan milik pengguna pelaku → ditolak.
// ============================================================

export async function cabutSesiSatuan(formData: FormData) {
  const user = await requireUser("keamanan");
  const sesiPublicId = String(formData.get("sesiPublicId") ?? "").trim();
  if (!sesiPublicId) redirect("/app/keamanan?err=sesi");
  const ok = await cabutSatuanSesi(user.id, sesiPublicId, {
    tenantId: user.tenantId,
    name: user.name,
    role: user.role,
  });
  if (!ok) redirect("/app/keamanan?err=sesi");
  redirect("/app/keamanan?ok=sesi");
}

export async function cabutSesiLainnyaAksi() {
  const user = await requireUser("keamanan");
  const jumlah = await cabutSesiLainnya(user.id, user.sesiId ?? null, {
    tenantId: user.tenantId,
    name: user.name,
    role: user.role,
  });
  redirect(`/app/keamanan?ok=sesi_lain&n=${jumlah}`);
}
