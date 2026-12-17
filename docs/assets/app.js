/* MHUTU — Demo SPA statis (GitHub Pages). Data sintetis di localStorage. */
(function () {
  "use strict";

  const D = window.MHUTU_DATA;
  const KEY = "mhutu_demo_v1";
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
    DIREKTUR: ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "keuangan", "komisi", "laporan", "kepatuhan", "notifikasi", "audit"],
    FINANCE: ["dashboard", "booking", "keuangan", "komisi", "laporan", "kepatuhan", "notifikasi", "audit"],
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
    laporan: { title: "Laporan", icon: "chart", render: renderLaporan },
    kepatuhan: { title: "Kepatuhan", icon: "perisai", render: renderKepatuhan },
    notifikasi: { title: "Notifikasi", icon: "bell", render: renderNotifikasi },
    audit: { title: "Audit & Outbox", icon: "audit", render: renderAudit },
  };
  const NAV_ORDER = ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "keuangan", "komisi", "laporan", "kepatuhan", "notifikasi", "audit"];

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
              aksi = `<button class="btn btn-danger btn-sm" data-action="r-rev" data-id="${r.id}">Reversal</button> <button class="btn btn-ghost btn-sm" data-action="r-ref" data-id="${r.id}">Ajukan Refund</button>`;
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
        <div class="card-head"><div><h3>Refund dana penuh (Batch 3)</h3><p>Proses refund menarik alokasi, membalik jurnal kas, menghitung ulang invoice, dan membatalkan komisi terkait — atomik.</p></div></div>
        ${tbl([{ t: "Refund" }, { t: "Receipt / Booking" }, { t: "Nominal", r: true }, { t: "Alasan" }, { t: "Status" }, { t: "Aksi", r: true }],
          state.refunds.map((rf) => {
            const b = state.bookings.find((x) => x.id === rf.bookingId);
            const r = rcp(rf.receiptId);
            const aksi = rf.status === "pending"
              ? `<button class="btn btn-primary btn-sm" data-action="rf-pro" data-id="${rf.id}">Proses Refund</button> <button class="btn btn-ghost btn-sm" data-action="rf-can" data-id="${rf.id}">Batalkan</button>`
              : (rf.status === "processed" ? '<span class="mut">Diproses ' + rf.journalRef + '</span>' : '<span class="mut">Dibatalkan</span>');
            return `<tr>
              <td><div class="cell-num">${rf.number}</div><div class="cell-sub">diminta ${rf.requestedBy}</div></td>
              <td><div class="cell-num">${r.number}</div><div class="cell-sub">${b.code}</div></td>
              <td class="r cell-strong">${money(rf.amount)}</td>
              <td class="mut" style="max-width:260px">${rf.reason}</td>
              <td>${badge(rf.status)}</td>
              <td><div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">${aksi}</div></td>
            </tr>`;
          }).join(""))}
      </div>
      <p class="foot-note">Coba alur: ① <b>Rekonsiliasi</b> RCP-2026-0007 (booking ber-agen) → akrual komisi lahir di halaman Komisi Agen; ② <b>Ajukan Refund</b> lalu <b>Proses Refund</b> pada RCP-2026-0006 → jurnal REFUND diposting; ③ cek <b>Laporan</b> → neraca saldo tetap berimbang.</p>`;
  }

  function renderKomisi() {
    const aktif = state.commissions.filter((k) => k.status !== "cancelled");
    const utang = aktif.filter((k) => k.status === "accrued").reduce((s, k) => s + k.amount, 0);
    const dibayar = aktif.filter((k) => k.status === "paid").reduce((s, k) => s + k.amount, 0);
    const ring = state.agents.map((a) => {
      const ks = state.commissions.filter((k) => k.agentId === a.id);
      return `<tr>
        <td><div class="cell-strong">${a.name}</div><div class="cell-sub mono">${a.code}</div></td>
        <td class="mut">${a.mode === "rate_bps" ? (a.rateBps / 100).toLocaleString("id-ID") + "% dari nilai terekonsiliasi" : "Nominal tetap per jamaah"}</td>
        <td class="r" style="color:var(--amber-800);font-weight:700">${money(ks.filter((k) => k.status === "accrued").reduce((s, k) => s + k.amount, 0))}</td>
        <td class="r" style="color:var(--emerald-700);font-weight:700">${money(ks.filter((k) => k.status === "paid").reduce((s, k) => s + k.amount, 0))}</td>
        <td class="r cell-strong">${money(ks.filter((k) => k.status !== "cancelled").reduce((s, k) => s + k.amount, 0))}</td>
      </tr>`;
    }).join("");
    return `
      ${pageHead("Komisi Agen (Batch 3)", "Akrual otomatis saat rekonsiliasi, payout double-entry (DR Utang Komisi / CR Kas). Reversal/refund otomatis membatalkan komisi beserta jurnalnya.")}
      <div class="kpis">
        ${kpi("komisi", "gold", "Utang komisi (akrual)", money(utang), `${aktif.filter((k) => k.status === "accrued").length} komisi menunggu payout`)}
        ${kpi("cek", "emerald", "Komisi dibayar", money(dibayar), "Payout terekonsiliasi via jurnal")}
        ${kpi("chart", "navy", "Beban komisi tercatat", money(utang + dibayar), "Akrual + dibayar (5-5200)")}
        ${kpi("jamaah", "rose", "Agen aktif", state.agents.length, `${state.agents.length} agen terdaftar`)}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Ringkasan per agen</h3><p>Mode komisi: persentase (bps) dari nilai terekonsiliasi atau nominal tetap per jamaah.</p></div></div>
        ${tbl([{ t: "Agen" }, { t: "Mode komisi" }, { t: "Akrual", r: true }, { t: "Dibayar", r: true }, { t: "Total", r: true }], ring)}
      </div>
      <div class="card mt6">
        <div class="card-head"><div><h3>Daftar komisi</h3><p>Coba <b>Bayar</b> dengan referensi transfer — jurnal payout otomatis diposting.</p></div></div>
        ${tbl([{ t: "Komisi" }, { t: "Agen" }, { t: "Booking / Receipt" }, { t: "Basis", r: true }, { t: "Komisi", r: true }, { t: "Status" }, { t: "Aksi", r: true }],
          state.commissions.map((k) => {
            const a = agent(k.agentId);
            const b = state.bookings.find((x) => x.id === k.bookingId);
            const r = k.receiptId ? rcp(k.receiptId) : null;
            const aksi = k.status === "accrued"
              ? `<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">
                  <div style="display:flex;gap:6px"><input id="pay-ref-${k.id}" placeholder="ref transfer…" style="border:1px solid var(--slate-300);border-radius:8px;padding:5px 8px;font-size:12px;width:120px"/> <button class="btn btn-emerald btn-sm" data-action="k-pay" data-id="${k.id}">Bayar</button></div>
                  <button class="btn btn-danger btn-sm" data-action="k-can" data-id="${k.id}">Batal</button>
                </div>`
              : `<span class="mut">${k.status === "paid" ? "Selesai · " + (k.journalRef || "") : "Dibatalkan"}</span>`;
            return `<tr>
              <td><div class="cell-num">${k.number}</div><div class="cell-sub">akrual ${tanggal(k.accrualAt)}${k.rateBps ? " · " + (k.rateBps / 100).toLocaleString("id-ID") + "%" : ""}</div></td>
              <td><div class="cell-strong">${a.name}</div><div class="cell-sub mono">${a.code}</div></td>
              <td><div class="cell-num">${b.code}</div><div class="cell-sub">${r ? r.number : "—"}</div></td>
              <td class="r mut">${money(k.basis)}</td>
              <td class="r cell-strong">${money(k.amount)}</td>
              <td>${badge(k.status)}${k.status === "paid" && k.payoutRef ? `<div class="cell-sub mono">${k.payoutRef}</div>` : ""}</td>
              <td>${aksi}</td>
            </tr>`;
          }).join(""))}
      </div>
      <p class="foot-note">Kontrol aktif: komisi hanya akrual dari penerimaan terekonsiliasi; payout & pembatalan selalu double-entry — neraca saldo tidak pernah timpang.</p>`;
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
    const amount = ag.mode === "rate_bps" ? Math.round(basis * ag.rateBps / 10000) : ag.fixed * b.pilgrims.length;
    if (amount <= 0) return;
    const no = `KMS-2026-${String(state.commissions.length + 1).padStart(4, "0")}`;
    state.commissions.push({ id: Date.now(), number: no, agentId: ag.id, bookingId: b.id, receiptId: receipt.id, basis, rateBps: ag.mode === "rate_bps" ? ag.rateBps : 0, amount, status: "accrued", accrualAt: "2026-12-18", paidAt: null, payoutRef: null, journalRef: null });
    const no2 = nextJrn();
    postJournal(`Akrual komisi agen ${no} — ${ag.name} (${b.code}, receipt ${receipt.number})`, "AUTO_COMMISSION", [
      { a: "5-5200", n: "Beban Komisi Agen", d: amount, k: 0 }, { a: "2-2200", n: "Utang Komisi Agen", d: 0, k: amount }]);
    const c = state.commissions[state.commissions.length - 1];
    c.journalRef = no2;
    addAudit("COMMISSION_ACCRUED", "Commission", no, `Akrual komisi untuk ${ag.name} — basis ${rupiah(basis)}, komisi ${rupiah(amount)}`);
    state.outbox.push({ id: Date.now(), agg: "Commission", ref: no, type: "CommissionAccrued", status: "pending", date: "2026-12-18 (runtime)" });
    toast(`Akrual komisi ${no} dibuat: ${rupiah(amount)} untuk ${ag.name}`, "ok");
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
    if (act === "r-ref") {
      const r = rcp(id);
      const no = `RFD-2026-${String(state.refunds.length + 1).padStart(4, "0")}`;
      state.refunds.unshift({ id: Date.now(), number: no, bookingId: r.bookingId, receiptId: r.id, amount: r.amount, reason: "Permintaan refund dari demo — dana dikembalikan penuh via transfer (simulasi).", channel: "transfer_bca", status: "pending", requestedBy: u.name, createdAt: "2026-12-18", journalRef: null });
      state.notifications.unshift({ id: Date.now() + 1, role: "DIREKTUR", title: `Permintaan refund ${no}`, body: `Refund ${rupiah(r.amount)} atas ${r.number} diajukan oleh ${u.name} — menunggu proses finance.`, severity: "warning", date: "2026-12-18 (runtime)", read: false });
      addAudit("REFUND_REQUESTED", "Refund", no, `Refund ${no} diajukan atas receipt ${r.number} — ${rupiah(r.amount)}`);
      state.outbox.push({ id: Date.now() + 2, agg: "Refund", ref: no, type: "RefundRequested", status: "pending", date: "2026-12-18 (runtime)" });
      save(); render(); toast(`Refund ${no} diajukan — menunggu proses finance`, "ok"); return;
    }
    if (act === "rf-pro") {
      const rf = state.refunds.find((x) => x.id === id);
      const r = rcp(rf.receiptId);
      if (r.status !== "reconciled") { toast("Ditolak: receipt tidak lagi terekonsiliasi.", "err"); return; }
      r.status = "reversed"; r.allocations = [];
      if (r.invoiceId) recomputeInvoice(r.invoiceId);
      const jrn = nextJrn();
      postJournal(`Refund dana penuh ${rf.number} — receipt ${r.number} (booking ${(state.bookings.find((x) => x.id === rf.bookingId)).code})`, "REFUND", [
        { a: r.invoiceId ? "1-1300" : "4-4100", n: r.invoiceId ? "Piutang Jamaah" : "Pendapatan Paket", d: rf.amount, k: 0 },
        { a: "1-1000", n: "Kas & Bank", d: 0, k: rf.amount }]);
      rf.journalRef = jrn;
      batalkanKomisiReceipt(r, `Refund ${rf.number}`);
      rf.status = "processed";
      addAudit("REFUND_PROCESSED", "Refund", rf.number, `Refund ${rf.number} diproses — ${rupiah(rf.amount)} dikembalikan ke jamaah, jurnal ${jrn} diposting`);
      state.outbox.push({ id: Date.now(), agg: "Refund", ref: rf.number, type: "RefundProcessed", status: "pending", date: "2026-12-18 (runtime)" });
      save(); render(); toast(`Refund ${rf.number} diproses — jurnal ${jrn} diposting`, "ok"); return;
    }
    if (act === "rf-can") {
      const rf = state.refunds.find((x) => x.id === id);
      rf.status = "cancelled";
      addAudit("REFUND_CANCELLED", "Refund", rf.number, "Permintaan refund dibatalkan sebelum diproses");
      save(); render(); toast(`Refund ${rf.number} dibatalkan`, "info"); return;
    }
    if (act === "k-pay") {
      const k = state.commissions.find((x) => x.id === id);
      const ref = $(`#pay-ref-${id}`) ? $(`#pay-ref-${id}`).value.trim() : "";
      postJournal(`Payout komisi ${k.number} — ${agent(k.agentId).name} (${(state.bookings.find((x) => x.id === k.bookingId)).code})`, "COMMISSION_PAYOUT", [
        { a: "2-2200", n: "Utang Komisi Agen", d: k.amount, k: 0 }, { a: "1-1000", n: "Kas & Bank", d: 0, k: k.amount }]);
      k.status = "paid"; k.paidAt = "2026-12-18"; k.payoutRef = ref || null;
      k.journalRef = state.journal[state.journal.length - 1].no;
      addAudit("COMMISSION_PAID", "Commission", k.number, `Payout komisi ${k.number} ke ${agent(k.agentId).name} — ${rupiah(k.amount)}, jurnal ${k.journalRef}`);
      state.outbox.push({ id: Date.now(), agg: "Commission", ref: k.number, type: "CommissionPaid", status: "pending", date: "2026-12-18 (runtime)" });
      save(); render(); toast(`Payout komisi ${k.number} (${rupiah(k.amount)}) + jurnal diposting`, "ok"); return;
    }
    if (act === "k-can") {
      const k = state.commissions.find((x) => x.id === id);
      postJournal(`Pembalikan akrual komisi ${k.number} — dibatalkan manual`, "REVERSAL", [
        { a: "2-2200", n: "Utang Komisi Agen", d: k.amount, k: 0 }, { a: "5-5200", n: "Beban Komisi Agen", d: 0, k: k.amount }]);
      k.status = "cancelled";
      addAudit("COMMISSION_CANCELLED", "Commission", k.number, "Komisi dibatalkan manual dari halaman komisi");
      save(); render(); toast(`Komisi ${k.number} dibatalkan + entry pembalik`, "info"); return;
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
