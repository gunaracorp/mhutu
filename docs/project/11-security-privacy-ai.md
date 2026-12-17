# 11 — Security, Privacy & AI Governance Plan
Versi v1.2 · Status: ACCEPTED (demo) · Produksi: sebagian BLOCKED (MFA/KMS/legal review)

## Keamanan — yang sudah aktif
- RBAC deny-by-default per halaman & API (5 peran); uji lintas peran otomatis (H-9…H-12).
- Security headers: X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy (H-1…H-3).
- Vault dokumen privat di luar webroot + magic bytes + sha256 + signed URL HMAC 5 menit.
- Paspor hanya ter-mask; audit tamper-evident (hash chain per tenant, ADR-016).
- Rate limit login (in-memory, 8/5 menit) — produksi: terdistribusi + MFA peran privileged.
- .env tidak di-commit (hygiene Batch 4.5); VAULT_SECRET contoh di .env.example.

## Privasi
- Data minimization: demo menyimpan versi mask; tanpa data kesehatan untuk sales.
- Consent per purpose (pemasaran/pemrosesan/berbagi keluarga) + policy version + penarikan.
- Retensi: catatan kebijakan di Policy Engine (kategori privasi); ekspor jamaah = aksi
  ter-audit; redaksi PII wajib sebelum panggilan AI eksternal.
- Basis pemrosesan & transfer lintas negara: menunggu tinjauan hukum (BLOCKED).

## AI governance (Tanya Data & rencana copilot)
1. Read-only; tidak pernah mutasi tanpa persetujuan manusia eksplisit (Phase 23).
2. Tenant-scoped + role-scoped; penolakan ter-audit.
3. Deterministik di demo — tidak ada halusinasi; intent asing = abstain.
4. Tanpa fatwa/nasihat hukum final/keputusan uang otomatis.
5. Phase 23: AI gateway (redaksi PII, allowlist alat, prompt-injection test, evaluasi,
   fallback manusia, log prompt/versi template).
