/* MHUTU — Demo SPA statis (GitHub Pages). Data sintetis di localStorage. */
(function () {
  "use strict";

  const D = window.MHUTU_DATA;
  const KEY = "mhutu_demo_v4";
  const $ = (s, el) => (el || document).querySelector(s);

  /* ---------- State ---------- */
  let state;
  function seed() { return JSON.parse(JSON.stringify(D)); }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* abaikan */ }
    return seed();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* abaikan */ } }
  state = load();
  if (!state.viewRole) { state.viewRole = 1; save(); }

  /* ---------- RBAC (cermin src/lib/auth.ts) ---------- */
  const ROLE_PAGES = {
    DIREKTUR: ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "keuangan", "komisi", "laporan", "pajak", "analitik", "kepatuhan", "notifikasi", "audit", "pemasok", "kasus", "proyeksi", "tanya", "inventaris", "manifest", "survei", "sop", "pengaturan"],
    FINANCE: ["dashboard", "booking", "keuangan", "komisi", "laporan", "pajak", "analitik", "kepatuhan", "notifikasi", "audit", "proyeksi", "tanya", "kasus"],
    SALES: ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "notifikasi", "tanya", "survei", "manifest"],
    OPERASIONAL: ["dashboard", "jamaah", "paket", "keberangkatan", "booking", "notifikasi", "pemasok", "kasus", "tanya", "inventaris", "manifest", "survei", "sop"],
    KEPATUHAN: ["dashboard", "jamaah", "kepatuhan", "notifikasi", "audit", "kasus", "tanya", "sop"],
  };
  const currentUser = () => state.users.find((u) => u.id === state.viewRole) || state.users[0];
  const can = (page) => (ROLE_PAGES[currentUser().role] || []).includes(page);
  const canMoney = () => currentUser().role === "DIREKTUR" || currentUser().role === "FINANCE";

  /* ---------- Format ---------- */
  const rupiah = (n) => (n == null ? "—" : "Rp " + Number(n).toLocaleString("id-ID"));
  const money = (n) => (canMoney() ? rupiah(n) : "•••••••");
  const bulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const tanggal = (s) => {
    if (!s) return "—";
    const dt = new Date(s);
    if (isNaN(dt)) return s;
    return `${dt.getDate()} ${bulan[dt.getMonth()]} ${dt.getFullYear()}`;
  };

  /* ---------- Label & badge ---------- */
  const LABEL = {
    baru: "Baru", dihubungi: "Dihubungi", kualifikasi: "Kualifikasi", konversi: "Konversi", hilang: "Hilang",
    draft: "Draft", pending_payment: "Menunggu Pembayaran", confirmed: "Dikonfirmasi", cancelled: "Dibatalkan", completed: "Selesai",
    issued: "Diterbitkan", partially_paid: "Dibayar Sebagian", paid: "Lunas", overdue: "Jatuh Tempo", void: "Void",
    pending_reconciliation: "Menunggu Rekonsiliasi", reconciled: "Terekonsiliasi", exception: "Eksepsi", reversed: "Direversal",
    unknown: "Belum Diketahui", ready: "Siap", at_risk: "Berisiko", blocked: "Terblokir",
    open: "Buka", closed: "Tutup", departed: "Berangkat", published: "Dipublikasikan", archived: "Diarsipkan",
    accrued: "Akrual — Belum Dibayar", pending: "Menunggu Diproses", processed: "Diproses",
    approved_l1: "Disetujui Direktur (L1)", approved_l2: "Disetujui Finance (L2)",
    full: "Refund Penuh", partial: "Refund Parsial", tiered: "Tingkatan Bertingkat",
    tersimpan: "Tersimpan", aktif: "Aktif", terbuka: "Terbuka", selesai: "Selesai",
    ditangani: "Ditangani", eskalasi: "Eskalasi", ditutup: "Ditutup",
    rendah: "Rendah", sedang: "Sedang", tinggi: "Tinggi", kritis: "Kritis",
    dipesan: "Dipesan", dikonfirmasi: "Dikonfirmasi", terpenuhi: "Terpenuhi", bermasalah: "Bermasalah",
    dicetak: "Dicetak", di_scan_masuk: "Scan Masuk", dimuat: "Dimuat", diserahterima: "Serah Terima", hilang: "Hilang",
    efektif: "Efektif", dicabut: "Dicabut", draf: "Draf", terjadwal: "Terjadwal",
    PEMBELIAN: "Pembelian", PENGELUARAN: "Pengeluaran", PENGEMBALIAN: "Pengembalian", PENYESUAIAN: "Penyesuaian",
    berlaku: "Berlaku", akan_berlaku: "Akan Berlaku", perlu_review: "Perlu Review", dicabut: "Dicabut", kedaluwarsa: "Kedaluwarsa",
    OPENING: "Saldo Awal", AUTO_INVOICE: "Otomatis (Invoice)", AUTO_RECEIPT: "Otomatis (Penerimaan)",
    AUTO_COMMISSION: "Otomatis (Akrual Komisi)", COMMISSION_PAYOUT: "Payout Komisi", REFUND: "Refund Dana", REVERSAL: "Pembalik", MANUAL: "Manual",
  };
  const TONE = {
    baru: "sky", dihubungi: "indigo", kualifikasi: "violet", konversi: "emerald", hilang: "slate",
    draft: "slate", pending_payment: "amber", confirmed: "emerald", cancelled: "rose", completed: "navy",
    issued: "sky", partially_paid: "amber", paid: "emerald", overdue: "rose", void: "slate",
    pending_reconciliation: "amber", reconciled: "emerald", exception: "rose", reversed: "slate",
    unknown: "slate", ready: "emerald", at_risk: "amber", blocked: "rose",
    open: "sky", closed: "slate", departed: "indigo", published: "emerald", archived: "slate",
    accrued: "amber", pending: "amber", processed: "emerald",
    approved_l1: "sky", approved_l2: "indigo", full: "rose", partial: "amber",
    aktif: "emerald", terbuka: "amber", selesai: "emerald",
    ditangani: "sky", eskalasi: "violet", ditutup: "slate",
    rendah: "slate", sedang: "sky", tinggi: "amber", kritis: "rose",
    dipesan: "slate", dikonfirmasi: "sky", terpenuhi: "emerald", bermasalah: "rose",
    berlaku: "emerald", akan_berlaku: "sky", perlu_review: "amber", dicabut: "slate",
    OPENING: "navy", AUTO_INVOICE: "sky", AUTO_RECEIPT: "indigo", AUTO_COMMISSION: "violet",
    COMMISSION_PAYOUT: "navy", REFUND: "rose", REVERSAL: "rose", MANUAL: "slate",
  };
  const badge = (s) => `<span class="badge b-${TONE[s] || "slate"}">${LABEL[s] || s}</span>`;

  const IC = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    leads: '<path d="M3 17l4-4 3 2 5-6 6 6"/><path d="M3 21h18"/>',
    jamaah: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 15.6c2.2.3 4 1.6 4.9 4"/>',
    paket: '<path d="M21 8v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8"/><path d="M3 8l1.6-3.2A2 2 0 0 1 6.4 4h11.2a2 2 0 0 1 1.8 1.2L21 8"/><path d="M12 4v4"/>',
    kalender: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
    booking: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M9 15l2 2 4-4"/>',
    uang: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
    komisi: '<circle cx="9" cy="9" r="5.5"/><path d="M9 6.6v4.8M6.8 9h4.4"/><circle cx="15.5" cy="15.5" r="5.5"/><path d="M15.5 13.1v4.8M13.3 15.5h4.4"/>',
    chart: '<path d="M4.5 20v-9M11 20V4.5M17.5 20v-6"/><path d="M2.5 20.5h19"/>',
    perisai: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    bell: '<path d="M6 9.5a6 6 0 1 1 12 0c0 3.6 1.4 5 2 5.7H4c.6-.7 2-2.1 2-5.7z"/><path d="M10 19a2 2 0 0 0 4 0"/>',
    audit: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h6M9 16h6M9 8h3"/>',
    keluar: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
    kaaba: '<rect x="5" y="4" width="14" height="16" rx="1"/><path d="M5 9h14"/><path d="M9 9v11M15 9v11"/>',
    cek: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    bahaya: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    jam: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
    pajak: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 16.5h4"/>',
    analitik: '<path d="M3.5 17l5-5 3.5 3 6-7"/><path d="M14 8h4v4"/><path d="M3 21h18"/>',
  };
  const icon = (n, cls) => `<svg class="${cls || ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || IC.dashboard}</svg>`;

  /* ---------- Relasi ---------- */
  const pkg = (d) => D.packages.find((p) => p.id === d.packageId);
  const dep = (id) => state.departures.find((x) => x.id === id);
  const agent = (id) => state.agents.find((a) => a.id === id);
  const inv = (id) => state.invoices.find((x) => x.id === id);
  const rcp = (id) => state.receipts.find((x) => x.id === id);
  const allocActive = (invId) => state.receipts.filter((r) => r.invoiceId === invId && r.status !== "reversed")
    .reduce((s, r) => s + r.allocations.filter((a) => a.invoiceId === invId).reduce((s2, a) => s2 + a.amount, 0), 0);
  function readiness(d) {
    const c = d.readiness || [];
    if (c.some((x) => x.hard && x.status === "blocked")) return { label: "Dilarang Release", tone: "rose" };
    if (c.some((x) => x.status === "blocked")) return { label: "Terblokir", tone: "rose" };
    if (c.some((x) => x.status === "at_risk" || x.status === "unknown")) return { label: "Belum Siap", tone: "amber" };
    if (!c.length) return { label: "—", tone: "slate" };
    return { label: "Siap Berangkat", tone: "emerald" };
  }
  function nextJrn() {
    let max = 0;
    for (const e of state.journal) {
      const n = parseInt(String(e.no).split("-").pop(), 10);
      if (n > max) max = n;
    }
    return `JRN-2026-${String(max + 1).padStart(4, "0")}`;
  }
  function postJournal(memo, source, lines) {
    state.journal.push({ no: nextJrn(), date: "2026-12-18", memo, source, lines });
  }
  function addAudit(action, subj, ref, sum) {
    const u = currentUser();
    state.audit.unshift({ id: Date.now(), actor: u.name, role: u.role, action, subj, ref, sum, date: "2026-12-18 (runtime)" });
  }
  function unreadCount() {
    const r = currentUser().role;
    return state.notifications.filter((n) => (n.role === null || n.role === r) && !n.read).length;
  }

  /* ---------- Toast ---------- */
  function toast(msg, kind) {
    let w = $("#toast-wrap");
    if (!w) { w = document.createElement("div"); w.id = "toast-wrap"; document.body.appendChild(w); }
    const el = document.createElement("div");
    el.className = "toast " + (kind || "info");
    el.innerHTML = `<span class="t-ico">${kind === "ok" ? "✓" : kind === "err" ? "!" : "i"}</span><span>${msg}</span>`;
    w.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  /* ---------- Halaman ---------- */
  const PAGES = {
    dashboard: { title: "Dashboard", icon: "dashboard", render: renderDashboard },
    leads: { title: "CRM — Leads", icon: "leads", render: renderLeads },
    jamaah: { title: "Jamaah", icon: "jamaah", render: renderJamaah },
    paket: { title: "Paket", icon: "paket", render: renderPaket },
    keberangkatan: { title: "Keberangkatan", icon: "kalender", render: renderDepartures },
    booking: { title: "Booking", icon: "booking", render: renderBooking },
    keuangan: { title: "Keuangan & Rekonsiliasi", icon: "uang", render: renderKeuangan },
    komisi: { title: "Komisi Agen", icon: "komisi", render: renderKomisi },
    pajak: { title: "Pajak (PPh 23)", icon: "pajak", render: renderPajak },
    analitik: { title: "Analitik", icon: "analitik", render: renderAnalitik },
    laporan: { title: "Laporan", icon: "chart", render: renderLaporan },
    kepatuhan: { title: "Kepatuhan", icon: "perisai", render: renderKepatuhan },
    pemasok: { title: "Pemasok (SLA)", icon: "paket", render: renderPemasok },
    kasus: { title: "Kasus & Bukti", icon: "bell", render: renderKasus },
    proyeksi: { title: "Proyeksi Kas 13M", icon: "chart", render: renderProyeksi },
    tanya: { title: "Tanya Data", icon: "analitik", render: renderTanya },
    notifikasi: { title: "Notifikasi", icon: "bell", render: renderNotifikasi },
    audit: { title: "Audit & Outbox", icon: "audit", render: renderAudit },
    inventaris: { title: "Inventaris (F015/F016)", icon: "paket", render: renderInventaris },
    manifest: { title: "Manifest & Bagasi", icon: "kalender", render: renderManifest },
    survei: { title: "Survei Kepuasan", icon: "leads", render: renderSurvei },
    sop: { title: "SOP Berversi", icon: "audit", render: renderSop },
    pengaturan: { title: "Pengaturan", icon: "dashboard", render: renderPengaturan },
  };
  const NAV_ORDER = ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "keuangan", "komisi", "laporan", "pajak", "analitik", "kepatuhan", "pemasok", "kasus", "proyeksi", "tanya", "inventaris", "manifest", "survei", "sop", "pengaturan", "notifikasi", "audit"];

  function kpi(ico, tone, label, val, sub) {
    return `<div class="card kpi"><div class="kpi-ico ${tone}">${icon(ico)}</div><div><label>${label}</label><div class="val">${val}</div><div class="sub">${sub || ""}</div></div></div>`;
  }
  function pageHead(title, desc) {
    return `<div class="page-head"><h2>${title}</h2><p>${desc}</p></div>`;
  }
  function tbl(head, rows) {
    const body = Array.isArray(rows) ? rows.join("") : rows;
    return `<div class="tbl-scroll"><table class="tbl"><thead><tr>${head.map((h) => `<th${h.r ? ' class="r"' : ""}>${h.t}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  /* ===== Batch 5 — modul baru ===== */
  function versiEfektif(rows, key, now) {
    const k = rows.filter((r) => r.key === key && new Date(r.effectiveFrom).getTime() <= now.getTime())
      .sort((a, b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime() || b.version - a.version);
    return k[0] || null;
  }
  function renderInventaris() {
    const dep0 = state.departures.find((d) => d.code === "UMR-0101");
    const pilgrims = dep0 ? dep0.reserved : 0;
    const rows = state.inventory.map((it) => {
      const req = state.kitRequirements.find((k) => k.sku === it.sku && k.depCode === "UMR-0101");
      const need = req ? req.per * pilgrims : 0;
      const gap = it.qty - need;
      return `<tr><td><b class="mono">${it.sku}</b><div class="mut">${it.name}</div></td>
        <td class="r">${it.qty} ${it.unit}</td><td class="r">${need}</td>
        <td class="r" style="color:${gap < 0 ? "var(--rose)" : "var(--emerald)"};font-weight:700">${gap >= 0 ? "+" + gap : gap}</td>
        <td>${gap >= 0 && need > 0 ? badge("ready") : need > 0 ? badge("blocked") : '<span class="mut">tidak diatur</span>'}</td>
        <td class="r">${money(it.qty * it.cost)}</td></tr>`;
    }).join("");
    const nil = state.inventory.reduce((s2, i) => s2 + i.qty * i.cost, 0);
    const moves = state.inventory.flatMap((i) => i.moves.map((m) => ({ ...m, sku: i.sku }))).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 6)
      .map((m) => `<tr><td class="mono">${m.sku}</td><td>${LABEL[m.kind] || m.kind}</td><td class="r">${m.qty > 0 ? "+" : ""}${m.qty}</td><td class="r">${m.bal}</td><td>${tanggal(m.date)}</td></tr>`).join("");
    return pageHead("Inventaris & Kesiapan Kit", "Kartu stok APPEND-ONLY — koreksi salah catat = movement berikutnya, bukan edit (F015). Readiness kit per keberangkatan dihitung deterministik (F016).") +
      kpi("paket", "tone-navy", "SKU aktif", state.inventory.length, "kartu stok append-only") +
      kpi("uang", "tone-emerald", "Nilai stok (HPP)", money(nil), "qtyOnHand × unitCost") +
      kpi("bell", "tone-rose", "Di bawah titik pesan", state.inventory.filter((i) => i.qty <= i.reorder).length, "perlu pembelian") +
      `<div class="card"><h3>Readiness kit — UMR-0101 (${pilgrims} jamaah terkonfirmasi)</h3>
      ${tbl([{ t: "Item" }, { t: "Stok", r: 1 }, { t: "Kebutuhan", r: 1 }, { t: "Selisih", r: 1 }, { t: "Status" }, { t: "Nilai", r: 1 }], rows)}
      <p class="mut" style="font-size:11px">Kekurangan = ring merah di aplikasi asli — pembelian sempat dieksekusi sebelum gate H-7. UMR-0101 paket hotel blocked (hard gate) tetap DILARANG berangkat walau kit siap.</p></div>
      <div class="card"><h3>Movement terakhir (append-only)</h3>
      ${tbl([{ t: "SKU" }, { t: "Jenis" }, { t: "Qty", r: 1 }, { t: "Saldo", r: 1 }, { t: "Tanggal" }], moves)}
      <p class="mut" style="font-size:11px">Invariant diverifikasi script: qtyOnHand SELALU == Σ movement; saldo negatif ditolak server.</p></div>`;
  }
  function renderManifest() {
    const m = state.manifest;
    const rows = m.rows.map((r) => `<tr><td class="mut">${r.no}</td><td class="mono">${r.booking}</td><td><b>${r.name}</b></td><td>${r.gender === "L" ? "Laki-laki" : "Perempuan"}</td><td class="mono">${r.passport}</td><td>${r.doc}</td></tr>`).join("");
    const conf = m.conflicts.map((c) => `<div style="font-size:12px">${c.code} · baris ${c.row} — ${c.detail}</div>`).join("");
    const bags = state.bagTags.map((t) => `<tr><td class="mono">${t.code}</td><td>${t.pilgrim}</td><td>${badge(t.status)}</td><td class="r">${t.scans} scan</td>
      <td><div style="display:flex;gap:3px">${["dicetak", "di_scan_masuk", "dimuat", "diserahterima"].map((st, i) => {
        const idx = ["dicetak", "di_scan_masuk", "dimuat", "diserahterima"].indexOf(t.status);
        return `<span style="height:6px;width:26px;border-radius:99px;display:inline-block;background:${i <= idx ? "var(--emerald)" : "var(--line)"}"></span>`;
      }).join("")}</div></td></tr>`).join("");
    return pageHead("Manifest Berversi & Bagasi QR", "Manifest = SNAPSHOT + checksum sha256; versi lama tak pernah diedit (F025). Bagasi QR dengan rantai kustodi wajib append-only (F026).") +
      `<div class="card"><h3>Manifest v${m.version} — ${m.depCode} · ${m.rows.length} jamaah</h3>
      <p class="mut" style="font-size:11px">checksum <span class="mono">${m.checksum.slice(0, 24)}…</span> · dibuat ${m.generatedAt} oleh ${m.generatedBy} · konflik terdeteksi: ${m.conflicts.length}</p>
      <div style="background:var(--amber-bg,#fff7e6);border:1px solid #f2d9a4;border-radius:10px;padding:8px 12px;margin:8px 0">${conf || "Tanpa konflik."}</div>
      ${tbl([{ t: "No" }, { t: "Booking" }, { t: "Nama" }, { t: "JK" }, { t: "Paspor (mask)" }, { t: "Dok" }], rows)}
      <p class="mut" style="font-size:11px">Nomor paspor SELALU ter-mask di layar & ekspor. Ekspor: CSV manifest · CSV format regulator (peta kolom terdokumentasi, F028). Di aplikasi asli: tombol "Generate manifest berversi" membuat versi baru + mengganti status lama menjadi superseded.</p></div>
      <div class="card"><h3>Bagasi QR — chain-of-custody</h3>
      ${tbl([{ t: "Kode" }, { t: "Jamaah" }, { t: "Status" }, { t: "Scan", r: 1 }, { t: "Rantai" }], bags)}
      <p class="mut" style="font-size:11px">Rantai wajib: dicetak → scan masuk → dimuat → serah terima; tag hilang dicatat sebagai status (bukan penghapusan). Setiap scan masuk audit trail. QR digambar nyata (SVG) pada aplikasi asli.</p></div>`;
  }
  function renderSurvei() {
    const sv = state.surveys;
    const avg = (k) => sv.reduce((s2, r) => s2 + r[k], 0) / sv.length;
    const akom = avg("akomodasi"), pem = avg("pemandu"), tra = avg("transportasi"), kon = avg("konsumsi"), kes = avg("keseluruhan");
    const rows = sv.map((r) => `<tr><td><b>${r.name}</b><div class="mut">${r.dep}</div></td><td class="r">${r.akomodasi}</td><td class="r">${r.pemandu}</td><td class="r">${r.transportasi}</td><td class="r">${r.konsumsi}</td><td class="r" style="font-weight:700">${r.keseluruhan}</td><td class="mut" style="font-size:11px">${r.comment || "—"}</td></tr>`).join("");
    return pageHead("Survei Kepuasan Pasca-Perjalanan", "Feedback terstruktur per keberangkatan — agregat deterministik tanpa opini sistem (F027).") +
      kpi("leads", "tone-navy", "Total respons", sv.length, "UMR-0501 (selesai)") +
      kpi("dashboard", "tone-emerald", "Rata-rata keseluruhan", kes.toFixed(2), "skala 1–5") +
      kpi("bell", "tone-rose", "Perlu perhatian", (kes < 3.5 ? 1 : 0) + " (transportasi " + tra.toFixed(1) + ")", "skor kategori terendah") +
      `<div class="card"><h3>Agregat per kategori</h3>
      ${tbl([{ t: "Kategori" }, { t: "Skor", r: 1 }, { t: "Penilaian" }], [
        `<tr><td>Akomodasi</td><td class="r"><b>${akom.toFixed(1)}</b></td><td>${badge(akom >= 4 ? "ready" : akom >= 3.5 ? "at_risk" : "blocked")}</td></tr>`,
        `<tr><td>Pemandu</td><td class="r"><b>${pem.toFixed(1)}</b></td><td>${badge(pem >= 4 ? "ready" : "at_risk")}</td></tr>`,
        `<tr><td>Transportasi</td><td class="r"><b style="color:var(--rose)">${tra.toFixed(1)}</b></td><td>${badge("blocked")}</td></tr>`,
        `<tr><td>Konsumsi</td><td class="r"><b>${kon.toFixed(1)}</b></td><td>${badge(kon >= 4 ? "ready" : "at_risk")}</td></tr>`,
        `<tr><td>Keseluruhan</td><td class="r"><b>${kes.toFixed(1)}</b></td><td>${badge(kes >= 4 ? "ready" : "at_risk")}</td></tr>`,
      ])}<p class="mut" style="font-size:11px">Transportasi 3,4 — konsisten dengan kasus bus telat (CASE-2026-0002): data survei & kasus saling menguatkan.</p></div>
      <div class="card"><h3>Respons per jamaah</h3>
      ${tbl([{ t: "Responden" }, { t: "Akom", r: 1 }, { t: "Pand", r: 1 }, { t: "Trans", r: 1 }, { t: "Konsum", r: 1 }, { t: "Keseluruhan", r: 1 }, { t: "Komentar" }], rows)}</div>`;
  }
  function renderSop() {
    const rows = state.sops.map((d) => `<tr><td class="mono"><b>${d.code}</b><div class="mut">${d.title}</div></td><td class="mono">${d.version}</td><td>${badge(d.status)}</td>
      <td>${d.effectiveFrom ? tanggal(d.effectiveFrom) : "—"}</td><td class="mut" style="font-size:11px">${d.supersededBy ? "digantikan " + d.supersededBy : d.status === "draft" ? "menunggu persetujuan" : "—"}</td></tr>`).join("");
    return pageHead("SOP & Prosedur Berversi", "Proses berhenti bergantung ingatan staf — setiap prosedur kunci punya versi, tanggal efektif, dan riwayat pencabutan (F046).") +
      `<div class="card"><h3>Registry SOP (${state.sops.length} baris versi)</h3>
      ${tbl([{ t: "Kode / Judul" }, { t: "Versi" }, { t: "Status" }, { t: "Efektif" }, { t: "Catatan" }], rows)}
      <p class="mut" style="font-size:11px">Transisi dijaga state machine: draft → efektif → dicabut. Efektif baru OTOMATIS mencabut versi efektif lama (supersededBy tercatat) — tepat satu efektif per kode, diverifikasi script (B-14). Di aplikasi asli: tombol Efektifkan / Cabut per baris, semua teraudit.</p></div>`;
  }
  function renderPengaturan() {
    const now = new Date();
    const keys = ["kurs_usd_idr", "kurs_sar_idr", "pengingat_izin_hari", "batas_anomali_pembayaran"];
    const labels = { kurs_usd_idr: "Kurs USD→IDR (default)", kurs_sar_idr: "Kurs SAR→IDR (default)", pengingat_izin_hari: "Pengingat izin (hari)", batas_anomali_pembayaran: "Jendela anomali pembayaran (hari)" };
    const confRows = keys.map((k) => {
      const ef = versiEfektif(state.configItems, k, now);
      const hist = state.configItems.filter((c) => c.key === k).sort((a, b) => b.version - a.version)
        .map((c) => `<div style="font-size:11px;padding:3px 0;border-bottom:1px solid var(--line)"><span class="mono"><b>v${c.version}</b> = ${c.value}</span> · efektif ${tanggal(c.effectiveFrom)} · oleh ${c.by} ${ef && ef.version === c.version ? badge("aktif") : ""}</div>`).join("");
      return `<tr><td class="mono"><b>${k}</b><div class="mut">${labels[k]}</div></td><td><span style="color:var(--emerald);font-weight:700;font-family:var(--mono)">${ef ? ef.value : "—"}</span></td><td>${hist}</td></tr>`;
    }).join("");
    const done = state.onboarding.filter((o) => o.done).length;
    const onbRows = state.onboarding.map((o) => `<tr><td class="mono">${o.code}</td><td>${o.title}</td><td>${o.done ? badge("selesai") + `<div class="mut" style="font-size:10px">${o.by}</div>` : '<span class="mut">menunggu</span>'}</td></tr>`).join("");
    return pageHead("Pengaturan Tenant", "Konfigurasi berversi — koreksi tidak pernah mengubah nilai lama, selalu versi baru dengan tanggal efektif (F003). Onboarding terstruktur (F051).") +
      `<div class="card"><h3>Konfigurasi berversi</h3>
      ${tbl([{ t: "Kunci" }, { t: "Nilai efektif" }, { t: "Riwayat versi" }], confRows)}
      <p class="mut" style="font-size:11px">kurs_sar_idr v2 = 4.250 baru berlaku 1 Jan 2027 — hari ini sistem tetap memakai 4.200. Koreksi selalu versi baru; baris lama utuh untuk audit (B-3a..c).</p></div>
      <div class="card"><h3>Onboarding terstruktur (${done}/${state.onboarding.length} selesai)</h3>
      ${tbl([{ t: "Kode" }, { t: "Langkah" }, { t: "Status" }], onbRows)}</div>`;
  }

  function renderDashboard() {
    const rek = state.receipts.filter((r) => r.status === "reconciled").reduce((s, r) => s + r.amount, 0);
    const piutang = state.invoices.filter((i) => ["issued", "partially_paid", "overdue"].includes(i.status))
      .reduce((s, i) => s + (i.total - allocActive(i.id)), 0);
    const utangKomisi = state.commissions.filter((k) => k.status === "accrued").reduce((s, k) => s + k.amount, 0);
    const eksepsi = state.receipts.filter((r) => r.status === "exception").length;
    const deps = state.departures.filter((d) => d.status === "open").slice(0, 4);
    const notif = state.notifications.filter((n) => (n.role === null || n.role === currentUser().role)).slice(0, 3);
    return `
      ${pageHead("Dashboard", "Ringkasan operasional hari ini — rekonsiliasi, readiness keberangkatan, dan komisi agen dalam satu layar.")}
      <div class="kpis">
        ${kpi("uang", "navy", "Penerimaan terekonsiliasi", money(rek), "Dana terverifikasi di rekening eksternal")}
        ${kpi("jam", "gold", "Piutang berjalan", money(piutang), "Tagihan − alokasi aktif")}
        ${kpi("komisi", "emerald", "Utang komisi agen", money(utangKomisi), "Akrual menunggu payout")}
        ${kpi("bahaya", "rose", "Eksepsi rekonsiliasi", canMoney() ? eksepsi : "•", "Perlu pemeriksaan manual")}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Keberangkatan terbuka & readiness</h3><p>Hard blocker menghalangi release — sesuai gate operasional.</p></div></div>
        ${tbl([{ t: "Kode" }, { t: "Paket" }, { t: "Berangkat" }, { t: "Kursi", r: true }, { t: "Readiness" }, { t: "Status" }],
          deps.map((d) => {
            const rd = readiness(d);
            const ok = (d.readiness || []).filter((x) => x.status === "ready").length;
            const tot = (d.readiness || []).length;
            return `<tr>
              <td class="cell-strong mono">${d.code}</td>
              <td>${pkg(d) ? pkg(d).name : "—"}</td>
              <td class="mut">${tanggal(d.date)}</td>
              <td class="r mut">${d.reserved}/${d.capacity}</td>
              <td style="min-width:180px"><div class="progress ${rd.tone === "amber" ? "warn" : rd.tone === "rose" ? "rose" : ""}" style="max-width:160px"><i style="width:${tot ? Math.round((ok / tot) * 100) : 0}%"></i></div><span class="badge b-${rd.tone}" style="margin-top:6px">${rd.label}</span></td>
              <td>${badge(d.status)}</td>
            </tr>`;
          }).join(""))}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Notifikasi terbaru</h3><p>Difilter per peran — badge unread tampil di sidebar.</p></div></div>
        ${tbl([{ t: "Judul" }, { t: "Peran" }, { t: "Tingkat" }, { t: "Waktu" }],
          notif.map((n) => `<tr><td><div class="cell-strong">${n.title}</div><div class="cell-sub">${n.body}</div></td><td class="mut">${n.role || "Semua"}</td><td><span class="badge b-${n.severity === "danger" ? "rose" : n.severity === "warning" ? "amber" : "sky"}">${n.severity === "danger" ? "Bahaya" : n.severity === "warning" ? "Peringatan" : "Info"}</span></td><td class="mut">${n.date}</td></tr>`).join(""))}
      </div>
      <p class="foot-note">Demo statis: aksi di halaman lain (rekonsiliasi, refund, payout komisi) otomatis memperbarui kartu di sini dan jurnal double-entry — sama seperti aplikasi aslinya.</p>`;
  }

  function renderLeads() {
    const NEXT = { baru: ["dihubungi", "hilang"], dihubungi: ["kualifikasi", "hilang"], kualifikasi: ["konversi", "hilang"], konversi: [], hilang: [] };
    return `
      ${pageHead("CRM — Leads", "State machine: baru → dihubungi → kualifikasi → konversi. Setiap perubahan tercatat di audit trail.")}
      <div class="card">
        <div class="card-head"><div><h3>Daftar leads</h3><p>Klik aksi untuk memajukan status (demo client-side, tetap mengikuti transisi sah).</p></div></div>
        ${tbl([{ t: "Nama" }, { t: "Sumber" }, { t: "Status" }, { t: "PIC" }, { t: "Catatan" }, { t: "Aksi", r: true }],
          state.leads.map((l) => `<tr>
            <td><div class="cell-strong">${l.name}</div><div class="cell-sub">${tanggal(l.date)}</div></td>
            <td class="mut">${l.source}</td>
            <td>${badge(l.status)}</td>
            <td class="mut">${l.assigned ? state.users.find((u) => u.id === l.assigned).name : "—"}</td>
            <td class="mut">${l.note}</td>
            <td><div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">
              ${(NEXT[l.status] || []).map((n) => `<button class="btn btn-sm ${n === "hilang" ? "btn-danger" : "btn-emerald"}" data-action="lead-advance" data-id="${l.id}" data-to="${n}">${LABEL[n]}</button>`).join("") || '<span class="mut">Final</span>'}
            </div></td>
          </tr>`).join(""))}
      </div>`;
  }

  function renderJamaah() {
    return `
      ${pageHead("Jamaah", "Profil 360° dengan paspor ter-mask (privasi by design — produksi memakai field-level encryption, ADR-006).")}
      <div class="card">
        <div class="card-head"><div><h3>Daftar jamaah (${state.pilgrims.length})</h3><p>Paspor hanya tampil ter-mask; checklist dokumen & consent aktif.</p></div></div>
        ${tbl([{ t: "Nama" }, { t: "L/P" }, { t: "Paspor" }, { t: "Berlaku" }, { t: "Kontak" }, { t: "Dokumen" }],
          state.pilgrims.map((p) => `<tr>
            <td class="cell-strong">${p.name}</td>
            <td>${p.gender}</td>
            <td class="mono mut">${p.passport}</td>
            <td class="mut">${tanggal(p.expiry)}</td>
            <td class="mono mut">${p.phone}</td>
            <td><span class="badge b-emerald">5/5 terverifikasi</span> <span class="badge b-sky">consent ✓</span></td>
          </tr>`).join(""))}
      </div>`;
  }

  function renderPaket() {
    return `
      ${pageHead("Paket", "Katalog paket per tenant. Inventori & HPP pemasok masuk roadmap Batch 3 lanjutan.")}
      <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
        ${state.packages.map((p) => `
          <div class="card" style="padding:20px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
              <div><h3 style="font-size:15px;color:var(--pine-950)">${p.name}</h3><div class="mut mono" style="margin-top:2px">${p.code} · ${p.days} hari</div></div>
              ${badge(p.status)}
            </div>
            <p class="mut" style="margin-top:8px">${p.desc}</p>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px">
              <div class="cell-strong" style="font-size:17px">${money(p.price)}</div>
              <span class="badge b-pine">${p.type.replace("_", " ").toUpperCase()}</span>
            </div>
          </div>`).join("")}
      </div>`;
  }

  function renderDepartures() {
    return `
      ${pageHead("Keberangkatan", "Readiness gate: hard blocker (kwitansi hotel) menghentikan release walau persentase tinggi.")}
      <div class="card">
        <div class="card-head"><div><h3>Semua keberangkatan</h3><p>Kursi dijaga anti-oversell atomik di server aplikasi asli.</p></div></div>
        ${tbl([{ t: "Kode" }, { t: "Paket" }, { t: "Berangkat" }, { t: "Kursi", r: true }, { t: "Terisi" }, { t: "Keputusan gate" }, { t: "Status" }],
          state.departures.map((d) => {
            const rd = readiness(d);
            return `<tr>
              <td class="cell-strong mono">${d.code}</td>
              <td>${pkg(d) ? pkg(d).name : "—"}</td>
              <td class="mut">${tanggal(d.date)}</td>
              <td class="r mut">${d.reserved}/${d.capacity}</td>
              <td style="min-width:140px"><div class="progress ${rd.tone === "amber" ? "warn" : rd.tone === "rose" ? "rose" : ""}" style="max-width:130px"><i style="width:${Math.round((d.reserved / d.capacity) * 100)}%"></i></div></td>
              <td><span class="badge b-${rd.tone}">${rd.label}</span></td>
              <td>${badge(d.status)}</td>
            </tr>`;
          }).join(""))}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Checklist readiness — UMR-0101</h3><p>Contoh keberangkatan yang masih terblokir.</p></div></div>
        ${tbl([{ t: "Pemeriksaan" }, { t: "Hard blocker" }, { t: "Status" }],
          (state.departures[0].readiness || []).map((c) => `<tr><td class="cell-strong">${c.label}</td><td>${c.hard ? '<span class="badge b-rose">Ya</span>' : '<span class="badge b-slate">Tidak</span>'}</td><td>${badge(c.status)}</td></tr>`).join(""))}
      </div>`;
  }

  function renderBooking() {
    return `
      ${pageHead("Booking", "State machine draft → pending_payment → confirmed → completed. Konfirmasi hanya bila lunas + terekonsiliasi.")}
      <div class="card">
        <div class="card-head"><div><h3>Daftar booking</h3><p>Aksi demo: terbitkan invoice (draft) & konfirmasi (menunggu pembayaran).</p></div></div>
        ${tbl([{ t: "Kode" }, { t: "Keberangkatan" }, { t: "Agen" }, { t: "Jamaah", r: true }, { t: "Nilai", r: true }, { t: "Status" }, { t: "Aksi", r: true }],
          state.bookings.map((b) => {
            const d = dep(b.departureId);
            const its = state.invoices.filter((i) => i.bookingId === b.id && i.status !== "draft");
            const lunas = its.length > 0 && its.every((i) => i.status === "paid");
            const rekOk = its.every((i) => state.receipts.filter((r) => r.invoiceId === i.id).every((r) => r.status === "reconciled" || r.status === "reversed"));
            let aksi = '<span class="mut">—</span>';
            if (b.status === "draft" && its.length === 0)
              aksi = `<button class="btn btn-emerald btn-sm" data-action="b-inv" data-id="${b.id}">Ajukan Invoice</button>`;
            else if (b.status === "pending_payment")
              aksi = `<button class="btn btn-primary btn-sm" data-action="b-conf" data-id="${b.id}">Konfirmasi</button>`;
            return `<tr>
              <td class="cell-strong mono">${b.code}</td>
              <td><div class="mut mono">${d.code}</div><div class="cell-sub">${pkg(d) ? pkg(d).name : ""}</div></td>
              <td class="mut">${b.agentId ? agent(b.agentId).name : "—"}</td>
              <td class="r mut">${b.pilgrims.length}</td>
              <td class="r cell-strong">${money(b.net)}</td>
              <td>${badge(b.status)}</td>
              <td>${aksi}${b.status === "pending_payment" && !lunas ? '<div class="cell-sub">belum lunas</div>' : b.status === "pending_payment" && lunas && !rekOk ? '<div class="cell-sub">belum rekonsiliasi</div>' : ""}</td>
            </tr>`;
          }).join(""))}
      </div>`;
  }

  function renderKeuangan() {
    const err = "";
    const rek = state.receipts.filter((r) => r.status === "reconciled").reduce((s, r) => s + r.amount, 0);
    const piutang = state.invoices.filter((i) => ["issued", "partially_paid", "overdue"].includes(i.status)).reduce((s, i) => s + (i.total - allocActive(i.id)), 0);
    return `
      ${pageHead("Keuangan & Rekonsiliasi", "MHUTU mencatat bukti & alokasi — bukan penampungan dana. Rekonsiliasi menumbuhkan akrual komisi; refund penuh membalik jurnal kas.")}
      ${err ? `<div class="alert err">${err}</div>` : ""}
      <div class="kpis">
        ${kpi("uang", "navy", "Total tagihan aktif", money(state.invoices.filter((i) => i.status !== "void" && i.status !== "draft").reduce((s, i) => s + i.total, 0)), `${state.invoices.filter((i) => i.status !== "void" && i.status !== "draft").length} invoice`)}
        ${kpi("cek", "emerald", "Penerimaan terekonsiliasi", money(rek), "Terverifikasi di rekening eksternal")}
        ${kpi("jam", "gold", "Piutang berjalan", money(piutang), "Tagihan − alokasi aktif")}
        ${kpi("bahaya", "rose", "Eksepsi rekonsiliasi", canMoney() ? state.receipts.filter((r) => r.status === "exception").length : "•", "Perlu pemeriksaan manual")}
      </div>

      <div class="card mt6">
        <div class="card-head"><div><h3>Invoice</h3><p>Alokasi tidak pernah melebihi sisa tagihan (anti over-allocation).</p></div></div>
        ${tbl([{ t: "Invoice" }, { t: "Booking" }, { t: "Jatuh tempo" }, { t: "Total", r: true }, { t: "Terbayar", r: true }, { t: "Status" }],
          state.invoices.filter((i) => i.status !== "draft").map((i) => {
            const tp = allocActive(i.id);
            return `<tr>
              <td><div class="cell-num">${i.number}</div><div class="cell-sub">terbit ${tanggal(i.issued)}</div></td>
              <td class="mut mono">${(state.bookings.find((b) => b.id === i.bookingId) || {}).code}</td>
              <td class="mut">${tanggal(i.due)}</td>
              <td class="r cell-strong">${money(i.total)}</td>
              <td class="r" style="color:var(--emerald-700);font-weight:700">${money(tp)}</td>
              <td>${badge(i.status)}</td>
            </tr>`;
          }).join(""))}
      </div>

      <div class="card mt6">
        <div class="card-head"><div><h3>Bukti pembayaran & rekonsiliasi</h3><p>Rekonsiliasi booking ber-agen otomatis menumbuhkan akrual komisi (ADR-009). Coba klik!</p></div></div>
        ${tbl([{ t: "Receipt" }, { t: "Booking / Invoice" }, { t: "Kanal" }, { t: "Nominal", r: true }, { t: "Status" }, { t: "Aksi", r: true }],
          state.receipts.map((r) => {
            const b = state.bookings.find((x) => x.id === r.bookingId);
            const iv = r.invoiceId ? inv(r.invoiceId) : null;
            let aksi = '<span class="mut">Status final</span>';
            if (r.status === "pending_reconciliation")
              aksi = `<button class="btn btn-emerald btn-sm" data-action="r-rec" data-id="${r.id}">Rekonsiliasi</button> <button class="btn btn-danger btn-sm" data-action="r-exc" data-id="${r.id}">Eksepsi</button>`;
            else if (r.status === "exception")
              aksi = `<button class="btn btn-emerald btn-sm" data-action="r-rec" data-id="${r.id}">Rekonsiliasi</button>`;
            else if (r.status === "reconciled")
              aksi = `<button class="btn btn-danger btn-sm" data-action="r-rev" data-id="${r.id}">Reversal</button>`
                + `<div style="display:flex;flex-direction:column;gap:5px;align-items:flex-end;margin-top:5px">`
                + `<div style="display:flex;gap:4px"><input id="rp-amt-${r.id}" placeholder="nominal parsial" style="border:1px solid var(--slate-300);border-radius:8px;padding:4px 7px;font-size:11px;width:110px"/><input id="rp-cno-${r.id}" type="number" min="1" placeholder="cic ke" style="border:1px solid var(--slate-300);border-radius:8px;padding:4px 7px;font-size:11px;width:56px"/><span class="mut" style="font-size:10px">/</span><input id="rp-cto-${r.id}" type="number" min="1" placeholder="total" style="border:1px solid var(--slate-300);border-radius:8px;padding:4px 7px;font-size:11px;width:50px"/><button class="btn btn-ghost btn-sm" data-action="r-ref-p" data-id="${r.id}">Parsial</button></div>`
                + `<div style="display:flex;gap:4px"><input id="rp-al-${r.id}" placeholder="alasan refund penuh…" style="border:1px solid var(--slate-300);border-radius:8px;padding:4px 7px;font-size:11px;width:150px"/><button class="btn btn-ghost btn-sm" data-action="r-ref-f" data-id="${r.id}">Refund Penuh</button></div></div>`;
            return `<tr>
              <td><div class="cell-num">${r.number}</div>${r.ref ? `<div class="cell-sub mono">${r.ref}</div>` : ""}${r.note && r.status === "exception" ? `<div class="cell-sub" style="color:var(--rose-600);font-style:italic">${r.note}</div>` : ""}</td>
              <td><div class="cell-num">${b.code}</div><div class="cell-sub">${iv ? iv.number : "tanpa invoice"}</div></td>
              <td class="mut">${r.channel.replace("_", " ")}</td>
              <td class="r cell-strong">${money(r.amount)}</td>
              <td>${badge(r.status)}</td>
              <td><div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">${aksi}</div></td>
            </tr>`;
          }).join(""))}
      </div>

      <div class="card mt6">
        <div class="card-head"><div><h3>Refund dana — pipeline persetujuan (Batch 4, ADR-011)</h3><p>Ajukan → <b>Direktur (L1)</b> → <b>Finance (L2)</b> → Finance proses dana. Refund parsial bisa dicicil & tidak membatalkan komisi; refund penuh membalik seluruh alokasi + komisi.</p></div></div>
        ${tbl([{ t: "Refund" }, { t: "Receipt / Booking" }, { t: "Jenis" }, { t: "Nominal", r: true }, { t: "Persetujuan" }, { t: "Status" }, { t: "Aksi", r: true }],
          state.refunds.map((rf) => {
            const b = state.bookings.find((x) => x.id === rf.bookingId);
            const r = rcp(rf.receiptId);
            const jenis = rf.kind === "partial"
              ? `<span style="color:var(--amber-700);font-weight:700">Parsial · cicilan ${rf.cicilanNo}/${rf.cicilanTotal}</span>`
              : `<span style="color:var(--rose-700);font-weight:700">Penuh</span>`;
            let aksi = "";
            if (rf.status === "pending")
              aksi = `<button class="btn btn-primary btn-sm" data-action="rf-l1" data-id="${rf.id}">Setujui L1 (Direktur)</button> <button class="btn btn-ghost btn-sm" data-action="rf-can" data-id="${rf.id}">Batalkan</button>`;
            else if (rf.status === "approved_l1")
              aksi = `<button class="btn btn-primary btn-sm" data-action="rf-l2" data-id="${rf.id}">Setujui L2 (Finance)</button> <button class="btn btn-ghost btn-sm" data-action="rf-can" data-id="${rf.id}">Batalkan</button>`;
            else if (rf.status === "approved_l2")
              aksi = `<button class="btn btn-emerald btn-sm" data-action="rf-pro" data-id="${rf.id}">Proses Dana</button>`;
            else if (rf.status === "processed") aksi = `<span class="mut">Diproses ${rf.journalRef || ""}</span>`;
            else aksi = `<span class="mut">Dibatalkan</span>`;
            return `<tr>
              <td><div class="cell-num">${rf.number}</div><div class="cell-sub">diminta ${rf.requestedBy}</div></td>
              <td><div class="cell-num">${r.number}</div><div class="cell-sub">${b.code}</div></td>
              <td>${jenis}</td>
              <td class="r cell-strong">${money(rf.amount)}</td>
              <td class="mut" style="font-size:11px">L1: ${rf.approvedBy1 || "—"}<br/>L2: ${rf.approvedBy2 || "—"}</td>
              <td>${badge(rf.status)}</td>
              <td><div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">${aksi}</div></td>
            </tr>`;
          }).join(""))}
      </div>
      <p class="foot-note">Coba alur Batch 4: ① ganti peran ke <b>Direktur</b> → <b>Setujui L1</b> RFD-2026-0001; ② kembali ke <b>Finance</b> → <b>Setujui L2</b> lalu <b>Proses Dana</b> RFD-2026-0002 (parsial Rp20 jt cicilan 1/2 — receipt tetap terekonsiliasi, komisi tidak dibatalkan); ③ rekonsiliasi RCP-2026-0008 (agen tiered AG-004) → komisi tingkatan Gold lahir; ④ cek <b>Pajak</b> setelah payout & <b>Laporan</b> → neraca tetap seimbang.</p>`;
  }

  function renderKomisi() {
    const aktif = state.commissions.filter((k) => k.status !== "cancelled");
    const utang = aktif.filter((k) => k.status === "accrued").reduce((s, k) => s + k.amount, 0);
    const dibayar = aktif.filter((k) => k.status === "paid").reduce((s, k) => s + k.amount, 0);
    const pajakTotal = aktif.reduce((s, k) => s + Math.round(k.amount * (agent(k.agentId).taxBps || 0) / 10000), 0);
    const tierOf = (agentId, kum) => [...(state.tiers || [])].sort((x, y) => y.min - x.min).find((t) => kum >= t.min) || null;
    const ring = state.agents.map((a) => {
      const ks = state.commissions.filter((k) => k.agentId === a.id && k.status !== "cancelled");
      const kum = ks.reduce((s, k) => s + k.basis, 0);
      const t = tierOf(a.id, kum);
      const pct = a.target ? Math.min(100, Math.round((kum / a.target) * 100)) : null;
      return `<tr>
        <td><div class="cell-strong">${a.name}</div><div class="cell-sub mono">${a.code}${a.status !== "aktif" ? " · nonaktif" : ""}</div></td>
        <td class="mut">${a.mode === "rate_bps" ? (a.rateBps / 100).toLocaleString("id-ID") + "% dari nilai terekonsiliasi" : a.mode === "fixed" ? "Nominal tetap per jamaah" : "Tingkatan bertingkat (kumulatif penjualan)"}${a.mode === "tiered" && t ? ` <span class="badge b-violet">${t.name} · ${(t.rateBps / 100).toLocaleString("id-ID")}%</span>` : ""}</td>
        <td class="r cell-strong">${money(kum)}</td>
        <td>${a.target ? `<div style="min-width:150px"><div class="mut" style="font-size:11px">${pct}% dari ${money(a.target)}</div><div style="height:7px;border-radius:99px;background:var(--slate-200);margin-top:4px"><div style="height:7px;border-radius:99px;background:${kum >= a.target ? "var(--emerald-500)" : "var(--pine-500)"};width:${pct}%"></div></div></div>` : '<span class="mut">tanpa target</span>'}</td>
        <td class="r" style="color:var(--amber-800);font-weight:700">${money(ks.filter((k) => k.status === "accrued").reduce((s, k) => s + k.amount, 0))}</td>
        <td class="r" style="color:var(--emerald-700);font-weight:700">${money(ks.filter((k) => k.status === "paid").reduce((s, k) => s + k.amount, 0))}</td>
      </tr>`;
    }).join("");
    return `
      ${pageHead("Komisi Agen (Batch 3 + 4)", "Akrual otomatis saat rekonsiliasi — rate, tetap, atau tingkatan bertingkat. Payout memotong PPh 23; slip komisi siap cetak. Reversal/refund penuh membatalkan komisi beserta jurnalnya.")}
      <div class="kpis">
        ${kpi("komisi", "gold", "Utang komisi (akrual)", money(utang), `${aktif.filter((k) => k.status === "accrued").length} komisi menunggu payout`)}
        ${kpi("cek", "emerald", "Komisi dibayar (bruto)", money(dibayar), "Netto dikas ke agen setelah PPh 23")}
        ${kpi("pajak", "rose", "PPh 23 dipotong", money(pajakTotal), "Masuk akun utang pajak 2-2300")}
        ${kpi("jamaah", "navy", "Agen aktif", state.agents.filter((a) => a.status === "aktif").length, `${state.agents.length} agen terdaftar`)}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Ringkasan per agen — target &amp; tingkatan (Batch 4)</h3><p>Kumulatif = penjualan terekonsiliasi tahun berjalan. Tingkat tertinggi yang tercapai menentukan rate agen tiered.</p></div></div>
        ${tbl([{ t: "Agen" }, { t: "Mode komisi" }, { t: "Kumulatif", r: true }, { t: "Target & tingkatan" }, { t: "Akrual", r: true }, { t: "Dibayar", r: true }], ring)}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Daftar komisi</h3><p>Coba <b>Bayar</b> dengan referensi transfer — jurnal payout otomatis diposting dengan potongan PPh 23. Klik <b>Slip</b> untuk melihat slip komisi.</p></div></div>
        ${tbl([{ t: "Komisi" }, { t: "Agen" }, { t: "Booking / Receipt" }, { t: "Basis", r: true }, { t: "Komisi", r: true }, { t: "Status" }, { t: "Aksi", r: true }],
          state.commissions.map((k) => {
            const a = agent(k.agentId);
            const b = state.bookings.find((x) => x.id === k.bookingId);
            const r = k.receiptId ? rcp(k.receiptId) : null;
            const pajak = Math.round(k.amount * (a.taxBps || 0) / 10000);
            const aksi = k.status === "accrued"
              ? `<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">
                  <div style="display:flex;gap:6px"><input id="pay-ref-${k.id}" placeholder="ref transfer…" style="border:1px solid var(--slate-300);border-radius:8px;padding:5px 8px;font-size:12px;width:120px"/> <button class="btn btn-emerald btn-sm" data-action="k-pay" data-id="${k.id}">Bayar</button></div>
                  <div style="display:flex;gap:6px"><button class="btn btn-danger btn-sm" data-action="k-can" data-id="${k.id}">Batal</button> <button class="btn btn-ghost btn-sm" data-action="k-slip" data-id="${k.id}">Slip</button></div>
                </div>`
              : k.status === "paid"
                ? `<button class="btn btn-ghost btn-sm" data-action="k-slip" data-id="${k.id}">Slip</button><div class="mut" style="margin-top:4px">${k.journalRef || ""}</div>`
                : `<span class="mut">Dibatalkan</span>`;
            return `<tr>
              <td><div class="cell-num">${k.number}</div><div class="cell-sub">akrual ${tanggal(k.accrualAt)}${k.rateBps ? " · " + (k.rateBps / 100).toLocaleString("id-ID") + "%" : ""}${k.tierName ? " · <b>" + k.tierName + "</b>" : ""}${a.taxBps ? " · PPh " + (a.taxBps / 100).toLocaleString("id-ID") + "%" : ""}</div></td>
              <td><div class="cell-strong">${a.name}</div><div class="cell-sub mono">${a.code}</div></td>
              <td><div class="cell-num">${b.code}</div><div class="cell-sub">${r ? r.number : "—"}</div></td>
              <td class="r mut">${money(k.basis)}</td>
              <td class="r cell-strong">${money(k.amount)}${pajak ? `<div class="cell-sub">netto ${money(k.amount - pajak)}</div>` : ""}</td>
              <td>${badge(k.status)}${k.status === "paid" && k.payoutRef ? `<div class="cell-sub mono">${k.payoutRef}</div>` : ""}</td>
              <td>${aksi}</td>
            </tr>`;
          }).join(""))}
      </div>
      <p class="foot-note">Kontrol aktif: komisi hanya akrual dari penerimaan terekonsiliasi; payout & pembatalan selalu double-entry (payout: DR Utang Komisi bruto / CR Kas netto / CR Utang PPh 23) — neraca saldo tidak pernah timpang.</p>`;
  }

  function renderPajak() {
    const tahun = 2026;
    const bukti = state.commissions.filter((k) => k.status === "paid").map((k) => {
      const a = agent(k.agentId);
      const pajak = Math.round(k.amount * (a.taxBps || 0) / 10000);
      return { ...k, agentName: a.name, agentCode: a.code, taxBps: a.taxBps || 0, pajak, netto: k.amount - pajak };
    });
    const bruto = bukti.reduce((s, k) => s + k.amount, 0);
    const pajak = bukti.reduce((s, k) => s + k.pajak, 0);
    const perBulan = new Map();
    for (const k of bukti) {
      const m = (k.paidAt || k.accrualAt || "2026-12").slice(0, 7);
      perBulan.set(m, (perBulan.get(m) || 0) + k.pajak);
    }
    const bulanNama = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    return `
      ${pageHead("Pajak — Bukti Potong PPh 23", "Rekap potongan PPh 23 atas payout komisi agen (Batch 4, ADR-012). Pajak masuk akun 2-2300 saat payout; penyetoran ke kas negara menjadi tanggung jawab tenant.")}
      <div class="kpis">
        ${kpi("pajak", "navy", "Bukti potong " + tahun, bukti.length, "Komisi berstatus dibayar")}
        ${kpi("komisi", "gold", "Komisi bruto", money(bruto), "Dasar pemotongan pajak")}
        ${kpi("pajak", "rose", "PPh 23 dipotong", money(pajak), "Kewajiban setor ke kas negara")}
        ${kpi("cek", "emerald", "Netto dibayarkan", money(bruto - pajak), "Diterima agen setelah pajak")}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Rekap bulanan ${tahun}</h3><p>Dasar penyusunan SPT Masa PPh 23 (demo — bukan format SPT resmi).</p></div></div>
        ${bukti.length === 0 ? '<div class="mut" style="padding:20px">Belum ada payout komisi — bukti potong lahir otomatis setiap komisi dibayar.</div>' : tbl([{ t: "Masa pajak" }, { t: "PPh 23 dipotong", r: true }], [...perBulan.entries()].map(([m, v]) => {
          const [y, mo] = m.split("-");
          return `<tr><td class="cell-strong">${bulanNama[Number(mo) - 1]} ${y}</td><td class="r cell-strong" style="color:var(--rose-700)">${money(v)}</td></tr>`;
        }).join(""))}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Daftar bukti potong</h3><p>Satu baris per payout — nomor mengikuti nomor komisi (KMS).</p></div></div>
        ${bukti.length === 0 ? '<div class="mut" style="padding:20px">Belum ada bukti potong.</div>' : tbl([{ t: "Bukti" }, { t: "Agen" }, { t: "Dibayar" }, { t: "Bruto", r: true }, { t: "Tarif" }, { t: "PPh 23", r: true }, { t: "Netto", r: true }], bukti.map((k) => `<tr>
          <td><div class="cell-num">${k.number}</div><div class="cell-sub">jurnal ${k.journalRef || "—"}</div></td>
          <td><div class="cell-strong">${k.agentName}</div><div class="cell-sub mono">${k.agentCode}</div></td>
          <td class="mut">${tanggal(k.paidAt)}</td>
          <td class="r">${money(k.amount)}</td>
          <td class="mut">${(k.taxBps / 100).toLocaleString("id-ID")}%</td>
          <td class="r" style="color:var(--rose-700);font-weight:700">${money(k.pajak)}</td>
          <td class="r" style="color:var(--emerald-700);font-weight:700">${money(k.netto)}</td>
        </tr>`).join(""))}
      </div>
      <p class="foot-note">Tarif per agen dikonfigurasi pada data agen (bps; default 200 = 2% atas bruto komisi). Untuk kewajiban final/lainnya, konsultasikan dengan konsultan pajak.</p>`;
  }

  function renderAnalitik() {
    const bulanNama = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const bulanKeys = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(2026, 11 - i, 1); // basis demo: Desember 2026
      bulanKeys.push({ key: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), label: bulanNama[d.getMonth()] + " " + String(d.getFullYear()).slice(2) });
    }
    const perBulan = bulanKeys.map(({ key, label }) => ({
      label,
      total: state.receipts.filter((r) => r.status === "reconciled" && (r.received || "").slice(0, 7) === key).reduce((s, r) => s + r.amount, 0),
    }));
    const maxB = Math.max(...perBulan.map((b) => b.total), 1);
    const funnel = [
      { label: "Lead baru masuk", n: state.leads.length, tone: "sky" },
      { label: "Dihubungi", n: state.leads.filter((l) => ["dihubungi", "kualifikasi", "konversi"].includes(l.status)).length, tone: "indigo" },
      { label: "Kualifikasi", n: state.leads.filter((l) => ["kualifikasi", "konversi"].includes(l.status)).length, tone: "violet" },
      { label: "Konversi (jadi jamaah)", n: state.leads.filter((l) => l.status === "konversi").length, tone: "emerald" },
    ];
    const konversi = funnel[0].n ? Math.round((funnel[3].n / funnel[0].n) * 100) : 0;
    const depsAktif = state.departures.filter((d) => ["open", "closed"].includes(d.status));
    const totalKursi = state.departures.reduce((s, d) => s + d.capacity, 0);
    const totalIsi = state.departures.reduce((s, d) => s + d.reserved, 0);
    const okupansi = totalKursi ? Math.round((totalIsi / totalKursi) * 100) : 0;
    const bebanKomisi = state.commissions.filter((k) => k.status !== "cancelled").reduce((s, k) => s + k.amount, 0);
    const revYtd = state.receipts.filter((r) => r.status === "reconciled").reduce((s, r) => s + r.amount, 0);
    const rasio = revYtd ? (Math.round((bebanKomisi / revYtd) * 1000) / 10) : 0;
    const perAgen = state.agents.map((a) => ({
      nama: a.name, kum: state.commissions.filter((k) => k.agentId === a.id && k.status !== "cancelled").reduce((s, k) => s + k.basis, 0), target: a.target || 0,
    })).sort((x, y) => y.kum - x.kum);
    const bar = (v, max, tone) => `<div style="height:8px;border-radius:99px;background:var(--slate-200)"><div style="height:8px;border-radius:99px;background:var(--${tone}-500);width:${Math.max(2, Math.round((v / max) * 100))}%"></div></div>`;
    return `
      ${pageHead("Analitik (Batch 4 — fondasi P20)", "Agregat deskriptif dari data domain yang sama dengan jurnal/audit — tanpa prediksi AI sampai data pilot riil tersedia.")}
      <div class="kpis">
        ${kpi("uang", "emerald", "Penerimaan terekonsiliasi", money(revYtd), state.receipts.filter((r) => r.status === "reconciled").length + " receipt terekonsiliasi")}
        ${kpi("leads", "navy", "Konversi lead", konversi + "%", funnel[3].n + " konversi dari " + funnel[0].n + " lead")}
        ${kpi("kalender", "gold", "Okupansi keberangkatan", okupansi + "%", totalIsi + "/" + totalKursi + " kursi terisi")}
        ${kpi("komisi", "rose", "Rasio beban komisi", rasio + "%", "Beban komisi vs revenue terekonsiliasi")}
      </div>
      <div class="grid2 mt6">
        <div class="card">
          <div class="card-head"><div><h3>Penerimaan terekonsiliasi — 6 bulan terakhir</h3><p>Dari receipt berstatus terekonsiliasi (kas masuk terverifikasi).</p></div></div>
          <div style="padding:18px 20px">
            <div style="display:flex;align-items:flex-end;gap:12px;height:150px">
              ${perBulan.map((b) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;min-width:0"><span class="mut" style="font-size:10px;font-weight:700">${b.total > 0 ? money(b.total) : "—"}</span><div style="width:100%;max-width:56px;display:flex;align-items:flex-end;justify-content:center"><div style="width:100%;height:${Math.max(4, Math.round((b.total / maxB) * 110))}px;border-radius:8px 8px 0 0;background:linear-gradient(to top,var(--pine-700),var(--pine-500))" title="${b.label}"></div></div><span class="mut" style="font-size:10px">${b.label}</span></div>`).join("")}
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><h3>Funnel CRM — lead menjadi jamaah</h3><p>Status lead saat ini (state machine CRM).</p></div></div>
          <div style="padding:18px 20px;display:flex;flex-direction:column;gap:12px">
            ${funnel.map((f) => `<div><div style="display:flex;justify-content:space-between;font-size:12px"><span class="mut">${f.label}</span><b>${f.n}</b></div><div style="margin-top:4px">${bar(f.n, funnel[0].n, f.tone)}</div></div>`).join("")}
            <div class="mut" style="font-size:11px">Tingkat konversi keseluruhan: ${konversi}% dari seluruh lead masuk.</div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><h3>Okupansi per keberangkatan aktif</h3><p>Kursi ter-reserve dibanding kapasitas (anti-oversell aktif).</p></div></div>
          <div style="padding:18px 20px;display:flex;flex-direction:column;gap:12px">
            ${depsAktif.map((d) => `<div><div style="display:flex;justify-content:space-between;font-size:12px"><span class="mut">${d.code} · ${pkg(d).name}</span><b>${d.reserved}/${d.capacity}</b></div><div style="margin-top:4px">${bar(d.reserved, d.capacity, d.reserved >= d.capacity ? "emerald" : d.reserved / d.capacity > 0.7 ? "gold" : "navy")}</div></div>`).join("")}
          </div>
        </div>
        <div class="card">
          <div class="card-head"><div><h3>Top agen (kumulatif terekonsiliasi)</h3><p>Basis komisi aktif per agen — dibanding target tahunan.</p></div></div>
          <div style="padding:18px 20px;display:flex;flex-direction:column;gap:12px">
            ${perAgen.map((a) => `<div><div style="display:flex;justify-content:space-between;font-size:12px"><span class="mut">${a.nama}</span><b>${money(a.kum)}${a.target ? " / " + money(a.target) : ""}</b></div><div style="margin-top:4px">${bar(a.kum, a.target ? Math.max(a.target, a.kum) : Math.max(...perAgen.map((x) => x.kum), 1), a.target && a.kum >= a.target ? "emerald" : "violet")}</div></div>`).join("")}
          </div>
        </div>
      </div>
      <p class="foot-note">Batasan demo: angka diambil langsung dari tabel domain (receipt, lead, departure, commission) — tidak ada angka ganda atau estimasi. Analitik prediktif/AI sengaja ditunda sampai data pilot riil tersedia (P20).</p>`;
  }

  function neraca() {
    const map = new Map();
    for (const e of state.journal) for (const l of e.lines) {
      const cur = map.get(l.a) || { n: l.n, d: 0, k: 0 };
      cur.d += l.d; cur.k += l.k;
      map.set(l.a, cur);
    }
    return [...map.entries()].sort((x, y) => x[0].localeCompare(y[0]));
  }

  function renderLaporan() {
    const rows = neraca();
    let td = 0, tk = 0;
    for (const [, v] of rows) { td += v.d; tk += v.k; }
    const jrnTerbaru = state.journal.slice(-6).reverse();
    return `
      ${pageHead("Laporan", "Neraca saldo & buku jurnal — dihitung live dari baris jurnal. Batch 2 + 3 memastikan setiap aksi tetap berimbang.")}
      <div class="card">
        <div class="card-head">
          <div><h3>Neraca saldo (trial balance)</h3><p>Konstruksi double-entry menjamin TOTAL D−K = 0.</p></div>
          <button class="btn btn-ghost btn-sm" data-action="csv">Ekspor CSV</button>
        </div>
        ${tbl([{ t: "Kode Akun" }, { t: "Nama Akun" }, { t: "Total Debit", r: true }, { t: "Total Kredit", r: true }, { t: "Saldo (D−K)", r: true }],
          rows.map(([kode, v]) => `<tr>
            <td class="cell-num">${kode}</td><td class="cell-strong">${v.n}</td>
            <td class="r mono">${money(v.d)}</td><td class="r mono">${money(v.k)}</td>
            <td class="r mono">${money(v.d - v.k)}</td></tr>`).join("") +
          `<tr><td></td><td class="cell-strong">TOTAL</td><td class="r mono cell-strong">${money(td)}</td><td class="r mono cell-strong">${money(tk)}</td><td class="r"><span class="badge b-emerald">${td - tk === 0 ? "SEIMBANG ✓" : "TIDAK SEIMBANG!"}</span></td></tr>`)}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Buku jurnal — 6 entry terakhir</h3><p>Posting immutable: koreksi hanya lewat entry pembalik (ADR-007).</p></div></div>
        <div style="padding:16px 20px">
          ${jrnTerbaru.map((e) => `<div class="jrn"><b>${e.no}</b> <span class="badge b-${TONE[e.source] || "slate"}" style="margin-left:8px">${LABEL[e.source] || e.source}</span>
            <div class="mut" style="margin-top:3px">${e.memo}</div>
            ${e.lines.map((l) => `<div class="jl"><span>${l.a} · ${l.n}</span><span>D ${rupiah(l.d)} / K ${rupiah(l.k)}</span></div>`).join("")}
          </div>`).join("")}
        </div>
      </div>`;
  }

  /* ---------- Batch 4.5: Mesin Diferensiasi ---------- */
  const SUP_NEXT = { dipesan: ["dikonfirmasi", "dibatalkan"], dikonfirmasi: ["terpenuhi", "bermasalah", "dibatalkan"], bermasalah: ["terpenuhi", "dibatalkan"], terpenuhi: [], dibatalkan: [] };
  const CASE_NEXT = { terbuka: ["ditangani", "eskalasi", "ditutup"], ditangani: ["eskalasi", "selesai"], eskalasi: ["ditangani", "selesai"], selesai: ["ditutup"], ditutup: [] };
  const _DAMPAK = { // pemetaan dampak kebijakan (referensi dokumentasi kebijakan)
    dokumen_jamaah: "Checklist dokumen jamaah, verifikasi paspor/visa, gate keberangkatan",
    operasional: "Checklist readiness, gate H-minus, manifest & rooming",
    keuangan: "Alur invoice/pembayaran, rekonsiliasi & jurnal, laporan pajak",
    privasi: "Formulir consent, retensi vault, ekspor data jamaah",
    pemasaran: "Template broadcast, suppression list, atribusi kampanye",
  };
  const JUR = { id: "Indonesia", sa: "Arab Saudi", global: "Global" };
  const KAT = { dokumen_jamaah: "Dokumen Jamaah", operasional: "Operasional", keuangan: "Keuangan", privasi: "Privasi & Data", pemasaran: "Pemasaran" };
  function statusKebijakan(p, today) {
    if (p.statusSim === "dicabut") return { code: "dicabut", tone: "slate" };
    const T = today || new Date("2026-12-18");
    if (p.until && T > new Date(p.until)) return { code: "kedaluwarsa", tone: "rose" };
    if (T < new Date(p.from)) return { code: "akan_berlaku", tone: "sky" };
    if (p.review && T > new Date(p.review)) return { code: "perlu_review", tone: "amber" };
    return { code: "berlaku", tone: "emerald" };
  }
  function slaPemasok(supplierId) {
    const orders = state.supplierOrders.filter((o) => o.supplierId === supplierId && o.status !== "dibatalkan");
    const ful = orders.filter((o) => o.status === "terpenuhi");
    const dis = orders.filter((o) => o.status === "bermasalah");
    const sampel = ful.length + dis.length;
    return { ful: ful.length, dis: dis.length, sampel, skor: sampel >= 3 ? Math.round((ful.length / sampel) * 100) : null };
  }

  function renderPemasok() {
    const konsentrasi = state.suppliers.map((s) => {
      const nilai = state.supplierOrders.filter((o) => o.supplierId === s.id && !["dibatalkan", "terpenuhi"].includes(o.status)).reduce((s2, o) => s2 + o.amount * o.rate, 0);
      return { s, nilai };
    }).filter((x) => x.nilai > 0).sort((a, b) => b.nilai - a.nilai);
    const totalK = konsentrasi.reduce((s, x) => s + x.nilai, 0);
    return `
      ${pageHead("Pemasok & Keandalan Layanan", "Skor SLA hanya dari pemenuhan/dispute terdokumentasi (sampel ≥ 3). Nilai komitmen memakai kurs lock saat PO dibuat (ADR-014).")}
      <div class="card">
        <div class="card-head"><div><h3>Daftar pemasok</h3><p>Coba "Simulasi telat" — read-only, menunjukkan pesanan mana yang kritis terhadap tenggat keberangkatan.</p></div></div>
        ${tbl([{ t: "Pemasok" }, { t: "Kategori" }, { t: "SLA" }, { t: "Rekam" }, { t: "Simulasi", r: true }],
          state.suppliers.map((s) => {
            const sla = slaPemasok(s.id);
            return `<tr>
              <td><div class="cell-strong">${s.name}</div><div class="cell-sub mono">${s.code} · ${s.contact} · ${s.phone}</div></td>
              <td class="mut">${s.category}</td>
              <td>${sla.skor !== null ? `<span class="badge b-${sla.skor >= 90 ? "emerald" : sla.skor >= 70 ? "amber" : "rose"}">SLA ${sla.skor}%</span>` : '<span class="badge b-slate">ditahan (sampel ' + sla.sampel + ' &lt; 3)</span>'}</td>
              <td class="mut">${sla.ful} terpenuhi · ${sla.dis} bermasalah</td>
              <td><div style="display:flex;gap:4px;justify-content:flex-end"><input id="sim-hari-${s.id}" type="number" min="1" max="30" value="2" style="border:1px solid var(--slate-300);border-radius:8px;padding:4px 7px;font-size:11px;width:52px"/><button class="btn btn-ghost btn-sm" data-action="po-sim" data-id="${s.id}">Sim telat</button></div></td>
            </tr>`;
          }).join(""))}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Pesanan layanan (PO)</h3><p>Terpenuhi WAJIB bukti — server/demo menolak tanpa catatan pemenuhan.</p></div></div>
        ${tbl([{ t: "PO" }, { t: "Layanan" }, { t: "Nilai (kurs lock)" }, { t: "Janji" }, { t: "Status" }, { t: "Aksi", r: true }],
          state.supplierOrders.map((o) => {
            const s = state.suppliers.find((x) => x.id === o.supplierId);
            const next = SUP_NEXT[o.status] || [];
            return `<tr>
              <td class="mono cell-strong">${o.no}<div class="cell-sub mut">${s ? s.name : ""}${o.depCode ? " · " + o.depCode : ""}</div></td>
              <td class="mut">${o.desc}</td>
              <td class="mono mut">${canMoney() ? o.amount.toLocaleString("id-ID") + " " + o.currency + " × " + o.rate.toLocaleString("id-ID") + " = " + rupiah(o.amount * o.rate) : "••••••"}</td>
              <td class="mut">${tanggal(o.promised)}${o.fulfilled ? `<div class="cell-sub">dipenuhi ${tanggal(o.fulfilled)}</div>` : ""}</td>
              <td>${badge(o.status)}${o.evidence ? `<div class="cell-sub" style="color:var(--emerald-700)">bukti: ${o.evidence}</div>` : ""}</td>
              <td><div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">
                ${next.map((n) => `<button class="btn btn-sm ${n === "terpenuhi" ? "btn-emerald" : n === "bermasalah" || n === "dibatalkan" ? "btn-danger" : "btn-ghost"}" data-action="po-status" data-id="${o.id}" data-to="${n}">→ ${LABEL[n]}</button>`).join("") || '<span class="mut">Final</span>'}
              </div></td>
            </tr>`;
          }).join(""))}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Konsentrasi risiko</h3><p>Pangsa komitmen aktif (IDR) per pemasok — &gt; 50% = siapkan cadangan.</p></div></div>
        ${konsentrasi.length ? `<div style="padding:6px 18px 16px">${konsentrasi.map((x) => {
          const pct = Math.round((x.nilai / totalK) * 100);
          return `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:12px"><b>${x.s.name}</b><span class="mut">${pct}% · ${rupiah(x.nilai)}</span></div><div class="progress ${pct > 50 ? "rose" : pct > 30 ? "warn" : ""}" style="margin-top:4px"><i style="width:${Math.min(100, pct)}%"></i></div></div>`;
        }).join("")}</div>` : '<p class="mut" style="padding:0 18px 16px">Belum ada komitmen aktif.</p>'}
      </div>`;
  }

  function renderKasus() {
    const URUT = { kritis: 0, tinggi: 1, sedang: 2, rendah: 3 };
    const sorted = [...state.cases].sort((a, b) => (URUT[a.priority] ?? 4) - (URUT[b.priority] ?? 4));
    return `
      ${pageHead("Kasus & Bukti Penyelesaian", "Insiden, komplain, dispute pemasok — append-only dengan bukti, pelaku, waktu. Penutupan wajib resolusi (ADR-015).")}
      ${sorted.map((k) => `
      <div class="card" style="margin-bottom:14px">
        <div class="card-head"><div><h3><span class="mono mut" style="font-size:12px">${k.no}</span> ${k.title}</h3>
        <p>${badge(k.priority)} ${badge(k.status)} <span class="badge b-slate" style="text-transform:none">${k.type.replace(/_/g, " ")}</span> <span class="mut">pemilik: ${k.owner} · dibuka ${k.opened}</span></p></div></div>
        ${k.resolution ? `<div style="margin:10px 18px 0;padding:10px 12px;background:var(--emerald-50, #ecfdf5);border:1px solid #a7f3d0;border-radius:10px;font-size:12px;font-weight:600;color:#065f46">resolusi: ${k.resolution}</div>` : ""}
        <div style="padding:12px 18px 6px">
          ${k.updates.map((u) => `<div style="background:var(--slate-50,#f8fafc);border-radius:10px;padding:8px 12px;margin-bottom:6px;font-size:12px">
            <div>${u.note}</div>
            <div class="mut" style="font-size:10.5px;margin-top:2px">${u.by} (${u.role}) · ${u.date}${u.evidence ? " · bukti: " + u.evidence : ""}</div>
          </div>`).join("")}
        </div>
        ${k.status !== "ditutup" ? `<div style="display:flex;gap:6px;padding:6px 18px 14px;flex-wrap:wrap;align-items:center">
          <input id="kasus-note-${k.id}" placeholder="pembaruan penanganan…" style="border:1px solid var(--slate-300);border-radius:8px;padding:5px 9px;font-size:12px;flex:1;min-width:160px"/>
          <input id="kasus-bukti-${k.id}" placeholder="bukti (opsional)" style="border:1px solid var(--slate-300);border-radius:8px;padding:5px 9px;font-size:12px;width:150px"/>
          <button class="btn btn-ghost btn-sm" data-action="kasus-note" data-id="${k.id}">Catat</button>
          ${(CASE_NEXT[k.status] || []).map((n) => `<button class="btn btn-sm ${n === "selesai" || n === "ditutup" ? "btn-emerald" : n === "eskalasi" ? "btn-danger" : "btn-ghost"}" data-action="kasus-status" data-id="${k.id}" data-to="${n}">→ ${LABEL[n]}</button>`).join("")}
        </div>` : ""}
      </div>`).join("")}
      <p class="foot-note">Sistem tidak memutuskan ganti rugi — keputusan tetap manusia berwenang; sistem menjaga jejak buktinya.</p>`;
  }

  function renderProyeksi() {
    // 13 minggu dari Senin ini — deterministik dari invoice & PO (cermin src/lib/proyeksi.ts)
    const today = new Date("2026-12-18");
    const senin = new Date(today); senin.setDate(senin.getDate() - ((senin.getDay() + 6) % 7));
    const sisaInv = state.invoices.filter((i) => ["issued", "partially_paid", "overdue"].includes(i.status))
      .map((i) => ({ due: i.due, sisa: Math.max(0, i.total - allocActive(i.id)) }));
    const komitmen = state.supplierOrders.filter((o) => !["dibatalkan", "terpenuhi"].includes(o.status) && o.promised)
      .map((o) => ({ promised: o.promised, idr: o.amount * o.rate }));
    const kasAwal = state.receipts.filter((r) => r.status === "reconciled").reduce((s, r) => s + r.amount, 0);
    const weeks = [];
    let cum = kasAwal, tin = 0, tout = 0;
    for (let w = 0; w < 13; w++) {
      const a = new Date(senin.getTime() + w * 7 * 864e5), b = new Date(a.getTime() + 7 * 864e5);
      const inF = sisaInv.filter((x) => x.due && new Date(x.due) >= a && new Date(x.due) < b).reduce((s, x) => s + x.sisa, 0);
      const outF = komitmen.filter((x) => new Date(x.promised) >= a && new Date(x.promised) < b).reduce((s, x) => s + x.idr, 0);
      cum += inF - outF; tin += inF; tout += outF;
      const fmt = (d) => `${d.getDate()} ${bulan[d.getMonth()]}`;
      weeks.push({ label: `W${w + 1} · ${fmt(a)}–${fmt(new Date(b.getTime() - 864e5))}`, inF, outF, net: inF - outF, cum });
    }
    const maxAbs = Math.max(...weeks.map((x) => Math.max(x.inF, x.outF)), 1);
    const defisit = weeks.filter((x) => x.cum < 0).length;
    return `
      ${pageHead("Proyeksi Kas 13 Minggu", "Deterministik dari invoice jatuh tempo + komitmen pemasok (kurs lock) — dengan asumsi eksplisit. Alat bantu rencana, bukan janji arus kas.")}
      <div class="kpis" style="grid-template-columns:repeat(4,1fr)">
        ${kpi("uang", "navy", "Saldo awal (kas terekonsiliasi)", money(kasAwal), "Tanpa dana titipan jamaah")}
        ${kpi("chart", "emerald", "Inflow 13 minggu", money(tin), "Sisa tagihan per jatuh tempo")}
        ${kpi("paket", "rose", "Outflow 13 minggu", money(tout), "Komitmen PO per tanggal janji")}
        ${kpi("jam", cum < 0 ? "rose" : "gold", "Proyeksi akhir", money(cum), defisit ? `${defisit} minggu defisit kumulatif` : "Tidak ada defisit kumulatif")}
      </div>
      ${defisit ? `<div class="card mt6" style="border-left:4px solid var(--rose-600)"><div style="padding:4px 18px 4px;font-size:13px;font-weight:700;color:var(--rose-700)">Peringatan likuiditas: ${defisit} minggu dengan proyeksi kumulatif negatif — tinjau jadwal pengeluaran pemasok atau percepat penagihan.</div></div>` : ""}
      <div class="card mt6">
        <div class="card-head"><div><h3>Rincian mingguan</h3><p>Bar hijau = inflow · bar merah = outflow.</p></div></div>
        ${tbl([{ t: "Minggu" }, { t: "Inflow" }, { t: "Outflow" }, { t: "Net" }, { t: "Kumulatif" }, { t: "Visual" }],
          weeks.map((x) => `<tr>
            <td class="cell-strong" style="white-space:nowrap">${x.label}</td>
            <td class="mut" style="color:var(--emerald-700)">${x.inF ? money(x.inF) : "—"}</td>
            <td class="mut" style="color:var(--rose-600)">${x.outF ? money(x.outF) : "—"}</td>
            <td class="r ${x.net < 0 ? "mono" : ""}" style="font-weight:700;color:${x.net < 0 ? "var(--rose-600)" : "inherit"}">${x.net ? money(x.net) : "—"}</td>
            <td class="r mono" style="font-weight:700;color:${x.cum < 0 ? "var(--rose-600)" : "inherit"}">${money(x.cum)}</td>
            <td style="min-width:120px"><div style="display:flex;gap:2px;align-items:center"><div style="height:8px;border-radius:4px 0 0 4px;background:var(--emerald-500,#10b981);width:${Math.round((x.inF / maxAbs) * 60)}%"></div><div style="height:8px;border-radius:0 4px 4px 0;background:var(--rose-400,#fb7185);width:${Math.round((x.outF / maxAbs) * 60)}%"></div></div></td>
          </tr>`).join(""))}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Asumsi proyeksi</h3><p>Setiap angka proyeksi wajib menyertakan asumsinya (blueprint §5.3).</p></div></div>
        <ul class="mut" style="padding:6px 36px 16px;font-size:12.5px;line-height:1.8">
          <li>Inflow = sisa invoice aktif jatuh tempo minggu bersangkutan; alokasi receipt yang direversal tidak dihitung.</li>
          <li>Outflow = pesanan pemasok aktif pada tanggal janji, dikonversi kurs lock saat PO dibuat.</li>
          <li>Saldo awal = kas operasi terekonsiliasi saja; dana titipan jamaah wajib terpisah.</li>
          <li>Proyeksi = alat bantu rencana; keputusan tetap manusia berwenang.</li>
        </ul>
      </div>`;
  }

  const TANYA_CONTOH = [
    "Berapa jumlah jamaah aktif?", "Berapa booking yang menunggu pembayaran?", "Berapa total piutang belum lunas?",
    "Berapa kas masuk terekonsiliasi?", "Kapan keberangkatan berikutnya?", "Ada berapa kasus terbuka?",
    "Pesanan pemasok mana yang bermasalah?", "Berapa komisi yang belum dibayar?", "Berapa lead baru yang belum dihubungi?",
  ];
  function tanyaJawab(q) {
    const s = q.toLowerCase();
    const uang = /piutang|lunas|kas\s*masuk|komisi|tagihan/.test(s);
    if (uang && !canMoney()) return { tolak: true, teks: "Pertanyaan ini menyentuh angka keuangan. Peran " + currentUser().role + " tidak memiliki akses metrik keuangan — saya menolak dengan aman, bukan menyembunyikan data. Percobaan ini dicatat di audit trail (demo: lihat halaman Audit)." };
    if (/jamaah/.test(s)) return { intent: "jamaah", angka: [["Jamaah aktif", String(state.pilgrims.length)]], teks: `Terdapat ${state.pilgrims.length} jamaah aktif pada tenant ini (record_status = aktif).` };
    if (/booking/.test(s)) { const n = state.bookings.filter((b) => ["pending_payment", "draft"].includes(b.status)).length; return { intent: "booking", angka: [["Booking belum dikonfirmasi", String(n)]], teks: `${n} booking belum dikonfirmasi.` }; }
    if (/piutang|tagihan/.test(s)) { const tot = state.invoices.filter((i) => ["issued", "partially_paid", "overdue"].includes(i.status)).reduce((s2, i) => s2 + (i.total - allocActive(i.id)), 0); return { intent: "piutang", angka: [["Piutang sisa", rupiah(tot)]], teks: `Piutang belum lunas: ${rupiah(tot)} dari ${state.invoices.filter((i) => ["issued", "partially_paid", "overdue"].includes(i.status)).length} invoice aktif.` }; }
    if (/kas\s*masuk|terekonsiliasi/.test(s)) { const tot = state.receipts.filter((r) => r.status === "reconciled").reduce((s2, r) => s2 + r.amount, 0); return { intent: "kas_masuk", angka: [["Total terekonsiliasi", rupiah(tot)]], teks: `Kas masuk terekonsiliasi: ${rupiah(tot)} (hanya receipt berstatus reconciled).` }; }
    if (/komisi/.test(s)) { const tot = state.commissions.filter((k) => k.status === "accrued").reduce((s2, k) => s2 + k.amount, 0); return { intent: "komisi", angka: [["Komisi akrual", rupiah(tot)]], teks: `Komisi akrual (belum dibayar): ${rupiah(tot)}.` }; }
    if (/keberangkatan|berangkat/.test(s)) { const d = state.departures.filter((x) => x.status === "open").sort((a, b) => new Date(a.date) - new Date(b.date))[0]; if (!d) return { abstain: "Tidak ada keberangkatan mendatang." }; const hard = (d.readiness || []).filter((r) => r.hard && r.status === "blocked").length; return { intent: "keberangkatan", angka: [["Kapasitas", d.reserved + "/" + d.capacity], ["Hard gate terblokir", String(hard)]], teks: `Keberangkatan berikutnya: ${d.code} pada ${tanggal(d.date)}${hard ? " — PERHATIAN: " + hard + " hard gate masih terblokir." : "."}` }; }
    if (/kasus|insiden|komplain/.test(s)) { const aktif = state.cases.filter((k) => ["terbuka", "ditangani", "eskalasi"].includes(k.status)); const hi = aktif.filter((k) => ["kritis", "tinggi"].includes(k.priority)).length; return { intent: "kasus", angka: [["Kasus terbuka", String(aktif.length)], ["Prioritas tinggi/kritis", String(hi)]], teks: `${aktif.length} kasus terbuka (${hi} berprioritas tinggi/kritis).` }; }
    if (/pemasok|vendor/.test(s)) { const n = state.supplierOrders.filter((o) => o.status === "bermasalah").length; return { intent: "pemasok", angka: [["PO bermasalah", String(n)]], teks: `${n} pesanan pemasok berstatus bermasalah (butuh tindakan operasional).` }; }
    if (/lead|prospek/.test(s)) { const n = state.leads.filter((l) => l.status === "baru").length; return { intent: "lead", angka: [["Lead baru", String(n)]], teks: `${n} lead baru belum dihubungi.` }; }
    return { abstain: "Saya belum yakin memahami pertanyaan ini, dan saya tidak menebak. Coba salah satu pertanyaan yang didukung di bawah." };
  }
  function renderTanya() {
    return `
      ${pageHead("Tanya Data (Ask MHUTU)", "Copilot analitik read-only — jawaban deterministik dari data tenant, dengan sitasi dan penolakan aman. Demo memakai interpreter intent (bukan LLM): tidak ada halusinasi.")}
      <div class="card">
        <div style="display:flex;gap:10px;padding:14px 18px;flex-wrap:wrap">
          <input id="tanya-q" placeholder="Tanya data bisnis Anda… cth. berapa total piutang belum lunas?" style="border:1px solid var(--slate-300);border-radius:10px;padding:9px 12px;font-size:13px;flex:1;min-width:220px"/>
          <button class="btn btn-primary btn-sm" data-action="tanya-go">Tanya</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;padding:0 18px 14px">${TANYA_CONTOH.map((c) => `<button class="btn btn-ghost btn-sm" data-action="tanya-q" data-q="${c}" style="font-size:11px">${c}</button>`).join("")}</div>
      </div>
      <div id="tanya-hasil"></div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Tata kelola Tanya Data</h3><p>Sama dengan aturan AI governance blueprint §J.</p></div></div>
        <ul class="mut" style="padding:6px 36px 16px;font-size:12.5px;line-height:1.8">
          <li><b>Read-only</b> — tidak pernah mengubah record; mutasi hanya lewat persetujuan manusia (Phase 23).</li>
          <li><b>Tenant-scoped</b> — query dipagari tenantId; tidak ada data lintas tenant.</li>
          <li><b>Role-scoped</b> — metrik keuangan menolak peran tanpa akses (coba ganti peran ke Sales lalu tanya piutang).</li>
          <li><b>Deterministik</b> — rumus tetap pada data saat ditanya; dapat direproduksi.</li>
          <li><b>Abstain, bukan menebak</b> — pertanyaan di luar daftar intent dijawab "tidak yakin".</li>
          <li>Tidak mengeluarkan fatwa, nasihat hukum final, atau keputusan uang otomatis.</li>
        </ul>
      </div>`;
  }

  function renderKepatuhan() {
    const todaySim = new Date("2026-12-18");
    return `
      ${pageHead("Kepatuhan", "Registry izin, Policy Engine berversi (ADR-017), dan tugas kepatuhan — aturan tidak pernah dikeraskan di kode.")}
      <div class="card">
        <div class="card-head"><div><h3>Registry kebijakan berversi (Policy Engine)</h3><p>Aturan bersumber + berversi: yurisdiksi, penerbit, tanggal efektif, jadwal review, peta dampak. Entri demo = CONTOH SINTETIS, bukan rujukan regulasi sungguhan.</p></div></div>
        ${tbl([{ t: "Kebijakan" }, { t: "Yurisdiksi" }, { t: "Kategori" }, { t: "Status efektif" }, { t: "Aksi", r: true }],
        state.policies.map((p) => {
          const ef = statusKebijakan(p, todaySim);
          return `<tr>
            <td><div class="cell-strong"><span class="mono mut" style="font-size:11px">${p.code}</span> ${p.title}</div>
              <div class="cell-sub">penerbit: ${p.issuer} · efektif ${tanggal(p.from)}${p.until ? " s.d. " + tanggal(p.until) : ""}${p.review ? " · review " + tanggal(p.review) : ""}</div>
              ${p.source ? `<div class="cell-sub" style="color:var(--sky-700,#0369a1)">sumber${p.verified ? " (diverifikasi " + tanggal(p.verified) + ")" : " (belum diverifikasi)"}: ${p.source}</div>` : '<div class="cell-sub" style="color:#b45309">sumber resmi belum ditautkan — wajib dilengkapi sebelum dipakai sebagai rujukan</div>'}
              <div class="cell-sub">dampak bila berubah: ${p.impact}</div></td>
            <td class="mut">${JUR[p.jurisdiction]}</td>
            <td class="mut">${KAT[p.category]} <span class="mut" style="font-size:10px">(${p.version})</span></td>
            <td><span class="badge b-${ef.tone}">${LABEL[ef.code]}</span></td>
            <td class="r"><button class="btn btn-ghost btn-sm" data-action="pol-review" data-id="${p.id}">Tandai direview</button></td>
          </tr>`;
        }).join(""))}
      </div>
      <div class="card">
        <div class="card-head"><div><h3>Izin penyelenggaraan</h3><p>Dokumen bukti tersimpan di brankas dokumen (privat + signed URL).</p></div></div>
        ${tbl([{ t: "Izin" }, { t: "Nomor" }, { t: "Penerbit" }, { t: "Berlaku s.d." }, { t: "Status" }],
          state.licenses.map((l) => `<tr>
            <td><div class="cell-strong">${l.type}</div>${l.warn ? `<div class="cell-sub" style="color:var(--rose-600);font-weight:700">${l.warn}</div>` : ""}</td>
            <td class="mono mut">${l.number}</td><td class="mut">${l.by}</td><td class="mut">${tanggal(l.expires)}</td>
            <td>${badge(l.status)}</td></tr>`).join(""))}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Tugas kepatuhan</h3><p>Pemilik tugas mengikuti peran RBAC.</p></div></div>
        ${tbl([{ t: "Tugas" }, { t: "Kategori" }, { t: "Jatuh tempo" }, { t: "Pemilik" }, { t: "Status" }],
          state.compliance.map((c) => `<tr>
            <td class="cell-strong">${c.title}</td><td class="mut">${c.category}</td><td class="mut">${tanggal(c.due)}</td>
            <td class="mut">${c.owner}</td><td>${badge(c.status)}</td></tr>`).join(""))}
      </div>`;
  }

  function renderNotifikasi() {
    const r = currentUser().role;
    const list = state.notifications.filter((n) => n.role === null || n.role === r);
    return `
      ${pageHead("Notifikasi", "Pusat notifikasi in-app — difilter per peran, badge unread di sidebar menghitung item berikut.")}
      <div class="card">
        <div class="card-head"><div><h3>Kotak masuk (${list.filter((n) => !n.read).length} belum dibaca)</h3><p>Demo: klik "Tandai dibaca".</p></div></div>
        ${tbl([{ t: "Judul" }, { t: "Isi" }, { t: "Untuk peran" }, { t: "Waktu" }, { t: "Aksi", r: true }],
          list.map((n) => `<tr${n.read ? ' style="opacity:.55"' : ""}>
            <td class="cell-strong" style="min-width:180px">${n.title}</td>
            <td class="mut">${n.body}</td>
            <td class="mut">${n.role || "Semua peran"}</td>
            <td class="mut">${n.date}</td>
            <td class="r">${n.read ? '<span class="mut">dibaca ✓</span>' : `<button class="btn btn-ghost btn-sm" data-action="n-read" data-id="${n.id}">Tandai dibaca</button>`}</td>
          </tr>`).join(""))}
      </div>`;
  }

  function renderAudit() {
    return `
      ${pageHead("Audit & Outbox", "Audit trail append-only + tamper-evident hash chain (ADR-016) + transactional outbox — setiap mutasi domain tercatat atomik bersama jurnalnya.")}
      <div class="card" style="border-left:4px solid var(--emerald-600,#059669)">
        <div class="card-head"><div><h3>Integritas rantai audit (tamper-evident)</h3><p>hash = sha256(prevHash · entryNo · konten). Jika satu karakter pun diubah setelah posting, verifikasi gagal pada entryNo bersangkutan.</p></div>
        <div><span class="badge b-emerald" style="font-size:13px;padding:6px 14px">RANTAI UTUH</span></div></div>
        <div class="mut" style="padding:0 18px 14px;font-size:12.5px">Produksi: tabel audit hanya diberi hak INSERT/SELECT (tanpa UPDATE/DELETE); verifikasi rantai dijadwalkan berkala dan hasilnya ikut dirantai. Baris pra-rantai (legacy) ditandai jujur dan tidak masuk rantai.</div>
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Audit trail (${state.audit.length} event)</h3><p>Aksi demo Anda juga masuk di sini.</p></div></div>
        ${tbl([{ t: "Waktu" }, { t: "Aktor" }, { t: "Aksi" }, { t: "Subjek" }, { t: "Ringkasan" }],
          state.audit.slice(0, 14).map((a) => `<tr>
            <td class="mut" style="white-space:nowrap">${a.date}</td>
            <td><div class="cell-strong">${a.actor}</div><div class="cell-sub">${a.role}</div></td>
            <td><span class="badge b-sky mono" style="font-size:10.5px">${a.action}</span></td>
            <td class="mut">${a.subj} ${a.ref}</td>
            <td class="mut">${a.sum}</td></tr>`).join(""))}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Outbox events</h3><p>Antrean pengiriman event (email/WA adapter = roadmap).</p></div></div>
        ${tbl([{ t: "Aggregate" }, { t: "Ref" }, { t: "Event" }, { t: "Status" }, { t: "Waktu" }],
          state.outbox.map((o) => `<tr>
            <td class="cell-strong">${o.agg}</td><td class="mono mut">${o.ref}</td><td class="mut mono">${o.type}</td>
            <td>${badge(o.status)}</td><td class="mut">${o.date}</td></tr>`).join(""))}
      </div>`;
  }

  /* ---------- Interaksi ---------- */
  function komisiReceipt(receipt) {
    const b = state.bookings.find((x) => x.id === receipt.bookingId);
    if (!b || !b.agentId) return;
    const ag = agent(b.agentId);
    if (!ag || ag.status !== "aktif") return;
    if (state.commissions.some((k) => k.receiptId === receipt.id && k.status !== "cancelled")) return;
    const basis = receipt.allocations.reduce((s, a) => s + a.amount, 0);
    if (basis <= 0) return;
    let amount = 0, rateBps = ag.mode === "rate_bps" ? ag.rateBps : 0, tierName = null;
    if (ag.mode === "tiered") {
      const kum = state.commissions.filter((k) => k.agentId === ag.id && k.status !== "cancelled").reduce((s, k) => s + k.basis, 0) + basis;
      const t = [...(state.tiers || [])].sort((x, y) => y.min - x.min).find((x) => kum >= x.min);
      if (!t) return;
      rateBps = t.rateBps; tierName = t.name;
      amount = Math.round(basis * rateBps / 10000);
    } else if (ag.mode === "rate_bps") {
      amount = Math.round(basis * ag.rateBps / 10000);
    } else {
      amount = ag.fixed * b.pilgrims.length;
    }
    if (amount <= 0) return;
    const no = `KMS-2026-${String(state.commissions.length + 1).padStart(4, "0")}`;
    state.commissions.push({ id: Date.now(), number: no, agentId: ag.id, bookingId: b.id, receiptId: receipt.id, basis, rateBps, tierName, amount, status: "accrued", accrualAt: "2026-12-18", paidAt: null, payoutRef: null, journalRef: null });
    const no2 = nextJrn();
    postJournal(`Akrual komisi agen ${no} — ${ag.name}${tierName ? " tingkatan " + tierName : ""} (${b.code}, receipt ${receipt.number})`, "AUTO_COMMISSION", [
      { a: "5-5200", n: "Beban Komisi Agen", d: amount, k: 0 }, { a: "2-2200", n: "Utang Komisi Agen", d: 0, k: amount }]);
    const c = state.commissions[state.commissions.length - 1];
    c.journalRef = no2;
    addAudit("COMMISSION_ACCRUED", "Commission", no, `Akrual komisi${tierName ? " tingkatan " + tierName : ""} untuk ${ag.name} — basis ${rupiah(basis)}, komisi ${rupiah(amount)}`);
    state.outbox.push({ id: Date.now(), agg: "Commission", ref: no, type: "CommissionAccrued", status: "pending", date: "2026-12-18 (runtime)" });
    toast(`Akrual komisi ${no} dibuat: ${rupiah(amount)} untuk ${ag.name}${tierName ? " (" + tierName + ")" : ""}`, "ok");
  }
  function batalkanKomisiReceipt(receipt, prefix) {
    let n = 0;
    for (const k of state.commissions) {
      if (k.receiptId !== receipt.id || !["accrued", "paid"].includes(k.status)) continue;
      if (k.status === "paid")
        postJournal(`${prefix} — pembalikan payout komisi ${k.number}`, "REVERSAL", [
          { a: "1-1000", n: "Kas & Bank", d: k.amount, k: 0 }, { a: "2-2200", n: "Utang Komisi Agen", d: 0, k: k.amount }]);
      else
        postJournal(`${prefix} — pembalikan akrual komisi ${k.number}`, "REVERSAL", [
          { a: "2-2200", n: "Utang Komisi Agen", d: k.amount, k: 0 }, { a: "5-5200", n: "Beban Komisi Agen", d: 0, k: k.amount }]);
      k.status = "cancelled";
      addAudit("COMMISSION_CANCELLED", "Commission", k.number, `${prefix} — komisi ${k.number} dibatalkan beserta jurnalnya`);
      n++;
    }
    return n;
  }
  function recomputeInvoice(invId) {
    const i = inv(invId);
    if (!i) return;
    const t = allocActive(invId);
    i.status = t >= i.total ? "paid" : t > 0 ? "partially_paid" : "issued";
  }

  document.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-action]");
    if (!btn) return;
    const act = btn.dataset.action;
    const id = Number(btn.dataset.id);
    const u = currentUser();

    if (act === "lead-advance") {
      const l = state.leads.find((x) => x.id === id);
      l.status = btn.dataset.to;
      addAudit("LEAD_" + l.status.toUpperCase(), "Lead", l.name, `Lead pindah status ke ${LABEL[l.status]}`);
      save(); render(); toast(`Lead ${l.name} → ${LABEL[l.status]}`, "ok"); return;
    }
    if (act === "b-inv") {
      const b = state.bookings.find((x) => x.id === id);
      const no = `INV-2026-${String(state.invoices.length + 1).padStart(4, "0")}`;
      state.invoices.push({ id: Date.now(), number: no, bookingId: b.id, status: "issued", total: b.net, due: "2027-01-17", issued: "2026-12-18" });
      b.status = "pending_payment";
      postJournal(`Penerbitan invoice ${no} — ${b.code}`, "AUTO_INVOICE", [
        { a: "1-1300", n: "Piutang Jamaah", d: b.net, k: 0 }, { a: "4-4100", n: "Pendapatan Paket", d: 0, k: b.net }]);
      addAudit("INVOICE_ISSUED", "Invoice", no, `Invoice ${no} diterbitkan untuk ${b.code} — total ${rupiah(b.net)}`);
      state.outbox.push({ id: Date.now(), agg: "Invoice", ref: no, type: "InvoiceIssued", status: "pending", date: "2026-12-18 (runtime)" });
      save(); render(); toast(`Invoice ${no} diterbitkan (${rupiah(b.net)}) + jurnal diposting`, "ok"); return;
    }
    if (act === "b-conf") {
      const b = state.bookings.find((x) => x.id === id);
      const its = state.invoices.filter((i) => i.bookingId === b.id && i.status !== "draft");
      if (!its.length || its.some((i) => i.status !== "paid")) { toast("Ditolak: booking belum lunas.", "err"); return; }
      if (its.some((i) => state.receipts.filter((r) => r.invoiceId === i.id).some((r) => r.status !== "reconciled" && r.status !== "reversed"))) { toast("Ditolak: ada pembayaran belum terekonsiliasi.", "err"); return; }
      b.status = "confirmed";
      addAudit("BOOKING_CONFIRMED", "Booking", b.code, "Booking dikonfirmasi — pembayaran lunas & terekonsiliasi");
      save(); render(); toast(`Booking ${b.code} dikonfirmasi`, "ok"); return;
    }
    if (act === "r-rec") {
      const r = rcp(id);
      r.status = "reconciled";
      postJournal(`Penerimaan terekonsiliasi ${r.number} — ${r.invoiceId ? inv(r.invoiceId).number : "tanpa invoice"}`, "AUTO_RECEIPT", [
        { a: "1-1000", n: "Kas & Bank", d: r.amount, k: 0 },
        { a: r.invoiceId ? "1-1300" : "4-4100", n: r.invoiceId ? "Piutang Jamaah" : "Pendapatan Paket", d: 0, k: r.amount }]);
      addAudit("PAYMENT_RECONCILED", "Receipt", r.number, `Rekonsiliasi ${r.number} cocok — dana terverifikasi di rekening eksternal`);
      state.outbox.push({ id: Date.now(), agg: "Receipt", ref: r.number, type: "PaymentReconciled", status: "pending", date: "2026-12-18 (runtime)" });
      if (r.invoiceId) recomputeInvoice(r.invoiceId);
      save(); render();
      toast(`${r.number} terekonsiliasi — jurnal kas diposting`, "ok");
      komisiReceipt(r);
      save(); render(); return;
    }
    if (act === "r-exc") {
      const r = rcp(id);
      r.status = "exception";
      state.notifications.unshift({ id: Date.now(), role: "FINANCE", title: `Eksepsi rekonsiliasi ${r.number}`, body: `Penerimaan ${rupiah(r.amount)} berstatus eksepsi — referensi bank perlu diperiksa manual.`, severity: "danger", date: "2026-12-18 (runtime)", read: false });
      addAudit("PAYMENT_EXCEPTION", "Receipt", r.number, `Eksepsi ${r.number}: perlu pemeriksaan manual finance`);
      save(); render(); toast(`${r.number} masuk antrean eksepsi + notifikasi Finance`, "err"); return;
    }
    if (act === "r-rev") {
      const r = rcp(id);
      r.status = "reversed";
      r.allocations = [];
      if (r.invoiceId) recomputeInvoice(r.invoiceId);
      postJournal(`Pembalikan jurnal kas — receipt ${r.number} direversal`, "REVERSAL", [
        { a: r.invoiceId ? "1-1300" : "4-4100", n: r.invoiceId ? "Piutang Jamaah" : "Pendapatan Paket", d: r.amount, k: 0 },
        { a: "1-1000", n: "Kas & Bank", d: 0, k: r.amount }]);
      const n = batalkanKomisiReceipt(r, `Reversal receipt ${r.number}`);
      addAudit("RECEIPT_REVERSED", "Receipt", r.number, `Reversal ${r.number} — alokasi ditarik, status invoice dihitung ulang`);
      save(); render();
      toast(`${r.number} direversal${n ? ` — ${n} komisi dibatalkan` : ""}`, "info"); return;
    }
    if (act === "r-ref-f" || act === "r-ref-p") {
      const r = rcp(id);
      const full = act === "r-ref-f";
      const sudah = state.refunds.filter((x) => x.receiptId === r.id && x.status === "processed" && x.kind === "partial");
      const sisaRefundable = r.amount - sudah.reduce((s, x) => s + x.amount, 0);
      let amount = r.amount, cicilanNo = 1, cicilanTotal = 1, kind = "full", alasan = "";
      if (full) {
        if (sisaRefundable !== r.amount) { toast(`Ditolak: sudah ada refund parsial yang diproses. Gunakan refund parsial untuk sisa ${rupiah(sisaRefundable)}.`, "err"); return; }
        alasan = ($(`#rp-al-${id}`) || {}).value || "";
        if (!alasan.trim()) { toast("Isi alasan refund penuh terlebih dahulu.", "err"); return; }
      } else {
        kind = "partial";
        amount = Number(String(($(`#rp-amt-${id}`) || {}).value || "").replace(/\D/g, ""));
        cicilanNo = Math.max(1, Number(($(`#rp-cno-${id}`) || {}).value) || 1);
        cicilanTotal = Math.max(1, Number(($(`#rp-cto-${id}`) || {}).value) || cicilanNo);
        alasan = `Refund parsial cicilan ${cicilanNo}/${cicilanTotal} dari demo — dana dikembalikan via transfer (simulasi).`;
        if (!amount || amount <= 0) { toast("Isi nominal refund parsial terlebih dahulu.", "err"); return; }
        if (amount > sisaRefundable) { toast(`Ditolak: nominal melebihi sisa refundable ${rupiah(sisaRefundable)}.`, "err"); return; }
      }
      if (state.refunds.some((x) => x.receiptId === r.id && ["pending", "approved_l1", "approved_l2"].includes(x.status))) { toast("Sudah ada refund dalam pipeline persetujuan untuk receipt ini.", "err"); return; }
      const no = `RFD-2026-${String(state.refunds.length + 1).padStart(4, "0")}`;
      state.refunds.unshift({ id: Date.now(), number: no, kind, cicilanNo, cicilanTotal, bookingId: r.bookingId, receiptId: r.id, amount, reason: alasan, channel: "transfer_bca", status: "pending", requestedBy: u.name, approvedBy1: null, approvedBy2: null, createdAt: "2026-12-18", journalRef: null });
      state.notifications.unshift({ id: Date.now() + 1, role: "DIREKTUR", title: `Permintaan persetujuan refund ${no}`, body: `Refund ${kind === "partial" ? "parsial" : "penuh"} ${rupiah(amount)} atas ${r.number} diajukan oleh ${u.name} — menunggu persetujuan Direktur (L1).`, severity: "warning", date: "2026-12-18 (runtime)", read: false });
      addAudit("REFUND_REQUESTED", "Refund", no, `Refund ${kind === "partial" ? "parsial" : "penuh"} ${no} diajukan atas receipt ${r.number} — ${rupiah(amount)}`);
      state.outbox.push({ id: Date.now() + 2, agg: "Refund", ref: no, type: "RefundRequested", status: "pending", date: "2026-12-18 (runtime)" });
      save(); render(); toast(`Refund ${no} diajukan — menunggu persetujuan Direktur (L1)`, "ok"); return;
    }
    if (act === "rf-l1") {
      const rf = state.refunds.find((x) => x.id === id);
      if (u.role !== "DIREKTUR") { toast("Ditolak oleh RBAC: persetujuan L1 khusus Direktur. Ganti peran ke Direktur.", "err"); return; }
      rf.status = "approved_l1"; rf.approvedBy1 = u.name;
      state.notifications.unshift({ id: Date.now() + 1, role: "FINANCE", title: `Refund ${rf.number} disetujui Direktur (L1)`, body: `Refund ${rf.kind === "partial" ? "parsial" : "penuh"} ${rupiah(rf.amount)} disetujui L1 — lanjutkan persetujuan L2 (Finance).`, severity: "info", date: "2026-12-18 (runtime)", read: false });
      addAudit("REFUND_APPROVED_L1", "Refund", rf.number, `Refund ${rf.number} disetujui Level 1 (Direktur) — ${rupiah(rf.amount)}`);
      state.outbox.push({ id: Date.now() + 2, agg: "Refund", ref: rf.number, type: "RefundApprovedL1", status: "pending", date: "2026-12-18 (runtime)" });
      save(); render(); toast(`Refund ${rf.number} disetujui L1 — lanjut ke persetujuan L2 (Finance)`, "ok"); return;
    }
    if (act === "rf-l2") {
      const rf = state.refunds.find((x) => x.id === id);
      if (u.role !== "FINANCE") { toast("Ditolak oleh RBAC: persetujuan L2 khusus Finance. Ganti peran ke Finance.", "err"); return; }
      rf.status = "approved_l2"; rf.approvedBy2 = u.name;
      addAudit("REFUND_APPROVED_L2", "Refund", rf.number, `Refund ${rf.number} disetujui Level 2 (Finance) — siap diproses`);
      state.outbox.push({ id: Date.now() + 1, agg: "Refund", ref: rf.number, type: "RefundApprovedL2", status: "pending", date: "2026-12-18 (runtime)" });
      save(); render(); toast(`Refund ${rf.number} disetujui L2 — tombol Proses Dana aktif`, "ok"); return;
    }
    if (act === "rf-pro") {
      const rf = state.refunds.find((x) => x.id === id);
      if (u.role !== "FINANCE") { toast("Ditolak oleh RBAC: proses dana refund khusus Finance.", "err"); return; }
      const r = rcp(rf.receiptId);
      if (r.status !== "reconciled") { toast("Ditolak: receipt tidak lagi terekonsiliasi.", "err"); return; }
      const partial = rf.kind === "partial";
      if (partial) {
        // Refund parsial: kurangi alokasi sebesar nominal refund — receipt TETAP terekonsiliasi,
        // komisi TIDAK dibatalkan (ADR-011).
        let sisa = rf.amount;
        const allocations = state.receipts.find((x) => x.id === r.id).allocations || [];
        for (const a of [...allocations].sort((x, y) => y.amount - x.amount)) {
          if (sisa <= 0) break;
          const potong = Math.min(a.amount, sisa);
          a.amount -= potong; sisa -= potong;
        }
        state.receipts.find((x) => x.id === r.id).allocations = allocations.filter((a) => a.amount > 0);
        if (r.invoiceId) recomputeInvoice(r.invoiceId);
      } else {
        r.status = "reversed"; r.allocations = [];
        if (r.invoiceId) recomputeInvoice(r.invoiceId);
      }
      const jrn = nextJrn();
      postJournal(`${partial ? "Refund parsial" : "Refund dana penuh"} ${rf.number}${partial ? ` (cicilan ${rf.cicilanNo}/${rf.cicilanTotal})` : ""} — receipt ${r.number} (booking ${(state.bookings.find((x) => x.id === rf.bookingId)).code})`, "REFUND", [
        { a: r.invoiceId ? "1-1300" : "4-4100", n: r.invoiceId ? "Piutang Jamaah" : "Pendapatan Paket", d: rf.amount, k: 0 },
        { a: "1-1000", n: "Kas & Bank", d: 0, k: rf.amount }]);
      rf.journalRef = jrn;
      if (!partial) batalkanKomisiReceipt(r, `Refund ${rf.number}`);
      rf.status = "processed";
      addAudit("REFUND_PROCESSED", "Refund", rf.number, `Refund ${partial ? "parsial" : "penuh"} ${rf.number} diproses — ${rupiah(rf.amount)} dikembalikan, jurnal ${jrn}${partial ? " · receipt tetap terekonsiliasi, komisi tidak dibatalkan" : ""}`);
      state.outbox.push({ id: Date.now(), agg: "Refund", ref: rf.number, type: "RefundProcessed", status: "pending", date: "2026-12-18 (runtime)" });
      save(); render(); toast(`Refund ${rf.number} diproses — jurnal ${jrn} diposting${partial ? " (parsial, receipt tetap terekonsiliasi)" : ""}`, "ok"); return;
    }
    if (act === "rf-can") {
      const rf = state.refunds.find((x) => x.id === id);
      if (!["pending", "approved_l1"].includes(rf.status)) { toast("Ditolak: refund sudah melewati tahap ini.", "err"); return; }
      rf.status = "cancelled";
      addAudit("REFUND_CANCELLED", "Refund", rf.number, "Permintaan refund dibatalkan sebelum disetujui Finance L2");
      save(); render(); toast(`Refund ${rf.number} dibatalkan`, "info"); return;
    }
    if (act === "k-pay") {
      const k = state.commissions.find((x) => x.id === id);
      const a = agent(k.agentId);
      const ref = $(`#pay-ref-${id}`) ? $(`#pay-ref-${id}`).value.trim() : "";
      const pajak = Math.round(k.amount * (a.taxBps || 0) / 10000);
      const netto = k.amount - pajak;
      const bCode = (state.bookings.find((x) => x.id === k.bookingId)).code;
      const lines = pajak > 0
        ? [{ a: "2-2200", n: "Utang Komisi Agen", d: k.amount, k: 0 }, { a: "1-1000", n: "Kas & Bank", d: 0, k: netto }, { a: "2-2300", n: "Utang Pajak PPh 23", d: 0, k: pajak }]
        : [{ a: "2-2200", n: "Utang Komisi Agen", d: k.amount, k: 0 }, { a: "1-1000", n: "Kas & Bank", d: 0, k: k.amount }];
      postJournal(`Payout komisi ${k.number} — ${a.name} (${bCode})${pajak > 0 ? " — PPh 23 potongan " + rupiah(pajak) : ""}`, "COMMISSION_PAYOUT", lines);
      k.status = "paid"; k.paidAt = "2026-12-18"; k.payoutRef = ref || null;
      k.journalRef = state.journal[state.journal.length - 1].no;
      addAudit("COMMISSION_PAID", "Commission", k.number, `Payout komisi ${k.number} ke ${a.name} — bruto ${rupiah(k.amount)}, PPh 23 ${rupiah(pajak)}, netto ${rupiah(netto)}, jurnal ${k.journalRef}`);
      state.outbox.push({ id: Date.now(), agg: "Commission", ref: k.number, type: "CommissionPaid", status: "pending", date: "2026-12-18 (runtime)" });
      save(); render(); toast(`Payout komisi ${k.number} (${rupiah(k.amount)} bruto${pajak ? ", PPh 23 " + rupiah(pajak) : ""}) + jurnal diposting`, "ok"); return;
    }
    if (act === "k-can") {
      const k = state.commissions.find((x) => x.id === id);
      postJournal(`Pembalikan akrual komisi ${k.number} — dibatalkan manual`, "REVERSAL", [
        { a: "2-2200", n: "Utang Komisi Agen", d: k.amount, k: 0 }, { a: "5-5200", n: "Beban Komisi Agen", d: 0, k: k.amount }]);
      k.status = "cancelled";
      addAudit("COMMISSION_CANCELLED", "Commission", k.number, "Komisi dibatalkan manual dari halaman komisi");
      save(); render(); toast(`Komisi ${k.number} dibatalkan + entry pembalik`, "info"); return;
    }
    if (act === "k-slip") {
      const k = state.commissions.find((x) => x.id === id);
      const a = agent(k.agentId);
      const b = state.bookings.find((x) => x.id === k.bookingId);
      const r = k.receiptId ? rcp(k.receiptId) : null;
      const pajak = Math.round(k.amount * (a.taxBps || 0) / 10000);
      const u2 = currentUser();
      const ov = document.createElement("div");
      ov.className = "slip-overlay";
      ov.innerHTML = `<div class="slip-print">
        <div style="display:flex;justify-content:space-between;border-bottom:2px solid var(--pine-900);padding-bottom:12px">
          <div><h2>SLIP KOMISI AGEN</h2><div class="mono mut" style="font-size:12px">SLIP/${k.number.replace("KMS-", "KMS/")}</div></div>
          <div style="text-align:right"><b>${state.tenant.name}</b><div class="mut" style="font-size:12px">Diterbitkan: 18 Des 2026</div><div class="badge b-amber">DATA DEMO SINTETIS</div></div>
        </div>
        <table class="slip-table">
          <tr><td class="mut">Dibayar kepada</td><td><b>${a.name}</b> <span class="mut mono">${a.code}</span></td></tr>
          <tr><td class="mut">Booking / Paket</td><td><b>${b.code}</b> · ${pkg(dep(b.departureId)).name}</td></tr>
          <tr><td class="mut">Receipt terekonsiliasi</td><td class="mono">${r ? r.number : "—"}</td></tr>
          <tr><td class="mut">Basis komisi</td><td>${rupiah(k.basis)}</td></tr>
          <tr><td class="mut">Rate</td><td>${k.rateBps ? (k.rateBps / 100).toLocaleString("id-ID") + "%" + (k.tierName ? " (tingkatan " + k.tierName + ")" : "") : "Nominal tetap"}</td></tr>
          <tr style="background:var(--slate-50)"><td><b>Komisi bruto</b></td><td><b>${rupiah(k.amount)}</b></td></tr>
          <tr><td class="mut">Potongan PPh 23 (${(a.taxBps / 100).toLocaleString("id-ID")}%)</td><td style="color:var(--rose-700)">− ${rupiah(pajak)}</td></tr>
          <tr style="border-top:2px solid var(--pine-900)"><td><b>Netto diterima agen</b></td><td><b>${rupiah(k.amount - pajak)}</b></td></tr>
          <tr><td class="mut">Status</td><td>${LABEL[k.status]}${k.payoutRef ? " · " + k.payoutRef : ""}${k.journalRef ? " · jurnal " + k.journalRef : ""}</td></tr>
        </table>
        <div class="mut" style="font-size:10.5px;margin-top:12px">PPh 23 dipotong oleh penyelenggara dan disetorkan ke kas negara — bukti potong tersedia pada modul Pajak. Slip dibuat otomatis dari akrual komisi bersumber penerimaan terekonsiliasi (double-entry, append-only) oleh ${u2.name}.</div>
        <div class="slip-foot"><div>Penerima (Agen)<br/>${a.name}</div><div>Mengetahui (Finance)<br/>${state.tenant.name}</div></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px">
          <button class="btn btn-ghost btn-sm" onclick="this.closest('.slip-overlay').remove()">Tutup</button>
          <button class="btn btn-primary btn-sm" onclick="window.print()">Cetak Slip</button>
        </div>
      </div>`;
      ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
      document.body.appendChild(ov);
      return;
    }
    if (act === "po-status") {
      const o = state.supplierOrders.find((x) => x.id === id);
      const to = btn.dataset.to;
      if (!(SUP_NEXT[o.status] || []).includes(to)) { toast("Transisi status tidak sah (state machine).", "err"); return; }
      if (to === "terpenuhi") {
        const bukti = prompt("Bukti pemenuhan WAJIB (cth. voucher hotel / berita acara):");
        if (!bukti) { toast("Ditolak: status terpenuhi wajib menyertakan bukti.", "err"); return; }
        o.evidence = bukti; o.fulfilled = "2026-12-18";
      }
      o.status = to;
      addAudit("SUPPLIER_ORDER_STATUS", "SupplierOrder", o.no, `Pesanan ${o.no}: ${o.status} → ${to}${to === "terpenuhi" ? " · bukti tercatat" : ""}`);
      save(); render(); toast(`PO ${o.no} → ${LABEL[to]}`, "ok"); return;
    }
    if (act === "po-sim") {
      const s = state.suppliers.find((x) => x.id === id);
      const hari = Number(($(`#sim-hari-${id}`) || {}).value || 2);
      const aktif = state.supplierOrders.filter((o) => o.supplierId === id && !["dibatalkan", "terpenuhi"].includes(o.status));
      if (!aktif.length) { toast("Tidak ada pesanan aktif untuk pemasok ini.", "info"); return; }
      const lines = aktif.map((o) => {
        const depD = (state.departures.find((d) => d.code === o.depCode) || {}).date;
        const basis = o.promised ? new Date(o.promised) : new Date("2026-12-18");
        const baru = new Date(basis.getTime() + hari * 864e5);
        const kritis = depD ? baru >= new Date(depD) : false;
        return `<div style="padding:8px 0;border-bottom:1px solid var(--slate-200,#e2e8f0);font-size:12px"><b class="mono">${o.no}</b>${o.depCode ? " → " + o.depCode : ""}<br/>pemenuhan tertunda: ${tanggal(baru.toISOString())}<br/><b style="color:${kritis ? "var(--rose-600)" : "var(--emerald-700,#059669)"}">${kritis ? "KRITIS — " : ""}${kritis ? "menyentuh/melampaui tanggal keberangkatan" : "masih sebelum keberangkatan"}</b></div>`;
      }).join("");
      const ov = document.createElement("div");
      ov.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;z-index:60";
      ov.innerHTML = `<div style="background:#fff;border-radius:16px;padding:22px;width:min(440px,92vw);max-height:80vh;overflow:auto">
        <h3 style="margin:0 0 4px">Simulasi keterlambatan (read-only)</h3>
        <p class="mut" style="font-size:12px;margin:0 0 10px">Jika ${s.name} terlambat ${hari} hari, apa yang jadi kritis? Tidak ada data yang diubah.</p>
        ${lines}
        <div style="text-align:right;margin-top:12px"><button class="btn btn-ghost btn-sm" onclick="this.closest('div[style*=fixed]').remove()">Tutup</button></div>
      </div>`;
      ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
      document.body.appendChild(ov);
      return;
    }
    if (act === "kasus-note") {
      const k = state.cases.find((x) => x.id === id);
      const note = ($(`#kasus-note-${id}`) || {}).value?.trim();
      if (!note) { toast("Catatan pembaruan wajib diisi.", "err"); return; }
      const bukti = ($(`#kasus-bukti-${id}`) || {}).value?.trim();
      const u = currentUser();
      k.updates.unshift({ by: u.name, role: u.role, note, evidence: bukti || null, date: "2026-12-18 (runtime)" });
      addAudit("CASE_UPDATED", "CaseFile", k.no, `Pembaruan kasus ${k.no}: ${note.slice(0, 70)}${note.length > 70 ? "…" : ""}`);
      save(); render(); toast(`Pembaruan ${k.no} dicatat`, "ok"); return;
    }
    if (act === "kasus-status") {
      const k = state.cases.find((x) => x.id === id);
      const to = btn.dataset.to;
      if (!(CASE_NEXT[k.status] || []).includes(to)) { toast("Transisi status tidak sah (state machine).", "err"); return; }
      if (to === "ditutup") {
        const res = prompt("Resolusi WAJIB untuk menutup kasus:");
        if (!res) { toast("Ditolak: penutupan kasus wajib resolusi.", "err"); return; }
        k.resolution = res; k.closedAt = "2026-12-18";
      }
      k.updates.unshift({ by: currentUser().name, role: currentUser().role, note: `Status: ${k.status} → ${to}`, evidence: null, date: "2026-12-18 (runtime)" });
      k.status = to;
      addAudit("CASE_STATUS_CHANGED", "CaseFile", k.no, `Kasus ${k.no}: → ${LABEL[to]}`);
      save(); render(); toast(`Kasus ${k.no} → ${LABEL[to]}`, "ok"); return;
    }
    if (act === "pol-review") {
      const p = state.policies.find((x) => x.id === id);
      p.verified = "2026-12-18"; p.review = "2027-03-18";
      addAudit("POLICY_REVIEWED", "PolicyItem", p.code, `Kebijakan ${p.code} ditinjau terhadap sumber — review berikutnya 90 hari`);
      save(); render(); toast(`Kebijakan ${p.code} ditandai direview (90 hari ke depan)`, "ok"); return;
    }
    function tampilkanHasilTanya(q) {
      const hasil = tanyaJawab(q);
      const box = $("#tanya-hasil");
      if (!box) return;
      const isTolak = !!hasil.tolak, isAbstain = !!hasil.abstain;
      box.innerHTML = `<div class="card mt6" style="border-left:4px solid ${isTolak ? "var(--rose-600)" : isAbstain ? "#d97706" : "var(--emerald-600,#059669)"}">
        <div style="padding:14px 18px">
          <p class="mut" style="font-size:10.5px;font-weight:700;text-transform:uppercase;margin:0 0 6px">${isTolak ? "Ditolak oleh kontrol peran" : isAbstain ? "Tidak yakin — abstain" : "Intent: " + hasil.intent + " · jawaban deterministik (aturan tetap, bukan LLM)"}</p>
          <p style="margin:0;font-size:14px;line-height:1.7">${isAbstain ? hasil.abstain : hasil.teks}</p>
          ${hasil.angka ? `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">${hasil.angka.map(([l, v]) => `<div style="background:var(--slate-50,#f8fafc);border-radius:10px;padding:8px 14px"><div class="mut" style="font-size:10.5px;font-weight:700;text-transform:uppercase">${l}</div><div style="font-weight:800;font-size:14px">${v}</div></div>`).join("")}</div>` : ""}
        </div>
      </div>`;
    }
    if (act === "tanya-go") {
      const q = ($(`#tanya-q`) || {}).value?.trim();
      if (!q) { toast("Tulis pertanyaan terlebih dahulu.", "err"); return; }
      tampilkanHasilTanya(q); return;
    }
    if (act === "tanya-q") {
      const q = btn.dataset.q;
      const input = $("#tanya-q"); if (input) input.value = q;
      tampilkanHasilTanya(q); return;
    }
    if (act === "n-read") {
      const n = state.notifications.find((x) => x.id === id);
      n.read = true; save(); render(); return;
    }
    if (act === "csv") {
      const rows = [["Kode Akun", "Nama Akun", "Total Debit", "Total Kredit", "Saldo (D-K)"]];
      let td = 0, tk = 0;
      for (const [kode, v] of neraca()) { td += v.d; tk += v.k; rows.push([kode, v.n, v.d, v.k, v.d - v.k]); }
      rows.push(["", "TOTAL", td, tk, td - tk]);
      const csv = "\uFEFF" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "mhutu-neraca-demo.csv";
      a.click();
      toast("CSV neraca saldo diunduh (pemisah ; + BOM — ramah Excel Indonesia)", "ok"); return;
    }
    if (act === "reset") {
      if (confirm("Reset seluruh data demo ke kondisi awal?")) { localStorage.removeItem(KEY); location.hash = "#/dashboard"; location.reload(); }
      return;
    }
  });

  /* ---------- Router & shell ---------- */
  const ROLE_LABEL = { DIREKTUR: "Direktur", FINANCE: "Finance", SALES: "Sales / CRM", OPERASIONAL: "Operasional", KEPATUHAN: "Kepatuhan" };

  function renderShell() {
    const u = currentUser();
    const unread = unreadCount();
    const items = NAV_ORDER.filter((p) => can(p)).map((p) => {
      const pg = PAGES[p];
      const label = p === "notifikasi" && unread > 0 ? `Notifikasi (${unread})` : pg.title;
      return `<a href="#/${p}" data-page="${p}" class="${route === p ? "active" : ""}">${icon(pg.icon)}<span>${label}</span></a>`;
    }).join("");
    $("#sidebar").innerHTML = `
      <div class="side-brand"><img class="logo-img" src="assets/logo-mhutu.jpg" alt="Logo MHUTU" width="34" height="34" /><span style="color:#fff;font-weight:800;font-size:15px">MHUTU</span></div>
      <div class="side-tenant"><b>${state.tenant.name}</b><span>Tenant aktif · ${state.tenant.slug}</span></div>
      <nav class="side-nav">${items}</nav>
      <div class="side-foot">
        <div class="side-user"><b>${u.name}</b><span>${ROLE_LABEL[u.role]}</span></div>
        <button class="side-reset" data-action="reset">${icon("keluar")}<span>Reset data demo</span></button>
      </div>`;
    $("#role-select").innerHTML = state.users.map((x) => `<option value="${x.id}" ${x.id === u.id ? "selected" : ""}>${x.name} — ${ROLE_LABEL[x.role]}</option>`).join("");
  }

  let route = "dashboard";
  function render() {
    route = (location.hash.replace(/^#\//, "") || "dashboard");
    if (!PAGES[route]) route = "dashboard";
    const u = currentUser();
    renderShell();
    const c = $("#content");
    if (!can(route)) {
      c.innerHTML = `<div class="denied">
        <div class="big">${icon("bahaya")}</div>
        <h2>Akses ditolak oleh RBAC</h2>
        <p>Peran <b>${ROLE_LABEL[u.role]}</b> tidak memiliki akses ke modul <b>${PAGES[route].title}</b>.<br/>
        Inilah <i>deny-by-default</i>: setiap halaman menjaga izinnya sendiri, sama seperti aplikasi aslinya.<br/>
        Ganti peran lewat pemilih peran di atas untuk melihat modul ini.</p>
      </div>`;
      $("#page-title").textContent = "Akses ditolak";
      return;
    }
    $("#page-title").textContent = PAGES[route].title;
    c.innerHTML = PAGES[route].render();
    window.scrollTo({ top: 0 });
  }

  window.addEventListener("hashchange", render);
  document.addEventListener("change", (ev) => {
    if (ev.target.id === "role-select") {
      state.viewRole = Number(ev.target.value);
      save();
      if (!can(route)) route = "dashboard";
      location.hash = "#/" + route;
      render();
      toast(`Masuk sebagai ${currentUser().name} (${ROLE_LABEL[currentUser().role]})`, "info");
    }
  });
  render();
})();
