/**
 * GEGER TIMETABLE — Integrated School Scheduling & Information System
 * SMKN 1 GEGER – KABUPATEN MADIUN
 * Pure Vanilla JavaScript (ES6) + Bootstrap 5 + Chart.js + AJAX Fetch API
 */

(function (global) {
  'use strict';

  const DAYS = [
    { id: 1, name: 'Senin' },
    { id: 2, name: 'Selasa' },
    { id: 3, name: 'Rabu' },
    { id: 4, name: 'Kamis' },
    { id: 5, name: 'Jumat' },
  ];

  const CHANGE_LABELS = {
    substitusi_guru: 'Substitusi Guru / Inval',
    pindah_ruang: 'Pindah Ruangan',
    tukar_jam: 'Tukar Jam Pelajaran',
    daring_tugas: 'Pembelajaran Daring / Tugas',
    jam_kosong: 'Jam Kosong Terawasi',
  };

  const NAV_GROUPS = [
    {
      label: 'Dashboard Peran',
      items: [
        { id: 'dashboard-admin', label: 'Dashboard Admin', icon: 'bi-speedometer2', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
        { id: 'dashboard-guru',  label: 'Dashboard Guru',  icon: 'bi-person-workspace', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
        { id: 'dashboard-siswa', label: 'Dashboard Siswa', icon: 'bi-mortarboard', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
      ],
    },
    {
      label: 'Jadwal & Pencarian',
      items: [
        { id: 'jadwal-kelas',     label: 'Jadwal Kelas',     icon: 'bi-grid-3x3-gap', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
        { id: 'jadwal-guru',      label: 'Jadwal Guru',      icon: 'bi-person-badge', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
        { id: 'jadwal-ruangan',   label: 'Jadwal Ruangan',   icon: 'bi-building', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
        { id: 'jadwal-hari-ini',  label: 'Jadwal Hari Ini',  icon: 'bi-calendar-event', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
        { id: 'jadwal-mingguan',  label: 'Jadwal Mingguan',  icon: 'bi-calendar3-week', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
        { id: 'pencarian-jadwal', label: 'Pencarian Jadwal', icon: 'bi-search', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
      ],
    },
    {
      label: 'Integrasi aSc & Versi',
      items: [
        { id: 'import-asc',       label: 'Import Jadwal aSc', icon: 'bi-cloud-arrow-up', roles: ['admin', 'kurikulum'] },
        { id: 'validasi-import',  label: 'Validasi Import',   icon: 'bi-shield-check', roles: ['admin', 'kurikulum'] },
        { id: 'versioning',       label: 'Versioning Jadwal', icon: 'bi-layers', roles: ['admin', 'kurikulum'] },
        { id: 'perubahan-jadwal', label: 'Perubahan Jadwal',  icon: 'bi-arrow-left-right', roles: ['admin', 'kurikulum', 'guru'] },
      ],
    },
    {
      label: 'Distribusi & Informasi',
      items: [
        { id: 'qr-kelas',        label: 'QR Code Kelas',   icon: 'bi-qr-code', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
        { id: 'digital-display', label: 'Digital Display', icon: 'bi-tv', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
        { id: 'export-pdf',      label: 'Export PDF',      icon: 'bi-file-earmark-pdf', roles: ['admin', 'kurikulum', 'guru', 'siswa'] },
      ],
    },
    {
      label: 'Tata Kelola & Sistem',
      items: [
        { id: 'manajemen-pengguna',   label: 'Manajemen Pengguna',   icon: 'bi-people', roles: ['admin'] },
        { id: 'master-data',          label: 'Manajemen Master Data',icon: 'bi-database', roles: ['admin', 'kurikulum'] },
        { id: 'monitoring-kurikulum', label: 'Monitoring Kurikulum', icon: 'bi-bar-chart-line', roles: ['admin', 'kurikulum'] },
        { id: 'audit-log',            label: 'Audit Log',            icon: 'bi-journal-text', roles: ['admin', 'kurikulum'] },
      ],
    },
  ];

  // Central UI State
  const AppState = {
    mode: 'mock', // 'php' when running on PHP server (index.php), 'mock' in static preview
    csrfToken: '',
    user: null,
    activeModule: 'dashboard-admin',
    master: { departments: [], classes: [], teachers: [], rooms: [], subjects: [], time_slots: [] },
    dashboard: null,
    schedules: [],
    versions: [],
    changes: [],
    users: [],
    auditLogs: [],
    importBatches: [],
    lastImportPreview: null,
    filters: {
      classId: 1,
      deptId: '',
      teacherId: 0,
      roomId: 1,
      dayOfWeek: 1,
      weeklyDay: 1,
      searchQuery: '',
      searchCategory: '',
      masterTab: 'departments',
      qrScope: 'class',
      qrTargetId: 1,
      pdfScope: 'class',
      pdfTargetId: 1,
      auditModule: '',
      auditSearch: '',
      roomFreeDay: 1,
      roomFreeSlot: 1,
      validationFilter: 'all',
      previewLimit: 80,
      previewSearch: '',
      validationLimit: 80,
      todayLimit: 120,
      searchLimit: 120,
    },
    charts: [],
    ddTimer: null,
    ddPage: 0,
  };

  /* ========================================================================
     HTML Escaping & Helpers (XSS Protection)
     ======================================================================== */
  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function dayName(dow) {
    return DAYS.find((d) => d.id === Number(dow))?.name || 'Senin';
  }

  function destroyCharts() {
    AppState.charts.forEach((c) => {
      try { c.destroy(); } catch (_) {}
    });
    AppState.charts = [];
  }

  function showToast(message, type = 'primary') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const id = 't_' + Date.now();
    const bgClass = type === 'danger' ? 'text-bg-danger' : type === 'success' ? 'text-bg-success' : 'text-bg-dark';
    const el = document.createElement('div');
    el.id = id;
    el.className = `toast align-items-center ${bgClass} border-0 mb-2`;
    el.setAttribute('role', 'status');
    el.innerHTML = `<div class="d-flex"><div class="toast-body small">${esc(message)}</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Tutup"></button></div>`;
    container.appendChild(el);
    if (global.bootstrap && global.bootstrap.Toast) {
      const t = new global.bootstrap.Toast(el, { delay: 3400 });
      t.show();
      el.addEventListener('hidden.bs.toast', () => el.remove());
    } else {
      el.classList.add('show');
      setTimeout(() => el.remove(), 3400);
    }
  }

  /* ========================================================================
     AJAX Fetch API Layer (Automatically Uses PHP Backend or Local Mock)
     ======================================================================== */
  async function apiFetch(url, options = {}) {
    if (AppState.mode === 'mock' && global.GegerMockApi) {
      return await global.GegerMockApi.request(url, options);
    }

    const headers = Object.assign({}, options.headers || {});
    if (!(options.body instanceof FormData) && options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (AppState.csrfToken) {
      headers['X-CSRF-Token'] = AppState.csrfToken;
    }

    const res = await fetch(url, {
      ...options,
      headers,
      credentials: 'same-origin',
    });
    const data = await res.json();
    if (!res.ok && data && !data.error) {
      data.error = `HTTP ${res.status}`;
    }
    return data;
  }

  /* ========================================================================
     Data Bootstrap & Sync
     ======================================================================== */
  async function refreshAllData() {
    const [authRes, masterRes, dashRes, schedRes, verRes, chgRes] = await Promise.all([
      apiFetch('api/auth.php?action=me'),
      apiFetch('api/master.php?entity=bootstrap'),
      apiFetch('api/dashboard.php'),
      apiFetch('api/schedules.php'),
      apiFetch('api/versions.php'),
      apiFetch('api/changes.php'),
    ]);

    if (authRes && authRes.ok) {
      AppState.user = authRes.user;
      AppState.csrfToken = authRes.csrf_token || AppState.csrfToken;
    }
    if (masterRes && masterRes.ok) {
      AppState.master = {
        departments: masterRes.departments || [],
        classes: masterRes.classes || [],
        teachers: masterRes.teachers || [],
        rooms: masterRes.rooms || [],
        subjects: masterRes.subjects || [],
        time_slots: masterRes.time_slots || [],
      };
      // Ensure default filter selections point to real existing SMKN 1 Geger master records
      if (AppState.master.classes.length && !AppState.master.classes.some((c) => Number(c.id) === Number(AppState.filters.classId))) {
        AppState.filters.classId = AppState.master.classes[0].id;
      }
      if (AppState.master.teachers.length && !AppState.master.teachers.some((t) => Number(t.id) === Number(AppState.filters.teacherId))) {
        const prefTeacher = AppState.master.teachers.find((t) => t.name.toLowerCase().includes('ihsan')) || AppState.master.teachers[0];
        AppState.filters.teacherId = prefTeacher.id;
      }
      if (AppState.master.rooms.length && !AppState.master.rooms.some((r) => Number(r.id) === Number(AppState.filters.roomId))) {
        AppState.filters.roomId = AppState.master.rooms[0].id;
      }
      if (AppState.master.time_slots.length && !AppState.master.time_slots.some((ts) => Number(ts.id) === Number(AppState.filters.roomFreeSlot))) {
        AppState.filters.roomFreeSlot = AppState.master.time_slots[0].id;
      }
    }
    if (dashRes && dashRes.ok) AppState.dashboard = dashRes;
    if (schedRes && schedRes.ok) AppState.schedules = schedRes.data || [];
    if (verRes && verRes.ok) AppState.versions = verRes.data || [];
    if (chgRes && chgRes.ok) AppState.changes = chgRes.data || [];

    // Load privileged datasets if authorized
    if (AppState.user && ['admin', 'kurikulum'].includes(AppState.user.role)) {
      const [auditRes, batchRes] = await Promise.all([
        apiFetch('api/master.php?entity=audit_logs'),
        apiFetch('api/import.php?action=batches'),
      ]);
      if (auditRes && auditRes.ok) AppState.auditLogs = auditRes.data || [];
      if (batchRes && batchRes.ok) AppState.importBatches = batchRes.data || [];
    }
    if (AppState.user && AppState.user.role === 'admin') {
      const uRes = await apiFetch('api/master.php?entity=users');
      if (uRes && uRes.ok) AppState.users = uRes.data || [];
    }
  }

  /* ========================================================================
     QR Code Generator (Uses qrcode-generator CDN with Pure SVG Fallback)
     ======================================================================== */
  function buildQrSvg(text, size = 188) {
    if (typeof global.qrcode === 'function') {
      try {
        const qr = global.qrcode(0, 'M');
        qr.addData(text);
        qr.make();
        return qr.createSvgTag({ cellSize: 5, margin: 3, scalable: true });
      } catch (_) {}
    }
    // Deterministic offline SVG matrix fallback if CDN unavailable
    const cells = 25;
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    let rects = '';
    const isFinder = (r, c) =>
      (r < 7 && c < 7) || (r < 7 && c >= cells - 7) || (r >= cells - 7 && c < 7);
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        let on = false;
        if (isFinder(r, c)) {
          const lr = r < 7 ? r : r - (cells - 7);
          const lc = c < 7 ? c : c - (cells - 7);
          on = lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
        } else {
          const bit = Math.abs((hash ^ (r * 73856093) ^ (c * 19349663)) % 11);
          on = bit < 5;
        }
        if (on) rects += `<rect x="${c + 2}" y="${r + 2}" width="1" height="1" fill="#0F1D40"/>`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cells + 4} ${cells + 4}" width="${size}" height="${size}" role="img" aria-label="QR Code Jadwal"><rect width="100%" height="100%" fill="#FFFFFF"/>${rects}</svg>`;
  }

  /* ========================================================================
     Navigation & Shell Renderer
     ======================================================================== */
  function renderSidebar() {
    const navEl = document.getElementById('sidebarNav');
    if (!navEl) return;
    const role = AppState.user?.role || 'siswa';

    let html = '';
    NAV_GROUPS.forEach((grp) => {
      const visible = grp.items.filter((item) => item.roles.includes(role));
      if (!visible.length) return;
      html += `<div class="nav-section-label">${esc(grp.label)}</div>`;
      visible.forEach((item) => {
        const active = AppState.activeModule === item.id ? 'active' : '';
        html += `
          <button type="button" class="sidebar-nav-btn ${active}" data-nav="${esc(item.id)}">
            <i class="bi ${esc(item.icon)}"></i>
            <span>${esc(item.label)}</span>
          </button>`;
      });
    });
    navEl.innerHTML = html;

    // User footer card
    const footEl = document.getElementById('sidebarUserInfo');
    if (footEl) {
      if (AppState.user) {
        footEl.innerHTML = `
          <div class="d-flex align-items-center justify-content-between gap-2">
            <div class="text-truncate">
              <div class="text-white fw-semibold small text-truncate">${esc(AppState.user.full_name)}</div>
              <div class="text-secondary" style="font-size:0.72rem;">Peran: ${esc(AppState.user.role.toUpperCase())}</div>
            </div>
            <button type="button" class="btn btn-sm btn-outline-light py-1 px-2" id="btnOpenLoginModal" title="Ganti Akun / Login">
              <i class="bi bi-person-gear"></i>
            </button>
          </div>`;
      } else {
        footEl.innerHTML = `
          <button type="button" class="btn btn-sm btn-cyan w-100" id="btnOpenLoginModal">
            <i class="bi bi-box-arrow-in-right me-1"></i>Masuk Akun Sekolah
          </button>`;
      }
    }

    // Highlight mobile bottom nav
    document.querySelectorAll('.mobile-bottom-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === AppState.activeModule);
    });
  }

  function updateTopbar() {
    const titleEl = document.getElementById('topbarModuleTitle');
    const metaEl = document.getElementById('topbarVersionMeta');
    let label = 'Dashboard Administrator';
    NAV_GROUPS.forEach((g) => {
      const found = g.items.find((i) => i.id === AppState.activeModule);
      if (found) label = found.label;
    });
    if (titleEl) titleEl.textContent = label;
    if (metaEl) {
      const activeVer = AppState.dashboard?.active_version;
      metaEl.textContent = activeVer
        ? `${activeVer.version_code} · ${activeVer.academic_year} ${activeVer.semester}`
        : 'SMKN 1 Geger Madiun';
    }
  }

  function navigateTo(moduleId) {
    if (moduleId === 'digital-display') {
      openDigitalDisplay();
      return;
    }
    AppState.activeModule = moduleId;
    closeMobileSidebar();
    renderSidebar();
    updateTopbar();
    renderActiveModule();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function closeMobileSidebar() {
    document.getElementById('appSidebar')?.classList.remove('open');
    document.getElementById('mobileBackdrop')?.classList.remove('show');
  }

  /* ========================================================================
     SHARED TIMETABLE MATRIX BUILDER
     ======================================================================== */
  function findActiveChange(classId, dayOfWeek, timeSlotId) {
    return AppState.changes.find(
      (c) => c.status === 'aktif' && Number(c.class_id) === Number(classId) && Number(c.day_of_week) === Number(dayOfWeek) && Number(c.time_slot_id) === Number(timeSlotId)
    );
  }

  function buildWeeklyGridHtml(entries, mode = 'class') {
    const slots = AppState.master.time_slots || [];
    if (!slots.length) {
      return '<div class="p-4 text-center text-muted small">Slot jam pelajaran belum dikonfigurasi.</div>';
    }

    let html = `<div class="timetable-wrap"><table class="timetable-grid"><thead><tr><th style="width:128px;">Jam / Waktu</th>`;
    DAYS.forEach((d) => {
      html += `<th>${esc(d.name)}</th>`;
    });
    html += `</tr></thead><tbody>`;

    slots.forEach((ts) => {
      if (Number(ts.is_break) === 1) {
        html += `<tr class="break-row"><td class="font-mono">${esc(ts.start_time.slice(0, 5))}–${esc(ts.end_time.slice(0, 5))}</td><td colspan="${DAYS.length}">${esc(ts.label)}</td></tr>`;
        return;
      }
      html += `<tr>
        <td>
          <div class="fw-semibold text-dark small">${esc(ts.label)}</div>
          <div class="font-mono text-muted" style="font-size:0.73rem;">${esc(ts.start_time.slice(0, 5))}–${esc(ts.end_time.slice(0, 5))}</div>
        </td>`;

      DAYS.forEach((d) => {
        const matched = entries.filter((e) => Number(e.day_of_week) === d.id && Number(e.time_slot_id) === Number(ts.id));
        if (!matched.length) {
          html += `<td class="text-muted small" style="background:#FCFDFF;"><span style="opacity:.45;">—</span></td>`;
        } else {
          html += `<td>`;
          matched.forEach((item) => {
            const chg = findActiveChange(item.class_id, d.id, ts.id);
            const secondLine = mode === 'class'
              ? `${item.teacher_name}`
              : mode === 'teacher'
                ? `Kelas ${item.class_code}`
                : `${item.class_code} · ${item.teacher_code}`;
            const thirdLine = mode === 'room'
              ? item.teacher_name
              : `${item.room_code} · ${item.subject_code}`;
            html += `
              <div class="slot-cell-item ${chg ? 'has-change' : ''} mb-1" data-sched-detail="${item.id}">
                <div class="slot-subject">${esc(item.subject_name)}</div>
                <div class="slot-meta">${esc(secondLine)}</div>
                <div class="slot-meta font-mono">${esc(thirdLine)}</div>
                ${chg ? `<div class="mt-1 text-warning-emphasis fw-semibold" style="font-size:0.7rem;">Perubahan: ${esc(CHANGE_LABELS[chg.change_type] || chg.change_type)}</div>` : ''}
              </div>`;
          });
          html += `</td>`;
        }
      });
      html += `</tr>`;
    });

    html += `</tbody></table></div>`;
    return html;
  }

  /* ========================================================================
     MODULE RENDERERS (ALL 20 MODULES)
     ======================================================================== */
  function renderActiveModule() {
    destroyCharts();
    const root = document.getElementById('moduleViewport');
    if (!root) return;

    switch (AppState.activeModule) {
      case 'dashboard-admin':      renderDashboardAdmin(root); break;
      case 'dashboard-guru':       renderDashboardGuru(root); break;
      case 'dashboard-siswa':      renderDashboardSiswa(root); break;
      case 'jadwal-kelas':         renderJadwalKelas(root); break;
      case 'jadwal-guru':          renderJadwalGuru(root); break;
      case 'jadwal-ruangan':       renderJadwalRuangan(root); break;
      case 'jadwal-hari-ini':      renderJadwalHariIni(root); break;
      case 'jadwal-mingguan':      renderJadwalMingguan(root); break;
      case 'pencarian-jadwal':     renderPencarianJadwal(root); break;
      case 'import-asc':           renderImportAsc(root); break;
      case 'validasi-import':      renderValidasiImport(root); break;
      case 'versioning':           renderVersioning(root); break;
      case 'perubahan-jadwal':     renderPerubahanJadwal(root); break;
      case 'qr-kelas':             renderQrKelas(root); break;
      case 'export-pdf':           renderExportPdf(root); break;
      case 'manajemen-pengguna':   renderManajemenPengguna(root); break;
      case 'master-data':          renderMasterData(root); break;
      case 'monitoring-kurikulum': renderMonitoringKurikulum(root); break;
      case 'audit-log':            renderAuditLog(root); break;
      default:                     renderDashboardAdmin(root); break;
    }
  }

  /* ---- 1. DASHBOARD ADMINISTRATOR ---- */
  function renderDashboardAdmin(root) {
    const kpi = AppState.dashboard?.kpi || {};
    const activeVer = AppState.dashboard?.active_version;
    const recentAudit = AppState.dashboard?.recent_audit || [];
    const activeChanges = AppState.changes.filter((c) => c.status === 'aktif');

    root.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
        <div>
          <h1 class="h4 fw-bold mb-1" style="color:var(--geger-navy);">Ringkasan Operasional Jadwal Sekolah</h1>
          <div class="small text-muted">
            SMK Negeri 1 Geger Madiun · Versi Aktif: <strong class="text-dark font-mono">${esc(activeVer?.version_code || '-')}</strong> · ${esc(activeVer?.title || '')}
          </div>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <button type="button" class="btn btn-purple btn-sm px-3" data-nav="import-asc"><i class="bi bi-cloud-arrow-up me-1"></i>Import aSc</button>
          <button type="button" class="btn btn-cyan btn-sm px-3" data-nav="digital-display"><i class="bi bi-tv me-1"></i>Digital Display</button>
          <button type="button" class="btn btn-outline-navy btn-sm px-3" data-nav="export-pdf"><i class="bi bi-printer me-1"></i>Export PDF</button>
          <button type="button" class="btn btn-outline-navy btn-sm px-3" id="btnOpenHostingGuide"><i class="bi bi-hdd-network me-1"></i>Info Hosting PHP</button>
        </div>
      </div>

      <div class="kpi-grid mb-4">
        <div class="kpi-tile">
          <div class="kpi-label">Rombongan Belajar</div>
          <div class="kpi-value">${esc(kpi.total_classes ?? 0)}</div>
          <div class="kpi-foot">${esc(AppState.master.departments.length)} Kompetensi Keahlian</div>
        </div>
        <div class="kpi-tile">
          <div class="kpi-label">Pendidik Aktif</div>
          <div class="kpi-value">${esc(kpi.total_teachers ?? 0)}</div>
          <div class="kpi-foot">${esc(kpi.total_subjects ?? 0)} Mata Pelajaran Terjadwal</div>
        </div>
        <div class="kpi-tile">
          <div class="kpi-label">Total Sesi JP / Minggu</div>
          <div class="kpi-value">${esc(kpi.total_sessions ?? 0)}</div>
          <div class="kpi-foot">${esc(kpi.total_rooms ?? 0)} Ruang Teori, Lab &amp; Bengkel</div>
        </div>
        <div class="kpi-tile">
          <div class="kpi-label">Perubahan &amp; Draft</div>
          <div class="kpi-value">${esc(kpi.active_changes ?? 0)} <span class="fs-6 fw-normal text-muted">/ ${esc(kpi.draft_versions ?? 0)} draft</span></div>
          <div class="kpi-foot">Perubahan harian aktif &amp; draft versi</div>
        </div>
      </div>

      <div class="row g-4 mb-4">
        <div class="col-lg-7">
          <div class="geger-surface h-100">
            <div class="geger-surface-header">
              <div>
                <h2 class="h6 fw-bold mb-0">Distribusi Jam Pelajaran per Jurusan</h2>
                <div class="small text-muted">Akumulasi sesi pada jadwal resmi aktif</div>
              </div>
              <button type="button" class="btn btn-outline-navy btn-sm" data-nav="monitoring-kurikulum">Detail Kurikulum</button>
            </div>
            <div class="geger-surface-body">
              <div style="height:260px;"><canvas id="chartAdminDept"></canvas></div>
            </div>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="geger-surface h-100">
            <div class="geger-surface-header">
              <div>
                <h2 class="h6 fw-bold mb-0">Utilisasi Ruangan &amp; Laboratorium</h2>
                <div class="small text-muted">Top 6 ruang dengan pemakaian tertinggi</div>
              </div>
              <button type="button" class="btn btn-outline-navy btn-sm" data-nav="jadwal-ruangan">Cek Ruang</button>
            </div>
            <div class="geger-surface-body">
              <div style="height:260px;"><canvas id="chartAdminRoom"></canvas></div>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-4">
        <div class="col-lg-6">
          <div class="geger-surface h-100">
            <div class="geger-surface-header">
              <h2 class="h6 fw-bold mb-0">Perubahan Jadwal Aktif Hari Ini</h2>
              <button type="button" class="btn btn-outline-navy btn-sm" data-nav="perubahan-jadwal">Kelola</button>
            </div>
            <div class="table-responsive">
              <table class="table geger-table">
                <thead><tr><th>Kelas &amp; Jam</th><th>Jenis</th><th>Keterangan</th></tr></thead>
                <tbody>
                  ${activeChanges.length ? activeChanges.map((ch) => `
                    <tr>
                      <td>
                        <div class="fw-semibold">${esc(ch.class_code)}</div>
                        <div class="small text-muted font-mono">${esc(dayName(ch.day_of_week))} · ${esc(ch.slot_label)}</div>
                      </td>
                      <td><span class="status-label status-warning">${esc(CHANGE_LABELS[ch.change_type] || ch.change_type)}</span></td>
                      <td class="small text-muted">${esc(ch.reason)}</td>
                    </tr>`).join('') : `<tr><td colspan="3" class="text-center text-muted py-4">Tidak ada perubahan jadwal aktif hari ini.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="col-lg-6">
          <div class="geger-surface h-100">
            <div class="geger-surface-header">
              <h2 class="h6 fw-bold mb-0">Aktivitas Sistem Terbaru</h2>
              <button type="button" class="btn btn-outline-navy btn-sm" data-nav="audit-log">Semua Audit</button>
            </div>
            <div class="table-responsive">
              <table class="table geger-table">
                <thead><tr><th>Waktu</th><th>Aktor &amp; Modul</th><th>Deskripsi</th></tr></thead>
                <tbody>
                  ${recentAudit.map((a) => `
                    <tr>
                      <td class="font-mono small text-muted text-nowrap">${esc(String(a.created_at || '').slice(5, 16))}</td>
                      <td>
                        <div class="fw-semibold small">${esc(a.username)}</div>
                        <div class="text-muted" style="font-size:0.74rem;">${esc(a.module)}</div>
                      </td>
                      <td class="small">${esc(a.description)}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>`;

    // Render Chart.js Graphs
    if (global.Chart) {
      const rawDept = AppState.dashboard?.dept_hours || [];
      const nonZeroDept = rawDept.filter((d) => Number(d.total_jp || 0) > 0);
      const deptData = nonZeroDept.length ? nonZeroDept : rawDept;
      const ctx1 = document.getElementById('chartAdminDept');
      if (ctx1) {
        AppState.charts.push(new global.Chart(ctx1, {
          type: 'bar',
          data: {
            labels: deptData.map((d) => `${d.code} — ${d.name.split(' ')[0]}`),
            datasets: [{
              label: 'Total JP / Minggu',
              data: deptData.map((d) => Number(d.total_jp || 0)),
              backgroundColor: deptData.map((d, i) => d.color_hex || ['#0F1D40', '#6D28D9', '#0891B2', '#4F46E5', '#0F766E', '#3B82F6'][i % 6]),
              borderRadius: 6,
              maxBarThickness: 44,
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              y: { beginAtZero: true, grid: { color: '#EEF2F7' } },
              x: { grid: { display: false } },
            },
          },
        }));
      }

      const roomData = (AppState.dashboard?.room_usage || []).slice(0, 6);
      const ctx2 = document.getElementById('chartAdminRoom');
      if (ctx2) {
        AppState.charts.push(new global.Chart(ctx2, {
          type: 'doughnut',
          data: {
            labels: roomData.map((r) => r.code),
            datasets: [{
              data: roomData.map((r) => Number(r.used_slots || 0)),
              backgroundColor: ['#0F1D40', '#6D28D9', '#0891B2', '#3B82F6', '#7C3AED', '#06B6D4'],
              borderWidth: 2,
              borderColor: '#FFFFFF',
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '62%',
            plugins: {
              legend: { position: 'right', labels: { boxWidth: 12, font: { size: 12 } } },
            },
          },
        }));
      }
    }
  }

  /* ---- 2. DASHBOARD GURU ---- */
  function renderDashboardGuru(root) {
    const defaultTid = AppState.user?.teacher_id || AppState.filters.teacherId || AppState.master.teachers[0]?.id || 1;
    const tid = Number(AppState.filters.teacherId || defaultTid);
    const teacher = AppState.master.teachers.find((t) => Number(t.id) === tid) || AppState.master.teachers[0];
    const myScheds = AppState.schedules.filter((s) => Number(s.teacher_id) === Number(teacher?.id));
    const todayDow = AppState.filters.dayOfWeek || 1;
    const todayScheds = myScheds.filter((s) => Number(s.day_of_week) === Number(todayDow));
    const distinctClasses = [...new Set(myScheds.map((s) => s.class_code))];
    const myChanges = AppState.changes.filter(
      (c) => c.status === 'aktif' && (Number(c.original_teacher_id) === Number(teacher?.id) || Number(c.substitute_teacher_id) === Number(teacher?.id))
    );

    root.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h1 class="h4 fw-bold mb-1" style="color:var(--geger-navy);">${esc(teacher?.name || 'Dashboard Guru')}</h1>
          <div class="small text-muted">NIP ${esc(teacher?.nip || '-')} · Kode aSc: <span class="font-mono fw-semibold text-dark">${esc(teacher?.code || '-')}</span> · ${esc(teacher?.specialty || '')}</div>
        </div>
        <div class="d-flex align-items-center gap-2">
          <select class="form-select form-select-sm" id="dashGuruSelect" style="min-width:240px;">
            ${AppState.master.teachers.map((t) => `<option value="${t.id}" ${Number(t.id) === Number(teacher?.id) ? 'selected' : ''}>${esc(t.code)} — ${esc(t.name)}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-outline-navy btn-sm" data-nav="jadwal-guru">Jadwal Penuh</button>
        </div>
      </div>

      <div class="kpi-grid mb-4">
        <div class="kpi-tile">
          <div class="kpi-label">Beban Mengajar Mingguan</div>
          <div class="kpi-value">${myScheds.length} <span class="fs-6 fw-normal text-muted">/ ${esc(teacher?.max_hours_per_week || 24)} JP</span></div>
          <div class="kpi-foot">${Math.round((myScheds.length / (teacher?.max_hours_per_week || 24)) * 100)}% dari target maksimal</div>
        </div>
        <div class="kpi-tile">
          <div class="kpi-label">Sesi Hari ${esc(dayName(todayDow))}</div>
          <div class="kpi-value">${todayScheds.length} JP</div>
          <div class="kpi-foot">${todayScheds.length ? `${todayScheds[0].start_time.slice(0,5)} – ${todayScheds[todayScheds.length-1].end_time.slice(0,5)}` : 'Tidak ada jadwal mengajar'}</div>
        </div>
        <div class="kpi-tile">
          <div class="kpi-label">Kelas Diampu</div>
          <div class="kpi-value">${distinctClasses.length}</div>
          <div class="kpi-foot text-truncate">${esc(distinctClasses.join(', ') || '-')}</div>
        </div>
        <div class="kpi-tile">
          <div class="kpi-label">Notifikasi Perubahan</div>
          <div class="kpi-value">${myChanges.length}</div>
          <div class="kpi-foot">Substitusi atau pindah ruang aktif</div>
        </div>
      </div>

      <div class="row g-4">
        <div class="col-lg-8">
          <div class="geger-surface">
            <div class="geger-surface-header">
              <h2 class="h6 fw-bold mb-0">Agenda Mengajar — Hari ${esc(dayName(todayDow))}</h2>
              <div class="segmented-bar">
                ${DAYS.map((d) => `<button type="button" class="segmented-btn ${Number(todayDow) === d.id ? 'active' : ''}" data-guru-day="${d.id}">${d.name}</button>`).join('')}
              </div>
            </div>
            <div class="table-responsive">
              <table class="table geger-table">
                <thead><tr><th>Jam &amp; Waktu</th><th>Kelas</th><th>Mata Pelajaran</th><th>Ruangan</th><th>Catatan</th></tr></thead>
                <tbody>
                  ${todayScheds.length ? todayScheds.map((s) => `
                    <tr>
                      <td class="font-mono small text-nowrap">${esc(s.slot_label)}<br><span class="text-muted">${esc(s.start_time.slice(0,5))}–${esc(s.end_time.slice(0,5))}</span></td>
                      <td class="fw-semibold">${esc(s.class_code)}</td>
                      <td><div class="fw-semibold">${esc(s.subject_name)}</div><div class="small text-muted font-mono">${esc(s.subject_code)}</div></td>
                      <td class="font-mono small">${esc(s.room_code)}<br><span class="text-muted font-sans">${esc(s.room_name)}</span></td>
                      <td class="small text-muted">${esc(s.notes || '—')}</td>
                    </tr>`).join('') : `<tr><td colspan="5" class="text-center text-muted py-4">Tidak ada jam mengajar pada hari ${esc(dayName(todayDow))}.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="geger-surface">
            <div class="geger-surface-header">
              <h2 class="h6 fw-bold mb-0">Info Substitusi &amp; Perubahan</h2>
            </div>
            <div class="geger-surface-body">
              ${myChanges.length ? myChanges.map((ch) => `
                <div class="border rounded-2 p-3 mb-2">
                  <div class="d-flex justify-content-between align-items-center mb-1">
                    <strong class="small">${esc(ch.class_code)} · ${esc(ch.slot_label)}</strong>
                    <span class="status-label status-warning">${esc(CHANGE_LABELS[ch.change_type] || ch.change_type)}</span>
                  </div>
                  <div class="small text-muted">${esc(ch.reason)}</div>
                </div>`).join('') : `<div class="text-muted small">Seluruh jadwal mengajar berjalan normal sesuai jadwal resmi.</div>`}
              <div class="mt-3 pt-3 border-top">
                <button type="button" class="btn btn-outline-navy btn-sm w-100" data-nav="perubahan-jadwal">Ajukan / Catat Perubahan Jadwal</button>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    document.getElementById('dashGuruSelect')?.addEventListener('change', (ev) => {
      AppState.filters.teacherId = Number(ev.target.value);
      renderDashboardGuru(root);
    });
    root.querySelectorAll('[data-guru-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.filters.dayOfWeek = Number(btn.dataset.guruDay);
        renderDashboardGuru(root);
      });
    });
  }

  /* ---- 3. DASHBOARD SISWA ---- */
  function renderDashboardSiswa(root) {
    const cid = Number(AppState.filters.classId || AppState.user?.class_id || AppState.master.classes[0]?.id || 1);
    const cls = AppState.master.classes.find((c) => Number(c.id) === cid) || AppState.master.classes[0];
    const dow = Number(AppState.filters.dayOfWeek || 1);
    const classScheds = AppState.schedules.filter((s) => Number(s.class_id) === Number(cls?.id));
    const todayScheds = classScheds.filter((s) => Number(s.day_of_week) === dow);
    const classChanges = AppState.changes.filter((c) => c.status === 'aktif' && Number(c.class_id) === Number(cls?.id));

    root.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h1 class="h4 fw-bold mb-1" style="color:var(--geger-navy);">Portal Jadwal Kelas ${esc(cls?.code || '')}</h1>
          <div class="small text-muted">${esc(cls?.name || '')} · Wali Kelas: <strong class="text-dark">${esc(cls?.homeroom_name || '-')}</strong> · ${esc(cls?.student_count || 36)} Siswa</div>
        </div>
        <div class="d-flex flex-wrap align-items-center gap-2">
          <select class="form-select form-select-sm" id="dashSiswaClass" style="min-width:190px;">
            ${AppState.master.classes.map((c) => `<option value="${c.id}" ${Number(c.id) === Number(cls?.id) ? 'selected' : ''}>${esc(c.code)} (${esc(c.department_code)})</option>`).join('')}
          </select>
          <button type="button" class="btn btn-outline-navy btn-sm" id="btnSiswaQr"><i class="bi bi-qr-code me-1"></i>QR Kelas</button>
          <button type="button" class="btn btn-primary btn-sm" id="btnSiswaPdf"><i class="bi bi-file-earmark-pdf me-1"></i>Cetak PDF</button>
        </div>
      </div>

      ${classChanges.length ? `
        <div class="alert alert-warning d-flex align-items-start gap-3 mb-4 border">
          <i class="bi bi-exclamation-triangle-fill fs-5 mt-1"></i>
          <div>
            <div class="fw-bold small mb-1">Pemberitahuan Perubahan Jadwal Hari Ini</div>
            ${classChanges.map((ch) => `<div class="small">${esc(dayName(ch.day_of_week))} ${esc(ch.slot_label)} — <strong>${esc(CHANGE_LABELS[ch.change_type] || ch.change_type)}</strong>: ${esc(ch.reason)}</div>`).join('')}
          </div>
        </div>` : ''}

      <div class="geger-surface mb-4">
        <div class="geger-surface-header">
          <div>
            <h2 class="h6 fw-bold mb-0">Jadwal Pelajaran — Hari ${esc(dayName(dow))}</h2>
            <div class="small text-muted">${todayScheds.length} Jam Pelajaran terjadwal</div>
          </div>
          <div class="segmented-bar">
            ${DAYS.map((d) => `<button type="button" class="segmented-btn ${dow === d.id ? 'active' : ''}" data-siswa-day="${d.id}">${d.name}</button>`).join('')}
          </div>
        </div>
        <div class="geger-surface-body">
          ${todayScheds.length ? `
            <div class="row g-3">
              ${todayScheds.map((s) => {
                const chg = findActiveChange(s.class_id, dow, s.time_slot_id);
                return `
                  <div class="col-md-6 col-xl-4">
                    <div class="border rounded-3 p-3 h-100 ${chg ? 'border-warning bg-warning-subtle' : 'bg-white'}">
                      <div class="d-flex justify-content-between align-items-center mb-2">
                        <span class="font-mono small fw-semibold" style="color:var(--geger-purple);">${esc(s.slot_label)} · ${esc(s.start_time.slice(0,5))}–${esc(s.end_time.slice(0,5))}</span>
                        <span class="font-mono small text-muted">${esc(chg && chg.new_room_code !== '-' ? chg.new_room_code : s.room_code)}</span>
                      </div>
                      <div class="fw-bold mb-1" style="color:var(--geger-navy);">${esc(s.subject_name)}</div>
                      <div class="small text-muted mb-1">${esc(s.teacher_name)}</div>
                      <div class="small text-muted">${esc(s.room_name)} ${s.notes ? '· ' + esc(s.notes) : ''}</div>
                      ${chg ? `<div class="mt-2 small fw-semibold text-warning-emphasis">${esc(CHANGE_LABELS[chg.change_type])}: ${esc(chg.reason)}</div>` : ''}
                    </div>
                  </div>`;
              }).join('')}
            </div>` : `<div class="text-center text-muted py-4">Tidak ada jadwal pelajaran untuk kelas ${esc(cls?.code)} pada hari ${esc(dayName(dow))}.</div>`}
        </div>
      </div>`;

    document.getElementById('dashSiswaClass')?.addEventListener('change', (ev) => {
      AppState.filters.classId = Number(ev.target.value);
      renderDashboardSiswa(root);
    });
    root.querySelectorAll('[data-siswa-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.filters.dayOfWeek = Number(btn.dataset.siswaDay);
        renderDashboardSiswa(root);
      });
    });
    document.getElementById('btnSiswaQr')?.addEventListener('click', () => {
      AppState.filters.qrScope = 'class';
      AppState.filters.qrTargetId = Number(cls?.id || 1);
      navigateTo('qr-kelas');
    });
    document.getElementById('btnSiswaPdf')?.addEventListener('click', () => {
      AppState.filters.pdfScope = 'class';
      AppState.filters.pdfTargetId = Number(cls?.id || 1);
      navigateTo('export-pdf');
    });
  }

  /* ---- 4. JADWAL KELAS ---- */
  function renderJadwalKelas(root) {
    const deptFilter = AppState.filters.deptId;
    const filteredClasses = deptFilter
      ? AppState.master.classes.filter((c) => Number(c.department_id) === Number(deptFilter))
      : AppState.master.classes;

    if (!filteredClasses.some((c) => Number(c.id) === Number(AppState.filters.classId)) && filteredClasses[0]) {
      AppState.filters.classId = filteredClasses[0].id;
    }
    const cls = filteredClasses.find((c) => Number(c.id) === Number(AppState.filters.classId)) || filteredClasses[0];
    const entries = AppState.schedules.filter((s) => Number(s.class_id) === Number(cls?.id));
    const canEdit = AppState.user && ['admin', 'kurikulum'].includes(AppState.user.role);

    root.innerHTML = `
      <div class="geger-surface mb-4">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Jadwal Kelas ${esc(cls?.code || '')}</h1>
            <div class="small text-muted">${esc(cls?.name || '')} · Wali Kelas: ${esc(cls?.homeroom_name || '-')} · ${entries.length} JP/minggu</div>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <select class="form-select form-select-sm" id="jkDept" style="width:160px;">
              <option value="">Semua Jurusan</option>
              ${AppState.master.departments.map((d) => `<option value="${d.id}" ${String(deptFilter) === String(d.id) ? 'selected' : ''}>${esc(d.code)} — ${esc(d.name)}</option>`).join('')}
            </select>
            <select class="form-select form-select-sm" id="jkClass" style="width:170px;">
              ${filteredClasses.map((c) => `<option value="${c.id}" ${Number(c.id) === Number(cls?.id) ? 'selected' : ''}>${esc(c.code)}</option>`).join('')}
            </select>
            ${canEdit ? `<button type="button" class="btn btn-purple btn-sm" id="btnAddScheduleEntry"><i class="bi bi-plus-lg me-1"></i>Tambah Sesi</button>` : ''}
            <button type="button" class="btn btn-outline-navy btn-sm" id="btnJkQr"><i class="bi bi-qr-code me-1"></i>QR</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnJkPdf"><i class="bi bi-printer me-1"></i>PDF</button>
          </div>
        </div>
        ${buildWeeklyGridHtml(entries, 'class')}
      </div>`;

    document.getElementById('jkDept')?.addEventListener('change', (e) => {
      AppState.filters.deptId = e.target.value;
      renderJadwalKelas(root);
    });
    document.getElementById('jkClass')?.addEventListener('change', (e) => {
      AppState.filters.classId = Number(e.target.value);
      renderJadwalKelas(root);
    });
    document.getElementById('btnJkQr')?.addEventListener('click', () => {
      AppState.filters.qrScope = 'class';
      AppState.filters.qrTargetId = Number(cls?.id || 1);
      navigateTo('qr-kelas');
    });
    document.getElementById('btnJkPdf')?.addEventListener('click', () => {
      AppState.filters.pdfScope = 'class';
      AppState.filters.pdfTargetId = Number(cls?.id || 1);
      navigateTo('export-pdf');
    });
    document.getElementById('btnAddScheduleEntry')?.addEventListener('click', () => openAddScheduleModal(cls?.id));
    bindScheduleDetailClicks(root);
  }

  /* ---- 5. JADWAL GURU ---- */
  function renderJadwalGuru(root) {
    const tid = Number(AppState.filters.teacherId || AppState.master.teachers[0]?.id || 1);
    const teacher = AppState.master.teachers.find((t) => Number(t.id) === tid) || AppState.master.teachers[0];
    const entries = AppState.schedules.filter((s) => Number(s.teacher_id) === Number(teacher?.id));

    root.innerHTML = `
      <div class="geger-surface">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">${esc(teacher?.name || '')}</h1>
            <div class="small text-muted font-mono">Kode: ${esc(teacher?.code || '')} · Beban: ${entries.length} / ${esc(teacher?.max_hours_per_week || 24)} JP · ${esc(teacher?.specialty || '')}</div>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <select class="form-select form-select-sm" id="jgSelect" style="min-width:250px;">
              ${AppState.master.teachers.map((t) => `<option value="${t.id}" ${Number(t.id) === Number(teacher?.id) ? 'selected' : ''}>${esc(t.code)} — ${esc(t.name)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="btnJgPdf"><i class="bi bi-printer me-1"></i>Cetak PDF</button>
          </div>
        </div>
        ${buildWeeklyGridHtml(entries, 'teacher')}
      </div>`;

    document.getElementById('jgSelect')?.addEventListener('change', (e) => {
      AppState.filters.teacherId = Number(e.target.value);
      renderJadwalGuru(root);
    });
    document.getElementById('btnJgPdf')?.addEventListener('click', () => {
      AppState.filters.pdfScope = 'teacher';
      AppState.filters.pdfTargetId = Number(teacher?.id || 1);
      navigateTo('export-pdf');
    });
    bindScheduleDetailClicks(root);
  }

  /* ---- 6. JADWAL RUANGAN + PENCARI RUANG KOSONG ---- */
  function renderJadwalRuangan(root) {
    const rid = Number(AppState.filters.roomId || AppState.master.rooms[0]?.id || 1);
    const room = AppState.master.rooms.find((r) => Number(r.id) === rid) || AppState.master.rooms[0];
    const entries = AppState.schedules.filter((s) => Number(s.room_id) === Number(room?.id));
    const totalWeeklySlots = DAYS.length * AppState.master.time_slots.filter((ts) => !ts.is_break).length;
    const utilPct = totalWeeklySlots ? Math.round((entries.length / totalWeeklySlots) * 100) : 0;

    // Free room finder
    const freeDay = Number(AppState.filters.roomFreeDay || 1);
    const freeSlot = Number(AppState.filters.roomFreeSlot || 1);
    const busyRoomIds = new Set(
      AppState.schedules
        .filter((s) => Number(s.day_of_week) === freeDay && Number(s.time_slot_id) === freeSlot)
        .map((s) => Number(s.room_id))
    );
    const freeRooms = AppState.master.rooms.filter((r) => !busyRoomIds.has(Number(r.id)));

    root.innerHTML = `
      <div class="geger-surface mb-4">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">${esc(room?.code)} — ${esc(room?.name)}</h1>
            <div class="small text-muted">${esc(room?.room_type)} · ${esc(room?.building)} · Kapasitas ${esc(room?.capacity)} siswa · Utilisasi <strong class="font-mono text-dark">${utilPct}%</strong> (${entries.length}/${totalWeeklySlots} slot)</div>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <select class="form-select form-select-sm" id="jrSelect" style="min-width:240px;">
              ${AppState.master.rooms.map((r) => `<option value="${r.id}" ${Number(r.id) === Number(room?.id) ? 'selected' : ''}>${esc(r.code)} — ${esc(r.name)} (${esc(r.room_type)})</option>`).join('')}
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="btnJrPdf"><i class="bi bi-printer me-1"></i>PDF</button>
          </div>
        </div>
        ${buildWeeklyGridHtml(entries, 'room')}
      </div>

      <div class="geger-surface">
        <div class="geger-surface-header">
          <div>
            <h2 class="h6 fw-bold mb-0">Pencari Ruangan Kosong (Tersedia)</h2>
            <div class="small text-muted">Temukan ruang teori, lab, atau bengkel yang tidak terpakai untuk jadwal pengganti</div>
          </div>
          <div class="d-flex gap-2">
            <select class="form-select form-select-sm" id="freeDaySel">
              ${DAYS.map((d) => `<option value="${d.id}" ${freeDay === d.id ? 'selected' : ''}>${d.name}</option>`).join('')}
            </select>
            <select class="form-select form-select-sm" id="freeSlotSel">
              ${AppState.master.time_slots.filter((ts) => !ts.is_break).map((ts) => `<option value="${ts.id}" ${freeSlot === Number(ts.id) ? 'selected' : ''}>${esc(ts.label)} (${esc(ts.start_time.slice(0,5))})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="geger-surface-body">
          <div class="row g-2">
            ${freeRooms.length ? freeRooms.map((r) => `
              <div class="col-sm-6 col-lg-4">
                <div class="border rounded-2 p-3 d-flex justify-content-between align-items-center">
                  <div>
                    <div class="fw-semibold small">${esc(r.code)} — ${esc(r.name)}</div>
                    <div class="text-muted" style="font-size:0.75rem;">${esc(r.room_type)} · ${esc(r.building)}</div>
                  </div>
                  <span class="status-label status-published">Tersedia</span>
                </div>
              </div>`).join('') : `<div class="col-12 text-muted small">Seluruh ruangan sedang digunakan pada slot waktu tersebut.</div>`}
          </div>
        </div>
      </div>`;

    document.getElementById('jrSelect')?.addEventListener('change', (e) => {
      AppState.filters.roomId = Number(e.target.value);
      renderJadwalRuangan(root);
    });
    document.getElementById('freeDaySel')?.addEventListener('change', (e) => {
      AppState.filters.roomFreeDay = Number(e.target.value);
      renderJadwalRuangan(root);
    });
    document.getElementById('freeSlotSel')?.addEventListener('change', (e) => {
      AppState.filters.roomFreeSlot = Number(e.target.value);
      renderJadwalRuangan(root);
    });
    document.getElementById('btnJrPdf')?.addEventListener('click', () => {
      AppState.filters.pdfScope = 'room';
      AppState.filters.pdfTargetId = Number(room?.id || 1);
      navigateTo('export-pdf');
    });
    bindScheduleDetailClicks(root);
  }

  /* ---- 7. JADWAL HARI INI ---- */
  function renderJadwalHariIni(root) {
    const dow = Number(AppState.filters.dayOfWeek || 1);
    const deptFilter = AppState.filters.deptId;
    let list = AppState.schedules.filter((s) => Number(s.day_of_week) === dow);
    if (deptFilter) list = list.filter((s) => Number(s.department_id) === Number(deptFilter));
    const shown = list.slice(0, AppState.filters.todayLimit);

    root.innerHTML = `
      <div class="geger-surface">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Jadwal Harian — ${esc(dayName(dow))}</h1>
            <div class="small text-muted">Menampilkan ${shown.length} dari ${list.length} sesi pelajaran aktif</div>
          </div>
          <div class="d-flex flex-wrap align-items-center gap-2">
            <div class="segmented-bar">
              ${DAYS.map((d) => `<button type="button" class="segmented-btn ${dow === d.id ? 'active' : ''}" data-today-day="${d.id}">${d.name}</button>`).join('')}
            </div>
            <select class="form-select form-select-sm" id="todayDept" style="width:155px;">
              <option value="">Semua Jurusan</option>
              ${AppState.master.departments.map((d) => `<option value="${d.id}" ${String(deptFilter) === String(d.id) ? 'selected' : ''}>${esc(d.code)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table geger-table">
            <thead>
              <tr><th>Jam &amp; Waktu</th><th>Kelas</th><th>Mata Pelajaran</th><th>Guru Pengampu</th><th>Ruangan</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${shown.length ? shown.map((s) => {
                const chg = findActiveChange(s.class_id, dow, s.time_slot_id);
                return `
                  <tr data-sched-detail="${s.id}" style="cursor:pointer;">
                    <td class="font-mono small text-nowrap">${esc(s.slot_label)}<br><span class="text-muted">${esc(s.start_time.slice(0,5))}–${esc(s.end_time.slice(0,5))}</span></td>
                    <td class="fw-semibold">${esc(s.class_code)}</td>
                    <td><div class="fw-semibold">${esc(s.subject_name)}</div><div class="small text-muted font-mono">${esc(s.subject_code)}</div></td>
                    <td>${esc(s.teacher_name)}</td>
                    <td class="font-mono small">${esc(chg && chg.new_room_code !== '-' ? chg.new_room_code : s.room_code)}</td>
                    <td>${chg ? `<span class="status-label status-warning">${esc(CHANGE_LABELS[chg.change_type] || chg.change_type)}</span>` : `<span class="status-label status-published">Normal</span>`}</td>
                  </tr>`;
              }).join('') : `<tr><td colspan="6" class="text-center text-muted py-4">Tidak ada sesi terjadwal untuk filter ini.</td></tr>`}
            </tbody>
          </table>
        </div>
        ${list.length > shown.length ? `<div class="p-3 text-center border-top"><button type="button" class="btn btn-outline-navy btn-sm" id="btnMoreToday">Tampilkan 120 Sesi Berikutnya (${list.length - shown.length} tersisa)</button></div>` : ''}
      </div>`;

    root.querySelectorAll('[data-today-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.filters.dayOfWeek = Number(btn.dataset.todayDay);
        AppState.filters.todayLimit = 120;
        renderJadwalHariIni(root);
      });
    });
    document.getElementById('todayDept')?.addEventListener('change', (e) => {
      AppState.filters.deptId = e.target.value;
      AppState.filters.todayLimit = 120;
      renderJadwalHariIni(root);
    });
    document.getElementById('btnMoreToday')?.addEventListener('click', () => {
      AppState.filters.todayLimit += 120;
      renderJadwalHariIni(root);
    });
    bindScheduleDetailClicks(root);
  }

  /* ---- 8. JADWAL MINGGUAN (MATRIKS LINTAS KELAS) ---- */
  function renderJadwalMingguan(root) {
    const dow = Number(AppState.filters.weeklyDay || 1);
    const deptFilter = AppState.filters.deptId;
    const classes = deptFilter
      ? AppState.master.classes.filter((c) => Number(c.department_id) === Number(deptFilter))
      : AppState.master.classes;
    const slots = AppState.master.time_slots.filter((ts) => !ts.is_break);

    root.innerHTML = `
      <div class="geger-surface">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Matriks Lintas Kelas — ${esc(dayName(dow))}</h1>
            <div class="small text-muted">Pantauan serentak seluruh rombongan belajar dalam satu hari</div>
          </div>
          <div class="d-flex flex-wrap gap-2 align-items-center">
            <div class="segmented-bar">
              ${DAYS.map((d) => `<button type="button" class="segmented-btn ${dow === d.id ? 'active' : ''}" data-wk-day="${d.id}">${d.name}</button>`).join('')}
            </div>
            <select class="form-select form-select-sm" id="wkDept" style="width:155px;">
              <option value="">Semua Jurusan</option>
              ${AppState.master.departments.map((d) => `<option value="${d.id}" ${String(deptFilter) === String(d.id) ? 'selected' : ''}>${esc(d.code)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="timetable-wrap">
          <table class="timetable-grid">
            <thead>
              <tr>
                <th style="width:120px;">Kelas</th>
                ${slots.map((ts) => `<th class="font-mono">${esc(ts.label)}<br><span class="fw-normal text-muted" style="font-size:0.7rem;">${esc(ts.start_time.slice(0,5))}</span></th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${classes.map((c) => `
                <tr>
                  <td class="fw-bold small" style="color:var(--geger-navy);">${esc(c.code)}<div class="text-muted fw-normal" style="font-size:0.72rem;">${esc(c.department_code)}</div></td>
                  ${slots.map((ts) => {
                    const entry = AppState.schedules.find(
                      (s) => Number(s.day_of_week) === dow && Number(s.class_id) === Number(c.id) && Number(s.time_slot_id) === Number(ts.id)
                    );
                    if (!entry) return `<td class="text-muted small" style="opacity:.4;">—</td>`;
                    return `<td data-sched-detail="${entry.id}" style="cursor:pointer;">
                      <div class="fw-semibold" style="font-size:0.76rem;color:var(--geger-navy);">${esc(entry.subject_code)}</div>
                      <div class="font-mono text-muted" style="font-size:0.7rem;">${esc(entry.teacher_code)} · ${esc(entry.room_code)}</div>
                    </td>`;
                  }).join('')}
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    root.querySelectorAll('[data-wk-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.filters.weeklyDay = Number(btn.dataset.wkDay);
        renderJadwalMingguan(root);
      });
    });
    document.getElementById('wkDept')?.addEventListener('change', (e) => {
      AppState.filters.deptId = e.target.value;
      renderJadwalMingguan(root);
    });
    bindScheduleDetailClicks(root);
  }

  /* ---- 9. PENCARIAN JADWAL GLOBAL ---- */
  function renderPencarianJadwal(root) {
    const q = AppState.filters.searchQuery.trim().toLowerCase();
    const cat = AppState.filters.searchCategory;
    let results = AppState.schedules;
    if (cat) results = results.filter((s) => s.subject_category === cat);
    if (q) {
      results = results.filter((s) =>
        [s.subject_name, s.subject_code, s.teacher_name, s.teacher_code, s.class_code, s.room_code, s.room_name, dayName(s.day_of_week), s.notes]
          .some((v) => String(v || '').toLowerCase().includes(q))
      );
    }
    const shown = results.slice(0, AppState.filters.searchLimit);

    root.innerHTML = `
      <div class="geger-surface">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Pencarian Jadwal Terpadu</h1>
            <div class="small text-muted">Cari cepat berdasarkan guru, kelas, mata pelajaran, ruangan, atau hari</div>
          </div>
          <span class="font-mono small text-muted">${shown.length} / ${results.length} hasil</span>
        </div>
        <div class="geger-surface-body border-bottom">
          <div class="row g-2">
            <div class="col-md-7">
              <div class="input-group">
                <span class="input-group-text bg-white"><i class="bi bi-search text-muted"></i></span>
                <input type="search" class="form-control" id="globalSearchInput" placeholder="Contoh: Ihsan, X TSM 1, KKTKJ1, HC.X TBSM 1, Selasa..." value="${esc(AppState.filters.searchQuery)}">
              </div>
            </div>
            <div class="col-md-3">
              <select class="form-select" id="globalSearchCat">
                <option value="">Semua Kategori Mapel</option>
                <option value="Produktif" ${cat === 'Produktif' ? 'selected' : ''}>Produktif</option>
                <option value="Adaptif" ${cat === 'Adaptif' ? 'selected' : ''}>Adaptif</option>
                <option value="Normatif" ${cat === 'Normatif' ? 'selected' : ''}>Normatif</option>
                <option value="Kokurikuler" ${cat === 'Kokurikuler' ? 'selected' : ''}>Kokurikuler / Pembiasaan</option>
              </select>
            </div>
            <div class="col-md-2">
              <button type="button" class="btn btn-outline-navy w-100" id="btnResetSearch">Reset</button>
            </div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table geger-table">
            <thead><tr><th>Hari &amp; Jam</th><th>Kelas</th><th>Mata Pelajaran</th><th>Guru</th><th>Ruangan</th><th>Kategori</th></tr></thead>
            <tbody>
              ${shown.length ? shown.map((s) => `
                <tr data-sched-detail="${s.id}" style="cursor:pointer;">
                  <td class="font-mono small text-nowrap">${esc(dayName(s.day_of_week))} · ${esc(s.slot_label)}<br><span class="text-muted">${esc(s.start_time.slice(0,5))}–${esc(s.end_time.slice(0,5))}</span></td>
                  <td class="fw-semibold">${esc(s.class_code)}</td>
                  <td><div class="fw-semibold">${esc(s.subject_name)}</div><div class="small text-muted font-mono">${esc(s.subject_code)}</div></td>
                  <td>${esc(s.teacher_name)}</td>
                  <td class="font-mono small">${esc(s.room_code)}</td>
                  <td class="small text-muted">${esc(s.subject_category)}</td>
                </tr>`).join('') : `<tr><td colspan="6" class="text-center text-muted py-5">Tidak ditemukan jadwal yang cocok dengan kata kunci "${esc(AppState.filters.searchQuery)}".</td></tr>`}
            </tbody>
          </table>
        </div>
        ${results.length > shown.length ? `<div class="p-3 text-center border-top"><button type="button" class="btn btn-outline-navy btn-sm" id="btnMoreSearch">Tampilkan 120 Hasil Berikutnya (${results.length - shown.length} tersisa)</button></div>` : ''}
      </div>`;

    const input = document.getElementById('globalSearchInput');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      input.addEventListener('input', (e) => {
        AppState.filters.searchQuery = e.target.value;
        AppState.filters.searchLimit = 120;
        renderPencarianJadwal(root);
      });
    }
    document.getElementById('globalSearchCat')?.addEventListener('change', (e) => {
      AppState.filters.searchCategory = e.target.value;
      AppState.filters.searchLimit = 120;
      renderPencarianJadwal(root);
    });
    document.getElementById('btnResetSearch')?.addEventListener('click', () => {
      AppState.filters.searchQuery = '';
      AppState.filters.searchCategory = '';
      AppState.filters.searchLimit = 120;
      renderPencarianJadwal(root);
    });
    document.getElementById('btnMoreSearch')?.addEventListener('click', () => {
      AppState.filters.searchLimit += 120;
      renderPencarianJadwal(root);
    });
    bindScheduleDetailClicks(root);
  }

  /* ---- 10. IMPORT JADWAL ASC TIMETABLES (XML, HTML, CSV, XLSX) ---- */
  function renderImportAsc(root) {
    const prev = AppState.lastImportPreview;
    const ms = prev?.report?.meta_sync;
    const pq = (AppState.filters.previewSearch || '').trim().toLowerCase();
    const filteredPrevRows = prev
      ? prev.report.rows.filter((r) => !pq || [r.class_code, r.subject_code, r.subject_name, r.teacher_code, r.teacher_name, r.room_code, r.status, dayName(r.day_of_week)].some((v) => String(v || '').toLowerCase().includes(pq)))
      : [];
    const shownPrevRows = filteredPrevRows.slice(0, AppState.filters.previewLimit);

    root.innerHTML = `
      <div class="row g-4">
        <div class="col-lg-5">
          <div class="geger-surface">
            <div class="geger-surface-header">
              <div>
                <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Import Ekspor aSc TimeTables</h1>
                <div class="small text-muted">Adapter mandiri: XML (windows-1252/UTF-8), HTML, CSV, XLSX</div>
              </div>
            </div>
            <div class="geger-surface-body">
              <form id="ascUploadForm">
                <div class="asc-dropzone mb-3" id="ascDropzone">
                  <i class="bi bi-file-earmark-arrow-up fs-2" style="color:var(--geger-purple);"></i>
                  <div class="fw-semibold mt-2">Pilih atau Tarik File Ekspor aSc TimeTables</div>
                  <div class="small text-muted mb-3">Mendukung .xml, .html, .csv, dan .xlsx — diproses ke preview sebelum Draft</div>
                  <input type="file" id="ascFileInput" name="asc_file" accept=".xml,.html,.htm,.csv,.xlsx" class="form-control form-control-sm">
                </div>
                <button type="submit" class="btn btn-purple w-100 mb-3"><i class="bi bi-search me-1"></i>Analisis &amp; Preview Sebelum Import</button>
              </form>

              <div class="border-top pt-3">
                <div class="small fw-semibold mb-2">File XML Resmi SMKN 1 Geger (Siap Uji Langsung):</div>
                <button type="button" class="btn btn-cyan btn-sm w-100 mb-3" id="btnLoadRealGegerXml">
                  <i class="bi bi-lightning-charge-fill me-1"></i>Muat XML aSc SMKN 1 Geger (39 Kelas · 67 Guru · 12 Jam)
                </button>

                <div class="small fw-semibold mb-2">Atau Uji Format Adapter Lainnya:</div>
                <div class="d-grid gap-2" style="grid-template-columns:1fr 1fr;">
                  <button type="button" class="btn btn-outline-navy btn-sm" data-sample-asc="xml">Contoh aSc XML</button>
                  <button type="button" class="btn btn-outline-navy btn-sm" data-sample-asc="html">Contoh aSc HTML</button>
                  <button type="button" class="btn btn-outline-navy btn-sm" data-sample-asc="csv">Contoh aSc CSV</button>
                  <button type="button" class="btn btn-outline-navy btn-sm" data-sample-asc="xlsx">Contoh aSc XLSX</button>
                </div>
                <div class="small text-muted mt-3">
                  Keamanan alur kerja: Hasil import <strong>tidak pernah menimpa jadwal aktif secara langsung</strong>. Data selalu disimpan sebagai versi <strong>DRAFT</strong> untuk ditinjau terlebih dahulu.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-lg-7">
          <div class="geger-surface">
            <div class="geger-surface-header">
              <div>
                <h2 class="h6 fw-bold mb-0">Preview &amp; Commit ke Draft Versi</h2>
                <div class="small text-muted">${prev ? `File: ${esc(prev.filename)} (${esc(prev.format.toUpperCase())})` : 'Unggah file atau klik tombol Muat XML aSc SMKN 1 Geger di sebelah kiri'}</div>
              </div>
              ${prev ? `<button type="button" class="btn btn-outline-navy btn-sm" data-nav="validasi-import">Buka Laporan Validasi</button>` : ''}
            </div>
            <div class="geger-surface-body">
              ${prev ? `
                <div class="row g-2 mb-3">
                  <div class="col-3"><div class="border rounded-2 p-2 text-center"><div class="small text-muted">Total Sesi</div><div class="fw-bold font-mono fs-5">${prev.report.summary.total_rows}</div></div></div>
                  <div class="col-3"><div class="border rounded-2 p-2 text-center"><div class="small text-muted">Siap Import</div><div class="fw-bold font-mono fs-5 text-success">${prev.report.summary.valid_rows}</div></div></div>
                  <div class="col-3"><div class="border rounded-2 p-2 text-center"><div class="small text-muted">Bentrok</div><div class="fw-bold font-mono fs-5 text-danger">${prev.report.summary.conflict_count}</div></div></div>
                  <div class="col-3"><div class="border rounded-2 p-2 text-center"><div class="small text-muted">Peringatan</div><div class="fw-bold font-mono fs-5 text-warning-emphasis">${prev.report.summary.warning_count}</div></div></div>
                </div>

                ${ms && ms.available ? `
                  <div class="border rounded-2 p-3 mb-3 bg-light-subtle">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                      <span class="small fw-bold" style="color:var(--geger-navy);"><i class="bi bi-arrow-repeat me-1 text-primary"></i>Auto-Sinkronisasi Master Data dari XML aSc</span>
                      <span class="font-mono small text-muted">${esc(prev.report.summary.shared_event_rows || 0)} sesi kegiatan bersama</span>
                    </div>
                    <div class="row g-2 text-center">
                      <div class="col-4 col-md-2"><div class="border rounded-2 bg-white py-1 px-2"><div class="text-muted" style="font-size:0.7rem;">Slot Jam</div><div class="fw-bold font-mono small">${ms.periods.total}</div></div></div>
                      <div class="col-4 col-md-2"><div class="border rounded-2 bg-white py-1 px-2"><div class="text-muted" style="font-size:0.7rem;">Jurusan</div><div class="fw-bold font-mono small">${ms.departments.total}</div></div></div>
                      <div class="col-4 col-md-2"><div class="border rounded-2 bg-white py-1 px-2"><div class="text-muted" style="font-size:0.7rem;">Kelas</div><div class="fw-bold font-mono small">${ms.classes.total}</div></div></div>
                      <div class="col-4 col-md-2"><div class="border rounded-2 bg-white py-1 px-2"><div class="text-muted" style="font-size:0.7rem;">Guru</div><div class="fw-bold font-mono small">${ms.teachers.total}</div></div></div>
                      <div class="col-4 col-md-2"><div class="border rounded-2 bg-white py-1 px-2"><div class="text-muted" style="font-size:0.7rem;">Mapel</div><div class="fw-bold font-mono small">${ms.subjects.total}</div></div></div>
                      <div class="col-4 col-md-2"><div class="border rounded-2 bg-white py-1 px-2"><div class="text-muted" style="font-size:0.7rem;">Ruangan</div><div class="fw-bold font-mono small">${ms.rooms.total}</div></div></div>
                    </div>
                  </div>` : ''}

                <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
                  <input type="search" class="form-control form-control-sm" id="prevFilterInput" placeholder="Filter preview (kelas, mapel, guru, bentrok)..." value="${esc(AppState.filters.previewSearch)}" style="max-width:290px;">
                  <span class="font-mono small text-muted">${shownPrevRows.length} / ${filteredPrevRows.length} baris</span>
                </div>

                <div class="table-responsive border rounded-2 mb-3" style="max-height:260px;">
                  <table class="table geger-table table-sm">
                    <thead><tr><th>#</th><th>Hari/Jam</th><th>Kelas</th><th>Mapel</th><th>Guru</th><th>Ruang</th><th>Status</th></tr></thead>
                    <tbody>
                      ${shownPrevRows.map((r) => `
                        <tr>
                          <td class="font-mono small">${esc(r.row_num)}</td>
                          <td class="font-mono small text-nowrap">${esc(dayName(r.day_of_week))} J-${esc(r.period)}</td>
                          <td class="fw-semibold small text-nowrap">${esc(r.class_code)}</td>
                          <td class="small">${esc(r.subject_code)}</td>
                          <td class="small">${r.teacher_code ? esc(r.teacher_code) : '<span class="text-muted">Umum</span>'}</td>
                          <td class="font-mono small text-nowrap">${esc(r.room_code || '-')}</td>
                          <td>
                            <span class="status-label ${r.status === 'valid' ? 'status-published' : r.status === 'conflict' ? 'status-conflict' : 'status-warning'}">
                              ${esc(r.status)}
                            </span>
                          </td>
                        </tr>`).join('')}
                    </tbody>
                  </table>
                  ${filteredPrevRows.length > shownPrevRows.length ? `<div class="p-2 text-center border-top bg-light"><button type="button" class="btn btn-outline-navy btn-sm py-0 px-3" id="btnMorePreview">Muat +100 Baris (${filteredPrevRows.length - shownPrevRows.length} tersisa)</button></div>` : ''}
                </div>

                <form id="commitDraftForm" class="border-top pt-3">
                  <div class="row g-2 mb-3">
                    <div class="col-md-4">
                      <label class="form-label small fw-medium">Kode Versi Draft</label>
                      <input type="text" class="form-control form-control-sm font-mono" name="version_code" value="V2026.${esc(prev.format.toUpperCase())}-${esc(prev.batch_id)}" required>
                    </div>
                    <div class="col-md-8">
                      <label class="form-label small fw-medium">Judul Draft Jadwal</label>
                      <input type="text" class="form-control form-control-sm" name="title" value="Draft Import aSc (${esc(prev.filename)})" required>
                    </div>
                    <div class="col-md-6">
                      <label class="form-label small fw-medium">Tahun Ajaran</label>
                      <input type="text" class="form-control form-control-sm" name="academic_year" value="2026/2027">
                    </div>
                    <div class="col-md-6">
                      <label class="form-label small fw-medium">Semester</label>
                      <select class="form-select form-select-sm" name="semester"><option value="Ganjil">Ganjil</option><option value="Genap">Genap</option></select>
                    </div>
                  </div>
                  <div class="mb-3">
                    ${ms && ms.available ? `
                      <div class="form-check">
                        <input class="form-check-input" type="checkbox" name="auto_sync_master" id="chkAutoSync" checked>
                        <label class="form-check-label small fw-medium" for="chkAutoSync">Sinkronkan otomatis Master Data (Jam 0–11, Jurusan, Kelas, Guru, Mapel, Ruangan) dari XML</label>
                      </div>` : ''}
                    <div class="form-check">
                      <input class="form-check-input" type="checkbox" name="include_conflicts" id="chkIncludeConf">
                      <label class="form-check-label small text-muted" for="chkIncludeConf">Tetap sertakan baris bentrok (tidak disarankan sebelum perbaikan di aSc)</label>
                    </div>
                  </div>
                  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <span class="small text-muted">Jadwal aktif tetap aman hingga dipublikasikan di Versioning.</span>
                    <button type="submit" class="btn btn-primary btn-sm px-4"><i class="bi bi-check2-circle me-1"></i>Simpan sebagai Draft Versi</button>
                  </div>
                </form>
              ` : `<div class="text-center text-muted py-5">Belum ada file yang dipratinjau. Unggah file ekspor aSc TimeTables atau klik tombol <strong>Muat XML aSc SMKN 1 Geger</strong> di sebelah kiri.</div>`}
            </div>
          </div>
        </div>
      </div>`;

    async function runPreview(formData) {
      const res = await apiFetch('api/import.php?action=preview', { method: 'POST', body: formData });
      if (!res.ok) {
        showToast(res.error || 'Gagal mengurai file aSc.', 'danger');
        return;
      }
      AppState.lastImportPreview = res;
      AppState.filters.previewLimit = 80;
      AppState.filters.previewSearch = '';
      AppState.filters.validationLimit = 80;
      await refreshAllData();
      showToast(`Preview berhasil (${res.format.toUpperCase()}): ${res.report.summary.total_rows} sesi dianalisis, ${res.report.summary.conflict_count} bentrok.`, 'success');
      renderImportAsc(root);
    }

    document.getElementById('ascUploadForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fileInput = document.getElementById('ascFileInput');
      if (!fileInput || !fileInput.files.length) {
        showToast('Silakan pilih file XML, HTML, CSV, atau XLSX terlebih dahulu.', 'danger');
        return;
      }
      const fd = new FormData();
      fd.append('asc_file', fileInput.files[0]);
      await runPreview(fd);
    });

    document.getElementById('btnLoadRealGegerXml')?.addEventListener('click', async () => {
      try {
        const resp = await fetch('/assets/aistudio/test_d177a936.xml');
        if (!resp.ok) throw new Error('File XML bawaan SMKN 1 Geger tidak ditemukan.');
        const blob = await resp.blob();
        const file = new File([blob], 'smkn1geger_asc_export.xml', { type: 'application/xml' });
        const fd = new FormData();
        fd.append('asc_file', file);
        await runPreview(fd);
      } catch (err) {
        showToast(err.message || 'Gagal memuat file XML SMKN 1 Geger.', 'danger');
      }
    });

    root.querySelectorAll('[data-sample-asc]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const fd = new FormData();
        fd.append('sample_format', btn.dataset.sampleAsc);
        await runPreview(fd);
      });
    });

    const pSearch = document.getElementById('prevFilterInput');
    if (pSearch) {
      pSearch.addEventListener('input', (e) => {
        AppState.filters.previewSearch = e.target.value;
        AppState.filters.previewLimit = 80;
        renderImportAsc(root);
        const inp = document.getElementById('prevFilterInput');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      });
    }
    document.getElementById('btnMorePreview')?.addEventListener('click', () => {
      AppState.filters.previewLimit += 100;
      renderImportAsc(root);
    });

    document.getElementById('commitDraftForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        batch_id: prev.batch_id,
        version_code: fd.get('version_code'),
        title: fd.get('title'),
        academic_year: fd.get('academic_year'),
        semester: fd.get('semester'),
        auto_sync_master: Boolean(document.getElementById('chkAutoSync')?.checked ?? true),
        include_conflicts: Boolean(document.getElementById('chkIncludeConf')?.checked ?? false),
        notes: `Import aSc (${prev.format.toUpperCase()}) dari ${prev.filename}`,
      };
      const res = await apiFetch('api/import.php?action=commit_draft', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        showToast(res.error || 'Gagal menyimpan draft.', 'danger');
        return;
      }
      await refreshAllData();
      showToast(res.message || 'Draft berhasil dibuat.', 'success');
      navigateTo('versioning');
    });
  }

  /* ---- 11. VALIDASI IMPORT ---- */
  function renderValidasiImport(root) {
    const prev = AppState.lastImportPreview;
    const vf = AppState.filters.validationFilter;
    const rows = prev ? prev.report.rows.filter((r) => vf === 'all' || r.status === vf) : [];
    const shownRows = rows.slice(0, AppState.filters.validationLimit);

    root.innerHTML = `
      <div class="geger-surface mb-4">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Mesin Validasi &amp; Deteksi Bentrok Import aSc</h1>
            <div class="small text-muted">Memeriksa bentrok guru, ruangan, kelas, kegiatan bersama multi-kelas, dan master data sebelum publikasi</div>
          </div>
          <div class="d-flex gap-2">
            <div class="segmented-bar">
              ${['all', 'valid', 'conflict', 'warning'].map((st) => `
                <button type="button" class="segmented-btn ${vf === st ? 'active' : ''}" data-vf="${st}">
                  ${st === 'all' ? 'Semua' : st === 'valid' ? 'Valid' : st === 'conflict' ? 'Bentrok' : 'Peringatan'}
                </button>`).join('')}
            </div>
            <button type="button" class="btn btn-purple btn-sm" data-nav="import-asc">Unggah Baru</button>
          </div>
        </div>
        <div class="geger-surface-body">
          ${prev ? `
            ${prev.report.conflicts.length ? `
              <div class="alert alert-danger small mb-3">
                <strong>Terdeteksi ${prev.report.conflicts.length} Bentrok Jadwal:</strong>
                <ul class="mb-0 mt-1 ps-3">
                  ${prev.report.conflicts.slice(0, 25).map((c) => `<li>${esc(c.message)}</li>`).join('')}
                </ul>
              </div>` : `<div class="alert alert-success small mb-3">Tidak ada bentrok guru, ruangan, maupun kelas pada batch preview <strong>${esc(prev.filename)}</strong>.</div>`}
            <div class="d-flex justify-content-between align-items-center mb-2 small text-muted">
              <span>Menampilkan ${shownRows.length} dari ${rows.length} baris (filter: <strong>${esc(vf)}</strong>)</span>
              <span class="font-mono">Kegiatan Bersama: ${esc(prev.report.summary.shared_event_rows || 0)} · Tanpa Guru Tunggal: ${esc(prev.report.summary.unassigned_teacher_rows || 0)}</span>
            </div>
            <div class="table-responsive">
              <table class="table geger-table">
                <thead><tr><th>Baris</th><th>Hari &amp; Jam</th><th>Kelas</th><th>Mapel</th><th>Guru</th><th>Ruang</th><th>Status &amp; Temuan</th></tr></thead>
                <tbody>
                  ${shownRows.map((r) => `
                    <tr>
                      <td class="font-mono small">#${esc(r.row_num)}</td>
                      <td class="font-mono small text-nowrap">${esc(dayName(r.day_of_week))} J-${esc(r.period)}</td>
                      <td class="fw-semibold text-nowrap">${esc(r.class_code)}</td>
                      <td>${esc(r.subject_code)}</td>
                      <td>${r.teacher_code ? esc(r.teacher_code) : '<span class="text-muted">Kegiatan Umum</span>'}</td>
                      <td class="font-mono small text-nowrap">${esc(r.room_code || '-')}</td>
                      <td>
                        <span class="status-label ${r.status === 'valid' ? 'status-published' : r.status === 'conflict' ? 'status-conflict' : 'status-warning'}">${esc(r.status)}</span>
                        ${r.issues && r.issues.length ? `<div class="small text-danger mt-1">${esc(r.issues.join(' '))}</div>` : (r.needs_auto_sync ? `<div class="small text-muted mt-1">Auto-sinkronisasi master dari XML</div>` : '')}
                      </td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
            ${rows.length > shownRows.length ? `<div class="pt-3 text-center"><button type="button" class="btn btn-outline-navy btn-sm" id="btnMoreVal">Tampilkan +100 Baris (${rows.length - shownRows.length} tersisa)</button></div>` : ''}
          ` : `<div class="text-center text-muted py-4">Belum ada batch preview aktif. Silakan uji parser di modul <strong>Import Jadwal aSc</strong>.</div>`}
        </div>
      </div>

      <div class="geger-surface">
        <div class="geger-surface-header">
          <h2 class="h6 fw-bold mb-0">Riwayat Batch Import aSc TimeTables</h2>
        </div>
        <div class="table-responsive">
          <table class="table geger-table">
            <thead><tr><th>Waktu</th><th>File Sumber</th><th>Format</th><th>Baris / Valid / Bentrok</th><th>Status</th><th>Pengunggah</th></tr></thead>
            <tbody>
              ${AppState.importBatches.map((b) => `
                <tr>
                  <td class="font-mono small">${esc(b.created_at)}</td>
                  <td class="fw-semibold small">${esc(b.original_filename)}</td>
                  <td class="font-mono small text-uppercase">${esc(b.source_format)}</td>
                  <td class="font-mono small">${esc(b.total_rows)} / <span class="text-success">${esc(b.valid_rows)}</span> / <span class="text-danger">${esc(b.conflict_count)}</span></td>
                  <td><span class="status-label ${b.status === 'committed' ? 'status-published' : 'status-draft'}">${esc(b.status)}</span></td>
                  <td class="small text-muted">${esc(b.uploaded_by_name || '-')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    root.querySelectorAll('[data-vf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.filters.validationFilter = btn.dataset.vf;
        AppState.filters.validationLimit = 80;
        renderValidasiImport(root);
      });
    });
    document.getElementById('btnMoreVal')?.addEventListener('click', () => {
      AppState.filters.validationLimit += 100;
      renderValidasiImport(root);
    });
  }

  /* ---- 12. VERSIONING JADWAL (DRAFT / PUBLISH / ARCHIVE) ---- */
  function renderVersioning(root) {
    root.innerHTML = `
      <div class="geger-surface mb-4">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Versioning Jadwal (Draft · Publish · Archive)</h1>
            <div class="small text-muted">Kelola siklus hidup jadwal secara aman dengan rollback instan tanpa kehilangan arsip lama</div>
          </div>
          <button type="button" class="btn btn-purple btn-sm" id="btnNewDraftModal"><i class="bi bi-plus-lg me-1"></i>Buat Draft Manual</button>
        </div>
        <div class="table-responsive">
          <table class="table geger-table">
            <thead>
              <tr><th>Kode Versi</th><th>Judul &amp; Catatan</th><th>Periode</th><th>Sumber</th><th>Sesi</th><th>Status</th><th class="text-end">Aksi</th></tr>
            </thead>
            <tbody>
              ${AppState.versions.map((v) => `
                <tr>
                  <td class="font-mono fw-semibold">${esc(v.version_code)}</td>
                  <td>
                    <div class="fw-semibold">${esc(v.title)}</div>
                    <div class="small text-muted">${esc(v.notes || '-')}</div>
                  </td>
                  <td class="small text-nowrap">${esc(v.academic_year)} · ${esc(v.semester)}</td>
                  <td class="font-mono small text-uppercase">${esc(v.source_format)}</td>
                  <td class="font-mono small">${esc(v.total_entries ?? 0)} JP</td>
                  <td>
                    <span class="status-label ${v.status === 'published' ? 'status-published' : v.status === 'draft' ? 'status-draft' : 'status-archived'}">
                      ${v.status === 'published' ? 'Published (Aktif)' : v.status === 'draft' ? 'Draft' : 'Archived'}
                    </span>
                  </td>
                  <td class="text-end text-nowrap">
                    ${v.status !== 'published' ? `<button type="button" class="btn btn-primary btn-sm py-1 px-2 me-1" data-ver-publish="${v.id}">Publikasikan</button>` : ''}
                    ${v.status === 'draft' ? `<button type="button" class="btn btn-outline-navy btn-sm py-1 px-2 me-1" data-ver-archive="${v.id}">Arsipkan</button>` : ''}
                    ${v.status !== 'published' ? `<button type="button" class="btn btn-outline-danger btn-sm py-1 px-2" data-ver-delete="${v.id}"><i class="bi bi-trash"></i></button>` : `<span class="small text-muted">Aktif</span>`}
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    root.querySelectorAll('[data-ver-publish]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await apiFetch('api/versions.php', {
          method: 'POST',
          body: JSON.stringify({ action: 'publish', id: Number(btn.dataset.verPublish) }),
        });
        if (!res.ok) return showToast(res.error || 'Gagal mempublikasikan.', 'danger');
        await refreshAllData();
        // Auto-select first populated class/teacher/room in the newly active version
        if (AppState.schedules.length) {
          if (!AppState.schedules.some((s) => Number(s.class_id) === Number(AppState.filters.classId))) {
            AppState.filters.classId = AppState.schedules[0].class_id;
          }
          const withTeacher = AppState.schedules.find((s) => s.teacher_id);
          if (withTeacher && !AppState.schedules.some((s) => Number(s.teacher_id) === Number(AppState.filters.teacherId))) {
            AppState.filters.teacherId = withTeacher.teacher_id;
          }
          const withRoom = AppState.schedules.find((s) => s.room_id);
          if (withRoom && !AppState.schedules.some((s) => Number(s.room_id) === Number(AppState.filters.roomId))) {
            AppState.filters.roomId = withRoom.room_id;
          }
        }
        showToast(res.message || 'Versi berhasil dipublikasikan.', 'success');
        updateTopbar();
        renderVersioning(root);
      });
    });

    root.querySelectorAll('[data-ver-archive]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await apiFetch('api/versions.php', {
          method: 'POST',
          body: JSON.stringify({ action: 'archive', id: Number(btn.dataset.verArchive) }),
        });
        if (!res.ok) return showToast(res.error || 'Gagal mengarsipkan.', 'danger');
        await refreshAllData();
        showToast('Versi berhasil diarsipkan.', 'success');
        renderVersioning(root);
      });
    });

    root.querySelectorAll('[data-ver-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await apiFetch(`api/versions.php?id=${btn.dataset.verDelete}`, { method: 'DELETE' });
        if (!res.ok) return showToast(res.error || 'Gagal menghapus versi.', 'danger');
        await refreshAllData();
        showToast('Versi berhasil dihapus.', 'success');
        renderVersioning(root);
      });
    });

    document.getElementById('btnNewDraftModal')?.addEventListener('click', () => {
      openGenericModal('Buat Draft Versi Jadwal Baru', `
        <form id="formCreateDraft">
          <div class="mb-3"><label class="form-label small fw-medium">Kode Versi</label><input class="form-control font-mono" name="version_code" value="V2026.DRAFT-${Date.now().toString().slice(-3)}" required></div>
          <div class="mb-3"><label class="form-label small fw-medium">Judul Versi</label><input class="form-control" name="title" placeholder="Contoh: Draft Penyesuaian UAS" required></div>
          <div class="row g-2 mb-3">
            <div class="col-6"><label class="form-label small fw-medium">Tahun Ajaran</label><input class="form-control" name="academic_year" value="2026/2027"></div>
            <div class="col-6"><label class="form-label small fw-medium">Semester</label><select class="form-select" name="semester"><option>Ganjil</option><option>Genap</option></select></div>
          </div>
          <div class="mb-3"><label class="form-label small fw-medium">Catatan</label><textarea class="form-control" name="notes" rows="2"></textarea></div>
          <button type="submit" class="btn btn-purple w-100">Simpan Draft</button>
        </form>
      `, () => {
        document.getElementById('formCreateDraft')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.target);
          const res = await apiFetch('api/versions.php', {
            method: 'POST',
            body: JSON.stringify({
              action: 'create_draft',
              version_code: fd.get('version_code'),
              title: fd.get('title'),
              academic_year: fd.get('academic_year'),
              semester: fd.get('semester'),
              notes: fd.get('notes'),
            }),
          });
          if (!res.ok) return showToast(res.error || 'Gagal membuat draft.', 'danger');
          closeGenericModal();
          await refreshAllData();
          showToast('Draft baru berhasil dibuat.', 'success');
          renderVersioning(root);
        });
      });
    });
  }

  /* ---- 13. PERUBAHAN JADWAL HARIAN ---- */
  function renderPerubahanJadwal(root) {
    const today = new Date().toISOString().slice(0, 10);
    root.innerHTML = `
      <div class="row g-4">
        <div class="col-lg-4">
          <div class="geger-surface">
            <div class="geger-surface-header">
              <h1 class="h6 fw-bold mb-0" style="color:var(--geger-navy);">Catat Perubahan Insidental</h1>
            </div>
            <div class="geger-surface-body">
              <form id="formAddChange">
                <div class="row g-2 mb-2">
                  <div class="col-6"><label class="form-label small fw-medium">Tanggal</label><input type="date" name="effective_date" class="form-control form-control-sm" value="${today}" required></div>
                  <div class="col-6"><label class="form-label small fw-medium">Hari</label><select name="day_of_week" class="form-select form-select-sm">${DAYS.map((d) => `<option value="${d.id}">${d.name}</option>`).join('')}</select></div>
                </div>
                <div class="row g-2 mb-2">
                  <div class="col-6"><label class="form-label small fw-medium">Kelas</label><select name="class_id" class="form-select form-select-sm">${AppState.master.classes.map((c) => `<option value="${c.id}">${esc(c.code)}</option>`).join('')}</select></div>
                  <div class="col-6"><label class="form-label small fw-medium">Jam Ke</label><select name="time_slot_id" class="form-select form-select-sm">${AppState.master.time_slots.filter((ts) => !ts.is_break).map((ts) => `<option value="${ts.id}">${esc(ts.label)}</option>`).join('')}</select></div>
                </div>
                <div class="mb-2">
                  <label class="form-label small fw-medium">Jenis Perubahan</label>
                  <select name="change_type" class="form-select form-select-sm">
                    ${Object.entries(CHANGE_LABELS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}
                  </select>
                </div>
                <div class="mb-2">
                  <label class="form-label small fw-medium">Guru Pengganti (Opsional)</label>
                  <select name="substitute_teacher_id" class="form-select form-select-sm">
                    <option value="">— Tidak diganti —</option>
                    ${AppState.master.teachers.map((t) => `<option value="${t.id}">${esc(t.code)} — ${esc(t.name)}</option>`).join('')}
                  </select>
                </div>
                <div class="mb-2">
                  <label class="form-label small fw-medium">Ruangan Baru (Opsional)</label>
                  <select name="new_room_id" class="form-select form-select-sm">
                    <option value="">— Tetap —</option>
                    ${AppState.master.rooms.map((r) => `<option value="${r.id}">${esc(r.code)} — ${esc(r.name)}</option>`).join('')}
                  </select>
                </div>
                <div class="mb-3">
                  <label class="form-label small fw-medium">Alasan / Instruksi Piket</label>
                  <textarea name="reason" class="form-control form-control-sm" rows="2" placeholder="Contoh: Guru mengikuti diklat, siswa mengerjakan modul di HC.XII TKJ 1." required></textarea>
                </div>
                <button type="submit" class="btn btn-primary btn-sm w-100">Publikasikan Perubahan</button>
              </form>
            </div>
          </div>
        </div>

        <div class="col-lg-8">
          <div class="geger-surface">
            <div class="geger-surface-header">
              <h2 class="h6 fw-bold mb-0">Daftar Perubahan Jadwal &amp; Guru Piket</h2>
              <span class="small text-muted">Otomatis tampil di Dashboard Siswa &amp; Digital Display</span>
            </div>
            <div class="table-responsive">
              <table class="table geger-table">
                <thead><tr><th>Tanggal &amp; Kelas</th><th>Jenis</th><th>Pengganti / Ruang</th><th>Alasan</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  ${AppState.changes.map((ch) => `
                    <tr>
                      <td class="text-nowrap">
                        <div class="fw-semibold small">${esc(ch.class_code)} · ${esc(ch.slot_label)}</div>
                        <div class="font-mono text-muted" style="font-size:0.74rem;">${esc(ch.effective_date)} (${esc(dayName(ch.day_of_week))})</div>
                      </td>
                      <td><span class="status-label status-warning">${esc(CHANGE_LABELS[ch.change_type] || ch.change_type)}</span></td>
                      <td class="small">
                        ${ch.substitute_teacher_name && ch.substitute_teacher_name !== '-' ? `<div>Guru: ${esc(ch.substitute_teacher_name)}</div>` : ''}
                        ${ch.new_room_code && ch.new_room_code !== '-' ? `<div class="font-mono">Ruang: ${esc(ch.new_room_code)}</div>` : ''}
                      </td>
                      <td class="small text-muted">${esc(ch.reason)}</td>
                      <td><span class="status-label ${ch.status === 'aktif' ? 'status-cyan' : 'status-archived'}">${esc(ch.status)}</span></td>
                      <td class="text-end text-nowrap">
                        ${ch.status === 'aktif' ? `<button type="button" class="btn btn-outline-navy btn-sm py-1 px-2" data-chg-done="${ch.id}">Selesai</button>` : ''}
                      </td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>`;

    document.getElementById('formAddChange')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const res = await apiFetch('api/changes.php', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(fd.entries())),
      });
      if (!res.ok) return showToast(res.error || 'Gagal menyimpan perubahan.', 'danger');
      await refreshAllData();
      showToast('Perubahan jadwal berhasil dipublikasikan.', 'success');
      renderPerubahanJadwal(root);
    });

    root.querySelectorAll('[data-chg-done]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await apiFetch('api/changes.php', {
          method: 'PATCH',
          body: JSON.stringify({ id: Number(btn.dataset.chgDone), status: 'selesai' }),
        });
        await refreshAllData();
        showToast('Perubahan ditandai selesai.', 'success');
        renderPerubahanJadwal(root);
      });
    });
  }

  /* ---- 14. QR CODE KELAS ---- */
  function renderQrKelas(root) {
    const scope = AppState.filters.qrScope || 'class';
    const items = scope === 'class'
      ? AppState.master.classes
      : scope === 'teacher'
        ? AppState.master.teachers
        : AppState.master.rooms;
    if (!items.some((x) => Number(x.id) === Number(AppState.filters.qrTargetId)) && items[0]) {
      AppState.filters.qrTargetId = items[0].id;
    }
    const target = items.find((x) => Number(x.id) === Number(AppState.filters.qrTargetId)) || items[0];
    const baseUrl = global.location.origin + global.location.pathname;
    const qrUrl = `${baseUrl}?view=${scope}&id=${target?.id || 1}`;
    const qrSvg = buildQrSvg(qrUrl, 210);

    root.innerHTML = `
      <div class="row g-4">
        <div class="col-lg-5 no-print">
          <div class="geger-surface">
            <div class="geger-surface-header">
              <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Generator QR Code Jadwal</h1>
            </div>
            <div class="geger-surface-body">
              <div class="mb-3">
                <label class="form-label small fw-medium">Tipe Target QR</label>
                <div class="segmented-bar w-100">
                  <button type="button" class="segmented-btn flex-fill ${scope === 'class' ? 'active' : ''}" data-qr-scope="class">Kelas</button>
                  <button type="button" class="segmented-btn flex-fill ${scope === 'teacher' ? 'active' : ''}" data-qr-scope="teacher">Guru</button>
                  <button type="button" class="segmented-btn flex-fill ${scope === 'room' ? 'active' : ''}" data-qr-scope="room">Ruangan</button>
                </div>
              </div>
              <div class="mb-3">
                <label class="form-label small fw-medium">Pilih ${scope === 'class' ? 'Kelas' : scope === 'teacher' ? 'Guru' : 'Ruangan'}</label>
                <select class="form-select" id="qrTargetSelect">
                  ${items.map((x) => `<option value="${x.id}" ${Number(x.id) === Number(target?.id) ? 'selected' : ''}>${esc(x.code)} — ${esc(x.name)}</option>`).join('')}
                </select>
              </div>
              <div class="mb-3">
                <label class="form-label small fw-medium">Tautan Langsung QR</label>
                <input type="text" class="form-control form-control-sm font-mono" value="${esc(qrUrl)}" readonly>
              </div>
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-primary flex-fill" id="btnPrintQrCard"><i class="bi bi-printer me-1"></i>Cetak Kartu Pintu</button>
                <button type="button" class="btn btn-outline-navy" id="btnCopyQrLink"><i class="bi bi-clipboard"></i></button>
              </div>
            </div>
          </div>
        </div>

        <div class="col-lg-7">
          <div class="qr-card-frame mx-auto" style="max-width:440px;">
            <img src="assets/img/logo-smkn1geger.png" alt="Logo SMKN 1 Geger" width="52" height="52" class="mb-2" style="object-fit:contain;">
            <div class="fw-bold" style="color:var(--geger-navy);font-size:0.95rem;">SMK NEGERI 1 GEGER MADIUN</div>
            <div class="small text-muted mb-3">GEGER TIMETABLE · Pindai untuk Melihat Jadwal Resmi</div>
            <div class="d-inline-block p-3 border rounded-3 bg-white mb-3" style="width:236px;height:236px;">
              ${qrSvg}
            </div>
            <h2 class="h4 fw-bold mb-1" style="color:var(--geger-purple);">${esc(target?.code || '')}</h2>
            <div class="small fw-medium text-dark mb-2">${esc(target?.name || '')}</div>
            <div class="font-mono text-muted" style="font-size:0.72rem;">Versi Aktif: ${esc(AppState.dashboard?.active_version?.version_code || '-')}</div>
          </div>
        </div>
      </div>`;

    root.querySelectorAll('[data-qr-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.filters.qrScope = btn.dataset.qrScope;
        renderQrKelas(root);
      });
    });
    document.getElementById('qrTargetSelect')?.addEventListener('change', (e) => {
      AppState.filters.qrTargetId = Number(e.target.value);
      renderQrKelas(root);
    });
    document.getElementById('btnPrintQrCard')?.addEventListener('click', () => window.print());
    document.getElementById('btnCopyQrLink')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(qrUrl);
      showToast('Tautan QR disalin ke clipboard.', 'success');
    });
  }

  /* ---- 15. DIGITAL DISPLAY (TV LOBBY SIGNAGE FULLSCREEN) ---- */
  function openDigitalDisplay() {
    closeMobileSidebar();
    const existing = document.getElementById('digitalDisplayOverlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'digitalDisplayOverlay';
    overlay.className = 'digital-display-overlay';
    document.body.appendChild(overlay);

    const renderFrame = () => {
      const now = new Date();
      const clock = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const dateStr = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const activeDay = Math.min(5, Math.max(1, now.getDay() || 1));
      const dayScheds = AppState.schedules.filter((s) => Number(s.day_of_week) === activeDay);
      const activeChanges = AppState.changes.filter((c) => c.status === 'aktif');
      const perPage = 6;
      const totalPages = Math.max(1, Math.ceil(dayScheds.length / perPage));
      const pageIdx = AppState.ddPage % totalPages;
      const visible = dayScheds.slice(pageIdx * perPage, pageIdx * perPage + perPage);

      overlay.innerHTML = `
        <div class="dd-header">
          <div class="d-flex align-items-center gap-3">
            <img src="assets/img/logo-smkn1geger.png" alt="SMKN 1 Geger" width="54" height="54" style="object-fit:contain;">
            <div>
              <div class="fw-bold fs-4 lh-1">GEGER TIMETABLE · PAPAN INFORMASI JADWAL</div>
              <div class="small" style="color:#94A3B8;">SMK NEGERI 1 GEGER KABUPATEN MADIUN · Versi ${esc(AppState.dashboard?.active_version?.version_code || '-')}</div>
            </div>
          </div>
          <div class="d-flex align-items-center gap-4">
            <div class="text-end">
              <div class="dd-clock font-mono">${esc(clock)}</div>
              <div class="small" style="color:#CBD5E1;">${esc(dateStr)}</div>
            </div>
            <div class="d-flex flex-column gap-1">
              <button type="button" class="btn btn-sm btn-outline-light" id="btnDdNext">Halaman ${pageIdx + 1}/${totalPages}</button>
              <button type="button" class="btn btn-sm btn-danger" id="btnDdExit">Tutup Display</button>
            </div>
          </div>
        </div>
        <div class="dd-body">
          <div class="row g-3">
            ${visible.map((s) => {
              const chg = findActiveChange(s.class_id, activeDay, s.time_slot_id);
              return `
                <div class="col-md-6 col-xl-4">
                  <div class="dd-card h-100">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                      <span class="fw-bold fs-5" style="color:#22D3EE;">${esc(s.class_code)}</span>
                      <span class="font-mono small" style="color:#C4B5FD;">${esc(s.slot_label)} · ${esc(s.start_time.slice(0,5))}–${esc(s.end_time.slice(0,5))}</span>
                    </div>
                    <div class="fw-bold fs-6 text-white mb-1">${esc(s.subject_name)}</div>
                    <div class="small" style="color:#CBD5E1;">${esc(s.teacher_name)}</div>
                    <div class="font-mono small mt-2" style="color:#67E8F9;">Ruang: ${esc(chg && chg.new_room_code !== '-' ? chg.new_room_code : s.room_code)} (${esc(s.room_name)})</div>
                    ${chg ? `<div class="mt-2 small text-warning fw-semibold">PERUBAHAN: ${esc(chg.reason)}</div>` : ''}
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>
        <div class="dd-ticker">
          <span class="font-mono fw-bold px-2 py-1 rounded" style="background:rgba(15,29,64,0.45);">INFO PIKET</span>
          <span>
            ${activeChanges.length
              ? activeChanges.map((c) => esc(`[${c.class_code} ${c.slot_label}] ${CHANGE_LABELS[c.change_type] || c.change_type}: ${c.reason}`)).join('   ·   ')
              : 'Seluruh kegiatan belajar mengajar SMKN 1 Geger Madiun hari ini berjalan sesuai jadwal resmi.'}
          </span>
        </div>`;

      document.getElementById('btnDdExit')?.addEventListener('click', closeDigitalDisplay);
      document.getElementById('btnDdNext')?.addEventListener('click', () => {
        AppState.ddPage++;
        renderFrame();
      });
    };

    renderFrame();
    clearInterval(AppState.ddTimer);
    let ticks = 0;
    AppState.ddTimer = setInterval(() => {
      ticks++;
      if (ticks % 10 === 0) AppState.ddPage++;
      renderFrame();
    }, 1000);
  }

  function closeDigitalDisplay() {
    clearInterval(AppState.ddTimer);
    document.getElementById('digitalDisplayOverlay')?.remove();
  }

  /* ---- 16. EXPORT PDF (KOP SURAT RESMI SMKN 1 GEGER MADIUN) ---- */
  function renderExportPdf(root) {
    const scope = AppState.filters.pdfScope || 'class';
    const items = scope === 'class' ? AppState.master.classes : scope === 'teacher' ? AppState.master.teachers : AppState.master.rooms;
    if (!items.some((x) => Number(x.id) === Number(AppState.filters.pdfTargetId)) && items[0]) {
      AppState.filters.pdfTargetId = items[0].id;
    }
    const target = items.find((x) => Number(x.id) === Number(AppState.filters.pdfTargetId)) || items[0];
    const entries = scope === 'class'
      ? AppState.schedules.filter((s) => Number(s.class_id) === Number(target?.id))
      : scope === 'teacher'
        ? AppState.schedules.filter((s) => Number(s.teacher_id) === Number(target?.id))
        : AppState.schedules.filter((s) => Number(s.room_id) === Number(target?.id));

    root.innerHTML = `
      <div class="geger-surface mb-3 no-print">
        <div class="geger-surface-body d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <div class="segmented-bar">
              <button type="button" class="segmented-btn ${scope === 'class' ? 'active' : ''}" data-pdf-scope="class">Jadwal Kelas</button>
              <button type="button" class="segmented-btn ${scope === 'teacher' ? 'active' : ''}" data-pdf-scope="teacher">Jadwal Guru</button>
              <button type="button" class="segmented-btn ${scope === 'room' ? 'active' : ''}" data-pdf-scope="room">Jadwal Ruangan</button>
            </div>
            <select class="form-select form-select-sm" id="pdfTargetSel" style="min-width:220px;">
              ${items.map((x) => `<option value="${x.id}" ${Number(x.id) === Number(target?.id) ? 'selected' : ''}>${esc(x.code)} — ${esc(x.name)}</option>`).join('')}
            </select>
          </div>
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-outline-navy btn-sm" id="btnExportCsv"><i class="bi bi-filetype-csv me-1"></i>Unduh CSV</button>
            <button type="button" class="btn btn-primary btn-sm px-3" id="btnTriggerPrint"><i class="bi bi-file-earmark-pdf me-1"></i>Cetak / Simpan PDF (A4)</button>
          </div>
        </div>
      </div>

      <div class="geger-surface p-4">
        <div class="kop-surat">
          <img src="assets/img/logo-smkn1geger.png" alt="Logo SMKN 1 Geger" width="66" height="66" style="object-fit:contain;">
          <div class="text-center flex-fill">
            <div class="small fw-semibold">PEMERINTAH PROVINSI JAWA TIMUR · DINAS PENDIDIKAN</div>
            <div class="h5 fw-bold mb-0" style="color:var(--geger-navy);">SMK NEGERI 1 GEGER KABUPATEN MADIUN</div>
            <div class="small text-muted">Jl. Raya Nglandung, Kecamatan Geger, Kabupaten Madiun, Jawa Timur · Web: smkn1geger.sch.id</div>
          </div>
        </div>

        <div class="d-flex justify-content-between align-items-end mb-3">
          <div>
            <div class="fw-bold" style="color:var(--geger-navy);">
              JADWAL PELAJARAN RESMI — ${esc(target?.code || '')} (${esc(target?.name || '')})
            </div>
            <div class="small text-muted">Tahun Ajaran ${esc(AppState.dashboard?.active_version?.academic_year || '2026/2027')} · Semester ${esc(AppState.dashboard?.active_version?.semester || 'Ganjil')}</div>
          </div>
          <div class="font-mono small text-muted">Versi: ${esc(AppState.dashboard?.active_version?.version_code || '-')}</div>
        </div>

        ${buildWeeklyGridHtml(entries, scope)}

        <div class="row mt-4 pt-3">
          <div class="col-8 small text-muted">
            Dicetak melalui GEGER TIMETABLE SMKN 1 Geger Madiun pada ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.
          </div>
          <div class="col-4 text-center small">
            <div>Geger, Madiun</div>
            <div class="fw-semibold mb-4">Waka Bidang Kurikulum</div>
            <div class="pt-3 border-top fw-semibold">SMK Negeri 1 Geger</div>
          </div>
        </div>
      </div>`;

    root.querySelectorAll('[data-pdf-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.filters.pdfScope = btn.dataset.pdfScope;
        renderExportPdf(root);
      });
    });
    document.getElementById('pdfTargetSel')?.addEventListener('change', (e) => {
      AppState.filters.pdfTargetId = Number(e.target.value);
      renderExportPdf(root);
    });
    document.getElementById('btnTriggerPrint')?.addEventListener('click', () => window.print());
    document.getElementById('btnExportCsv')?.addEventListener('click', () => {
      const header = 'Hari,Jam,Waktu,Kelas,Mapel,Guru,Ruangan\n';
      const csvBody = entries.map((e) =>
        `"${dayName(e.day_of_week)}","${e.slot_label}","${e.start_time}-${e.end_time}","${e.class_code}","${e.subject_name}","${e.teacher_name}","${e.room_code}"`
      ).join('\n');
      downloadTextFile(`jadwal_${(target?.code || 'smkn1geger').replace(/\s+/g, '_')}.csv`, header + csvBody, 'text/csv');
    });
  }

  /* ---- 17. MANAJEMEN PENGGUNA (RBAC) ---- */
  function renderManajemenPengguna(root) {
    root.innerHTML = `
      <div class="row g-4">
        <div class="col-lg-4">
          <div class="geger-surface">
            <div class="geger-surface-header"><h1 class="h6 fw-bold mb-0">Tambah Akun Pengguna (RBAC)</h1></div>
            <div class="geger-surface-body">
              <form id="formAddUser">
                <div class="mb-2"><label class="form-label small fw-medium">Username</label><input class="form-control form-control-sm" name="username" required></div>
                <div class="mb-2"><label class="form-label small fw-medium">Nama Lengkap</label><input class="form-control form-control-sm" name="full_name" required></div>
                <div class="mb-2"><label class="form-label small fw-medium">Email Sekolah</label><input type="email" class="form-control form-control-sm" name="email" placeholder="nama@smkn1geger.sch.id"></div>
                <div class="mb-2"><label class="form-label small fw-medium">Kata Sandi Awal (min. 8 karakter)</label><input type="password" class="form-control form-control-sm" name="password" minlength="8" required></div>
                <div class="mb-2">
                  <label class="form-label small fw-medium">Peran (RBAC)</label>
                  <select class="form-select form-select-sm" name="role">
                    <option value="admin">Administrator</option>
                    <option value="kurikulum">Waka Kurikulum</option>
                    <option value="guru">Guru</option>
                    <option value="siswa" selected>Siswa</option>
                  </select>
                </div>
                <div class="mb-2">
                  <label class="form-label small fw-medium">Tautan Guru (Opsional)</label>
                  <select class="form-select form-select-sm" name="teacher_id">
                    <option value="">—</option>
                    ${AppState.master.teachers.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}
                  </select>
                </div>
                <div class="mb-3">
                  <label class="form-label small fw-medium">Tautan Kelas (Opsional)</label>
                  <select class="form-select form-select-sm" name="class_id">
                    <option value="">—</option>
                    ${AppState.master.classes.map((c) => `<option value="${c.id}">${esc(c.code)}</option>`).join('')}
                  </select>
                </div>
                <button type="submit" class="btn btn-primary btn-sm w-100">Simpan Pengguna</button>
              </form>
            </div>
          </div>
        </div>

        <div class="col-lg-8">
          <div class="geger-surface">
            <div class="geger-surface-header">
              <h2 class="h6 fw-bold mb-0">Daftar Akun Terdaftar (${AppState.users.length})</h2>
              <span class="small text-muted">Password dienkripsi menggunakan PHP password_hash (bcrypt)</span>
            </div>
            <div class="table-responsive">
              <table class="table geger-table">
                <thead><tr><th>Username</th><th>Nama Lengkap</th><th>Peran</th><th>Relasi</th><th>Login Terakhir</th><th></th></tr></thead>
                <tbody>
                  ${AppState.users.map((u) => `
                    <tr>
                      <td class="font-mono fw-semibold small">${esc(u.username)}</td>
                      <td><div class="fw-semibold small">${esc(u.full_name)}</div><div class="text-muted" style="font-size:0.74rem;">${esc(u.email || '-')}</div></td>
                      <td><span class="status-label ${u.role === 'admin' ? 'status-draft' : u.role === 'kurikulum' ? 'status-cyan' : 'status-archived'}">${esc(u.role)}</span></td>
                      <td class="small text-muted">${u.teacher_name && u.teacher_name !== '-' ? esc(u.teacher_name) : u.class_code && u.class_code !== '-' ? esc(u.class_code) : '—'}</td>
                      <td class="font-mono small text-muted">${esc(u.last_login_at || 'Belum login')}</td>
                      <td class="text-end">
                        ${Number(u.id) !== Number(AppState.user?.id) ? `<button type="button" class="btn btn-outline-danger btn-sm py-1 px-2" data-del-user="${u.id}"><i class="bi bi-trash"></i></button>` : '<span class="small text-muted">Anda</span>'}
                      </td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>`;

    document.getElementById('formAddUser')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const res = await apiFetch('api/master.php?entity=users', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(fd.entries())),
      });
      if (!res.ok) return showToast(res.error || 'Gagal menambah pengguna.', 'danger');
      await refreshAllData();
      showToast('Akun pengguna berhasil dibuat.', 'success');
      renderManajemenPengguna(root);
    });

    root.querySelectorAll('[data-del-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await apiFetch(`api/master.php?entity=users&id=${btn.dataset.delUser}`, { method: 'DELETE' });
        if (!res.ok) return showToast(res.error || 'Gagal menghapus akun.', 'danger');
        await refreshAllData();
        showToast('Pengguna dihapus.', 'success');
        renderManajemenPengguna(root);
      });
    });
  }

  /* ---- 18. MANAJEMEN MASTER DATA ---- */
  function renderMasterData(root) {
    const tab = AppState.filters.masterTab || 'departments';
    const tabs = [
      { id: 'departments', label: 'Jurusan' },
      { id: 'classes',     label: 'Kelas' },
      { id: 'teachers',    label: 'Guru' },
      { id: 'subjects',    label: 'Mata Pelajaran' },
      { id: 'rooms',       label: 'Ruangan & Lab' },
      { id: 'time_slots',  label: 'Jam Pelajaran' },
    ];

    let formHtml = '';
    let tableHtml = '';

    if (tab === 'departments') {
      formHtml = `
        <div class="col-md-2"><input class="form-control form-control-sm font-mono" name="code" placeholder="Kode (TKJ)" required></div>
        <div class="col-md-4"><input class="form-control form-control-sm" name="name" placeholder="Nama Kompetensi Keahlian" required></div>
        <div class="col-md-4"><input class="form-control form-control-sm" name="head_name" placeholder="Ketua Kompetensi Keahlian"></div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" type="submit">Tambah</button></div>`;
      tableHtml = `<thead><tr><th>Kode</th><th>Kompetensi Keahlian</th><th>Kepala Jurusan</th><th></th></tr></thead><tbody>
        ${AppState.master.departments.map((d) => `<tr><td class="font-mono fw-semibold">${esc(d.code)}</td><td class="fw-semibold">${esc(d.name)}</td><td class="small text-muted">${esc(d.head_name || '-')}</td><td class="text-end"><button class="btn btn-outline-danger btn-sm py-0 px-2" data-del-master="departments:${d.id}"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody>`;
    } else if (tab === 'classes') {
      formHtml = `
        <div class="col-md-2"><input class="form-control form-control-sm" name="code" placeholder="XII TKJ 3" required></div>
        <div class="col-md-3"><input class="form-control form-control-sm" name="name" placeholder="Nama Lengkap Kelas" required></div>
        <div class="col-md-2"><select class="form-select form-select-sm" name="department_id">${AppState.master.departments.map((d) => `<option value="${d.id}">${esc(d.code)}</option>`).join('')}</select></div>
        <div class="col-md-2"><select class="form-select form-select-sm" name="grade_level"><option>X</option><option>XI</option><option>XII</option></select></div>
        <div class="col-md-1"><input type="number" class="form-control form-control-sm" name="student_count" value="36"></div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" type="submit">Tambah</button></div>`;
      tableHtml = `<thead><tr><th>Kode Kelas</th><th>Nama Kelas</th><th>Jurusan</th><th>Tingkat</th><th>Siswa</th><th></th></tr></thead><tbody>
        ${AppState.master.classes.map((c) => `<tr><td class="fw-semibold">${esc(c.code)}</td><td>${esc(c.name)}</td><td class="font-mono small">${esc(c.department_code)}</td><td>${esc(c.grade_level)}</td><td class="font-mono">${esc(c.student_count)}</td><td class="text-end"><button class="btn btn-outline-danger btn-sm py-0 px-2" data-del-master="classes:${c.id}"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody>`;
    } else if (tab === 'teachers') {
      formHtml = `
        <div class="col-md-2"><input class="form-control form-control-sm font-mono" name="code" placeholder="Kode aSc" required></div>
        <div class="col-md-3"><input class="form-control form-control-sm" name="name" placeholder="Nama & Gelar Guru" required></div>
        <div class="col-md-3"><input class="form-control form-control-sm" name="specialty" placeholder="Bidang Mapel"></div>
        <div class="col-md-2"><input type="number" class="form-control form-control-sm" name="max_hours_per_week" value="24" placeholder="Max JP"></div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" type="submit">Tambah</button></div>`;
      tableHtml = `<thead><tr><th>Kode</th><th>Nama Pendidik</th><th>Bidang Keahlian</th><th>Target JP</th><th></th></tr></thead><tbody>
        ${AppState.master.teachers.map((t) => `<tr><td class="font-mono fw-semibold">${esc(t.code)}</td><td class="fw-semibold">${esc(t.name)}</td><td class="small text-muted">${esc(t.specialty || '-')}</td><td class="font-mono">${esc(t.max_hours_per_week)} JP</td><td class="text-end"><button class="btn btn-outline-danger btn-sm py-0 px-2" data-del-master="teachers:${t.id}"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody>`;
    } else if (tab === 'subjects') {
      formHtml = `
        <div class="col-md-2"><input class="form-control form-control-sm font-mono" name="code" placeholder="Kode" required></div>
        <div class="col-md-4"><input class="form-control form-control-sm" name="name" placeholder="Nama Mata Pelajaran" required></div>
        <div class="col-md-2"><select class="form-select form-select-sm" name="category"><option>Produktif</option><option>Adaptif</option><option>Normatif</option><option>Kokurikuler</option></select></div>
        <div class="col-md-2"><input type="number" class="form-control form-control-sm" name="weekly_hours_target" value="4"></div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" type="submit">Tambah</button></div>`;
      tableHtml = `<thead><tr><th>Kode</th><th>Mata Pelajaran</th><th>Kategori</th><th>Target/Minggu</th><th></th></tr></thead><tbody>
        ${AppState.master.subjects.map((s) => `<tr><td class="font-mono fw-semibold">${esc(s.code)}</td><td class="fw-semibold">${esc(s.name)}</td><td class="small text-muted">${esc(s.category)}</td><td class="font-mono">${esc(s.weekly_hours_target)} JP</td><td class="text-end"><button class="btn btn-outline-danger btn-sm py-0 px-2" data-del-master="subjects:${s.id}"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody>`;
    } else if (tab === 'rooms') {
      formHtml = `
        <div class="col-md-2"><input class="form-control form-control-sm font-mono" name="code" placeholder="HC.XII TKJ 1" required></div>
        <div class="col-md-3"><input class="form-control form-control-sm" name="name" placeholder="Nama Ruangan / Lab" required></div>
        <div class="col-md-3"><input class="form-control form-control-sm" name="building" placeholder="Gedung / Lokasi"></div>
        <div class="col-md-2"><select class="form-select form-select-sm" name="room_type"><option>Teori</option><option>Laboratorium</option><option>Bengkel</option><option>Aula</option></select></div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" type="submit">Tambah</button></div>`;
      tableHtml = `<thead><tr><th>Kode</th><th>Nama Ruangan</th><th>Gedung</th><th>Tipe</th><th>Kapasitas</th><th></th></tr></thead><tbody>
        ${AppState.master.rooms.map((r) => `<tr><td class="font-mono fw-semibold">${esc(r.code)}</td><td class="fw-semibold">${esc(r.name)}</td><td class="small text-muted">${esc(r.building)}</td><td>${esc(r.room_type)}</td><td class="font-mono">${esc(r.capacity)}</td><td class="text-end"><button class="btn btn-outline-danger btn-sm py-0 px-2" data-del-master="rooms:${r.id}"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody>`;
    } else {
      formHtml = `
        <div class="col-md-2"><input type="number" class="form-control form-control-sm font-mono" name="period_number" placeholder="Urutan" required></div>
        <div class="col-md-3"><input class="form-control form-control-sm" name="label" placeholder="Jam Ke-9" required></div>
        <div class="col-md-2"><input type="time" class="form-control form-control-sm" name="start_time" value="14:00" required></div>
        <div class="col-md-2"><input type="time" class="form-control form-control-sm" name="end_time" value="14:45" required></div>
        <div class="col-md-1"><div class="form-check pt-1"><input class="form-check-input" type="checkbox" name="is_break" value="1" id="chkBrk"><label class="form-check-label small" for="chkBrk">Brk</label></div></div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" type="submit">Tambah</button></div>`;
      tableHtml = `<thead><tr><th>Urutan</th><th>Label Slot</th><th>Mulai</th><th>Selesai</th><th>Tipe</th><th></th></tr></thead><tbody>
        ${AppState.master.time_slots.map((ts) => `<tr><td class="font-mono fw-semibold">#${esc(ts.period_number)}</td><td class="fw-semibold">${esc(ts.label)}</td><td class="font-mono">${esc(ts.start_time.slice(0,5))}</td><td class="font-mono">${esc(ts.end_time.slice(0,5))}</td><td>${ts.is_break ? 'Istirahat' : 'Pelajaran'}</td><td class="text-end"><button class="btn btn-outline-danger btn-sm py-0 px-2" data-del-master="time_slots:${ts.id}"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody>`;
    }

    root.innerHTML = `
      <div class="geger-surface">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Manajemen Master Data Sekolah</h1>
            <div class="small text-muted">Data referensi tunggal untuk jadwal inti, validasi aSc TimeTables, dan monitoring kurikulum</div>
          </div>
          <div class="segmented-bar">
            ${tabs.map((t) => `<button type="button" class="segmented-btn ${tab === t.id ? 'active' : ''}" data-master-tab="${t.id}">${t.label}</button>`).join('')}
          </div>
        </div>
        <div class="geger-surface-body border-bottom bg-light-subtle">
          <form id="formAddMaster" class="row g-2">${formHtml}</form>
        </div>
        <div class="table-responsive">
          <table class="table geger-table">${tableHtml}</table>
        </div>
      </div>`;

    root.querySelectorAll('[data-master-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.filters.masterTab = btn.dataset.masterTab;
        renderMasterData(root);
      });
    });

    document.getElementById('formAddMaster')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      if (tab === 'classes') payload.department_id = Number(payload.department_id);
      if (tab === 'time_slots') payload.is_break = fd.get('is_break') ? 1 : 0;
      const res = await apiFetch(`api/master.php?entity=${tab}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) return showToast(res.error || 'Gagal menyimpan data master.', 'danger');
      await refreshAllData();
      showToast('Data master berhasil ditambahkan.', 'success');
      renderMasterData(root);
    });

    root.querySelectorAll('[data-del-master]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [ent, id] = btn.dataset.delMaster.split(':');
        const res = await apiFetch(`api/master.php?entity=${ent}&id=${id}`, { method: 'DELETE' });
        if (!res.ok) return showToast(res.error || 'Data sedang digunakan oleh jadwal aktif.', 'danger');
        await refreshAllData();
        showToast('Data master dihapus.', 'success');
        renderMasterData(root);
      });
    });
  }

  /* ---- 19. MONITORING KURIKULUM ---- */
  function renderMonitoringKurikulum(root) {
    const teacherLoad = AppState.dashboard?.teacher_load || [];
    const roomUsage = AppState.dashboard?.room_usage || [];

    root.innerHTML = `
      <div class="row g-4 mb-4">
        <div class="col-lg-7">
          <div class="geger-surface h-100">
            <div class="geger-surface-header">
              <div>
                <h1 class="h6 fw-bold mb-0" style="color:var(--geger-navy);">Beban Mengajar Guru (JP / Minggu)</h1>
                <div class="small text-muted">Perbandingan jam terjadwal terhadap batas ideal 24 JP/minggu</div>
              </div>
            </div>
            <div class="geger-surface-body">
              <div style="height:280px;"><canvas id="chartKurikulumGuru"></canvas></div>
            </div>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="geger-surface h-100">
            <div class="geger-surface-header">
              <div>
                <h2 class="h6 fw-bold mb-0">Okupansi Ruang &amp; Bengkel</h2>
                <div class="small text-muted">Jumlah jam terpakai dari total 40 slot mingguan</div>
              </div>
            </div>
            <div class="geger-surface-body">
              <div style="height:280px;"><canvas id="chartKurikulumRuang"></canvas></div>
            </div>
          </div>
        </div>
      </div>

      <div class="geger-surface">
        <div class="geger-surface-header">
          <h2 class="h6 fw-bold mb-0">Rekap Kepatuhan Beban Jam Pendidik</h2>
        </div>
        <div class="table-responsive">
          <table class="table geger-table">
            <thead><tr><th>Kode</th><th>Nama Pendidik</th><th>Bidang</th><th>Terjadwal</th><th>Target</th><th>Rasio</th><th>Evaluasi</th></tr></thead>
            <tbody>
              ${teacherLoad.map((t) => {
                const pct = Math.round((Number(t.assigned_jp) / Number(t.max_hours_per_week || 24)) * 100);
                const st = pct > 100 ? ['status-conflict', 'Melebihi Batas'] : pct >= 40 ? ['status-published', 'Optimal'] : ['status-warning', 'Beban Rendah'];
                return `
                  <tr>
                    <td class="font-mono fw-semibold">${esc(t.code)}</td>
                    <td class="fw-semibold">${esc(t.name)}</td>
                    <td class="small text-muted">${esc(t.specialty || '-')}</td>
                    <td class="font-mono fw-semibold">${esc(t.assigned_jp)} JP</td>
                    <td class="font-mono text-muted">${esc(t.max_hours_per_week)} JP</td>
                    <td class="font-mono">${pct}%</td>
                    <td><span class="status-label ${st[0]}">${st[1]}</span></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    if (global.Chart) {
      const topTeachers = teacherLoad.slice(0, 15);
      const topRooms = roomUsage.slice(0, 15);
      const ctx1 = document.getElementById('chartKurikulumGuru');
      if (ctx1) {
        AppState.charts.push(new global.Chart(ctx1, {
          type: 'bar',
          data: {
            labels: topTeachers.map((t) => t.code),
            datasets: [
              { label: 'Terjadwal (JP)', data: topTeachers.map((t) => Number(t.assigned_jp)), backgroundColor: '#6D28D9', borderRadius: 5 },
              { label: 'Batas Max (JP)', data: topTeachers.map((t) => Number(t.max_hours_per_week)), backgroundColor: '#E2E8F0', borderRadius: 5 },
            ],
          },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
        }));
      }
      const ctx2 = document.getElementById('chartKurikulumRuang');
      if (ctx2) {
        AppState.charts.push(new global.Chart(ctx2, {
          type: 'bar',
          data: {
            labels: topRooms.map((r) => r.code),
            datasets: [{ label: 'Slot Terpakai', data: topRooms.map((r) => Number(r.used_slots)), backgroundColor: '#0891B2', borderRadius: 5 }],
          },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
        }));
      }
    }
  }

  /* ---- 20. AUDIT LOG ---- */
  function renderAuditLog(root) {
    const modFilter = AppState.filters.auditModule;
    const q = AppState.filters.auditSearch.trim().toLowerCase();
    const modules = [...new Set(AppState.auditLogs.map((a) => a.module))];
    let logs = AppState.auditLogs;
    if (modFilter) logs = logs.filter((a) => a.module === modFilter);
    if (q) logs = logs.filter((a) => [a.username, a.action, a.module, a.description, a.target_id].some((v) => String(v || '').toLowerCase().includes(q)));

    root.innerHTML = `
      <div class="geger-surface">
        <div class="geger-surface-header">
          <div>
            <h1 class="h5 fw-bold mb-0" style="color:var(--geger-navy);">Audit Log Aktivitas Sistem</h1>
            <div class="small text-muted">Jejak keamanan untuk autentikasi, import aSc, publikasi versi, dan perubahan data</div>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <input type="search" class="form-control form-control-sm" id="auditSearchInp" placeholder="Cari aktor/aksi..." value="${esc(AppState.filters.auditSearch)}" style="width:180px;">
            <select class="form-select form-select-sm" id="auditModSel" style="width:165px;">
              <option value="">Semua Modul</option>
              ${modules.map((m) => `<option value="${esc(m)}" ${modFilter === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-outline-navy btn-sm" id="btnExportAuditCsv"><i class="bi bi-download me-1"></i>CSV</button>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table geger-table">
            <thead><tr><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Modul</th><th>Target</th><th>Keterangan</th><th>IP</th></tr></thead>
            <tbody>
              ${logs.map((a) => `
                <tr>
                  <td class="font-mono small text-nowrap">${esc(a.created_at)}</td>
                  <td class="small fw-semibold">${esc(a.username)} <span class="text-muted fw-normal">(${esc(a.role)})</span></td>
                  <td class="font-mono small">${esc(a.action)}</td>
                  <td class="small">${esc(a.module)}</td>
                  <td class="font-mono small text-muted">${esc(a.target_id || '-')}</td>
                  <td class="small">${esc(a.description)}</td>
                  <td class="font-mono small text-muted">${esc(a.ip_address || '-')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    document.getElementById('auditSearchInp')?.addEventListener('input', (e) => {
      AppState.filters.auditSearch = e.target.value;
      renderAuditLog(root);
    });
    document.getElementById('auditModSel')?.addEventListener('change', (e) => {
      AppState.filters.auditModule = e.target.value;
      renderAuditLog(root);
    });
    document.getElementById('btnExportAuditCsv')?.addEventListener('click', () => {
      const head = 'Waktu,Username,Peran,Aksi,Modul,Target,Keterangan,IP\n';
      const body = logs.map((a) => `"${a.created_at}","${a.username}","${a.role}","${a.action}","${a.module}","${a.target_id || ''}","${String(a.description || '').replace(/"/g, '""')}","${a.ip_address || ''}"`).join('\n');
      downloadTextFile('audit_log_geger_timetable.csv', head + body, 'text/csv');
    });
  }

  /* ========================================================================
     MODALS: Schedule Detail, Add Schedule, Login / Role Switch, Hosting Guide
     ======================================================================== */
  function openGenericModal(title, bodyHtml, onReady) {
    const titleEl = document.getElementById('genericModalTitle');
    const bodyEl = document.getElementById('genericModalBody');
    const modalEl = document.getElementById('genericModal');
    if (!titleEl || !bodyEl || !modalEl) return;
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    const modal = global.bootstrap?.Modal.getOrCreateInstance(modalEl);
    modal?.show();
    if (typeof onReady === 'function') onReady();
  }

  function closeGenericModal() {
    const modalEl = document.getElementById('genericModal');
    global.bootstrap?.Modal.getInstance(modalEl)?.hide();
  }

  function bindScheduleDetailClicks(root) {
    root.querySelectorAll('[data-sched-detail]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = Number(el.dataset.schedDetail);
        const item = AppState.schedules.find((s) => Number(s.id) === id);
        if (!item) return;
        const canDel = AppState.user && ['admin', 'kurikulum'].includes(AppState.user.role);
        openGenericModal('Detail Sesi Pelajaran', `
          <div class="mb-3">
            <div class="small text-muted font-mono">${esc(dayName(item.day_of_week))} · ${esc(item.slot_label)} (${esc(item.start_time.slice(0,5))}–${esc(item.end_time.slice(0,5))})</div>
            <h3 class="h5 fw-bold mt-1 mb-1" style="color:var(--geger-navy);">${esc(item.subject_name)}</h3>
            <div class="small text-muted">${esc(item.subject_code)} · ${esc(item.subject_category)}</div>
          </div>
          <div class="border rounded-2 p-3 mb-3 small">
            <div class="d-flex justify-content-between py-1 border-bottom"><span class="text-muted">Kelas</span><strong>${esc(item.class_code)} (${esc(item.department_code)})</strong></div>
            <div class="d-flex justify-content-between py-1 border-bottom"><span class="text-muted">Guru Pengampu</span><strong>${esc(item.teacher_name)}</strong></div>
            <div class="d-flex justify-content-between py-1 border-bottom"><span class="text-muted">Ruangan</span><strong class="font-mono">${esc(item.room_code)} — ${esc(item.room_name)}</strong></div>
            <div class="d-flex justify-content-between py-1"><span class="text-muted">Catatan</span><span>${esc(item.notes || '—')}</span></div>
          </div>
          ${canDel ? `<button type="button" class="btn btn-outline-danger btn-sm w-100" id="btnDelSchedEntry">Hapus Sesi dari Jadwal</button>` : ''}
        `, () => {
          document.getElementById('btnDelSchedEntry')?.addEventListener('click', async () => {
            const res = await apiFetch(`api/schedules.php?id=${item.id}`, { method: 'DELETE' });
            if (!res.ok) return showToast(res.error || 'Gagal menghapus sesi.', 'danger');
            closeGenericModal();
            await refreshAllData();
            showToast('Sesi pelajaran dihapus.', 'success');
            renderActiveModule();
          });
        });
      });
    });
  }

  function openAddScheduleModal(defaultClassId) {
    const activeVer = AppState.dashboard?.active_version;
    openGenericModal('Tambah Sesi Pelajaran Baru', `
      <form id="formAddSchedModal">
        <input type="hidden" name="version_id" value="${esc(activeVer?.id || 2)}">
        <div class="row g-2 mb-2">
          <div class="col-6"><label class="form-label small fw-medium">Hari</label><select name="day_of_week" class="form-select form-select-sm">${DAYS.map((d) => `<option value="${d.id}">${d.name}</option>`).join('')}</select></div>
          <div class="col-6"><label class="form-label small fw-medium">Jam Pelajaran</label><select name="time_slot_id" class="form-select form-select-sm">${AppState.master.time_slots.filter((ts) => !ts.is_break).map((ts) => `<option value="${ts.id}">${esc(ts.label)} (${esc(ts.start_time.slice(0,5))})</option>`).join('')}</select></div>
        </div>
        <div class="mb-2"><label class="form-label small fw-medium">Kelas</label><select name="class_id" class="form-select form-select-sm">${AppState.master.classes.map((c) => `<option value="${c.id}" ${Number(c.id) === Number(defaultClassId) ? 'selected' : ''}>${esc(c.code)}</option>`).join('')}</select></div>
        <div class="mb-2"><label class="form-label small fw-medium">Mata Pelajaran</label><select name="subject_id" class="form-select form-select-sm">${AppState.master.subjects.map((s) => `<option value="${s.id}">${esc(s.code)} — ${esc(s.name)}</option>`).join('')}</select></div>
        <div class="mb-2"><label class="form-label small fw-medium">Guru Pengampu</label><select name="teacher_id" class="form-select form-select-sm">${AppState.master.teachers.map((t) => `<option value="${t.id}">${esc(t.code)} — ${esc(t.name)}</option>`).join('')}</select></div>
        <div class="mb-2"><label class="form-label small fw-medium">Ruangan / Lab</label><select name="room_id" class="form-select form-select-sm">${AppState.master.rooms.map((r) => `<option value="${r.id}">${esc(r.code)} — ${esc(r.name)}</option>`).join('')}</select></div>
        <div class="mb-3"><label class="form-label small fw-medium">Catatan Materi</label><input class="form-control form-control-sm" name="notes" placeholder="Opsional"></div>
        <button type="submit" class="btn btn-purple btn-sm w-100">Simpan ke Jadwal</button>
      </form>
    `, () => {
      document.getElementById('formAddSchedModal')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const res = await apiFetch('api/schedules.php', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
        if (!res.ok) return showToast(res.error || 'Gagal menambah sesi.', 'danger');
        closeGenericModal();
        await refreshAllData();
        showToast('Sesi pelajaran ditambahkan.', 'success');
        renderActiveModule();
      });
    });
  }

  function openLoginModal() {
    openGenericModal('Autentikasi & Ganti Peran Pengguna', `
      <form id="formLoginModal" class="mb-3">
        <div class="mb-2"><label class="form-label small fw-medium">Username</label><input class="form-control" name="username" value="${esc(AppState.user?.username || 'admin')}" required></div>
        <div class="mb-3"><label class="form-label small fw-medium">Kata Sandi</label><input type="password" class="form-control" name="password" value="Geger2026!" required></div>
        <button type="submit" class="btn btn-primary w-100">Masuk dengan Sesi PHP</button>
      </form>
      <div class="border-top pt-3">
        <div class="small fw-semibold mb-2">Akses Cepat Uji Peran RBAC:</div>
        <div class="d-grid gap-2" style="grid-template-columns:1fr 1fr;">
          <button type="button" class="btn btn-outline-navy btn-sm" data-quick-login="admin">Administrator</button>
          <button type="button" class="btn btn-outline-navy btn-sm" data-quick-login="kurikulum">Waka Kurikulum</button>
          <button type="button" class="btn btn-outline-navy btn-sm" data-quick-login="guru">Guru (Ihsan Nurkhakim, S.Pd)</button>
          <button type="button" class="btn btn-outline-navy btn-sm" data-quick-login="siswa">Siswa (XII TKJ 1)</button>
        </div>
        ${AppState.user ? `<button type="button" class="btn btn-outline-danger btn-sm w-100 mt-3" id="btnDoLogout">Keluar Sesi (Logout)</button>` : ''}
      </div>
    `, () => {
      async function doLogin(username, password) {
        const res = await apiFetch('api/auth.php?action=login', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        });
        if (!res.ok) return showToast(res.error || 'Login gagal.', 'danger');
        closeGenericModal();
        await refreshAllData();
        const roleHome = res.user.role === 'guru' ? 'dashboard-guru' : res.user.role === 'siswa' ? 'dashboard-siswa' : 'dashboard-admin';
        showToast(`Selamat datang, ${res.user.full_name}`, 'success');
        navigateTo(roleHome);
      }

      document.getElementById('formLoginModal')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        doLogin(fd.get('username'), fd.get('password'));
      });
      document.querySelectorAll('[data-quick-login]').forEach((b) => {
        b.addEventListener('click', () => doLogin(b.dataset.quickLogin, 'Geger2026!'));
      });
      document.getElementById('btnDoLogout')?.addEventListener('click', async () => {
        await apiFetch('api/auth.php?action=logout', { method: 'POST' });
        closeGenericModal();
        await refreshAllData();
        showToast('Anda telah keluar dari sesi.', 'primary');
        navigateTo('jadwal-kelas');
      });
    });
  }

  function openHostingGuideModal() {
    openGenericModal('Struktur Paket Shared Hosting PHP Native 8.x', `
      <div class="small mb-3">
        Seluruh berkas backend <strong>PHP Native 8.x + PDO MySQL/MariaDB</strong> telah disiapkan di struktur proyek ini dan dapat langsung diunggah ke <code>public_html/</code> melalui <strong>cPanel File Manager</strong> atau <strong>FTP</strong> tanpa perintah terminal.
      </div>
      <div class="border rounded-2 p-3 bg-light font-mono small mb-3" style="line-height:1.6;">
        /index.php &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(Entry point PHP Session + Bootstrap 5)<br>
        /install.php &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(Wizard instalasi DB &amp; Admin tanpa terminal)<br>
        /database.sql &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(12 tabel MySQL + Foreign Key + Seed)<br>
        /config/database.php &nbsp;(Konfigurasi PDO tunggal untuk hosting)<br>
        /config/app.php &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(Session security, CSRF, XSS helper)<br>
        /includes/auth.php &nbsp;&nbsp;&nbsp;(RBAC &amp; bcrypt password verification)<br>
        /parsers/ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(AscXml, AscHtml, AscCsv, AscXlsx, Validator)<br>
        /api/ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(auth, dashboard, schedules, versions, changes, import, master)<br>
        /.htaccess &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(Proteksi folder config/, parsers/, database.sql)<br>
        /README.md &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(Panduan lengkap unggah hosting)
      </div>
      <div class="small text-muted">
        Langkah deployment: Unggah semua berkas ke hosting → Buat database MySQL di cPanel → Buka <code>https://domainsekolah.sch.id/install.php</code> → Isi kredensial database → Selesai.
      </div>
    `);
  }

  function downloadTextFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /* ========================================================================
     GLOBAL EVENT DELEGATION & BOOTSTRAP
     ======================================================================== */
  function bindGlobalEvents() {
    document.body.addEventListener('click', (e) => {
      const navBtn = e.target.closest('[data-nav]');
      if (navBtn) {
        navigateTo(navBtn.dataset.nav);
        return;
      }
      if (e.target.closest('#btnOpenLoginModal')) {
        openLoginModal();
        return;
      }
      if (e.target.closest('#btnOpenHostingGuide')) {
        openHostingGuideModal();
        return;
      }
      if (e.target.closest('#btnToggleMobileSidebar')) {
        document.getElementById('appSidebar')?.classList.toggle('open');
        document.getElementById('mobileBackdrop')?.classList.toggle('show');
        return;
      }
      if (e.target.closest('#mobileBackdrop')) {
        closeMobileSidebar();
      }
    });
  }

  async function init() {
    const modeMeta = document.querySelector('meta[name="geger-runtime-mode"]');
    const csrfMeta = document.querySelector('meta[name="csrf-token"]');
    AppState.mode = modeMeta ? modeMeta.content : 'mock';
    AppState.csrfToken = csrfMeta ? csrfMeta.content : '';

    bindGlobalEvents();
    await refreshAllData();

    // Support direct QR Code URL parameters (?view=class&id=1)
    const qs = new URLSearchParams(global.location.search);
    const viewParam = qs.get('view');
    const idParam = Number(qs.get('id') || 0);
    if (viewParam === 'class' && idParam) {
      AppState.filters.classId = idParam;
      AppState.activeModule = 'jadwal-kelas';
    } else if (viewParam === 'teacher' && idParam) {
      AppState.filters.teacherId = idParam;
      AppState.activeModule = 'jadwal-guru';
    } else if (viewParam === 'room' && idParam) {
      AppState.filters.roomId = idParam;
      AppState.activeModule = 'jadwal-ruangan';
    }

    renderSidebar();
    updateTopbar();
    renderActiveModule();
  }

  global.GegerTimetable = { init, navigateTo };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
