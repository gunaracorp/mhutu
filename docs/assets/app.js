/* MHUTU — Demo SPA statis (GitHub Pages). Data sintetis di localStorage. */
(function () {
  "use strict";

  const D = window.MHUTU_DATA;
  const KEY = "mhutu_demo_v2";
  const $ = (s, el) => (el || document).querySelector(s);

  /* ---------- State ---------- */
  let state;
  function seed() { return JSON.parse(JSON.stringify(D)); }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* abaikan */ }
    return seed();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* abaikan */ } }
  state = load();
  if (!state.viewRole) { state.viewRole = 1; save(); }

  /* ---------- RBAC (cermin src/lib/auth.ts) ---------- */
  const ROLE_PAGES = {
    DIREKTUR: ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "keuangan", "komisi", "laporan", "pajak", "analitik", "kepatuhan", "notifikasi", "audit"],
    FINANCE: ["dashboard", "booking", "keuangan", "komisi", "laporan", "pajak", "analitik", "kepatuhan", "notifikasi", "audit"],
    SALES: ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "notifikasi"],
    OPERASIONAL: ["dashboard", "jamaah", "paket", "keberangkatan", "booking", "notifikasi"],
    KEPATUHAN: ["dashboard", "jamaah", "kepatuhan", "notifikasi", "audit"],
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
    notifikasi: { title: "Notifikasi", icon: "bell", render: renderNotifikasi },
    audit: { title: "Audit & Outbox", icon: "audit", render: renderAudit },
  };
  const NAV_ORDER = ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "keuangan", "komisi", "laporan", "pajak", "analitik", "kepatuhan", "notifikasi", "audit"];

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
              <div><h3 style="font-size:15px;color:var(--navy-950)">${p.name}</h3><div class="mut mono" style="margin-top:2px">${p.code} · ${p.days} hari</div></div>
              ${badge(p.status)}
            </div>
            <p class="mut" style="margin-top:8px">${p.desc}</p>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px">
              <div class="cell-strong" style="font-size:17px">${money(p.price)}</div>
              <span class="badge b-navy">${p.type.replace("_", " ").toUpperCase()}</span>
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
        <td>${a.target ? `<div style="min-width:150px"><div class="mut" style="font-size:11px">${pct}% dari ${money(a.target)}</div><div style="height:7px;border-radius:99px;background:var(--slate-200);margin-top:4px"><div style="height:7px;border-radius:99px;background:${kum >= a.target ? "var(--emerald-500)" : "var(--navy-500)"};width:${pct}%"></div></div></div>` : '<span class="mut">tanpa target</span>'}</td>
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
              ${perBulan.map((b) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;min-width:0"><span class="mut" style="font-size:10px;font-weight:700">${b.total > 0 ? money(b.total) : "—"}</span><div style="width:100%;max-width:56px;display:flex;align-items:flex-end;justify-content:center"><div style="width:100%;height:${Math.max(4, Math.round((b.total / maxB) * 110))}px;border-radius:8px 8px 0 0;background:linear-gradient(to top,var(--navy-700),var(--navy-500))" title="${b.label}"></div></div><span class="mut" style="font-size:10px">${b.label}</span></div>`).join("")}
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

  function renderKepatuhan() {
    return `
      ${pageHead("Kepatuhan", "Registry izin & tugas kepatuhan — jatuh tempo PIHK otomatis menjadi peringatan.")}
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
      ${pageHead("Audit & Outbox", "Audit trail append-only + transactional outbox — setiap mutasi domain tercatat atomik bersama jurnalnya.")}
      <div class="card">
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
        <div style="display:flex;justify-content:space-between;border-bottom:2px solid var(--navy-900);padding-bottom:12px">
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
          <tr style="border-top:2px solid var(--navy-900)"><td><b>Netto diterima agen</b></td><td><b>${rupiah(k.amount - pajak)}</b></td></tr>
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
      <div class="side-brand"><span class="logo-mark">${icon("kaaba")}</span><span style="color:#fff;font-weight:800;font-size:15px">MHUTU</span></div>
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
