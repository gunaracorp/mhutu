-- =============================================================================
-- MHUTU — Manajemen Haji & Umrah Terpadu
-- mhutu_core_schema_mysql.sql — Baseline skema MySQL 8.4 — Batch 9 (74 model Prisma, 75 tabel)
-- =============================================================================
-- Sumber kebenaran: prisma/schema.prisma (diporting 1:1).
-- Target: shared hosting / VPS dengan MySQL 8.4+ (InnoDB, utf8mb4).
-- Konvensi:
--   * id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
--   * public_id     CHAR(25) — cuid publik (referensi aman di URL)
--   * uang          BIGINT — integer rupiah (produksi: minor-unit ISO 4217)
--   * multi-tenant  tenant_id pada setiap tabel domain + composite UNIQUE
--   * FK            ON DELETE RESTRICT ON UPDATE CASCADE (tidak ada cascade-delete
--                   data keuangan/audit — append-only & jaga integritas)
--   * jurnal        append-only: TIDAK ada UPDATE/TRIGGER penghapus — posting
--                   koreksi hanya lewat entry pembalik (ADR-007/009/010)
-- Prasyarat MySQL 8.4: CREATE TABLE IF NOT EXISTS; CHECK di-parse; FK dengan
-- nama eksplisit agar migrasi Laravel (Batch 3 porting) mudah dipetakan.
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------------
-- 1. Tenant & pengguna
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tenants` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`        CHAR(25)    NOT NULL,
  `name`             VARCHAR(150) NOT NULL,
  `slug`             VARCHAR(80)  NOT NULL,
  `status`           ENUM('trial','active','suspended','closed') NOT NULL DEFAULT 'active',
  `timezone`         VARCHAR(64)  NOT NULL DEFAULT 'Asia/Jakarta',
  `default_currency` CHAR(3)      NOT NULL DEFAULT 'IDR',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tenant_public_id` (`public_id`),
  UNIQUE KEY `uq_tenant_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`  CHAR(25)     NOT NULL,
  `name`       VARCHAR(150) NOT NULL,
  `email`      VARCHAR(190) NOT NULL,
  `role`       ENUM('DIREKTUR','FINANCE','SALES','OPERASIONAL','KEPATUHAN') NOT NULL,
  `tenant_id`  BIGINT UNSIGNED NOT NULL,
  -- Batch 11 (ADR-047, P23) — kredensial & MFA (mirrors Prisma schema)
  `password_hash`         VARCHAR(64)  NULL,
  `password_salt`         VARCHAR(64)  NULL,
  `password_algo`         VARCHAR(20)  NOT NULL DEFAULT 'scrypt',
  `password_updated_at`   DATETIME(3)  NULL,
  `must_change_password`  BOOLEAN      NOT NULL DEFAULT FALSE,
  `mfa_secret_encrypted`  TEXT         NULL,
  `mfa_enabled`           BOOLEAN      NOT NULL DEFAULT FALSE,
  `mfa_confirmed_at`      DATETIME(3)  NULL,
  `mfa_last_step_used`    INT          NULL,
  `mfa_last_code_used`    CHAR(6)      NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_public_id` (`public_id`),
  UNIQUE KEY `uq_user_email` (`email`),
  KEY `fk_user_tenant` (`tenant_id`),
  CONSTRAINT `chk_user_password` CHECK (`password_hash` IS NULL OR CHAR_LENGTH(`password_hash`) = 64),
  CONSTRAINT `chk_user_mfa_step` CHECK (`mfa_last_step_used` IS NULL OR `mfa_last_step_used` >= 0),
  CONSTRAINT `fk_user_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- 2. CRM — leads, agen
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `leads` (
  `id`                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`           CHAR(25)     NOT NULL,
  `tenant_id`           BIGINT UNSIGNED NOT NULL,
  `name`                VARCHAR(150) NOT NULL,
  `phone`               VARCHAR(30)  NULL,
  `email`               VARCHAR(190) NULL,
  `source`              ENUM('WhatsApp','Instagram','Referral','Pameran','Google','Walk-in') NOT NULL,
  `status`              ENUM('baru','dihubungi','kualifikasi','konversi','hilang') NOT NULL DEFAULT 'baru',
  `assigned_user_id`    BIGINT UNSIGNED NULL,
  `converted_pilgrim_id` BIGINT UNSIGNED NULL, -- FK ditambahkan setelah tabel pilgrims dibuat
  `referred_by_agent_id` BIGINT UNSIGNED NULL, -- Batch 9 (ADR-042): rujukan agen (FK ditambahkan setelah agents dibuat)
  `referred_by_name`    VARCHAR(150) NULL,    -- Batch 9: atau nama kontak perantara
  `next_follow_up_at`   DATETIME(3)  NULL,
  `notes`               TEXT         NULL,
  `created_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lead_public_id` (`public_id`),
  KEY `fk_lead_tenant` (`tenant_id`),
  KEY `fk_lead_assignee` (`assigned_user_id`),
  CONSTRAINT `fk_lead_tenant`   FOREIGN KEY (`tenant_id`)        REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_lead_assignee` FOREIGN KEY (`assigned_user_id`) REFERENCES `users`   (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `agents` (
  `id`                      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`               CHAR(25)     NOT NULL,
  `tenant_id`               BIGINT UNSIGNED NOT NULL,
  `code`                    VARCHAR(30)  NOT NULL,
  `display_name`            VARCHAR(150) NOT NULL,
  `phone`                   VARCHAR(30)  NULL,
  `commission_mode`         ENUM('rate_bps','fixed','tiered') NOT NULL DEFAULT 'rate_bps', -- Batch 4: tiered (ADR-012)
  `commission_rate_bps`     INT          NOT NULL DEFAULT 0,   -- 250 = 2,5%
  `commission_fixed_amount` BIGINT       NOT NULL DEFAULT 0,
  `annual_target_amount`    BIGINT       NOT NULL DEFAULT 0,   -- Batch 4: target penjualan terekonsiliasi tahunan
  `tax_bps`                 INT          NOT NULL DEFAULT 200, -- Batch 4: PPh 23 dipotong dari komisi (200 = 2%)
  `status`                  ENUM('aktif','nonaktif') NOT NULL DEFAULT 'aktif',
  `npwp`                    VARCHAR(30)  NULL, -- Batch 7: NPWP/NIK utk rekap SPT Masa PPh 23 (format umum)
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_agent_public_id` (`public_id`),
  UNIQUE KEY `uq_agent_tenant_code` (`tenant_id`, `code`),
  KEY `fk_agent_tenant` (`tenant_id`),
  CONSTRAINT `fk_agent_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- Batch 7 — Rooming list & penugasan bus (ADR-031)
-- Kapasitas HARD LIMIT divalidasi server: kamar double=2/
-- triple=3/quad=4, bus bawaan 44. Satu jamaah = tepat satu
-- kamar & satu bus per keberangkatan.
-- ============================================================

CREATE TABLE IF NOT EXISTS `room_assignments` (
  `id`                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`          CHAR(25)     NOT NULL,
  `tenant_id`          BIGINT UNSIGNED NOT NULL,
  `departure_id`       BIGINT UNSIGNED NOT NULL,
  `booking_pilgrim_id` BIGINT UNSIGNED NOT NULL,
  `room_no`            VARCHAR(20)  NOT NULL,
  `room_type`          ENUM('double','triple','quad') NOT NULL,
  `hotel_name`         VARCHAR(150) NULL,
  `assigned_by_name`   VARCHAR(150) NOT NULL,
  `assigned_role`      VARCHAR(30)  NOT NULL,
  `created_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_room_public_id` (`public_id`),
  UNIQUE KEY `uq_room_bp` (`tenant_id`, `departure_id`, `booking_pilgrim_id`),
  KEY `idx_room_no` (`tenant_id`, `departure_id`, `room_no`),
  CONSTRAINT `chk_room_type` CHECK (`room_type` IN ('double','triple','quad')),
  CONSTRAINT `fk_room_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_room_departure` FOREIGN KEY (`departure_id`) REFERENCES `departures` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_room_bp` FOREIGN KEY (`booking_pilgrim_id`) REFERENCES `booking_pilgrims` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `bus_assignments` (
  `id`                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`          CHAR(25)     NOT NULL,
  `tenant_id`          BIGINT UNSIGNED NOT NULL,
  `departure_id`       BIGINT UNSIGNED NOT NULL,
  `booking_pilgrim_id` BIGINT UNSIGNED NOT NULL,
  `bus_no`             VARCHAR(20)  NOT NULL,
  `seat_no`            INT          NOT NULL,
  `plate_no`           VARCHAR(20)  NULL,
  `driver_name`        VARCHAR(150) NULL,
  `capacity`           INT          NOT NULL DEFAULT 44,
  `assigned_by_name`   VARCHAR(150) NOT NULL,
  `assigned_role`      VARCHAR(30)  NOT NULL,
  `created_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bus_public_id` (`public_id`),
  UNIQUE KEY `uq_bus_bp` (`tenant_id`, `departure_id`, `booking_pilgrim_id`),
  UNIQUE KEY `uq_bus_seat` (`tenant_id`, `departure_id`, `bus_no`, `seat_no`),
  KEY `idx_bus_no` (`tenant_id`, `departure_id`, `bus_no`),
  CONSTRAINT `chk_bus_seat` CHECK (`seat_no` >= 1 AND `seat_no` <= `capacity`),
  CONSTRAINT `fk_bus_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_bus_departure` FOREIGN KEY (`departure_id`) REFERENCES `departures` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_bus_bp` FOREIGN KEY (`booking_pilgrim_id`) REFERENCES `booking_pilgrims` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- Batch 7 — Komisi strukturen multi-level (ADR-032)
-- Upline memperoleh komisi berjenjang dari penjualan downline.
-- Maks 3 level; rantai anti-siklus divalidasi server.
-- ============================================================

CREATE TABLE IF NOT EXISTS `commission_structures` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`       CHAR(25)     NOT NULL,
  `tenant_id`       BIGINT UNSIGNED NOT NULL,
  `agent_id`        BIGINT UNSIGNED NOT NULL,
  `upline_agent_id` BIGINT UNSIGNED NOT NULL,
  `level`           INT          NOT NULL,
  `bps`             INT          NOT NULL DEFAULT 0,
  `active`          BOOLEAN      NOT NULL DEFAULT TRUE,
  `note`            VARCHAR(255) NULL,
  `created_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_struct_public_id` (`public_id`),
  UNIQUE KEY `uq_struct_agent_level` (`tenant_id`, `agent_id`, `level`),
  KEY `idx_struct_upline` (`tenant_id`, `upline_agent_id`),
  CONSTRAINT `chk_struct_level` CHECK (`level` >= 1 AND `level` <= 3),
  CONSTRAINT `chk_struct_self` CHECK (`agent_id` <> `upline_agent_id`),
  CONSTRAINT `fk_struct_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_struct_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_struct_upline` FOREIGN KEY (`upline_agent_id`) REFERENCES `agents` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Catatan ALTER untuk instalasi lama (Batch 7): ALTER TABLE `agents` ADD COLUMN `npwp` VARCHAR(30) NULL;

-- ---------------------------------------------------------------------------
-- 3. Jamaah & dokumen & consent
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `pilgrims` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`         CHAR(25)     NOT NULL,
  `tenant_id`         BIGINT UNSIGNED NOT NULL,
  `full_name`         VARCHAR(150) NOT NULL,
  `preferred_name`    VARCHAR(80)  NULL,
  `gender`            ENUM('L','P') NULL,
  `birth_date`        DATE         NULL,
  `phone`             VARCHAR(30)  NULL,
  `email`             VARCHAR(190) NULL,
  -- Demo menyimpan versi ter-mask; produksi: ciphertext + HMAC fingerprint (ADR-006)
  `passport_masked`   VARCHAR(40)  NULL,
  `passport_expiry`   DATE         NULL,
  `emergency_contact` VARCHAR(190) NULL,
  `record_status`     ENUM('aktif','arsip') NOT NULL DEFAULT 'aktif',
  `created_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_pilgrim_public_id` (`public_id`),
  KEY `fk_pilgrim_tenant` (`tenant_id`),
  CONSTRAINT `fk_pilgrim_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE `leads` ADD CONSTRAINT `fk_lead_conversion`
  FOREIGN KEY (`converted_pilgrim_id`) REFERENCES `pilgrims` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `leads` ADD CONSTRAINT `fk_lead_referral`
  FOREIGN KEY (`referred_by_agent_id`) REFERENCES `agents` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS `document_items` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `pilgrim_id`  BIGINT UNSIGNED NOT NULL,
  `doc_type`    ENUM('paspor','foto_4x6','ktp','kartu_vaksin','buku_manasik','visa') NOT NULL,
  `status`      ENUM('belum_ada','diajukan','terverifikasi','ditolak') NOT NULL DEFAULT 'belum_ada',
  `verified_at` DATETIME(3) NULL,
  `expiry_date` DATE        NULL,
  `notes`       VARCHAR(255) NULL,
  `updated_at`  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_doc_pilgrim_type` (`pilgrim_id`, `doc_type`),
  CONSTRAINT `fk_doc_pilgrim` FOREIGN KEY (`pilgrim_id`) REFERENCES `pilgrims` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `consents` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `pilgrim_id`     BIGINT UNSIGNED NOT NULL,
  `purpose_code`   ENUM('pemasaran','pemrosesan_data','berbagi_keluarga') NOT NULL,
  `policy_version` VARCHAR(20)  NOT NULL DEFAULT 'v1.0',
  `status`         ENUM('disetujui','ditarik') NOT NULL DEFAULT 'disetujui',
  `captured_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `channel`        ENUM('form','wa','web') NOT NULL DEFAULT 'form',
  PRIMARY KEY (`id`),
  KEY `fk_consent_pilgrim` (`pilgrim_id`),
  CONSTRAINT `fk_consent_pilgrim` FOREIGN KEY (`pilgrim_id`) REFERENCES `pilgrims` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- 4. Paket, keberangkatan, readiness
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `packages` (
  `id`                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`              CHAR(25)     NOT NULL,
  `tenant_id`              BIGINT UNSIGNED NOT NULL,
  `code`                   VARCHAR(30)  NOT NULL,
  `name`                   VARCHAR(150) NOT NULL,
  `type`                   ENUM('umrah','umrah_plus','umrah_vip','haji_khusus') NOT NULL,
  `description`            TEXT         NULL,
  `duration_days`          INT          NOT NULL,
  `base_currency`          CHAR(3)      NOT NULL DEFAULT 'IDR',
  `published_price_amount` BIGINT       NOT NULL,
  `status`                 ENUM('draft','published','archived') NOT NULL DEFAULT 'published',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_package_public_id` (`public_id`),
  UNIQUE KEY `uq_package_tenant_code` (`tenant_id`, `code`),
  KEY `fk_package_tenant` (`tenant_id`),
  CONSTRAINT `fk_package_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `departures` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`        CHAR(25)     NOT NULL,
  `tenant_id`        BIGINT UNSIGNED NOT NULL,
  `package_id`       BIGINT UNSIGNED NOT NULL,
  `code`             VARCHAR(30)  NOT NULL,
  `departure_date`   DATETIME(3)  NOT NULL,
  `return_date`      DATETIME(3)  NULL,
  `capacity`         INT          NOT NULL,
  `reserved`         INT          NOT NULL DEFAULT 0,
  `status`           ENUM('draft','open','closed','departed','completed') NOT NULL DEFAULT 'open',
  `sales_cutoff_at`  DATETIME(3)  NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_departure_public_id` (`public_id`),
  UNIQUE KEY `uq_departure_tenant_code` (`tenant_id`, `code`),
  CONSTRAINT `chk_departure_capacity` CHECK (`reserved` >= 0 AND `reserved` <= `capacity`),
  KEY `fk_departure_tenant` (`tenant_id`),
  KEY `fk_departure_package` (`package_id`),
  CONSTRAINT `fk_departure_tenant`  FOREIGN KEY (`tenant_id`)  REFERENCES `tenants`  (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_departure_package` FOREIGN KEY (`package_id`) REFERENCES `packages` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `readiness_checks` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `departure_id`   BIGINT UNSIGNED NOT NULL,
  `check_code`     VARCHAR(50)  NOT NULL,
  `label`          VARCHAR(150) NOT NULL,
  `status`         ENUM('unknown','ready','at_risk','blocked') NOT NULL DEFAULT 'unknown',
  `is_hard_blocker` TINYINT(1)  NOT NULL DEFAULT 0,
  `owner_role`     ENUM('DIREKTUR','FINANCE','SALES','OPERASIONAL','KEPATUHAN') NULL,
  `notes`          VARCHAR(255) NULL,
  `updated_at`     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_readiness_departure_code` (`departure_id`, `check_code`),
  CONSTRAINT `fk_readiness_departure` FOREIGN KEY (`departure_id`) REFERENCES `departures` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- 5. Booking
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `bookings` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`         CHAR(25)     NOT NULL,
  `tenant_id`         BIGINT UNSIGNED NOT NULL,
  `code`              VARCHAR(30)  NOT NULL,
  `departure_id`      BIGINT UNSIGNED NOT NULL,
  `agent_id`          BIGINT UNSIGNED NULL,
  `lead_id`           BIGINT UNSIGNED NULL,
  `status`            ENUM('draft','pending_payment','confirmed','cancelled','completed') NOT NULL DEFAULT 'draft',
  `currency`          CHAR(3)      NOT NULL DEFAULT 'IDR',
  `gross_amount`      BIGINT       NOT NULL DEFAULT 0,
  `discount_amount`   BIGINT       NOT NULL DEFAULT 0,
  `net_amount`        BIGINT       NOT NULL DEFAULT 0,
  `created_by_user_id` BIGINT UNSIGNED NULL,
  `confirmed_at`      DATETIME(3)  NULL,
  `created_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_booking_public_id` (`public_id`),
  UNIQUE KEY `uq_booking_tenant_code` (`tenant_id`, `code`),
  KEY `fk_booking_tenant` (`tenant_id`),
  KEY `fk_booking_departure` (`departure_id`),
  KEY `fk_booking_agent` (`agent_id`),
  KEY `fk_booking_lead` (`lead_id`),
  KEY `fk_booking_creator` (`created_by_user_id`),
  CONSTRAINT `fk_booking_tenant`   FOREIGN KEY (`tenant_id`)         REFERENCES `tenants`   (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_booking_departure` FOREIGN KEY (`departure_id`)     REFERENCES `departures` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_booking_agent`    FOREIGN KEY (`agent_id`)          REFERENCES `agents`    (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_booking_lead`     FOREIGN KEY (`lead_id`)           REFERENCES `leads`     (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_booking_creator`  FOREIGN KEY (`created_by_user_id`) REFERENCES `users`    (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `booking_pilgrims` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `booking_id`     BIGINT UNSIGNED NOT NULL,
  `pilgrim_id`     BIGINT UNSIGNED NOT NULL,
  `passenger_type` ENUM('dewasa','anak','bayi') NOT NULL DEFAULT 'dewasa',
  `price_amount`   BIGINT       NOT NULL DEFAULT 0,
  `status`         ENUM('ikut','batal') NOT NULL DEFAULT 'ikut',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bp_booking_pilgrim` (`booking_id`, `pilgrim_id`),
  CONSTRAINT `fk_bp_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_bp_pilgrim` FOREIGN KEY (`pilgrim_id`) REFERENCES `pilgrims` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- 6. Keuangan — invoice, receipt, alokasi, komisi, refund
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `invoices` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`       CHAR(25)     NOT NULL,
  `tenant_id`       BIGINT UNSIGNED NOT NULL,
  `booking_id`      BIGINT UNSIGNED NOT NULL,
  `number`          VARCHAR(30)  NOT NULL,
  `status`          ENUM('draft','issued','partially_paid','paid','overdue','void') NOT NULL DEFAULT 'draft',
  `currency`        CHAR(3)      NOT NULL DEFAULT 'IDR',
  `subtotal_amount` BIGINT       NOT NULL DEFAULT 0,
  `tax_amount`      BIGINT       NOT NULL DEFAULT 0,
  `discount_amount` BIGINT       NOT NULL DEFAULT 0,
  `total_amount`    BIGINT       NOT NULL DEFAULT 0,
  `due_at`          DATETIME(3)  NULL,
  `issued_at`       DATETIME(3)  NULL,
  `created_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_invoice_public_id` (`public_id`),
  UNIQUE KEY `uq_invoice_tenant_number` (`tenant_id`, `number`),
  KEY `fk_invoice_booking` (`booking_id`),
  CONSTRAINT `fk_invoice_tenant`  FOREIGN KEY (`tenant_id`)  REFERENCES `tenants`  (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_invoice_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `invoice_lines` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `invoice_id`        BIGINT UNSIGNED NOT NULL,
  `line_no`           INT          NOT NULL,
  `description`       VARCHAR(255) NOT NULL,
  `quantity`          INT          NOT NULL DEFAULT 1,
  `unit_price_amount` BIGINT       NOT NULL DEFAULT 0,
  `line_total_amount` BIGINT       NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_invoice_line_no` (`invoice_id`, `line_no`),
  CONSTRAINT `fk_line_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `receipts` (
  `id`                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`              CHAR(25)     NOT NULL,
  `tenant_id`              BIGINT UNSIGNED NOT NULL,
  `booking_id`             BIGINT UNSIGNED NOT NULL,
  `invoice_id`             BIGINT UNSIGNED NULL,
  `number`                 VARCHAR(30)  NOT NULL,
  `channel`                ENUM('transfer_bca','va_mandiri','tunai','gateway') NOT NULL,
  `provider_ref`           VARCHAR(80)  NULL,
  `amount`                 BIGINT       NOT NULL,
  `currency`               CHAR(3)      NOT NULL DEFAULT 'IDR',
  `received_at`            DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `verification_status`    ENUM('pending_reconciliation','reconciled','exception','reversed') NOT NULL DEFAULT 'pending_reconciliation',
  `verified_at`            DATETIME(3)  NULL,
  `note`                   VARCHAR(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_receipt_public_id` (`public_id`),
  UNIQUE KEY `uq_receipt_tenant_number` (`tenant_id`, `number`),
  KEY `fk_receipt_booking` (`booking_id`),
  KEY `fk_receipt_invoice` (`invoice_id`),
  CONSTRAINT `fk_receipt_tenant`  FOREIGN KEY (`tenant_id`)  REFERENCES `tenants`  (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_receipt_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_receipt_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `allocations` (
  `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `receipt_id`   BIGINT UNSIGNED NOT NULL,
  `invoice_id`   BIGINT UNSIGNED NOT NULL,
  `amount`       BIGINT       NOT NULL,
  `allocated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `fk_alloc_receipt` (`receipt_id`),
  KEY `fk_alloc_invoice` (`invoice_id`),
  CONSTRAINT `fk_alloc_receipt` FOREIGN KEY (`receipt_id`) REFERENCES `receipts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_alloc_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Batch 3 (ADR-009): engine komisi agen
CREATE TABLE IF NOT EXISTS `commissions` (
  `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`    CHAR(25)     NOT NULL,
  `tenant_id`    BIGINT UNSIGNED NOT NULL,
  `agent_id`     BIGINT UNSIGNED NOT NULL,
  `booking_id`   BIGINT UNSIGNED NOT NULL,
  `receipt_id`   BIGINT UNSIGNED NULL,
  `number`       VARCHAR(30)  NOT NULL,
  `basis_amount` BIGINT       NOT NULL,
  `rate_bps`     INT          NOT NULL DEFAULT 0,
  `tier_name`    VARCHAR(40)  NULL, -- Batch 4: nama tingkat saat akrual (mode tiered)
  `amount`       BIGINT       NOT NULL,
  `status`       ENUM('accrued','paid','cancelled') NOT NULL DEFAULT 'accrued',
  `accrual_at`   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `paid_at`      DATETIME(3) NULL,
  `payout_ref`   VARCHAR(80)  NULL,
  `journal_ref`  VARCHAR(30)  NULL,
  `created_at`   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_commission_public_id` (`public_id`),
  UNIQUE KEY `uq_commission_tenant_number` (`tenant_id`, `number`),
  KEY `fk_commission_agent` (`agent_id`),
  KEY `fk_commission_booking` (`booking_id`),
  KEY `fk_commission_receipt` (`receipt_id`),
  CONSTRAINT `fk_commission_tenant`  FOREIGN KEY (`tenant_id`)  REFERENCES `tenants`  (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_commission_agent`   FOREIGN KEY (`agent_id`)   REFERENCES `agents`   (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_commission_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_commission_receipt` FOREIGN KEY (`receipt_id`) REFERENCES `receipts` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Batch 3 (ADR-010) + Batch 4 (ADR-011): refund penuh/parsial + approval multi-level
CREATE TABLE IF NOT EXISTS `refunds` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`         CHAR(25)     NOT NULL,
  `tenant_id`         BIGINT UNSIGNED NOT NULL,
  `booking_id`        BIGINT UNSIGNED NOT NULL,
  `receipt_id`        BIGINT UNSIGNED NOT NULL,
  `number`            VARCHAR(30)  NOT NULL,
  `kind`              ENUM('full','partial') NOT NULL DEFAULT 'full', -- Batch 4: ADR-011
  `amount`            BIGINT       NOT NULL,
  `installment_no`    INT          NOT NULL DEFAULT 1,   -- Batch 4: cicilan ke-
  `installment_total` INT          NOT NULL DEFAULT 1,   -- Batch 4: total rencana cicilan
  `reason`            VARCHAR(255) NOT NULL,
  `channel`           ENUM('transfer_bca','va_mandiri','tunai','gateway') NOT NULL DEFAULT 'transfer_bca',
  `provider_ref`      VARCHAR(80)  NULL,
  `status`            ENUM('pending','approved_l1','approved_l2','processed','cancelled') NOT NULL DEFAULT 'pending',
  `requested_by`      VARCHAR(150) NOT NULL,
  `approved_by1`      VARCHAR(150) NULL, -- Batch 4: persetujuan L1 (DIREKTUR)
  `approved_at1`      DATETIME(3)  NULL,
  `approved_by2`      VARCHAR(150) NULL, -- Batch 4: persetujuan L2 (FINANCE)
  `approved_at2`      DATETIME(3)  NULL,
  `processed_at`      DATETIME(3)  NULL,
  `journal_ref`       VARCHAR(30)  NULL,
  `created_at`        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_refund_public_id` (`public_id`),
  UNIQUE KEY `uq_refund_tenant_number` (`tenant_id`, `number`),
  KEY `fk_refund_booking` (`booking_id`),
  KEY `fk_refund_receipt` (`receipt_id`),
  CONSTRAINT `fk_refund_tenant`  FOREIGN KEY (`tenant_id`)  REFERENCES `tenants`  (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_refund_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_refund_receipt` FOREIGN KEY (`receipt_id`) REFERENCES `receipts` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Batch 4 (ADR-012): tingkatan komisi bertingkat (agent_id NULL = tingkat bawaan tenant)
CREATE TABLE IF NOT EXISTS `commission_tiers` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`         BIGINT UNSIGNED NOT NULL,
  `agent_id`          BIGINT UNSIGNED NULL,
  `name`              VARCHAR(40)  NOT NULL,  -- Silver | Gold | Platinum
  `min_basis_amount`  BIGINT       NOT NULL,  -- ambang kumulatif penjualan terekonsiliasi
  `rate_bps`          INT          NOT NULL,
  `active`            TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `fk_tier_tenant` (`tenant_id`),
  KEY `fk_tier_agent` (`agent_id`),
  CONSTRAINT `fk_tier_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_tier_agent`  FOREIGN KEY (`agent_id`)  REFERENCES `agents`  (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- 7. Jurnal double-entry (append-only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `journal_entries` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`  CHAR(25)     NOT NULL,
  `tenant_id`  BIGINT UNSIGNED NOT NULL,
  `number`     VARCHAR(30)  NOT NULL,
  `entry_date` DATETIME(3)  NOT NULL,
  `memo`       VARCHAR(255) NOT NULL,
  `source`     ENUM('OPENING','AUTO_INVOICE','AUTO_RECEIPT','AUTO_COMMISSION','COMMISSION_PAYOUT','REFUND','REVERSAL','MANUAL') NOT NULL DEFAULT 'MANUAL',
  `ref_type`   VARCHAR(40)  NULL,
  `ref_id`     VARCHAR(40)  NULL,
  `status`     ENUM('posted') NOT NULL DEFAULT 'posted',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_journal_public_id` (`public_id`),
  UNIQUE KEY `uq_journal_tenant_number` (`tenant_id`, `number`),
  KEY `fk_journal_tenant` (`tenant_id`),
  CONSTRAINT `fk_journal_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `journal_lines` (
  `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `entry_id`     BIGINT UNSIGNED NOT NULL,
  `account_code` VARCHAR(12)  NOT NULL,
  `account_name` VARCHAR(80)  NOT NULL,
  `debit`        BIGINT       NOT NULL DEFAULT 0,
  `credit`       BIGINT       NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `fk_jline_entry` (`entry_id`),
  CONSTRAINT `fk_jline_entry` FOREIGN KEY (`entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_jline_not_both` CHECK (NOT (`debit` > 0 AND `credit` > 0)),
  CONSTRAINT `chk_jline_has_value` CHECK (`debit` > 0 OR `credit` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- 8. Brankas dokumen (private storage — bukan folder publik)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `vault_files` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`      CHAR(25)     NOT NULL,
  `tenant_id`      BIGINT UNSIGNED NOT NULL,
  `pilgrim_id`     BIGINT UNSIGNED NULL,
  `doc_type`       ENUM('paspor','visa','ktp','kartu_vaksin','buku_manasik','foto_4x6','kontrak','izin') NOT NULL,
  `title`          VARCHAR(190) NOT NULL,
  `file_name`      VARCHAR(190) NOT NULL,
  `mime_type`      VARCHAR(80)  NOT NULL,
  `size_bytes`     INT          NOT NULL,
  `sha256`         CHAR(64)     NOT NULL,
  `storage_key`    VARCHAR(255) NULL,
  `status`         ENUM('tersimpan','diblokir') NOT NULL DEFAULT 'tersimpan',
  `scan_note`      VARCHAR(255) NULL,
  `uploaded_by`    VARCHAR(150) NOT NULL,
  `uploaded_by_id` BIGINT UNSIGNED NULL,
  `created_at`     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_vault_public_id` (`public_id`),
  KEY `fk_vault_tenant` (`tenant_id`),
  KEY `fk_vault_pilgrim` (`pilgrim_id`),
  CONSTRAINT `fk_vault_tenant`  FOREIGN KEY (`tenant_id`)  REFERENCES `tenants`  (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_vault_pilgrim` FOREIGN KEY (`pilgrim_id`) REFERENCES `pilgrims` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- 9. Kepatuhan, audit, outbox, notifikasi
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `licenses` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`      BIGINT UNSIGNED NOT NULL,
  `org_name`       VARCHAR(150) NOT NULL,
  `license_type`   VARCHAR(80)  NOT NULL,
  `license_number` VARCHAR(80)  NOT NULL,
  `issued_by`      VARCHAR(150) NOT NULL,
  `issued_at`      DATE         NULL,
  `expires_at`     DATE         NOT NULL,
  `status`         ENUM('aktif','masa_tenggang','kedaluwarsa') NOT NULL DEFAULT 'aktif',
  `evidence_note`  VARCHAR(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_license_tenant_number` (`tenant_id`, `license_number`),
  CONSTRAINT `fk_license_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `compliance_items` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`  BIGINT UNSIGNED NOT NULL,
  `title`      VARCHAR(190) NOT NULL,
  `category`   ENUM('legal','laporan','privasi','operasional') NOT NULL,
  `due_date`   DATE         NULL,
  `status`     ENUM('terbuka','selesai') NOT NULL DEFAULT 'terbuka',
  `owner_role` ENUM('DIREKTUR','FINANCE','SALES','OPERASIONAL','KEPATUHAN') NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `fk_compliance_tenant` (`tenant_id`),
  CONSTRAINT `fk_compliance_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `audit_events` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`      BIGINT UNSIGNED NOT NULL,
  `actor_name`     VARCHAR(150) NOT NULL,
  `actor_role`     ENUM('DIREKTUR','FINANCE','SALES','OPERASIONAL','KEPATUHAN') NOT NULL,
  `action_code`    VARCHAR(60)  NOT NULL,
  `subject_type`   VARCHAR(60)  NOT NULL,
  `subject_id`     VARCHAR(60)  NULL,
  `summary`        VARCHAR(255) NOT NULL,
  `correlation_id` CHAR(25)     NOT NULL,
  `occurred_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `meta`           JSON         NULL,
  -- Batch 4.5: tamper-evident hash chain (blueprint §5.5/§10)
  `prev_hash`      CHAR(64)     NULL,  -- 'GENESIS' untuk baris pertama rantai tenant
  `hash`           CHAR(64)     NULL,  -- sha256(prev_hash | entry_no | konten)
  `entry_no`       BIGINT       NULL,  -- nomor urut rantai per tenant
  PRIMARY KEY (`id`),
  KEY `idx_audit_tenant_time` (`tenant_id`, `occurred_at`),
  KEY `idx_audit_subject` (`subject_type`, `subject_id`),
  KEY `idx_audit_chain` (`tenant_id`, `entry_no`),
  CONSTRAINT `fk_audit_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `outbox_events` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`      BIGINT UNSIGNED NOT NULL,
  `event_uuid`     CHAR(25)     NOT NULL,
  `aggregate_type` VARCHAR(60)  NOT NULL,
  `aggregate_id`   VARCHAR(60)  NOT NULL,
  `event_type`     VARCHAR(60)  NOT NULL,
  `payload`        JSON         NOT NULL,
  `status`         ENUM('pending','processing','delivered','dead_letter') NOT NULL DEFAULT 'pending',
  `attempts`       INT          NOT NULL DEFAULT 0,
  `available_at`   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `processed_at`   DATETIME(3) NULL,
  `last_error`     VARCHAR(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_outbox_uuid` (`event_uuid`),
  KEY `idx_outbox_dispatch` (`status`, `available_at`),
  CONSTRAINT `fk_outbox_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`  BIGINT UNSIGNED NOT NULL,
  `role`       ENUM('DIREKTUR','FINANCE','SALES','OPERASIONAL','KEPATUHAN') NULL, -- NULL = semua peran
  `user_id`    BIGINT UNSIGNED NULL,
  `title`      VARCHAR(190) NOT NULL,
  `body`       VARCHAR(255) NOT NULL,
  `channel`    ENUM('inapp','email_stub','wa_stub') NOT NULL DEFAULT 'inapp',
  `severity`   ENUM('info','warning','danger') NOT NULL DEFAULT 'info',
  `ref_type`   VARCHAR(60)  NULL,
  `ref_id`     VARCHAR(60)  NULL,
  `dedupe_key` VARCHAR(120) NULL,
  `read_at`    DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `fk_notif_tenant` (`tenant_id`),
  KEY `idx_notif_unread` (`tenant_id`, `role`, `read_at`),
  KEY `fk_notif_user` (`user_id`),
  CONSTRAINT `fk_notif_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_notif_user`   FOREIGN KEY (`user_id`)   REFERENCES `users`   (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- Batch 4.5 — Engine 5.1: Policy & Compliance Registry
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `policy_items` (
  `id`                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`          CHAR(25)    NOT NULL,
  `tenant_id`          BIGINT UNSIGNED NOT NULL,
  `code`               VARCHAR(30) NOT NULL,
  `title`              VARCHAR(255) NOT NULL,
  `jurisdiction`       ENUM('id','sa','global') NOT NULL,
  `issuer`             VARCHAR(150) NOT NULL,
  `source_url`         VARCHAR(500) NULL,
  `source_verified_at` DATETIME(3) NULL,
  `category`           ENUM('dokumen_jamaah','operasional','keuangan','privasi','pemasaran') NOT NULL,
  `version`            VARCHAR(20) NOT NULL DEFAULT 'v1.0',
  `effective_from`     DATE NOT NULL,
  `effective_until`    DATE NULL,
  `next_review_at`     DATE NULL,
  `owner_role`         VARCHAR(40) NULL,
  `status`             ENUM('aktif','review','dicabut') NOT NULL DEFAULT 'aktif',
  `impact_summary`     VARCHAR(500) NULL,
  `created_at`         DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`         DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_policy_public_id` (`public_id`),
  UNIQUE KEY `uq_policy_tenant_code` (`tenant_id`, `code`),
  KEY `idx_policy_review` (`tenant_id`, `next_review_at`),
  CONSTRAINT `fk_policy_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- Batch 4.5 — Engine 5.4: Supplier Reliability
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `suppliers` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`     CHAR(25)    NOT NULL,
  `tenant_id`     BIGINT UNSIGNED NOT NULL,
  `code`          VARCHAR(30) NOT NULL,
  `display_name`  VARCHAR(150) NOT NULL,
  `category`      ENUM('hotel','transport','airline','catering','handling','perlengkapan') NOT NULL,
  `contact_name`  VARCHAR(150) NULL,
  `phone`         VARCHAR(40) NULL,
  `country`       CHAR(2) NOT NULL DEFAULT 'SA',
  `contract_note` VARCHAR(500) NULL,
  `status`        ENUM('aktif','evaluasi','hitam_list') NOT NULL DEFAULT 'aktif',
  `created_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_supplier_public_id` (`public_id`),
  UNIQUE KEY `uq_supplier_tenant_code` (`tenant_id`, `code`),
  CONSTRAINT `fk_supplier_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `supplier_orders` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`     CHAR(25)    NOT NULL,
  `tenant_id`     BIGINT UNSIGNED NOT NULL,
  `supplier_id`   BIGINT UNSIGNED NOT NULL,
  `departure_id`  BIGINT UNSIGNED NULL,
  `number`        VARCHAR(30) NOT NULL,
  `service_desc`  VARCHAR(255) NOT NULL,
  `currency`      CHAR(3) NOT NULL DEFAULT 'SAR',
  `amount`        BIGINT NOT NULL,
  `rate_to_idr`   BIGINT NOT NULL DEFAULT 4200, -- kurs lock saat pesanan dibuat (ADR-014)
  `status`        ENUM('dipesan','dikonfirmasi','terpenuhi','bermasalah','dibatalkan') NOT NULL DEFAULT 'dipesan',
  `promised_at`   DATETIME(3) NULL,
  `fulfilled_at`  DATETIME(3) NULL,
  `evidence_note` VARCHAR(500) NULL,
  `created_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`    DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_supplier_order_public_id` (`public_id`),
  UNIQUE KEY `uq_supplier_order_number` (`tenant_id`, `number`),
  KEY `idx_supplier_order_status` (`tenant_id`, `status`),
  CONSTRAINT `fk_so_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_so_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_so_departure` FOREIGN KEY (`departure_id`) REFERENCES `departures` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- Batch 4.5 — Engine 5.5: Evidence & Case Management
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `case_files` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`     CHAR(25)    NOT NULL,
  `tenant_id`     BIGINT UNSIGNED NOT NULL,
  `number`        VARCHAR(30) NOT NULL,
  `case_type`     ENUM('insiden','komplain','dokumen_darurat','kehilangan','dispute_vendor') NOT NULL,
  `title`         VARCHAR(255) NOT NULL,
  `priority`      ENUM('rendah','sedang','tinggi','kritis') NOT NULL DEFAULT 'sedang',
  `ref_type`      VARCHAR(60) NULL,
  `ref_public_id` CHAR(25) NULL,
  `status`        ENUM('terbuka','ditangani','eskalasi','selesai','ditutup') NOT NULL DEFAULT 'terbuka',
  `owner_role`    VARCHAR(40) NULL,
  `opened_at`     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `closed_at`     DATETIME(3) NULL,
  `resolution`    VARCHAR(500) NULL,
  `created_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`    DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_case_public_id` (`public_id`),
  UNIQUE KEY `uq_case_number` (`tenant_id`, `number`),
  KEY `idx_case_status` (`tenant_id`, `status`),
  CONSTRAINT `fk_case_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `case_updates` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `case_id`       BIGINT UNSIGNED NOT NULL,
  `actor_name`    VARCHAR(150) NOT NULL,
  `actor_role`    VARCHAR(40) NOT NULL,
  `note`          VARCHAR(500) NOT NULL,
  `evidence_note` VARCHAR(500) NULL,
  `created_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_case_update_case` (`case_id`, `created_at`),
  CONSTRAINT `fk_case_update_case` FOREIGN KEY (`case_id`) REFERENCES `case_files` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- =============================================================================
-- Catatan porting Laravel (Batch 3):
--   * Setiap tabel di atas dipetakan ke migrations Laravel + Model Eloquent.
--   * Composite UNIQUE (tenant_id, number/code) = penomoran per-tenant (ADR-005).
--   * CHECK reserved <= capacity = pengaman terakhir; anti-oversell atomik tetap
--     di service layer dengan SELECT ... FOR UPDATE (lihat backlog Batch 3).
--   * Jurnal append-only: gunakan DB user terpisah read-only untuk audit; larang
--     UPDATE/DELETE pada journal_entries & journal_lines di produksi.
-- Batch 4: akun baru pada chart of accounts aplikasi — 2-2300 Utang Pajak PPh 23
--   (payout komisi memotong pajak: DR 2-2200 bruto / CR 1-1000 netto / CR 2-2300).
-- Batch 4.5:
--   * audit_events += prev_hash/hash/entry_no (tamper-evident chain). Instalasi lama:
--     ALTER TABLE audit_events ADD COLUMN prev_hash CHAR(64) NULL, ADD COLUMN hash CHAR(64) NULL,
--     ADD COLUMN entry_no BIGINT NULL, ADD KEY idx_audit_chain (tenant_id, entry_no);
--   * 5 tabel baru: policy_items, suppliers, supplier_orders, case_files, case_updates.
--   * Produksi: DB user aplikasi hanya INSERT/SELECT pada audit_events — verifikasi rantai
--     dijadwalkan berkala dan hasilnya ikut dirantai.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Batch 5 — Penyempurnaan benchmark (F003..F051) — 16 tabel baru
-- Semua tabel tenant-scoped dengan FK ke tenants; engine InnoDB.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `config_items` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`      BIGINT UNSIGNED NOT NULL,
  `key`            VARCHAR(80) NOT NULL,
  `value`          VARCHAR(500) NOT NULL,
  `value_type`     ENUM('text','int','decimal','bool') NOT NULL DEFAULT 'text',
  `version`        INT NOT NULL DEFAULT 1,
  `effective_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `note`           VARCHAR(500) NULL,
  `updated_by_name` VARCHAR(150) NULL,
  `created_at`     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`     DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_config_tenant_key_ver` (`tenant_id`, `key`, `version`),
  CONSTRAINT `fk_config_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `onboarding_tasks` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`  BIGINT UNSIGNED NOT NULL,
  `step`       INT NOT NULL,
  `code`       VARCHAR(20) NOT NULL,
  `title`      VARCHAR(255) NOT NULL,
  `desc`       VARCHAR(500) NOT NULL,
  `role_hint`  VARCHAR(40) NULL,
  `done`       BOOLEAN NOT NULL DEFAULT FALSE,
  `done_at`    DATETIME(3) NULL,
  `done_by`    VARCHAR(150) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_onboarding_tenant_code` (`tenant_id`, `code`),
  CONSTRAINT `fk_onboarding_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `inventory_items` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`        BIGINT UNSIGNED NOT NULL,
  `sku`              VARCHAR(40) NOT NULL,
  `name`             VARCHAR(150) NOT NULL,
  `category`         ENUM('perlengkapan','kit','merch') NOT NULL DEFAULT 'perlengkapan',
  `unit`             VARCHAR(20) NOT NULL DEFAULT 'pcs',
  `qty_on_hand`      INT NOT NULL DEFAULT 0,
  `reorder_point`    INT NOT NULL DEFAULT 0,
  `unit_cost_amount` INT NOT NULL DEFAULT 0,
  `status`           ENUM('aktif','arsip') NOT NULL DEFAULT 'aktif',
  `created_at`       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_inv_tenant_sku` (`tenant_id`, `sku`),
  CONSTRAINT `fk_inv_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `stock_movements` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`     BIGINT UNSIGNED NOT NULL,
  `item_id`       BIGINT UNSIGNED NOT NULL,
  `kind`          ENUM('PEMBELIAN','PENGELUARAN','PENGEMBALIAN','PENYESUAIAN','TRANSFER_OUT','TRANSFER_IN') NOT NULL,
  `qty`           INT NOT NULL,
  `balance_after` INT NOT NULL,
  `warehouse_id`  BIGINT UNSIGNED NULL, -- Batch 9 (ADR-040): gudang asal/tujuan (FK ditambahkan setelah warehouses dibuat)
  `ref_type`      VARCHAR(40) NULL,
  `ref_id`        VARCHAR(40) NULL,
  `note`          VARCHAR(300) NULL,
  `actor_name`    VARCHAR(150) NOT NULL,
  `occurred_at`   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_stock_item` (`tenant_id`, `item_id`, `occurred_at`),
  CONSTRAINT `fk_stock_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_stock_item` FOREIGN KEY (`item_id`) REFERENCES `inventory_items` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `kit_requirements` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `departure_id`    BIGINT UNSIGNED NOT NULL,
  `item_id`         BIGINT UNSIGNED NOT NULL,
  `qty_per_pilgrim` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_kit_dep_item` (`departure_id`, `item_id`),
  CONSTRAINT `fk_kit_departure` FOREIGN KEY (`departure_id`) REFERENCES `departures` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_kit_item` FOREIGN KEY (`item_id`) REFERENCES `inventory_items` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `manifest_versions` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `departure_id`   BIGINT UNSIGNED NOT NULL,
  `version`        INT NOT NULL,
  `status`         ENUM('aktif','superseded') NOT NULL DEFAULT 'aktif',
  `pilgrim_count`  INT NOT NULL,
  `payload_json`   JSON NOT NULL,
  `conflicts_json` JSON NOT NULL,
  `checksum`       CHAR(64) NOT NULL,
  `generated_by`   VARCHAR(150) NOT NULL,
  `generated_role` VARCHAR(40) NOT NULL,
  `generated_at`   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_manifest_dep_ver` (`departure_id`, `version`),
  KEY `idx_manifest_checksum` (`checksum`),
  CONSTRAINT `fk_manifest_departure` FOREIGN KEY (`departure_id`) REFERENCES `departures` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `bag_tags` (
  `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`    BIGINT UNSIGNED NOT NULL,
  `departure_id` BIGINT UNSIGNED NOT NULL,
  `pilgrim_id`   BIGINT UNSIGNED NOT NULL,
  `code`         VARCHAR(40) NOT NULL,
  `qr_payload`   VARCHAR(120) NOT NULL,
  `status`       ENUM('dicetak','di_scan_masuk','dimuat','diserahterima','hilang') NOT NULL DEFAULT 'dicetak',
  `created_at`   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bag_tenant_code` (`tenant_id`, `code`),
  KEY `idx_bag_departure` (`departure_id`),
  CONSTRAINT `fk_bag_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_bag_departure` FOREIGN KEY (`departure_id`) REFERENCES `departures` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_bag_pilgrim` FOREIGN KEY (`pilgrim_id`) REFERENCES `pilgrims` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `bag_scans` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tag_id`     BIGINT UNSIGNED NOT NULL,
  `kind`       ENUM('SCAN_MASUK','MUAT','SERAH') NOT NULL,
  `actor_name` VARCHAR(150) NOT NULL,
  `note`       VARCHAR(300) NULL,
  `scanned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_bagscan_tag` (`tag_id`, `scanned_at`),
  CONSTRAINT `fk_bagscan_tag` FOREIGN KEY (`tag_id`) REFERENCES `bag_tags` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `survey_responses` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`       BIGINT UNSIGNED NOT NULL,
  `departure_id`    BIGINT UNSIGNED NOT NULL,
  `booking_id`      BIGINT UNSIGNED NULL,
  `respondent_name` VARCHAR(150) NOT NULL,
  `q_akomodasi`     TINYINT NOT NULL CHECK (`q_akomodasi` BETWEEN 1 AND 5),
  `q_pemandu`       TINYINT NOT NULL CHECK (`q_pemandu` BETWEEN 1 AND 5),
  `q_transportasi`  TINYINT NOT NULL CHECK (`q_transportasi` BETWEEN 1 AND 5),
  `q_konsumsi`      TINYINT NOT NULL CHECK (`q_konsumsi` BETWEEN 1 AND 5),
  `q_keseluruhan`   TINYINT NOT NULL CHECK (`q_keseluruhan` BETWEEN 1 AND 5),
  `comment`         VARCHAR(500) NULL,
  `submitted_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_survey_dep` (`tenant_id`, `departure_id`),
  CONSTRAINT `fk_survey_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_survey_departure` FOREIGN KEY (`departure_id`) REFERENCES `departures` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_survey_booking` FOREIGN KEY (`booking_id`) REFERENCES `bookings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `fx_rates` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`  BIGINT UNSIGNED NOT NULL,
  `currency`   CHAR(3) NOT NULL,
  `rate_to_idr` INT NOT NULL,
  `as_of`      DATETIME(3) NOT NULL,
  `source`     VARCHAR(60) NOT NULL DEFAULT 'manual_terdokumentasi',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_fx_tenant_cur` (`tenant_id`, `currency`, `as_of`),
  CONSTRAINT `fk_fx_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `revaluation_runs` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`       BIGINT UNSIGNED NOT NULL,
  `currency`        CHAR(3) NOT NULL,
  `as_of`           DATETIME(3) NOT NULL,
  `rate_prev`       INT NOT NULL,
  `rate_new`        INT NOT NULL,
  `exposure_fx`     INT NOT NULL,
  `gain_loss_amount` INT NOT NULL,
  `journal_number`  VARCHAR(30) NULL,
  `created_by_name` VARCHAR(150) NOT NULL,
  `created_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_reval_tenant` (`tenant_id`, `currency`, `created_at`),
  CONSTRAINT `fk_reval_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `fee_schedules` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`        BIGINT UNSIGNED NOT NULL,
  `channel`          ENUM('transfer_bca','va_mandiri','tunai','gateway') NOT NULL,
  `fee_bps`          INT NOT NULL DEFAULT 0,
  `fixed_fee_amount` INT NOT NULL DEFAULT 0,
  `settlement_days`  INT NOT NULL DEFAULT 1,
  `active`           BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_fee_tenant_channel` (`tenant_id`, `channel`),
  CONSTRAINT `fk_fee_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `anomaly_flags` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`   BIGINT UNSIGNED NOT NULL,
  `kind`        ENUM('DUP_PEMBAYARAN','REF_DUPLIKAT','KURS_LOMPAT') NOT NULL,
  `ref_type`    VARCHAR(40) NOT NULL,
  `ref_id`      VARCHAR(80) NOT NULL,
  `detail`      VARCHAR(500) NOT NULL,
  `severity`    ENUM('info','sedang','tinggi') NOT NULL DEFAULT 'sedang',
  `status`      ENUM('terbuka','ditinjau','diabaikan') NOT NULL DEFAULT 'terbuka',
  `detected_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `reviewed_by` VARCHAR(150) NULL,
  `reviewed_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  KEY `idx_anomaly_tenant_status` (`tenant_id`, `status`),
  CONSTRAINT `fk_anomaly_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `broadcast_messages` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`        BIGINT UNSIGNED NOT NULL,
  `title`            VARCHAR(150) NOT NULL,
  `body`             VARCHAR(1000) NOT NULL,
  `channel`          ENUM('inapp','wa_stub','email_stub') NOT NULL DEFAULT 'inapp',
  `audience`         ENUM('lead_aktif','jamaah_keberangkatan','alumni') NOT NULL,
  `audience_ref_id`  BIGINT UNSIGNED NULL,
  `status`           ENUM('draf','terjadwal','terkirim','dibatalkan') NOT NULL DEFAULT 'draf',
  `scheduled_for`    DATETIME(3) NULL,
  `sent_at`          DATETIME(3) NULL,
  `recipient_count`  INT NOT NULL DEFAULT 0,
  `suppressed_count` INT NOT NULL DEFAULT 0,
  `consent_version`  VARCHAR(20) NOT NULL DEFAULT 'v1.0',
  `sent_by`          VARCHAR(150) NULL,
  `created_at`       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_broadcast_tenant` (`tenant_id`, `status`),
  CONSTRAINT `fk_broadcast_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `sop_documents` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`      BIGINT UNSIGNED NOT NULL,
  `code`           VARCHAR(30) NOT NULL,
  `title`          VARCHAR(255) NOT NULL,
  `version`        VARCHAR(20) NOT NULL,
  `status`         ENUM('draft','efektif','dicabut') NOT NULL DEFAULT 'draft',
  `effective_from` DATE NULL,
  `summary`        VARCHAR(1000) NOT NULL,
  `owner_role`     VARCHAR(40) NULL,
  `superseded_by`  VARCHAR(60) NULL,
  `created_at`     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sop_tenant_code_ver` (`tenant_id`, `code`, `version`),
  CONSTRAINT `fk_sop_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `action_drafts` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`       BIGINT UNSIGNED NOT NULL,
  `rule_code`       VARCHAR(40) NOT NULL,
  `title`           VARCHAR(255) NOT NULL,
  `rationale`       VARCHAR(500) NOT NULL,
  `payload_json`    JSON NOT NULL,
  `status`          ENUM('diusulkan','disetujui','ditolak','dieksekusi') NOT NULL DEFAULT 'diusulkan',
  `proposed_at`     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `decided_by_name` VARCHAR(150) NULL,
  `decided_at`      DATETIME(3) NULL,
  `executed_note`   VARCHAR(300) NULL,
  PRIMARY KEY (`id`),
  KEY `idx_action_tenant_status` (`tenant_id`, `status`),
  CONSTRAINT `fk_action_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- Batch 6 — OTP produksi portal jamaah/agen (ADR-028)
-- Kode OTP tidak pernah polos: sha256(salt|kode) utk verifikasi,
-- AES-256-GCM utk pengiriman adapter. Single-use, TTL 5 menit.
-- ============================================================

CREATE TABLE IF NOT EXISTS `portal_otps` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`     BIGINT UNSIGNED NOT NULL,
  `purpose`       ENUM('PORTAL','AGEN') NOT NULL,
  `subject_ref`   VARCHAR(40) NOT NULL,
  `masked_phone`  VARCHAR(30) NOT NULL,
  `channel`       ENUM('demo_screen','wa','sms','email') NOT NULL DEFAULT 'demo_screen',
  `salt`          CHAR(16) NOT NULL,
  `otp_hash`      CHAR(64) NOT NULL,
  `otp_encrypted` VARCHAR(255) NOT NULL,
  `expires_at`    DATETIME(3) NOT NULL,
  `attempts`      INT NOT NULL DEFAULT 0,
  `consumed_at`   DATETIME(3) NULL,
  `issued_by_name` VARCHAR(60) NOT NULL DEFAULT 'portal',
  `created_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_otp_attempts` CHECK (`attempts` >= 0 AND `attempts` <= 3),
  KEY `idx_otp_subject` (`tenant_id`, `purpose`, `subject_ref`, `created_at`),
  KEY `idx_otp_expires` (`expires_at`),
  CONSTRAINT `fk_otp_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- Batch 8 — Approval workflow perubahan struktur komisi (ADR-034)
-- Pemisahan tugas: FINANCE/DIREKTUR mengusulkan; hanya DIREKTUR
-- menyetujui; penyetujui != pengusul. Anti-siklus divalidasi ulang
-- saat approval (titik otoritatif tunggal).
-- ============================================================

CREATE TABLE IF NOT EXISTS `commission_change_requests` (
  `id`                   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`            VARCHAR(40) NOT NULL,
  `tenant_id`            BIGINT UNSIGNED NOT NULL,
  `agent_id`             BIGINT UNSIGNED NOT NULL,
  `upline_agent_id`      BIGINT UNSIGNED NOT NULL,
  `level`                INT NOT NULL,
  `bps`                  INT NOT NULL,
  `note`                 VARCHAR(300) NULL,
  `status`               ENUM('menunggu','disetujui','ditolak') NOT NULL DEFAULT 'menunggu',
  `requested_by_user_id` BIGINT UNSIGNED NOT NULL,
  `requested_by_name`    VARCHAR(150) NOT NULL,
  `requested_by_role`    VARCHAR(20) NOT NULL,
  `decided_by_user_id`   BIGINT UNSIGNED NULL,
  `decided_by_name`      VARCHAR(150) NULL,
  `decided_by_role`      VARCHAR(20) NULL,
  `decide_note`          VARCHAR(300) NULL,
  `decided_at`           DATETIME(3) NULL,
  `created_at`           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ccr_public` (`public_id`),
  CONSTRAINT `chk_ccr_level` CHECK (`level` >= 1 AND `level` <= 3),
  CONSTRAINT `chk_ccr_bps` CHECK (`bps` >= 0 AND `bps` <= 10000),
  KEY `idx_ccr_tenant_status` (`tenant_id`, `status`),
  KEY `idx_ccr_tenant_agent` (`tenant_id`, `agent_id`),
  CONSTRAINT `fk_ccr_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_ccr_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_ccr_upline` FOREIGN KEY (`upline_agent_id`) REFERENCES `agents` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- Batch 9 — CRM/ERP FULL POWER (ADR-037..043)
-- AR/AP & aging, aset tetap & penyusutan, pengadaan 3-way match,
-- multi-gudang & opname, HRIS privacy-first, CRM aktivitas,
-- rencana kerja tahunan explainable. Tanpa dependensi hosting.
-- ============================================================

-- ----- ADR-039: PO bergaris + GR + faktur pemasok + three-way match -----

CREATE TABLE IF NOT EXISTS `supplier_order_lines` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id`          BIGINT UNSIGNED NOT NULL,
  `description`       VARCHAR(300) NOT NULL,
  `qty`               INT NOT NULL,
  `unit_price_amount` BIGINT NOT NULL DEFAULT 0,
  `inventory_item_id` BIGINT UNSIGNED NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sol_order` (`order_id`),
  KEY `idx_sol_item` (`inventory_item_id`),
  CONSTRAINT `chk_sol_qty` CHECK (`qty` > 0),
  CONSTRAINT `chk_sol_price` CHECK (`unit_price_amount` >= 0),
  CONSTRAINT `fk_sol_order` FOREIGN KEY (`order_id`) REFERENCES `supplier_orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_sol_item`  FOREIGN KEY (`inventory_item_id`) REFERENCES `inventory_items` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `goods_receipts` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`         CHAR(25)     NOT NULL,
  `tenant_id`         BIGINT UNSIGNED NOT NULL,
  `supplier_order_id` BIGINT UNSIGNED NOT NULL,
  `number`            VARCHAR(40)  NOT NULL,
  `received_at`       DATETIME(3)  NOT NULL,
  `status`            ENUM('draft','posted') NOT NULL DEFAULT 'posted',
  `note`              VARCHAR(300) NULL,
  `created_by_name`   VARCHAR(150) NOT NULL,
  `created_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_gr_public` (`public_id`),
  UNIQUE KEY `uq_gr_tenant_number` (`tenant_id`, `number`),
  KEY `idx_gr_order` (`supplier_order_id`),
  CONSTRAINT `fk_gr_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_gr_order`  FOREIGN KEY (`supplier_order_id`) REFERENCES `supplier_orders` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `goods_receipt_lines` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `goods_receipt_id` BIGINT UNSIGNED NOT NULL,
  `order_line_id`    BIGINT UNSIGNED NOT NULL,
  `qty_received`     INT NOT NULL,
  `note`             VARCHAR(300) NULL,
  PRIMARY KEY (`id`),
  KEY `idx_grl_gr` (`goods_receipt_id`),
  KEY `idx_grl_line` (`order_line_id`),
  CONSTRAINT `chk_grl_qty` CHECK (`qty_received` > 0),
  CONSTRAINT `fk_grl_gr`   FOREIGN KEY (`goods_receipt_id`) REFERENCES `goods_receipts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_grl_line` FOREIGN KEY (`order_line_id`) REFERENCES `supplier_order_lines` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `supplier_invoices` (
  `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`         CHAR(25)     NOT NULL,
  `tenant_id`         BIGINT UNSIGNED NOT NULL,
  `supplier_id`       BIGINT UNSIGNED NOT NULL,
  `supplier_order_id` BIGINT UNSIGNED NULL,
  `number`            VARCHAR(40)  NOT NULL,
  `invoice_date`      DATETIME(3)  NOT NULL,
  `due_date`          DATETIME(3)  NULL,
  `currency`          CHAR(3)      NOT NULL DEFAULT 'IDR',
  `amount`            BIGINT NOT NULL DEFAULT 0,
  `paid_amount`       BIGINT NOT NULL DEFAULT 0,
  `status`            ENUM('terbuka','sebagian','lunas','dibatalkan') NOT NULL DEFAULT 'terbuka',
  `match_status`      ENUM('match','partial','mismatch') NULL,
  `match_detail`      TEXT NULL,
  `note`              VARCHAR(300) NULL,
  `created_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_supinv_public` (`public_id`),
  UNIQUE KEY `uq_supinv_tenant_number` (`tenant_id`, `number`),
  KEY `idx_supinv_tenant_status` (`tenant_id`, `status`),
  KEY `idx_supinv_due` (`tenant_id`, `due_date`),
  CONSTRAINT `chk_supinv_amount` CHECK (`amount` >= 0 AND `paid_amount` >= 0 AND `paid_amount` <= `amount`),
  CONSTRAINT `fk_supinv_tenant`  FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_supinv_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_supinv_order`   FOREIGN KEY (`supplier_order_id`) REFERENCES `supplier_orders` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `supplier_invoice_lines` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `invoice_id`       BIGINT UNSIGNED NOT NULL,
  `order_line_id`    BIGINT UNSIGNED NULL,
  `description`      VARCHAR(300) NOT NULL,
  `qty`              INT NOT NULL,
  `unit_price_amount` BIGINT NOT NULL DEFAULT 0,
  `line_total_amount` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_sil_invoice` (`invoice_id`),
  KEY `idx_sil_line` (`order_line_id`),
  CONSTRAINT `chk_sil_qty` CHECK (`qty` > 0),
  CONSTRAINT `chk_sil_amount` CHECK (`line_total_amount` >= 0),
  CONSTRAINT `fk_sil_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `supplier_invoices` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_sil_line`    FOREIGN KEY (`order_line_id`) REFERENCES `supplier_order_lines` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `supplier_payments` (
  `id`                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`          CHAR(25)     NOT NULL,
  `tenant_id`          BIGINT UNSIGNED NOT NULL,
  `supplier_invoice_id` BIGINT UNSIGNED NOT NULL,
  `number`             VARCHAR(40)  NOT NULL,
  `amount`             BIGINT NOT NULL,
  `paid_at`            DATETIME(3)  NOT NULL,
  `method`             ENUM('transfer','tunai') NOT NULL DEFAULT 'transfer',
  `note`               VARCHAR(300) NULL,
  `created_by_name`    VARCHAR(150) NOT NULL,
  `journal_number`     VARCHAR(40)  NULL,
  `created_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_suppay_public` (`public_id`),
  UNIQUE KEY `uq_suppay_tenant_number` (`tenant_id`, `number`),
  KEY `idx_suppay_invoice` (`supplier_invoice_id`),
  CONSTRAINT `chk_suppay_amount` CHECK (`amount` > 0),
  CONSTRAINT `fk_suppay_tenant`  FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_suppay_invoice` FOREIGN KEY (`supplier_invoice_id`) REFERENCES `supplier_invoices` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----- ADR-040: multi-gudang + stock opname -----

CREATE TABLE IF NOT EXISTS `warehouses` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`  BIGINT UNSIGNED NOT NULL,
  `code`       VARCHAR(30)  NOT NULL,
  `name`       VARCHAR(150) NOT NULL,
  `active`     BOOLEAN NOT NULL DEFAULT TRUE,
  `created_at` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_wh_tenant_code` (`tenant_id`, `code`),
  CONSTRAINT `fk_wh_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `stock_opnames` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`       CHAR(25)     NOT NULL,
  `tenant_id`       BIGINT UNSIGNED NOT NULL,
  `warehouse_id`    BIGINT UNSIGNED NULL,
  `number`          VARCHAR(40)  NOT NULL,
  `opname_at`       DATETIME(3)  NOT NULL,
  `status`          ENUM('draft','posted') NOT NULL DEFAULT 'posted',
  `note`            VARCHAR(300) NULL,
  `created_by_name` VARCHAR(150) NOT NULL,
  `created_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_opn_public` (`public_id`),
  UNIQUE KEY `uq_opn_tenant_number` (`tenant_id`, `number`),
  KEY `idx_opn_tenant_at` (`tenant_id`, `opname_at`),
  CONSTRAINT `fk_opn_tenant`    FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_opn_warehouse` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `stock_opname_lines` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `opname_id`   BIGINT UNSIGNED NOT NULL,
  `item_id`     BIGINT UNSIGNED NOT NULL,
  `qty_system`  INT NOT NULL,
  `qty_counted` INT NOT NULL,
  `diff`        INT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_opl_opname` (`opname_id`),
  KEY `idx_opl_item` (`item_id`),
  CONSTRAINT `chk_opl_counted` CHECK (`qty_counted` >= 0),
  CONSTRAINT `fk_opl_opname` FOREIGN KEY (`opname_id`) REFERENCES `stock_opnames` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_opl_item`   FOREIGN KEY (`item_id`) REFERENCES `inventory_items` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE `stock_movements` ADD CONSTRAINT `fk_stock_warehouse`
  FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- ----- ADR-038: aset tetap & penyusutan garis lurus -----

CREATE TABLE IF NOT EXISTS `fixed_assets` (
  `id`                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`          CHAR(25)     NOT NULL,
  `tenant_id`          BIGINT UNSIGNED NOT NULL,
  `code`               VARCHAR(40)  NOT NULL,
  `name`               VARCHAR(150) NOT NULL,
  `category`           ENUM('kendaraan','bangunan','peralatan','inventaris_kantor') NOT NULL,
  `acquired_at`        DATE         NOT NULL,
  `cost_amount`        BIGINT NOT NULL,
  `salvage_amount`     BIGINT NOT NULL DEFAULT 0,
  `useful_life_months` INT NOT NULL,
  `monthly_amount`     BIGINT NOT NULL DEFAULT 0,
  `status`             ENUM('aktif','dihapuskan') NOT NULL DEFAULT 'aktif',
  `note`               VARCHAR(300) NULL,
  `created_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_fa_public` (`public_id`),
  UNIQUE KEY `uq_fa_tenant_code` (`tenant_id`, `code`),
  KEY `idx_fa_tenant_status` (`tenant_id`, `status`),
  CONSTRAINT `chk_fa_cost`  CHECK (`cost_amount` > 0 AND `salvage_amount` >= 0 AND `salvage_amount` < `cost_amount`),
  CONSTRAINT `chk_fa_life`  CHECK (`useful_life_months` >= 1 AND `useful_life_months` <= 600),
  CONSTRAINT `chk_fa_month` CHECK (`monthly_amount` >= 0),
  CONSTRAINT `fk_fa_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `depreciation_runs` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`      BIGINT UNSIGNED NOT NULL,
  `period`         CHAR(7)      NOT NULL,
  `total_amount`   BIGINT NOT NULL DEFAULT 0,
  `asset_count`    INT NOT NULL DEFAULT 0,
  `journal_number` VARCHAR(40)  NULL,
  `created_by_name` VARCHAR(150) NOT NULL,
  `created_at`     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_depr_tenant_period` (`tenant_id`, `period`),
  CONSTRAINT `chk_depr_amount` CHECK (`total_amount` >= 0),
  CONSTRAINT `fk_depr_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----- ADR-041: HRIS privacy-first (karyawan, presensi, cuti, kandidat, payroll) -----

CREATE TABLE IF NOT EXISTS `employees` (
  `id`                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`          CHAR(25)     NOT NULL,
  `tenant_id`          BIGINT UNSIGNED NOT NULL,
  `employee_no`        VARCHAR(30)  NOT NULL,
  `full_name`          VARCHAR(150) NOT NULL,
  `position`           VARCHAR(100) NOT NULL,
  `department`         ENUM('operasional','keuangan','pemasaran','umum') NOT NULL,
  `employment_type`    ENUM('tetap','kontrak','magang') NOT NULL DEFAULT 'tetap',
  `join_date`          DATE         NOT NULL,
  `base_salary_amount` BIGINT NOT NULL DEFAULT 0,
  `pph21_ter_bps`      INT NOT NULL DEFAULT 0,
  `bank_account_masked` VARCHAR(30) NULL,
  `npwp_masked`        VARCHAR(30)  NULL,
  `status`             ENUM('aktif','resign') NOT NULL DEFAULT 'aktif',
  `note`               VARCHAR(300) NULL,
  `created_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_emp_public` (`public_id`),
  UNIQUE KEY `uq_emp_tenant_no` (`tenant_id`, `employee_no`),
  KEY `idx_emp_tenant_status` (`tenant_id`, `status`),
  CONSTRAINT `chk_emp_salary` CHECK (`base_salary_amount` >= 0),
  CONSTRAINT `chk_emp_bps`    CHECK (`pph21_ter_bps` >= 0 AND `pph21_ter_bps` <= 10000),
  CONSTRAINT `fk_emp_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `attendance_records` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`        BIGINT UNSIGNED NOT NULL,
  `employee_id`      BIGINT UNSIGNED NOT NULL,
  `date_str`         CHAR(10)     NOT NULL,
  `check_in_at`      DATETIME(3)  NULL,
  `check_out_at`     DATETIME(3)  NULL,
  `method`           ENUM('QR','manual') NOT NULL DEFAULT 'manual',
  `location_note`    VARCHAR(150) NULL,
  `location_consent` BOOLEAN NOT NULL DEFAULT FALSE,
  `note`             VARCHAR(300) NULL,
  `created_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_att_emp_day` (`tenant_id`, `employee_id`, `date_str`),
  CONSTRAINT `chk_att_day` CHECK (`date_str` REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  CONSTRAINT `fk_att_tenant`  FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_att_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `leave_requests` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`        CHAR(25)     NOT NULL,
  `tenant_id`        BIGINT UNSIGNED NOT NULL,
  `employee_id`      BIGINT UNSIGNED NOT NULL,
  `kind`             ENUM('tahunan','sakit','unpaid','lainnya') NOT NULL,
  `start_date`       DATE         NOT NULL,
  `end_date`         DATE         NOT NULL,
  `days`             INT NOT NULL,
  `status`           ENUM('menunggu','disetujui','ditolak') NOT NULL DEFAULT 'menunggu',
  `approved_by_name` VARCHAR(150) NULL,
  `approved_role`    VARCHAR(20)  NULL,
  `note`             VARCHAR(300) NULL,
  `created_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_leave_public` (`public_id`),
  KEY `idx_leave_tenant_status` (`tenant_id`, `status`),
  KEY `idx_leave_employee` (`employee_id`),
  CONSTRAINT `chk_leave_days` CHECK (`days` >= 1),
  CONSTRAINT `chk_leave_range` CHECK (`end_date` >= `start_date`),
  CONSTRAINT `fk_leave_tenant`  FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_leave_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `job_candidates` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`        CHAR(25)     NOT NULL,
  `tenant_id`        BIGINT UNSIGNED NOT NULL,
  `name`             VARCHAR(150) NOT NULL,
  `position`         VARCHAR(100) NOT NULL,
  `years_experience` INT NOT NULL DEFAULT 0,
  `certifications`   VARCHAR(300) NULL,
  `language_skill`   VARCHAR(100) NULL,
  `screening_score`  INT NULL,
  `screening_detail` VARCHAR(500) NULL,
  `status`           ENUM('baru','screening','interview','diterima','ditolak') NOT NULL DEFAULT 'baru',
  `decided_by_name`  VARCHAR(150) NULL,
  `decided_at`       DATETIME(3)  NULL,
  `note`             VARCHAR(300) NULL,
  `created_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cand_public` (`public_id`),
  KEY `idx_cand_tenant_status` (`tenant_id`, `status`),
  CONSTRAINT `chk_cand_exp` CHECK (`years_experience` >= 0 AND `years_experience` <= 60),
  CONSTRAINT `chk_cand_score` CHECK (`screening_score` IS NULL OR (`screening_score` >= 0 AND `screening_score` <= 100)),
  CONSTRAINT `fk_cand_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `payroll_runs` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`      CHAR(25)     NOT NULL,
  `tenant_id`      BIGINT UNSIGNED NOT NULL,
  `period`         CHAR(7)      NOT NULL,
  `status`         ENUM('draft','posted') NOT NULL DEFAULT 'draft',
  `employee_count` INT NOT NULL DEFAULT 0,
  `gross_total`    BIGINT NOT NULL DEFAULT 0,
  `deduction_total` BIGINT NOT NULL DEFAULT 0,
  `pph_total`      BIGINT NOT NULL DEFAULT 0,
  `net_total`      BIGINT NOT NULL DEFAULT 0,
  `journal_number` VARCHAR(40)  NULL,
  `created_by_name` VARCHAR(150) NOT NULL,
  `created_at`     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_payrun_public` (`public_id`),
  UNIQUE KEY `uq_payrun_tenant_period` (`tenant_id`, `period`),
  CONSTRAINT `chk_payrun_net` CHECK (`net_total` >= 0 AND `gross_total` = `pph_total` + `net_total` + `deduction_total`),
  CONSTRAINT `fk_payrun_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `payroll_items` (
  `id`               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `run_id`           BIGINT UNSIGNED NOT NULL,
  `employee_id`      BIGINT UNSIGNED NOT NULL,
  `base_amount`      BIGINT NOT NULL,
  `allowance_amount` BIGINT NOT NULL DEFAULT 0,
  `deduction_amount` BIGINT NOT NULL DEFAULT 0,
  `pph21_amount`     BIGINT NOT NULL DEFAULT 0,
  `net_amount`       BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_payitem_run` (`run_id`),
  KEY `idx_payitem_employee` (`employee_id`),
  CONSTRAINT `chk_payitem_net` CHECK (`net_amount` = `base_amount` + `allowance_amount` - `deduction_amount` - `pph21_amount`),
  CONSTRAINT `fk_payitem_run`     FOREIGN KEY (`run_id`) REFERENCES `payroll_runs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_payitem_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----- ADR-042: CRM aktivitas terpadu -----

CREATE TABLE IF NOT EXISTS `crm_activities` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`     CHAR(25)     NOT NULL,
  `tenant_id`     BIGINT UNSIGNED NOT NULL,
  `kind`          ENUM('telepon','wa','kunjungan','email','penagihan','lainnya') NOT NULL,
  `subject`       VARCHAR(200) NOT NULL,
  `detail`        VARCHAR(500) NULL,
  `ref_type`      VARCHAR(40)  NULL,
  `ref_public_id` CHAR(25)     NULL,
  `lead_id`       BIGINT UNSIGNED NULL,
  `due_at`        DATETIME(3)  NULL,
  `done`          BOOLEAN NOT NULL DEFAULT FALSE,
  `done_at`       DATETIME(3)  NULL,
  `outcome`       VARCHAR(300) NULL,
  `owner_name`    VARCHAR(150) NOT NULL,
  `owner_role`    VARCHAR(20)  NOT NULL,
  `created_at`    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_crmact_public` (`public_id`),
  KEY `idx_crmact_tenant_done` (`tenant_id`, `done`, `due_at`),
  KEY `idx_crmact_lead` (`lead_id`),
  CONSTRAINT `chk_crmact_done_outcome` CHECK (`done` = FALSE OR `outcome` IS NOT NULL),
  CONSTRAINT `fk_crmact_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_crmact_lead`   FOREIGN KEY (`lead_id`) REFERENCES `leads` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----- ADR-043: rencana kerja tahunan explainable -----

CREATE TABLE IF NOT EXISTS `annual_plans` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`       CHAR(25)     NOT NULL,
  `tenant_id`       BIGINT UNSIGNED NOT NULL,
  `year`            INT NOT NULL,
  `title`           VARCHAR(150) NOT NULL,
  `status`          ENUM('draft','aktif','arsip') NOT NULL DEFAULT 'draft',
  `created_by_name` VARCHAR(150) NOT NULL,
  `created_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_plan_public` (`public_id`),
  UNIQUE KEY `uq_plan_tenant_year` (`tenant_id`, `year`),
  CONSTRAINT `chk_plan_year` CHECK (`year` >= 2020 AND `year` <= 2100),
  CONSTRAINT `fk_plan_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `annual_plan_targets` (
  `id`                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `plan_id`               BIGINT UNSIGNED NOT NULL,
  `month`                 INT NOT NULL,
  `product_type`          ENUM('umrah','haji','wisata_muslim','layanan_lain') NOT NULL,
  `revenue_target_amount` BIGINT NOT NULL DEFAULT 0,
  `pilgrim_target_qty`    INT NOT NULL DEFAULT 0,
  `note`                  VARCHAR(300) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_target_plan_month_prod` (`plan_id`, `month`, `product_type`),
  CONSTRAINT `chk_target_month` CHECK (`month` >= 1 AND `month` <= 12),
  CONSTRAINT `chk_target_revenue` CHECK (`revenue_target_amount` >= 0),
  CONSTRAINT `fk_target_plan` FOREIGN KEY (`plan_id`) REFERENCES `annual_plans` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `annual_plan_lenses` (
  `id`       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `plan_id`  BIGINT UNSIGNED NOT NULL,
  `category` ENUM('politik','ekonomi','sosial','teknologi','lingkungan','legal') NOT NULL,
  `weight`   INT NOT NULL,
  `score`    INT NOT NULL,
  `note`     VARCHAR(300) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lens_plan_cat` (`plan_id`, `category`),
  CONSTRAINT `chk_lens_weight` CHECK (`weight` >= 0 AND `weight` <= 100),
  CONSTRAINT `chk_lens_score` CHECK (`score` >= 1 AND `score` <= 5),
  CONSTRAINT `fk_lens_plan` FOREIGN KEY (`plan_id`) REFERENCES `annual_plans` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- Batch 10 — SaaS Tenant Ops & Hardening Produksi (ADR-044..046)
-- ============================================================

CREATE TABLE IF NOT EXISTS `subscription_plans` (
  `id`                      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code`                    VARCHAR(40)  NOT NULL,
  `name`                    VARCHAR(150) NOT NULL,
  `monthly_price_amount`    BIGINT NOT NULL DEFAULT 0,
  `max_users`               INT NOT NULL,
  `max_bookings_per_month`  INT NOT NULL,
  `max_storage_mb`          INT NOT NULL,
  `is_active`               BOOLEAN NOT NULL DEFAULT TRUE,
  `note`                    VARCHAR(300) NULL,
  `created_at`              DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_plan_code` (`code`),
  CONSTRAINT `chk_subplan_quota` CHECK (`max_users` > 0 AND `max_bookings_per_month` > 0 AND `max_storage_mb` > 0 AND `monthly_price_amount` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `tenant_subscriptions` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `public_id`       CHAR(25)     NOT NULL,
  `tenant_id`       BIGINT UNSIGNED NOT NULL,
  `plan_code`       VARCHAR(40)  NOT NULL,
  `status`          ENUM('active','past_due','cancelled') NOT NULL DEFAULT 'active',
  `started_at`      DATETIME(3) NOT NULL,
  `period_end_at`   DATETIME(3) NOT NULL,
  `ended_at`        DATETIME(3) NULL,
  `note`            VARCHAR(300) NULL,
  `changed_by_name` VARCHAR(150) NOT NULL DEFAULT 'sistem',
  `changed_by_role` VARCHAR(40)  NOT NULL DEFAULT 'SISTEM',
  `created_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sub_public` (`public_id`),
  KEY `ix_sub_tenant_status` (`tenant_id`, `status`, `started_at`),
  CONSTRAINT `chk_sub_period` CHECK (`period_end_at` > `started_at`),
  CONSTRAINT `fk_sub_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_sub_plan` FOREIGN KEY (`plan_code`) REFERENCES `subscription_plans` (`code`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `retention_runs` (
  `id`                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`             BIGINT UNSIGNED NOT NULL,
  `ran_at`                DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `mode`                  ENUM('cron','manual') NOT NULL,
  `dry_run`               BOOLEAN NOT NULL DEFAULT FALSE,
  `outbox_deleted`        INT NOT NULL DEFAULT 0,
  `otp_deleted`           INT NOT NULL DEFAULT 0,
  `notification_deleted`  INT NOT NULL DEFAULT 0,
  `retention_note`        VARCHAR(300) NOT NULL,
  `actor_name`            VARCHAR(150) NOT NULL DEFAULT 'cron-purge',
  PRIMARY KEY (`id`),
  KEY `ix_ret_tenant_ranat` (`tenant_id`, `ran_at`),
  CONSTRAINT `chk_ret_counts` CHECK (`outbox_deleted` >= 0 AND `otp_deleted` >= 0 AND `notification_deleted` >= 0),
  CONSTRAINT `fk_ret_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------------------------------------------------------------------------
-- Batch 11 — Keamanan kredensial & arsip audit (ADR-047, ADR-048)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mfa_backup_codes` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`  BIGINT UNSIGNED NOT NULL,
  `user_id`    BIGINT UNSIGNED NOT NULL,
  `salt`       VARCHAR(64)  NOT NULL,
  `code_hash`  CHAR(64)     NOT NULL,
  `used_at`    DATETIME(3)  NULL,
  `created_at` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ix_mfabackup_tenant_user` (`tenant_id`, `user_id`),
  CONSTRAINT `chk_mfabackup_hash` CHECK (CHAR_LENGTH(`code_hash`) = 64),
  CONSTRAINT `fk_mfabackup_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_mfabackup_user`   FOREIGN KEY (`user_id`)   REFERENCES `users`   (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `password_histories` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`      BIGINT UNSIGNED NOT NULL,
  `user_id`        BIGINT UNSIGNED NOT NULL,
  `password_hash`  CHAR(64)     NOT NULL,
  `password_salt`  VARCHAR(64)  NOT NULL,
  `password_algo`  VARCHAR(20)  NOT NULL DEFAULT 'scrypt',
  `changed_at`     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ix_pwdhist_tenant_user_changed` (`tenant_id`, `user_id`, `changed_at`),
  CONSTRAINT `chk_pwdhist_hash` CHECK (CHAR_LENGTH(`password_hash`) = 64),
  CONSTRAINT `fk_pwdhist_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_pwdhist_user`   FOREIGN KEY (`user_id`)   REFERENCES `users`   (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `audit_archives` (
  `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id`       BIGINT UNSIGNED NOT NULL,
  `label`           VARCHAR(40)  NOT NULL,
  `first_entry_no`  INT          NOT NULL,
  `last_entry_no`   INT          NOT NULL,
  `event_count`     INT          NOT NULL,
  `last_hash`       CHAR(64)     NOT NULL,
  `payload_sha256`  CHAR(64)     NOT NULL DEFAULT '',
  `created_by`      VARCHAR(150) NOT NULL,
  `created_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_arch_tenant_label` (`tenant_id`, `label`),
  KEY `ix_arch_tenant_last` (`tenant_id`, `last_entry_no`),
  CONSTRAINT `chk_arch_range` CHECK (`first_entry_no` >= 1 AND `last_entry_no` >= `first_entry_no` AND `event_count` >= 0),
  CONSTRAINT `chk_arch_sha` CHECK (CHAR_LENGTH(`payload_sha256`) = 64 AND CHAR_LENGTH(`last_hash`) = 64),
  CONSTRAINT `fk_arch_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
