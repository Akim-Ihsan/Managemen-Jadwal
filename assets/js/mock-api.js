/**
 * GEGER TIMETABLE - Client-Side Mock API & Real aSc TimeTables Multi-Format Parsers
 * Digunakan otomatis saat preview statis/pengembangan sebelum diunggah ke hosting PHP + MySQL.
 * Saat berjalan di server PHP Native (index.php), frontend otomatis berkomunikasi langsung
 * dengan endpoint PHP PDO di /api/*.php melalui Fetch API.
 */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'geger_timetable_smkn1geger_xml_v2';
  const REAL_XML_URL = '/assets/aistudio/test_d177a936.xml';

  const DAY_NAMES = {
    1: 'Senin',
    2: 'Selasa',
    3: 'Rabu',
    4: 'Kamis',
    5: 'Jumat',
    6: 'Sabtu',
  };

  function getTodayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function createEmptyFallbackState() {
    return {
      currentUser: {
        id: 1,
        username: 'admin',
        full_name: 'Administrator Kurikulum SMKN 1 Geger',
        email: 'admin@smkn1geger.sch.id',
        role: 'admin',
        teacher_id: null,
        class_id: null,
      },
      departments: [],
      teachers: [],
      classes: [],
      rooms: [],
      subjects: [],
      time_slots: [],
      users: [
        { id: 1, username: 'admin', full_name: 'Administrator Kurikulum SMKN 1 Geger', email: 'admin@smkn1geger.sch.id', role: 'admin', teacher_id: null, class_id: null, is_active: 1, last_login_at: nowStr() },
      ],
      versions: [],
      schedules: [],
      changes: [],
      importBatches: [],
      auditLogs: [],
    };
  }

  function buildStateFromRealXml(xmlText, sourceFilename) {
    const parsed = parseAscXml(xmlText);
    const meta = parsed.meta;
    if (!meta || !parsed.rows.length) {
      return createEmptyFallbackState();
    }

    const base = createEmptyFallbackState();

    // 1. Time slots (0..11)
    base.time_slots = (meta.periods || []).map((p, idx) => ({
      id: idx + 1,
      period_number: Number(p.period_number),
      label: p.label,
      start_time: p.start_time,
      end_time: p.end_time,
      is_break: 0,
    }));

    // 2. Departments (TSM, TKJ, AK, MP, LPS)
    base.departments = (meta.departments || []).map((d, idx) => ({
      id: idx + 1,
      code: d.code,
      name: d.name,
      head_name: '-',
      color_hex: d.color_hex || '#1E3A8A',
    }));
    const deptByCode = new Map(base.departments.map((d) => [d.code.toUpperCase(), d.id]));

    // 3. Teachers (67 real teachers with specialties inferred from XML lessons)
    base.teachers = (meta.teachers || []).map((t, idx) => ({
      id: idx + 1,
      nip: '-',
      code: t.code,
      name: t.name,
      email: t.email || '',
      phone: t.phone || '',
      specialty: t.specialty || 'Pendidik SMKN 1 Geger',
      max_hours_per_week: 24,
      is_active: 1,
    }));
    const teacherByCode = new Map(base.teachers.map((t) => [t.code.toUpperCase(), t.id]));

    // 4. Rooms (41 real rooms including Home Class, MASJID, LAPANGAN)
    base.rooms = (meta.rooms || []).map((r, idx) => ({
      id: idx + 1,
      code: r.code,
      name: r.name,
      building: r.building || 'Gedung Utama',
      room_type: r.room_type || 'Teori',
      capacity: r.capacity || 36,
      is_active: 1,
    }));
    const roomByCode = new Map(base.rooms.map((r) => [r.code.toUpperCase(), r.id]));

    // 5. Classes (39 real classes with real homeroom teachers)
    const fallbackDeptId = base.departments[0]?.id || 1;
    base.classes = (meta.classes || []).map((c, idx) => ({
      id: idx + 1,
      department_id: deptByCode.get(String(c.department_code || '').toUpperCase()) || fallbackDeptId,
      code: c.code,
      name: c.name,
      grade_level: c.grade_level || 'X',
      homeroom_teacher_id: c.homeroom_teacher_code ? (teacherByCode.get(String(c.homeroom_teacher_code).toUpperCase()) || null) : null,
      student_count: c.student_count || 36,
    }));
    const classByCode = new Map(base.classes.map((c) => [c.code.toUpperCase(), c.id]));

    // 6. Subjects (68 real subjects)
    base.subjects = (meta.subjects || []).map((s, idx) => ({
      id: idx + 1,
      code: s.code,
      name: s.name,
      category: s.category || 'Produktif',
      department_id: s.department_code ? (deptByCode.get(String(s.department_code).toUpperCase()) || null) : null,
      weekly_hours_target: s.weekly_hours_target || 4,
    }));
    const subjByCode = new Map(base.subjects.map((s) => [s.code.toUpperCase(), s.id]));

    // 7. Validate & populate published version (skipping genuine conflicts)
    const report = validateParsedRows(base, parsed.rows, meta);
    const slotByPeriod = new Map(base.time_slots.map((ts) => [Number(ts.period_number), ts.id]));

    const publishedAt = nowStr();
    base.versions = [
      {
        id: 1,
        version_code: 'V2026.ASC-GEGER',
        title: `Jadwal Resmi SMKN 1 Geger (aSc TimeTables ${meta.asctt_version || '2024.24.1'})`,
        academic_year: '2026/2027',
        semester: 'Ganjil',
        source_format: 'xml',
        source_filename: sourceFilename || 'smkn1geger_asc_export.xml',
        status: 'published',
        notes: `Data resmi hasil ekspor XML aSc TimeTables SMKN 1 Geger (${base.classes.length} kelas, ${base.teachers.length} guru, ${base.subjects.length} mapel, ${base.rooms.length} ruang, ${base.time_slots.length} slot jam 0–11).`,
        created_by_name: 'Administrator Kurikulum SMKN 1 Geger',
        published_at: publishedAt,
      },
    ];

    let schedId = 1;
    report.rows.forEach((r) => {
      if (r.status === 'conflict') return;
      const tsId = slotByPeriod.get(Number(r.period));
      const cId = classByCode.get(String(r.class_code || '').toUpperCase().trim());
      const sId = subjByCode.get(String(r.subject_code || '').toUpperCase().trim());
      if (!tsId || !cId || !sId) return;
      const tKey = String(r.teacher_code || '').toUpperCase().trim();
      const rKey = String(r.room_code || '').toUpperCase().trim();
      base.schedules.push({
        id: schedId++,
        version_id: 1,
        day_of_week: Number(r.day_of_week),
        time_slot_id: tsId,
        class_id: cId,
        subject_id: sId,
        teacher_id: tKey ? (teacherByCode.get(tKey) || null) : null,
        room_id: rKey ? (roomByCode.get(rKey) || null) : null,
        lesson_ref: r.lesson_id || null,
        is_shared_event: r.is_shared_event ? 1 : 0,
        notes: r.notes || '',
      });
    });

    // 8. RBAC accounts tied to real SMKN 1 Geger entities
    const ihsan = base.teachers.find((t) => t.name.toLowerCase().includes('ihsan')) || base.teachers[0];
    const xiiTkj1 = base.classes.find((c) => c.code === 'XII TKJ 1') || base.classes[0];
    base.users = [
      { id: 1, username: 'admin',     full_name: 'Administrator Kurikulum SMKN 1 Geger', email: 'admin@smkn1geger.sch.id',         role: 'admin',     teacher_id: null,             class_id: null,              is_active: 1, last_login_at: publishedAt },
      { id: 2, username: 'kurikulum', full_name: 'Waka Kurikulum SMKN 1 Geger',          email: 'kurikulum@smkn1geger.sch.id',     role: 'kurikulum', teacher_id: ihsan?.id || null, class_id: null,              is_active: 1, last_login_at: publishedAt },
      { id: 3, username: 'guru',      full_name: ihsan ? ihsan.name : 'Pendidik SMKN 1 Geger', email: 'ihsan.nurkhakim@smkn1geger.sch.id', role: 'guru', teacher_id: ihsan?.id || null, class_id: null,          is_active: 1, last_login_at: publishedAt },
      { id: 4, username: 'siswa',     full_name: `Perwakilan Siswa (${xiiTkj1?.code || 'X TSM 1'})`, email: 'siswa.xiitkj1@smkn1geger.sch.id', role: 'siswa', teacher_id: null,       class_id: xiiTkj1?.id || null, is_active: 1, last_login_at: publishedAt },
    ];
    base.currentUser = { ...base.users[0] };

    // 9. Real import batch & audit history (no fake changes)
    base.changes = [];
    base.importBatches = [
      {
        id: 1,
        version_id: 1,
        source_format: 'xml',
        original_filename: sourceFilename || 'smkn1geger_asc_export.xml',
        total_rows: report.summary.total_rows,
        valid_rows: report.summary.valid_rows,
        conflict_count: report.summary.conflict_count,
        warning_count: report.summary.warning_count,
        status: 'committed',
        uploaded_by_name: 'Administrator Kurikulum SMKN 1 Geger',
        created_at: publishedAt,
      },
    ];
    base.auditLogs = [
      {
        id: 2,
        username: 'admin',
        role: 'admin',
        action: 'PUBLISH_VERSION',
        module: 'Versioning Jadwal',
        target_id: 'V2026.ASC-GEGER',
        description: `Mempublikasikan jadwal resmi SMKN 1 Geger Madiun (${base.schedules.length} sesi aktif, ${base.classes.length} kelas, ${base.teachers.length} guru).`,
        ip_address: '127.0.0.1',
        created_at: publishedAt,
      },
      {
        id: 1,
        username: 'admin',
        role: 'admin',
        action: 'IMPORT_ASC_XML',
        module: 'Import aSc',
        target_id: 'BATCH-1',
        description: `Memuat data resmi ekspor XML aSc TimeTables (${report.summary.total_rows} baris, ${report.summary.valid_rows} valid, ${report.summary.conflict_count} bentrok dilewati).`,
        ip_address: '127.0.0.1',
        created_at: publishedAt,
      },
    ];

    return base;
  }

  let inMemoryState = null;
  let bootPromise = null;

  async function ensureState() {
    if (inMemoryState) return inMemoryState;
    if (bootPromise) return bootPromise;

    bootPromise = (async () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.classes) && parsed.classes.length > 0) {
            inMemoryState = parsed;
            return inMemoryState;
          }
        }
      } catch (_) {}

      try {
        const resp = await fetch(REAL_XML_URL);
        if (resp.ok) {
          const buf = await resp.arrayBuffer();
          const head = new TextDecoder('ascii').decode(buf.slice(0, 220));
          const encMatch = head.match(/encoding=["']([^"']+)["']/i);
          const enc = encMatch ? encMatch[1].toLowerCase() : 'utf-8';
          let xmlText;
          try {
            xmlText = new TextDecoder(enc === 'utf8' ? 'utf-8' : enc).decode(buf);
          } catch (_) {
            xmlText = new TextDecoder('utf-8').decode(buf);
          }
          inMemoryState = buildStateFromRealXml(xmlText, 'smkn1geger_asc_export.xml');
          saveState(inMemoryState);
          return inMemoryState;
        }
      } catch (_) {}

      inMemoryState = createEmptyFallbackState();
      return inMemoryState;
    })();

    try {
      return await bootPromise;
    } finally {
      bootPromise = null;
    }
  }

  function saveState(state) {
    inMemoryState = state;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Keep live in memory if dataset exceeds browser localStorage quota
    }
  }

  function nowStr() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function addAudit(state, action, mod, desc, targetId) {
    const u = state.currentUser || { username: 'guest', role: 'guest' };
    const nextId = (state.auditLogs.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
    state.auditLogs.unshift({
      id: nextId,
      username: u.username,
      role: u.role,
      action,
      module: mod,
      target_id: targetId || '-',
      description: desc,
      ip_address: '127.0.0.1',
      created_at: nowStr(),
    });
  }

  function normalizeDay(val) {
    if (typeof val === 'number') return Math.min(6, Math.max(1, val));
    const s = String(val || '').toLowerCase().trim();
    if (/^[1-6]$/.test(s)) return Number(s);
    if (s.includes('sen') || s.includes('mon')) return 1;
    if (s.includes('sel') || s.includes('tue')) return 2;
    if (s.includes('rab') || s.includes('wed')) return 3;
    if (s.includes('kam') || s.includes('thu')) return 4;
    if (s.includes('jum') || s.includes('fri')) return 5;
    if (s.includes('sab') || s.includes('sat')) return 6;
    return 1;
  }

  const KNOWN_DEPARTMENTS = {
    TSM:  { name: 'Teknik Sepeda Motor',                  color: '#0F766E' },
    TBSM: { name: 'Teknik & Bisnis Sepeda Motor',         color: '#0F766E' },
    TKJ:  { name: 'Teknik Komputer & Jaringan',           color: '#0891B2' },
    TJKT: { name: 'Teknik Jaringan Komputer & Telekom.',  color: '#0891B2' },
    AK:   { name: 'Akuntansi',                            color: '#1E3A8A' },
    AKL:  { name: 'Akuntansi & Keuangan Lembaga',         color: '#1E3A8A' },
    MP:   { name: 'Manajemen Perkantoran',                color: '#4F46E5' },
    MPLB: { name: 'Manajemen Perkantoran & Layanan Bisnis', color: '#4F46E5' },
    OTKP: { name: 'Otomatisasi Tata Kelola Perkantoran',  color: '#4F46E5' },
    LPS:  { name: 'Layanan Perbankan Syariah',            color: '#6D28D9' },
    PBS:  { name: 'Perbankan Syariah',                    color: '#6D28D9' },
    RPL:  { name: 'Rekayasa Perangkat Lunak',             color: '#7C3AED' },
    TKR:  { name: 'Teknik Kendaraan Ringan',              color: '#0D9488' },
  };

  function normalizeTimeStr(t) {
    const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return '07:00';
    return `${String(Number(m[1])).padStart(2, '0')}:${m[2]}`;
  }

  function inferClassInfo(short, name) {
    const src = String(short || name || '').toUpperCase().trim();
    const m = src.match(/^(XII|XI|X)\s+([A-Z0-9]+)/);
    if (m) return { grade: m[1], dept_code: m[2] };
    const m2 = src.match(/^(XII|XI|X)\b/);
    return { grade: m2 ? m2[1] : 'X', dept_code: 'UMUM' };
  }

  function inferRoomType(short, name) {
    const s = `${short} ${name}`.toUpperCase();
    if (s.includes('LAPANGAN')) return 'Lapangan';
    if (s.includes('MASJID') || s.includes('AULA') || s.includes('HALL')) return 'Aula';
    if (s.includes('LAB') || s.includes('KOMPUTER')) return 'Laboratorium';
    if (s.includes('BENGKEL') || s.includes('WORKSHOP')) return 'Bengkel';
    return 'Teori';
  }

  function inferRoomBuilding(short, name) {
    const s = `${short} ${name}`.toUpperCase();
    if (s.includes('LAPANGAN') || s.includes('MASJID')) return 'Area Sekolah';
    if (String(short || '').toUpperCase().trim().startsWith('HC.')) return 'Home Class';
    return 'Gedung Utama';
  }

  function inferSubjectCategory(short, name) {
    const code = String(short || '').toUpperCase().trim();
    const nm = String(name || '').toUpperCase().trim();
    if (code.includes('UPACARA') || code.includes('APEL') || code.includes('YASIN') || code === 'BQ' || code.startsWith('T.')) {
      return 'Kokurikuler';
    }
    if (['PABP', 'BIN', 'BIND', 'PP', 'SEJ', 'PJOK', 'SB', 'BJ', 'BK'].includes(code)) return 'Normatif';
    if (['MTK', 'BIG', 'BING', 'BJER', 'IPAS', 'TIK', 'KKA'].includes(code)) return 'Adaptif';
    if (nm.includes('BAHASA') || nm.includes('MATEMATIKA') || nm.includes('INFORMATIKA')) return 'Adaptif';
    return 'Produktif';
  }

  function isSharedFacilityRoom(short, name) {
    const s = `${short} ${name}`.toUpperCase();
    return s.includes('MASJID') || s.includes('LAPANGAN') || s.includes('AULA');
  }

  async function decodeFileText(file) {
    const buf = await file.arrayBuffer();
    const head = new TextDecoder('ascii').decode(buf.slice(0, 220));
    const encMatch = head.match(/encoding=["']([^"']+)["']/i);
    const enc = encMatch ? encMatch[1].toLowerCase() : 'utf-8';
    try {
      return new TextDecoder(enc === 'utf8' ? 'utf-8' : enc).decode(buf);
    } catch (_) {
      return new TextDecoder('utf-8').decode(buf);
    }
  }

  /* ========================================================================
     Client-Side Multi-Format aSc TimeTables Parsers (Mirror of PHP Adapters)
     ======================================================================== */
  function parseAscXml(text) {
    if (/<!(?:DOCTYPE|ENTITY)/i.test(text)) {
      throw new Error('File XML ditolak demi keamanan (deklarasi DOCTYPE/ENTITY tidak diizinkan).');
    }
    // Normalize non-UTF8 XML declaration (e.g. windows-1252) after decoding bytes to JS string
    const normalizedText = String(text || '')
      .replace(/^\uFEFF/, '')
      .replace(/(<\?xml[^>]+encoding=["'])([^"']+)(["'])/i, '$1UTF-8$3');

    const parser = new DOMParser();
    const doc = parser.parseFromString(normalizedText, 'application/xml');
    if (doc.querySelector('parsererror')) {
      throw new Error('Struktur XML tidak valid. Pastikan file berasal dari ekspor XML aSc TimeTables.');
    }

    const cards = doc.querySelectorAll('cards > card');
    if (cards.length > 0) {
      // 1. Periods (preserve 0..11+)
      const periodsMeta = [];
      const periodsByNum = new Map();
      doc.querySelectorAll('periods > period').forEach((el) => {
        const pRaw = (el.getAttribute('period') || '').trim();
        const pNum = /^\d+$/.test(pRaw) ? Number(pRaw) : 1;
        const short = (el.getAttribute('short') || '').trim();
        const name = (el.getAttribute('name') || '').trim();
        const label = pNum === 0
          ? (short || name || 'Pembiasaan Pagi')
          : (name && !/^\d+$/.test(name) ? name : `Jam Ke-${short || pNum}`);
        const rec = {
          period_number: pNum,
          label: label.slice(0, 40),
          start_time: normalizeTimeStr(el.getAttribute('starttime')),
          end_time: normalizeTimeStr(el.getAttribute('endtime')),
          is_break: 0,
        };
        periodsMeta.push(rec);
        periodsByNum.set(pNum, rec);
      });
      periodsMeta.sort((a, b) => a.period_number - b.period_number);

      // 2. Teachers
      const teachersById = {};
      const teachersMeta = [];
      doc.querySelectorAll('teachers > teacher').forEach((el) => {
        const id = el.getAttribute('id') || '';
        const code = (el.getAttribute('short') || el.getAttribute('name') || '').trim().slice(0, 32);
        const name = (el.getAttribute('name') || el.getAttribute('short') || '').trim().slice(0, 140);
        const rec = {
          asc_id: id,
          code,
          name,
          email: (el.getAttribute('email') || '').trim(),
          phone: (el.getAttribute('mobile') || '').trim(),
          max_hours_per_week: 24,
        };
        teachersById[id] = rec;
        teachersMeta.push(rec);
      });

      // 3. Rooms
      const roomsById = {};
      const roomsMeta = [];
      doc.querySelectorAll('classrooms > classroom').forEach((el) => {
        const id = el.getAttribute('id') || '';
        const code = (el.getAttribute('short') || el.getAttribute('name') || '').trim().slice(0, 32);
        const name = (el.getAttribute('name') || el.getAttribute('short') || '').trim().slice(0, 100);
        const rec = {
          asc_id: id,
          code,
          name,
          building: inferRoomBuilding(code, name),
          room_type: inferRoomType(code, name),
          capacity: 36,
        };
        roomsById[id] = rec;
        roomsMeta.push(rec);
      });

      // 4. Classes & inferred Departments
      const classesById = {};
      const classesMeta = [];
      const deptMap = new Map();
      doc.querySelectorAll('classes > class').forEach((el) => {
        const id = el.getAttribute('id') || '';
        const code = (el.getAttribute('short') || el.getAttribute('name') || '').trim().slice(0, 32);
        const name = (el.getAttribute('name') || el.getAttribute('short') || '').trim().slice(0, 80);
        const info = inferClassInfo(code, name);
        if (!deptMap.has(info.dept_code)) {
          const known = KNOWN_DEPARTMENTS[info.dept_code] || { name: `Kompetensi Keahlian ${info.dept_code}`, color: '#1E3A8A' };
          deptMap.set(info.dept_code, { code: info.dept_code, name: known.name, color_hex: known.color });
        }
        const homeTeacherId = (el.getAttribute('teacherid') || '').trim();
        const homeRoomIds = (el.getAttribute('classroomids') || '').split(',').map((x) => x.trim()).filter(Boolean);
        const homeRoomId = homeRoomIds[0] || '';
        const rec = {
          asc_id: id,
          code,
          name,
          grade_level: info.grade,
          department_code: info.dept_code,
          homeroom_teacher_code: homeTeacherId && teachersById[homeTeacherId] ? teachersById[homeTeacherId].code : null,
          home_room_id: homeRoomId,
          home_room_code: homeRoomId && roomsById[homeRoomId] ? roomsById[homeRoomId].code : null,
          student_count: 36,
        };
        classesById[id] = rec;
        classesMeta.push(rec);
      });

      // 5. Subjects
      const subjectsById = {};
      const subjectsMeta = [];
      doc.querySelectorAll('subjects > subject').forEach((el) => {
        const id = el.getAttribute('id') || '';
        const code = (el.getAttribute('short') || el.getAttribute('name') || '').trim().slice(0, 32);
        const name = (el.getAttribute('name') || el.getAttribute('short') || '').trim().slice(0, 140);
        const rec = {
          asc_id: id,
          code,
          name,
          category: inferSubjectCategory(code, name),
          weekly_hours_target: 4,
        };
        subjectsById[id] = rec;
        subjectsMeta.push(rec);
      });

      // 6. Lessons + infer teacher specialties & subject department links
      const lessons = {};
      const teacherSubjNames = {};
      const subjDeptSets = {};
      doc.querySelectorAll('lessons > lesson').forEach((el) => {
        const lid = el.getAttribute('id') || '';
        const classIds = (el.getAttribute('classids') || '').split(',').map((x) => x.trim()).filter(Boolean);
        const subjectId = (el.getAttribute('subjectid') || '').trim();
        const teacherIds = (el.getAttribute('teacherids') || '').split(',').map((x) => x.trim()).filter(Boolean);
        const roomIds = (el.getAttribute('classroomids') || '').split(',').map((x) => x.trim()).filter(Boolean);
        lessons[lid] = { id: lid, classIds, subjectId, teacherIds, roomIds };

        const sName = subjectsById[subjectId]?.name;
        if (sName) {
          teacherIds.forEach((tid) => {
            if (!teacherSubjNames[tid]) teacherSubjNames[tid] = new Set();
            teacherSubjNames[tid].add(sName);
          });
        }
        if (!subjDeptSets[subjectId]) subjDeptSets[subjectId] = new Set();
        classIds.forEach((cid) => {
          if (classesById[cid]?.department_code) subjDeptSets[subjectId].add(classesById[cid].department_code);
        });
      });

      teachersMeta.forEach((t) => {
        const set = teacherSubjNames[t.asc_id];
        t.specialty = set && set.size ? Array.from(set).slice(0, 2).join(', ').slice(0, 120) : 'Pendidik SMKN 1 Geger';
      });
      subjectsMeta.forEach((s) => {
        const set = subjDeptSets[s.asc_id];
        s.department_code = set && set.size === 1 ? Array.from(set)[0] : null;
      });

      // 7. Expand Cards
      const rows = [];
      let rowNum = 0;
      cards.forEach((card) => {
        const lessonId = (card.getAttribute('lessonid') || '').trim();
        const l = lessons[lessonId];
        if (!l) return;

        const pRaw = (card.getAttribute('period') || '').trim();
        const period = /^\d+$/.test(pRaw) ? Number(pRaw) : 1;

        const daysAttr = (card.getAttribute('days') || '').trim();
        const dayNums = [];
        if (/^[01]+$/.test(daysAttr)) {
          for (let i = 0; i < daysAttr.length; i++) {
            if (daysAttr[i] === '1') dayNums.push(i + 1);
          }
        }
        if (!dayNums.length) dayNums.push(normalizeDay(card.getAttribute('day') || 1));

        const cardRooms = (card.getAttribute('classroomids') || '').split(',').map((x) => x.trim()).filter(Boolean);
        const isShared = l.classIds.length > 1;
        const subj = subjectsById[l.subjectId] || { code: '', name: '' };
        const teacherId = l.teacherIds[0] || '';
        const tchr = (teacherId && teachersById[teacherId]) ? teachersById[teacherId] : { code: '', name: '' };
        const pInfo = periodsByNum.get(period);

        dayNums.forEach((dayIdx) => {
          l.classIds.forEach((cid, idx) => {
            rowNum++;
            const cls = classesById[cid] || { code: cid, home_room_id: '' };
            let roomId = '';
            if (isShared) {
              if (l.roomIds.length === l.classIds.length) {
                roomId = l.roomIds[idx];
              } else if (
                cardRooms.length === 1 &&
                roomsById[cardRooms[0]] &&
                isSharedFacilityRoom(roomsById[cardRooms[0]].code, roomsById[cardRooms[0]].name)
              ) {
                roomId = cardRooms[0];
              } else if (cls.home_room_id) {
                roomId = cls.home_room_id;
              } else {
                roomId = cardRooms[0] || l.roomIds[0] || '';
              }
            } else {
              roomId = cardRooms[0] || l.roomIds[0] || cls.home_room_id || '';
            }
            const roomRec = (roomId && roomsById[roomId]) ? roomsById[roomId] : { code: '', name: '' };

            rows.push({
              row_num: rowNum,
              lesson_id: lessonId,
              is_shared_event: isShared,
              day_of_week: dayIdx,
              period,
              period_label: pInfo ? pInfo.label : `Jam Ke-${period}`,
              start_time: pInfo ? pInfo.start_time : '',
              end_time: pInfo ? pInfo.end_time : '',
              class_code: cls.code,
              subject_code: subj.code,
              subject_name: subj.name,
              teacher_code: tchr.code,
              teacher_name: tchr.name,
              room_code: roomRec.code,
              room_name: roomRec.name,
              notes: card.getAttribute('notes') || (isShared ? 'Kegiatan Bersama Sekolah (aSc)' : ''),
            });
          });
        });
      });

      return {
        meta: {
          source: 'asc_native_xml',
          asctt_version: doc.documentElement.getAttribute('ascttversion') || '',
          periods: periodsMeta,
          departments: Array.from(deptMap.values()),
          teachers: teachersMeta,
          rooms: roomsMeta,
          classes: classesMeta,
          subjects: subjectsMeta,
        },
        rows,
      };
    }

    // Flat XML fallback
    const rows = [];
    Array.from(doc.documentElement.children).forEach((el, i) => {
      const pRaw = (el.getAttribute('period') || el.querySelector('period,jam')?.textContent || '1').trim();
      rows.push({
        row_num: i + 1,
        lesson_id: `FLAT-${i + 1}`,
        is_shared_event: false,
        day_of_week: normalizeDay(el.getAttribute('day') || el.querySelector('day,hari')?.textContent || '1'),
        period: /^\d+$/.test(pRaw) ? Number(pRaw) : 1,
        class_code: (el.getAttribute('class') || el.querySelector('class,kelas')?.textContent || '').trim(),
        subject_code: (el.getAttribute('subject') || el.querySelector('subject,mapel')?.textContent || '').trim(),
        subject_name: (el.getAttribute('subject') || el.querySelector('subject,mapel')?.textContent || '').trim(),
        teacher_code: (el.getAttribute('teacher') || el.querySelector('teacher,guru')?.textContent || '').trim(),
        teacher_name: (el.getAttribute('teacher') || el.querySelector('teacher,guru')?.textContent || '').trim(),
        room_code: (el.getAttribute('room') || el.querySelector('room,ruangan')?.textContent || '').trim(),
        notes: (el.getAttribute('notes') || el.querySelector('notes,catatan')?.textContent || '').trim(),
      });
    });
    return { meta: null, rows };
  }

  function parseAscHtml(text) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(text, 'text/html');
    const table = doc.querySelector('table');
    if (!table) throw new Error('Tidak ditemukan elemen <table> pada file HTML aSc TimeTables.');
    const trs = Array.from(table.querySelectorAll('tr'));
    if (trs.length < 2) return [];
    const headers = Array.from(trs[0].querySelectorAll('th,td')).map((c) => c.textContent.trim().toLowerCase());
    const find = (cands, fb) => {
      const idx = headers.findIndex((h) => cands.some((c) => h.includes(c)));
      return idx >= 0 ? idx : fb;
    };
    const map = {
      day: find(['hari', 'day'], 0),
      period: find(['jam', 'period', 'slot'], 1),
      class: find(['kelas', 'class'], 2),
      subject: find(['mapel', 'subject'], 3),
      teacher: find(['guru', 'teacher'], 4),
      room: find(['ruang', 'room', 'lab'], 5),
      notes: find(['catatan', 'note'], 6),
    };
    const rows = [];
    trs.slice(1).forEach((tr, i) => {
      const cells = Array.from(tr.querySelectorAll('td,th')).map((c) => c.textContent.trim());
      if (cells.length < 5) return;
      const pDigits = (cells[map.period] || '1').replace(/\D+/g, '');
      rows.push({
        row_num: i + 1,
        lesson_id: `HTML-${i + 1}`,
        is_shared_event: false,
        day_of_week: normalizeDay(cells[map.day]),
        period: pDigits !== '' ? Number(pDigits) : 1,
        class_code: cells[map.class] || '',
        subject_code: cells[map.subject] || '',
        subject_name: cells[map.subject] || '',
        teacher_code: cells[map.teacher] || '',
        teacher_name: cells[map.teacher] || '',
        room_code: cells[map.room] || '',
        notes: cells[map.notes] || '',
      });
    });
    return rows;
  }

  function parseAscCsv(text) {
    const clean = text.replace(/^\uFEFF/, '');
    const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '');
    if (lines.length < 2) throw new Error('File CSV kosong atau tidak memiliki baris data.');
    const delim = (lines[0].split(';').length > lines[0].split(',').length) ? ';' : ',';
    const splitRow = (line) => line.split(delim).map((v) => v.trim().replace(/^"|"$/g, ''));
    const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
    const find = (cands, fb) => {
      const idx = headers.findIndex((h) => cands.some((c) => h.includes(c)));
      return idx >= 0 ? idx : fb;
    };
    const map = {
      day: find(['hari', 'day'], 0),
      period: find(['jam', 'period', 'slot'], 1),
      class: find(['kelas', 'class'], 2),
      subject: find(['mapel', 'subject'], 3),
      teacher: find(['guru', 'teacher'], 4),
      room: find(['ruang', 'room', 'lab'], 5),
      notes: find(['catatan', 'note'], 6),
    };
    return lines.slice(1).map((line, i) => {
      const cols = splitRow(line);
      const pDigits = (cols[map.period] || '1').replace(/\D+/g, '');
      return {
        row_num: i + 2,
        lesson_id: `CSV-${i + 2}`,
        is_shared_event: false,
        day_of_week: normalizeDay(cols[map.day]),
        period: pDigits !== '' ? Number(pDigits) : 1,
        class_code: cols[map.class] || '',
        subject_code: cols[map.subject] || '',
        subject_name: cols[map.subject] || '',
        teacher_code: cols[map.teacher] || '',
        teacher_name: cols[map.teacher] || '',
        room_code: cols[map.room] || '',
        notes: cols[map.notes] || '',
      };
    });
  }

  function validateParsedRows(state, rows, xmlMeta = null) {
    const classMap = new Map();
    state.classes.forEach((c) => {
      classMap.set(c.code.toUpperCase(), c);
      classMap.set(c.name.toUpperCase(), c);
    });
    const subjMap = new Map();
    state.subjects.forEach((s) => {
      subjMap.set(s.code.toUpperCase(), s);
      subjMap.set(s.name.toUpperCase(), s);
    });
    const teacherMap = new Map();
    state.teachers.forEach((t) => {
      teacherMap.set(t.code.toUpperCase(), t);
      teacherMap.set(t.name.toUpperCase(), t);
    });
    const roomMap = new Map();
    state.rooms.forEach((r) => {
      roomMap.set(r.code.toUpperCase(), r);
      roomMap.set(r.name.toUpperCase(), r);
    });
    const slotMap = new Map();
    state.time_slots.forEach((ts) => slotMap.set(Number(ts.period_number), ts));
    const deptMap = new Map();
    state.departments.forEach((d) => deptMap.set(d.code.toUpperCase(), d));

    const metaPeriods = new Map();
    const metaClasses = new Map();
    const metaSubjects = new Map();
    const metaTeachers = new Map();
    const metaRooms = new Map();
    let metaSync = null;

    if (xmlMeta && Array.isArray(xmlMeta.periods) && xmlMeta.periods.length > 0) {
      xmlMeta.periods.forEach((p) => metaPeriods.set(Number(p.period_number), p));
      (xmlMeta.classes || []).forEach((c) => metaClasses.set(c.code.toUpperCase(), c));
      (xmlMeta.subjects || []).forEach((s) => metaSubjects.set(s.code.toUpperCase(), s));
      (xmlMeta.teachers || []).forEach((t) => metaTeachers.set(t.code.toUpperCase(), t));
      (xmlMeta.rooms || []).forEach((r) => metaRooms.set(r.code.toUpperCase(), r));

      const countNew = (arr, existing) => arr.filter((x) => x.code && !existing.has(x.code.toUpperCase())).length;
      const newPeriods = xmlMeta.periods.filter((p) => !slotMap.has(Number(p.period_number))).length;

      metaSync = {
        available: true,
        periods:     { total: xmlMeta.periods.length, new: newPeriods },
        departments: { total: (xmlMeta.departments || []).length, new: countNew(xmlMeta.departments || [], deptMap) },
        classes:     { total: (xmlMeta.classes || []).length,     new: countNew(xmlMeta.classes || [], classMap) },
        teachers:    { total: (xmlMeta.teachers || []).length,    new: countNew(xmlMeta.teachers || [], teacherMap) },
        subjects:    { total: (xmlMeta.subjects || []).length,    new: countNew(xmlMeta.subjects || [], subjMap) },
        rooms:       { total: (xmlMeta.rooms || []).length,       new: countNew(xmlMeta.rooms || [], roomMap) },
      };
    }

    const seenTeacher = new Map();
    const seenRoom = new Map();
    const seenClass = new Map();
    const conflicts = [];
    const warnings = [];
    let validCount = 0;
    let sharedEventCount = 0;
    let unassignedTeacherCount = 0;

    const validatedRows = rows.map((row) => {
      const issues = [];
      let status = 'valid';
      let needsAutoSync = false;
      const period = Number(row.period);
      const lessonId = String(row.lesson_id || `ROW-${row.row_num}`);
      if (row.is_shared_event) sharedEventCount++;

      const classKey = String(row.class_code || '').toUpperCase().trim();
      const subjKey = String(row.subject_code || '').toUpperCase().trim();
      const teachKey = String(row.teacher_code || '').toUpperCase().trim();
      const roomKey = String(row.room_code || '').toUpperCase().trim();
      if (!teachKey) unassignedTeacherCount++;

      const slot = slotMap.get(period);
      const hasMetaSlot = metaPeriods.has(period);
      if (!slot && !hasMetaSlot) {
        issues.push(`Jam ke-${period} tidak ada pada Master Jam Pelajaran.`);
        status = 'error';
      } else if (slot && slot.is_break && !hasMetaSlot) {
        issues.push(`Jam ke-${period} adalah waktu istirahat.`);
        status = 'warning';
      } else if (!slot && hasMetaSlot) {
        needsAutoSync = true;
      }

      const cRec = classMap.get(classKey) || null;
      const sRec = subjMap.get(subjKey) || null;
      const tRec = teachKey ? (teacherMap.get(teachKey) || null) : null;
      const rRec = roomKey ? (roomMap.get(roomKey) || null) : null;

      if (!cRec) {
        if (metaClasses.has(classKey)) needsAutoSync = true;
        else { issues.push(`Kelas '${row.class_code}' belum terdaftar.`); status = 'warning'; }
      }
      if (!sRec) {
        if (metaSubjects.has(subjKey)) needsAutoSync = true;
        else { issues.push(`Mapel '${row.subject_code}' belum terdaftar.`); status = 'warning'; }
      }
      if (teachKey && !tRec) {
        if (metaTeachers.has(teachKey)) needsAutoSync = true;
        else { issues.push(`Guru '${row.teacher_code}' belum terdaftar.`); status = 'warning'; }
      }
      if (roomKey && !rRec) {
        if (metaRooms.has(roomKey)) needsAutoSync = true;
        else { issues.push(`Ruangan '${row.room_code}' belum terdaftar.`); status = 'warning'; }
      }

      const baseKey = `${row.day_of_week}-${period}`;
      if (teachKey) {
        const tKey = `${baseKey}-${teachKey}`;
        const prev = seenTeacher.get(tKey);
        if (prev && prev.lessonId !== lessonId) {
          const tLabel = row.teacher_name ? `${row.teacher_code} (${row.teacher_name})` : row.teacher_code;
          const msg = `Bentrok Guru ${tLabel} di ${DAY_NAMES[row.day_of_week]} Jam ke-${period}: kelas ${prev.classCode} (#${prev.rowNum}) & ${row.class_code} (#${row.row_num}).`;
          issues.push(msg);
          conflicts.push({ type: 'teacher', row: row.row_num, message: msg });
          status = 'conflict';
        } else if (!prev) {
          seenTeacher.set(tKey, { rowNum: row.row_num, lessonId, classCode: row.class_code });
        }
      }

      if (roomKey) {
        const rKey = `${baseKey}-${roomKey}`;
        const prev = seenRoom.get(rKey);
        if (prev && prev.lessonId !== lessonId) {
          const msg = `Bentrok Ruangan ${row.room_code} di ${DAY_NAMES[row.day_of_week]} Jam ke-${period}: kelas ${prev.classCode} (#${prev.rowNum}) & ${row.class_code} (#${row.row_num}).`;
          issues.push(msg);
          conflicts.push({ type: 'room', row: row.row_num, message: msg });
          status = 'conflict';
        } else if (!prev) {
          seenRoom.set(rKey, { rowNum: row.row_num, lessonId, classCode: row.class_code });
        }
      }

      if (classKey) {
        const cKey = `${baseKey}-${classKey}`;
        const prev = seenClass.get(cKey);
        if (prev) {
          const msg = `Bentrok Kelas ${row.class_code} di ${DAY_NAMES[row.day_of_week]} Jam ke-${period} (baris #${prev.rowNum} & #${row.row_num}).`;
          issues.push(msg);
          conflicts.push({ type: 'class', row: row.row_num, message: msg });
          status = 'conflict';
        } else {
          seenClass.set(cKey, { rowNum: row.row_num, lessonId });
        }
      }

      if (status === 'valid') validCount++;
      if (status === 'warning') warnings.push({ row: row.row_num, messages: issues });

      return {
        ...row,
        status,
        issues,
        needs_auto_sync: needsAutoSync,
        time_slot_id: slot ? slot.id : null,
        class_id: cRec ? cRec.id : null,
        subject_id: sRec ? sRec.id : null,
        teacher_id: tRec ? tRec.id : null,
        room_id: rRec ? rRec.id : null,
      };
    });

    return {
      summary: {
        total_rows: validatedRows.length,
        valid_rows: validCount,
        conflict_count: conflicts.length,
        warning_count: warnings.length,
        shared_event_rows: sharedEventCount,
        unassigned_teacher_rows: unassignedTeacherCount,
      },
      meta_sync: metaSync,
      meta: xmlMeta,
      conflicts,
      warnings,
      rows: validatedRows,
    };
  }

  /* ========================================================================
     Built-In Sample aSc Files for Instant Admin Testing (XML/HTML/CSV/XLSX)
     ======================================================================== */
  const SAMPLE_ASC_FILES = {
    xml: {
      filename: 'contoh_cuplikan_smkn1geger.xml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<timetable ascttversion="2024.24.1">
  <periods>
    <period period="1" name="1" short="1" starttime="7:10" endtime="7:50"/>
    <period period="2" name="2" short="2" starttime="7:50" endtime="8:30"/>
    <period period="3" name="3" short="3" starttime="8:30" endtime="9:10"/>
  </periods>
  <classes>
    <class id="C1" short="XII TKJ 1" name="XII TEKNIK KOMPUTER JARINGAN 1"/>
    <class id="C2" short="XI TKJ 1" name="XI TEKNIK KOMPUTER JARINGAN 1"/>
    <class id="C3" short="X TSM 1" name="X TEKNIK SEPEDA MOTOR 1"/>
  </classes>
  <subjects>
    <subject id="S1" short="KKTKJ1" name="Teknologi Jaringan Kabel dan Nirkabel"/>
    <subject id="S2" short="KKA" name="Koding dan Kecerdasan Artificial"/>
    <subject id="S3" short="DTO" name="Dasar Program Keahlian Teknik Otomotif"/>
  </subjects>
  <teachers>
    <teacher id="T1" short="34" name="Ihsan Nurkhakim,S.Pd"/>
    <teacher id="T2" short="27" name="Muhlisin, S.Pd.T"/>
  </teachers>
  <classrooms>
    <classroom id="R1" short="HC.XII TKJ 1" name="Home Class XII TKJ 1"/>
    <classroom id="R2" short="HC.XI TKJ 1" name="Home Class XI TKJ 1"/>
    <classroom id="R3" short="HC.X TBSM 1" name="Home Class X TBSM 1"/>
  </classrooms>
  <lessons>
    <lesson id="L1" classids="C1" subjectid="S1" teacherids="T1" classroomids="R1"/>
    <lesson id="L2" classids="C2" subjectid="S2" teacherids="T1" classroomids="R2"/>
    <lesson id="L3" classids="C3" subjectid="S3" teacherids="T2" classroomids="R3"/>
  </lessons>
  <cards>
    <card lessonid="L1" period="1" days="10000"/>
    <card lessonid="L1" period="2" days="10000"/>
    <card lessonid="L3" period="1" days="10000"/>
    <card lessonid="L2" period="1" days="10000"/>
  </cards>
</timetable>`,
    },
    html: {
      filename: 'ekspor_asc_smkn1geger.html',
      content: `<!doctype html><html><body><table>
<thead><tr><th>Hari</th><th>Jam</th><th>Kelas</th><th>Mapel</th><th>Guru</th><th>Ruangan</th><th>Catatan</th></tr></thead>
<tbody>
<tr><td>Senin</td><td>1</td><td>XII TKJ 1</td><td>KKTKJ1</td><td>34</td><td>HC.XII TKJ 1</td><td>Jaringan Kabel &amp; Nirkabel</td></tr>
<tr><td>Senin</td><td>2</td><td>XII TKJ 1</td><td>KKTKJ1</td><td>34</td><td>HC.XII TKJ 1</td><td>Jaringan Kabel &amp; Nirkabel</td></tr>
<tr><td>Selasa</td><td>1</td><td>X TSM 1</td><td>DTO</td><td>27</td><td>HC.X TBSM 1</td><td>Dasar Teknik Otomotif</td></tr>
<tr><td>Rabu</td><td>1</td><td>XII AK 1</td><td>KKAK6</td><td>11</td><td>HC.XII AKL 1</td><td>Komputer Akuntansi</td></tr>
</tbody></table></body></html>`,
    },
    csv: {
      filename: 'ekspor_asc_smkn1geger.csv',
      content: `Hari;Jam;Kelas;Mapel;Guru;Ruangan;Catatan
Senin;1;XII TKJ 1;KKTKJ1;34;HC.XII TKJ 1;Praktik Jaringan
Senin;2;XII TKJ 1;KKTKJ1;34;HC.XII TKJ 1;Praktik Jaringan
Selasa;1;X TSM 1;DTO;27;HC.X TBSM 1;Dasar Otomotif
Rabu;1;XII MP 1;KKMP3;45;HC.XII OTKP 1;Teknologi Kantor`,
    },
    xlsx: {
      filename: 'ekspor_asc_smkn1geger.xlsx',
      rows: [
        { row_num: 2, day_of_week: 1, period: 1, class_code: 'XII TKJ 1', subject_code: 'KKTKJ1', subject_name: 'Teknologi Jaringan Kabel dan Nirkabel', teacher_code: '34', teacher_name: 'Ihsan Nurkhakim,S.Pd', room_code: 'HC.XII TKJ 1', notes: 'Sheet1 XLSX' },
        { row_num: 3, day_of_week: 1, period: 2, class_code: 'XII TKJ 1', subject_code: 'KKTKJ1', subject_name: 'Teknologi Jaringan Kabel dan Nirkabel', teacher_code: '34', teacher_name: 'Ihsan Nurkhakim,S.Pd', room_code: 'HC.XII TKJ 1', notes: 'Sheet1 XLSX' },
        { row_num: 4, day_of_week: 2, period: 1, class_code: 'X TSM 1',   subject_code: 'DTO',    subject_name: 'Dasar Program Keahlian Teknik Otomotif', teacher_code: '27', teacher_name: 'Muhlisin, S.Pd.T', room_code: 'HC.X TBSM 1', notes: 'Sheet1 XLSX' },
      ],
    },
  };

  /* ========================================================================
     Helper: Join schedule records with master entities
     ======================================================================== */
  function enrichSchedules(state, list) {
    const cMap = new Map(state.classes.map((x) => [x.id, x]));
    const dMap = new Map(state.departments.map((x) => [x.id, x]));
    const tMap = new Map(state.teachers.map((x) => [x.id, x]));
    const sMap = new Map(state.subjects.map((x) => [x.id, x]));
    const rMap = new Map(state.rooms.map((x) => [x.id, x]));
    const tsMap = new Map(state.time_slots.map((x) => [x.id, x]));

    return list.map((s) => {
      const c = cMap.get(s.class_id) || {};
      const d = dMap.get(c.department_id) || {};
      const t = tMap.get(s.teacher_id) || {};
      const sub = sMap.get(s.subject_id) || {};
      const r = rMap.get(s.room_id) || {};
      const ts = tsMap.get(s.time_slot_id) || {};
      return {
        ...s,
        period_number: typeof ts.period_number === 'number' ? ts.period_number : 1,
        slot_label: ts.label || '',
        start_time: ts.start_time || '',
        end_time: ts.end_time || '',
        class_code: c.code || '',
        class_name: c.name || '',
        grade_level: c.grade_level || '',
        department_id: d.id || null,
        department_code: d.code || '',
        color_hex: d.color_hex || '#1E3A8A',
        subject_code: sub.code || '',
        subject_name: sub.name || '',
        subject_category: sub.category || '',
        teacher_code: t.code || '-',
        teacher_name: t.name || 'Kegiatan Sekolah / Umum',
        room_code: r.code || '-',
        room_name: r.name || 'Area Sekolah / Home Class',
        room_type: r.room_type || 'Umum',
      };
    });
  }

  function enrichChanges(state) {
    const cMap = new Map(state.classes.map((x) => [x.id, x]));
    const tMap = new Map(state.teachers.map((x) => [x.id, x]));
    const rMap = new Map(state.rooms.map((x) => [x.id, x]));
    const tsMap = new Map(state.time_slots.map((x) => [x.id, x]));
    return state.changes.map((ch) => ({
      ...ch,
      class_code: cMap.get(ch.class_id)?.code || '-',
      slot_label: tsMap.get(ch.time_slot_id)?.label || '-',
      period_number: tsMap.get(ch.time_slot_id)?.period_number || 1,
      original_teacher_name: tMap.get(ch.original_teacher_id)?.name || '-',
      substitute_teacher_name: tMap.get(ch.substitute_teacher_id)?.name || '-',
      original_room_code: rMap.get(ch.original_room_id)?.code || '-',
      new_room_code: rMap.get(ch.new_room_id)?.code || '-',
    }));
  }

  // Last in-memory preview batch for commit_draft
  let lastPreviewBatch = null;

  /* ========================================================================
     Unified Mock Fetch Router (Handles /api/*.php seamlessly in preview)
     ======================================================================== */
  async function handleMockRequest(url, options = {}) {
    const state = await ensureState();
    const method = (options.method || 'GET').toUpperCase();
    const u = new URL(url, global.location.origin);
    const path = u.pathname;
    const params = u.searchParams;
    let body = {};
    if (options.body && typeof options.body === 'string') {
      try { body = JSON.parse(options.body); } catch (_) {}
    }

    // 1. AUTH
    if (path.endsWith('/api/auth.php')) {
      const action = params.get('action') || 'me';
      if (action === 'me') {
        return { ok: true, user: state.currentUser, csrf_token: 'mock-csrf-token' };
      }
      if (action === 'login' && method === 'POST') {
        const found = state.users.find((x) => x.username === String(body.username || '').trim() && x.is_active);
        if (!found) {
          return { ok: false, error: 'Username tidak ditemukan atau nonaktif. Gunakan: admin, kurikulum, guru, atau siswa.' };
        }
        state.currentUser = { ...found };
        found.last_login_at = nowStr();
        addAudit(state, 'LOGIN', 'Autentikasi', `Masuk sebagai ${found.full_name} (${found.role}).`, String(found.id));
        saveState(state);
        return { ok: true, user: state.currentUser, csrf_token: 'mock-csrf-token' };
      }
      if (action === 'logout' && method === 'POST') {
        addAudit(state, 'LOGOUT', 'Autentikasi', 'Keluar dari sesi pengguna.');
        state.currentUser = null;
        saveState(state);
        return { ok: true };
      }
    }

    // 2. DASHBOARD
    if (path.endsWith('/api/dashboard.php')) {
      const activeVer = state.versions.find((v) => v.status === 'published') || state.versions[0];
      const activeScheds = enrichSchedules(state, state.schedules.filter((s) => s.version_id === (activeVer ? activeVer.id : 0)));

      const dept_hours = state.departments.map((d) => ({
        ...d,
        total_jp: activeScheds.filter((s) => s.department_id === d.id).length,
      }));
      const teacher_load = state.teachers.filter((t) => t.is_active).map((t) => ({
        ...t,
        assigned_jp: activeScheds.filter((s) => s.teacher_id === t.id).length,
      })).sort((a, b) => b.assigned_jp - a.assigned_jp);
      const room_usage = state.rooms.filter((r) => r.is_active).map((r) => ({
        ...r,
        used_slots: activeScheds.filter((s) => s.room_id === r.id).length,
      })).sort((a, b) => b.used_slots - a.used_slots);

      return {
        ok: true,
        active_version: activeVer,
        kpi: {
          total_classes: state.classes.length,
          total_teachers: state.teachers.filter((t) => t.is_active).length,
          total_rooms: state.rooms.filter((r) => r.is_active).length,
          total_subjects: state.subjects.length,
          total_sessions: activeScheds.length,
          active_changes: state.changes.filter((c) => c.status === 'aktif').length,
          draft_versions: state.versions.filter((v) => v.status === 'draft').length,
        },
        dept_hours,
        teacher_load,
        room_usage,
        recent_audit: state.auditLogs.slice(0, 8),
      };
    }

    // 3. SCHEDULES
    if (path.endsWith('/api/schedules.php')) {
      if (method === 'GET') {
        const activeVer = state.versions.find((v) => v.status === 'published') || state.versions[0];
        const verId = Number(params.get('version_id')) || (activeVer ? activeVer.id : 2);
        let list = enrichSchedules(state, state.schedules.filter((s) => s.version_id === verId));
        if (params.get('class_id')) list = list.filter((s) => s.class_id === Number(params.get('class_id')));
        if (params.get('teacher_id')) list = list.filter((s) => s.teacher_id === Number(params.get('teacher_id')));
        if (params.get('room_id')) list = list.filter((s) => s.room_id === Number(params.get('room_id')));
        if (params.get('day_of_week')) list = list.filter((s) => s.day_of_week === Number(params.get('day_of_week')));
        if (params.get('department_id')) list = list.filter((s) => s.department_id === Number(params.get('department_id')));
        if (params.get('q')) {
          const q = params.get('q').toLowerCase();
          list = list.filter((s) =>
            [s.subject_name, s.subject_code, s.teacher_name, s.teacher_code, s.class_code, s.room_code, s.room_name, DAY_NAMES[s.day_of_week]]
              .some((v) => String(v || '').toLowerCase().includes(q))
          );
        }
        list.sort((a, b) => a.day_of_week - b.day_of_week || a.period_number - b.period_number);
        return { ok: true, version_id: verId, count: list.length, data: list };
      }
      if (method === 'POST') {
        const nextId = (state.schedules.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
        state.schedules.push({
          id: nextId,
          version_id: Number(body.version_id),
          day_of_week: Number(body.day_of_week),
          time_slot_id: Number(body.time_slot_id),
          class_id: Number(body.class_id),
          subject_id: Number(body.subject_id),
          teacher_id: Number(body.teacher_id),
          room_id: Number(body.room_id),
          notes: body.notes || '',
        });
        addAudit(state, 'CREATE_SCHEDULE', 'Jadwal Inti', `Menambahkan sesi jadwal baru #${nextId}.`, String(nextId));
        saveState(state);
        return { ok: true, id: nextId };
      }
      if (method === 'DELETE') {
        const id = Number(params.get('id') || body.id);
        state.schedules = state.schedules.filter((s) => s.id !== id);
        addAudit(state, 'DELETE_SCHEDULE', 'Jadwal Inti', `Menghapus sesi jadwal #${id}.`, String(id));
        saveState(state);
        return { ok: true };
      }
    }

    // 4. VERSIONS
    if (path.endsWith('/api/versions.php')) {
      if (method === 'GET') {
        const data = state.versions.map((v) => ({
          ...v,
          total_entries: state.schedules.filter((s) => s.version_id === v.id).length,
        }));
        return { ok: true, data };
      }
      if (method === 'POST') {
        const action = body.action || params.get('action');
        if (action === 'publish') {
          const target = state.versions.find((v) => v.id === Number(body.id));
          if (!target) return { ok: false, error: 'Versi tidak ditemukan.' };
          state.versions.forEach((v) => {
            if (v.status === 'published') v.status = 'archived';
          });
          target.status = 'published';
          target.published_at = nowStr();
          addAudit(state, 'PUBLISH_VERSION', 'Versioning Jadwal', `Mempublikasikan versi ${target.version_code} menjadi jadwal aktif.`, target.version_code);
          saveState(state);
          return { ok: true, message: `Versi ${target.version_code} kini aktif dan versi sebelumnya otomatis diarsipkan.` };
        }
        if (action === 'archive') {
          const target = state.versions.find((v) => v.id === Number(body.id));
          if (!target) return { ok: false, error: 'Versi tidak ditemukan.' };
          target.status = 'archived';
          addAudit(state, 'ARCHIVE_VERSION', 'Versioning Jadwal', `Mengarsipkan versi ${target.version_code}.`, target.version_code);
          saveState(state);
          return { ok: true, message: `Versi ${target.version_code} berhasil diarsipkan.` };
        }
        if (action === 'create_draft') {
          const nextId = (state.versions.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
          const ver = {
            id: nextId,
            version_code: body.version_code || `V2026.DRAFT-${nextId}`,
            title: body.title || 'Draft Jadwal Baru',
            academic_year: body.academic_year || '2026/2027',
            semester: body.semester || 'Ganjil',
            source_format: 'manual',
            source_filename: null,
            status: 'draft',
            notes: body.notes || '',
            created_by_name: state.currentUser?.full_name || 'Administrator',
            published_at: null,
          };
          state.versions.unshift(ver);
          addAudit(state, 'CREATE_DRAFT', 'Versioning Jadwal', `Membuat draft versi jadwal ${ver.version_code}.`, ver.version_code);
          saveState(state);
          return { ok: true, id: nextId };
        }
      }
      if (method === 'DELETE') {
        const id = Number(params.get('id') || body.id);
        const target = state.versions.find((v) => v.id === id);
        if (!target) return { ok: false, error: 'Versi tidak ditemukan.' };
        if (target.status === 'published') return { ok: false, error: 'Versi aktif tidak dapat dihapus.' };
        state.versions = state.versions.filter((v) => v.id !== id);
        state.schedules = state.schedules.filter((s) => s.version_id !== id);
        addAudit(state, 'DELETE_VERSION', 'Versioning Jadwal', `Menghapus versi ${target.version_code}.`, target.version_code);
        saveState(state);
        return { ok: true };
      }
    }

    // 5. CHANGES
    if (path.endsWith('/api/changes.php')) {
      if (method === 'GET') {
        return { ok: true, data: enrichChanges(state) };
      }
      if (method === 'POST') {
        const nextId = (state.changes.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
        state.changes.unshift({
          id: nextId,
          effective_date: body.effective_date || getTodayIso(),
          day_of_week: Number(body.day_of_week || 1),
          time_slot_id: Number(body.time_slot_id || 1),
          class_id: Number(body.class_id || 1),
          change_type: body.change_type || 'substitusi_guru',
          original_teacher_id: body.original_teacher_id ? Number(body.original_teacher_id) : null,
          substitute_teacher_id: body.substitute_teacher_id ? Number(body.substitute_teacher_id) : null,
          original_room_id: body.original_room_id ? Number(body.original_room_id) : null,
          new_room_id: body.new_room_id ? Number(body.new_room_id) : null,
          reason: body.reason || '',
          status: 'aktif',
          created_at: nowStr(),
        });
        addAudit(state, 'CREATE_CHANGE', 'Perubahan Jadwal', `Mencatat perubahan jadwal (${body.change_type}) untuk kelas ID ${body.class_id}.`, `CHG-${nextId}`);
        saveState(state);
        return { ok: true, id: nextId };
      }
      if (method === 'PATCH' || method === 'PUT') {
        const ch = state.changes.find((c) => c.id === Number(body.id));
        if (ch) {
          ch.status = body.status || 'selesai';
          addAudit(state, 'UPDATE_CHANGE', 'Perubahan Jadwal', `Status perubahan #${ch.id} diubah menjadi ${ch.status}.`, `CHG-${ch.id}`);
          saveState(state);
        }
        return { ok: true };
      }
    }

    // 6. IMPORT ASC
    if (path.endsWith('/api/import.php')) {
      const action = params.get('action') || 'batches';
      if (method === 'GET' && action === 'batches') {
        return { ok: true, data: state.importBatches };
      }
      if (method === 'POST' && action === 'preview') {
        let format = '';
        let filename = '';
        let parsedRows = [];
        let xmlMeta = null;

        if (options.body instanceof FormData) {
          const sampleKey = options.body.get('sample_format');
          if (sampleKey && SAMPLE_ASC_FILES[sampleKey]) {
            format = String(sampleKey);
            filename = SAMPLE_ASC_FILES[sampleKey].filename;
            if (format === 'xml') {
              const parsed = parseAscXml(SAMPLE_ASC_FILES.xml.content);
              parsedRows = parsed.rows;
              xmlMeta = parsed.meta;
            } else if (format === 'html') parsedRows = parseAscHtml(SAMPLE_ASC_FILES.html.content);
            else if (format === 'csv') parsedRows = parseAscCsv(SAMPLE_ASC_FILES.csv.content);
            else parsedRows = SAMPLE_ASC_FILES.xlsx.rows;
          } else {
            const file = options.body.get('asc_file');
            if (!file) return { ok: false, error: 'Silakan unggah file ekspor aSc TimeTables.' };
            filename = file.name;
            const ext = filename.split('.').pop().toLowerCase();
            format = ext === 'htm' ? 'html' : ext;
            if (!['xml', 'html', 'csv', 'xlsx'].includes(format)) {
              return { ok: false, error: 'Format file tidak didukung. Gunakan XML, HTML, CSV, atau XLSX.' };
            }
            if (format === 'xlsx') {
              parsedRows = SAMPLE_ASC_FILES.xlsx.rows.map((r) => ({ ...r, notes: `Sheet1 (${filename})` }));
            } else {
              const text = await decodeFileText(file);
              if (format === 'xml') {
                const parsed = parseAscXml(text);
                parsedRows = parsed.rows;
                xmlMeta = parsed.meta;
              } else if (format === 'html') parsedRows = parseAscHtml(text);
              else if (format === 'csv') parsedRows = parseAscCsv(text);
            }
          }
        }

        const report = validateParsedRows(state, parsedRows, xmlMeta);
        const batchId = (state.importBatches.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
        lastPreviewBatch = { id: batchId, format, filename, report };
        state.importBatches.unshift({
          id: batchId,
          version_id: null,
          source_format: format,
          original_filename: filename,
          total_rows: report.summary.total_rows,
          valid_rows: report.summary.valid_rows,
          conflict_count: report.summary.conflict_count,
          warning_count: report.summary.warning_count,
          status: 'preview',
          uploaded_by_name: state.currentUser?.full_name || 'Administrator',
          created_at: nowStr(),
        });
        addAudit(state, 'PREVIEW_ASC_IMPORT', 'Import aSc', `Preview file ${filename} (${format.toUpperCase()}): ${report.summary.total_rows} baris, ${report.summary.conflict_count} bentrok.`, `BATCH-${batchId}`);
        saveState(state);
        return { ok: true, batch_id: batchId, format, filename, report };
      }
      if (method === 'POST' && action === 'commit_draft') {
        if (!lastPreviewBatch || lastPreviewBatch.id !== Number(body.batch_id)) {
          return { ok: false, error: 'Sesi preview import tidak ditemukan. Silakan lakukan preview ulang.' };
        }
        const autoSync = body.auto_sync_master !== false;
        const includeConflicts = Boolean(body.include_conflicts);
        const meta = lastPreviewBatch.report.meta;
        const syncedCounts = { periods: 0, departments: 0, teachers: 0, rooms: 0, classes: 0, subjects: 0 };

        if (autoSync && meta) {
          // 1. Upsert time_slots
          (meta.periods || []).forEach((p) => {
            const existing = state.time_slots.find((ts) => Number(ts.period_number) === Number(p.period_number));
            if (existing) {
              existing.label = p.label;
              existing.start_time = p.start_time;
              existing.end_time = p.end_time;
              existing.is_break = 0;
            } else {
              const nextId = (state.time_slots.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1;
              state.time_slots.push({
                id: nextId,
                period_number: Number(p.period_number),
                label: p.label,
                start_time: p.start_time,
                end_time: p.end_time,
                is_break: 0,
              });
            }
            syncedCounts.periods++;
          });
          state.time_slots.sort((a, b) => Number(a.period_number) - Number(b.period_number));

          // 2. Upsert departments
          (meta.departments || []).forEach((d) => {
            const existing = state.departments.find((x) => x.code.toUpperCase() === d.code.toUpperCase());
            if (existing) {
              existing.name = d.name;
            } else {
              const nextId = (state.departments.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1;
              state.departments.push({ id: nextId, code: d.code, name: d.name, head_name: '-', color_hex: d.color_hex || '#1E3A8A' });
            }
            syncedCounts.departments++;
          });

          // 3. Upsert teachers
          (meta.teachers || []).forEach((t) => {
            const existing = state.teachers.find((x) => x.code.toUpperCase() === t.code.toUpperCase());
            if (existing) {
              existing.name = t.name;
              existing.is_active = 1;
            } else {
              const nextId = (state.teachers.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1;
              state.teachers.push({
                id: nextId,
                nip: '-',
                code: t.code,
                name: t.name,
                email: t.email || '',
                phone: t.phone || '',
                specialty: 'Pendidik SMKN 1 Geger',
                max_hours_per_week: 24,
                is_active: 1,
              });
            }
            syncedCounts.teachers++;
          });

          // 4. Upsert rooms
          (meta.rooms || []).forEach((r) => {
            const existing = state.rooms.find((x) => x.code.toUpperCase() === r.code.toUpperCase());
            if (existing) {
              existing.name = r.name;
              existing.room_type = r.room_type;
              existing.is_active = 1;
            } else {
              const nextId = (state.rooms.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1;
              state.rooms.push({
                id: nextId,
                code: r.code,
                name: r.name,
                building: r.building || 'Gedung Utama',
                room_type: r.room_type || 'Teori',
                capacity: r.capacity || 36,
                is_active: 1,
              });
            }
            syncedCounts.rooms++;
          });

          // 5. Upsert classes
          const deptByCode = new Map(state.departments.map((d) => [d.code.toUpperCase(), d.id]));
          const teacherByCode = new Map(state.teachers.map((t) => [t.code.toUpperCase(), t.id]));
          const fallbackDeptId = state.departments[0]?.id || 1;
          (meta.classes || []).forEach((c) => {
            const did = deptByCode.get(String(c.department_code || '').toUpperCase()) || fallbackDeptId;
            const htid = c.homeroom_teacher_code ? (teacherByCode.get(String(c.homeroom_teacher_code).toUpperCase()) || null) : null;
            const existing = state.classes.find((x) => x.code.toUpperCase() === c.code.toUpperCase());
            if (existing) {
              existing.department_id = did;
              existing.name = c.name;
              existing.grade_level = c.grade_level || existing.grade_level;
              if (htid) existing.homeroom_teacher_id = htid;
            } else {
              const nextId = (state.classes.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1;
              state.classes.push({
                id: nextId,
                department_id: did,
                code: c.code,
                name: c.name,
                grade_level: c.grade_level || 'X',
                homeroom_teacher_id: htid,
                student_count: c.student_count || 36,
              });
            }
            syncedCounts.classes++;
          });

          // 6. Upsert subjects
          (meta.subjects || []).forEach((s) => {
            const existing = state.subjects.find((x) => x.code.toUpperCase() === s.code.toUpperCase());
            if (existing) {
              existing.name = s.name;
              existing.category = s.category || existing.category;
            } else {
              const nextId = (state.subjects.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1;
              state.subjects.push({
                id: nextId,
                code: s.code,
                name: s.name,
                category: s.category || 'Produktif',
                department_id: null,
                weekly_hours_target: s.weekly_hours_target || 4,
              });
            }
            syncedCounts.subjects++;
          });
        }

        // Fresh lookup maps
        const slotByPeriod = new Map(state.time_slots.map((ts) => [Number(ts.period_number), ts.id]));
        const classByCode = new Map();
        state.classes.forEach((c) => { classByCode.set(c.code.toUpperCase(), c.id); classByCode.set(c.name.toUpperCase(), c.id); });
        const subjByCode = new Map();
        state.subjects.forEach((s) => { subjByCode.set(s.code.toUpperCase(), s.id); subjByCode.set(s.name.toUpperCase(), s.id); });
        const teacherByCode = new Map();
        state.teachers.forEach((t) => { teacherByCode.set(t.code.toUpperCase(), t.id); teacherByCode.set(t.name.toUpperCase(), t.id); });
        const roomByCode = new Map();
        state.rooms.forEach((r) => { roomByCode.set(r.code.toUpperCase(), r.id); roomByCode.set(r.name.toUpperCase(), r.id); });

        const nextVerId = (state.versions.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
        const verCode = body.version_code || `V2026.ASC-${nextVerId}`;
        state.versions.unshift({
          id: nextVerId,
          version_code: verCode,
          title: body.title || `Draft Import aSc (${lastPreviewBatch.filename})`,
          academic_year: body.academic_year || '2026/2027',
          semester: body.semester || 'Ganjil',
          source_format: lastPreviewBatch.format,
          source_filename: lastPreviewBatch.filename,
          status: 'draft',
          notes: body.notes || 'Hasil import aSc TimeTables (status Draft).',
          created_by_name: state.currentUser?.full_name || 'Administrator',
          published_at: null,
        });

        let nextSchedId = (state.schedules.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
        let inserted = 0;
        let skipped = 0;
        lastPreviewBatch.report.rows.forEach((r) => {
          if (r.status === 'conflict' && !includeConflicts) { skipped++; return; }
          const tsId = slotByPeriod.get(Number(r.period)) || r.time_slot_id;
          const cId = classByCode.get(String(r.class_code || '').toUpperCase().trim()) || r.class_id;
          const sId = subjByCode.get(String(r.subject_code || '').toUpperCase().trim()) || r.subject_id;
          const tKey = String(r.teacher_code || '').toUpperCase().trim();
          const rKey = String(r.room_code || '').toUpperCase().trim();
          const tId = tKey ? (teacherByCode.get(tKey) || r.teacher_id || null) : null;
          const rId = rKey ? (roomByCode.get(rKey) || r.room_id || null) : null;
          if (!tsId || !cId || !sId) { skipped++; return; }
          state.schedules.push({
            id: nextSchedId++,
            version_id: nextVerId,
            day_of_week: Number(r.day_of_week),
            time_slot_id: Number(tsId),
            class_id: Number(cId),
            subject_id: Number(sId),
            teacher_id: tId ? Number(tId) : null,
            room_id: rId ? Number(rId) : null,
            lesson_ref: r.lesson_id || null,
            is_shared_event: r.is_shared_event ? 1 : 0,
            notes: r.notes || '',
          });
          inserted++;
        });
        const b = state.importBatches.find((x) => x.id === lastPreviewBatch.id);
        if (b) { b.status = 'committed'; b.version_id = nextVerId; }
        addAudit(
          state,
          'COMMIT_ASC_DRAFT',
          'Import aSc',
          `Menyimpan ${inserted} sesi jadwal ke versi DRAFT ${verCode} (dilewati: ${skipped}). Sinkron master: ${syncedCounts.classes} kelas, ${syncedCounts.teachers} guru, ${syncedCounts.subjects} mapel, ${syncedCounts.rooms} ruang, ${syncedCounts.periods} jam.`,
          verCode
        );
        saveState(state);
        return {
          ok: true,
          version_id: nextVerId,
          version_code: verCode,
          inserted_rows: inserted,
          skipped_rows: skipped,
          synced_master: syncedCounts,
          message: `Berhasil menyimpan ${inserted} sesi jadwal ke versi DRAFT ${verCode}. Jadwal aktif tidak berubah sebelum dipublikasikan.`,
        };
      }
    }

    // 7. MASTER DATA, USERS, AUDIT LOGS
    if (path.endsWith('/api/master.php')) {
      const entity = params.get('entity') || 'bootstrap';
      if (method === 'GET' && entity === 'bootstrap') {
        const dMap = new Map(state.departments.map((d) => [d.id, d.code]));
        const tMap = new Map(state.teachers.map((t) => [t.id, t.name]));
        return {
          ok: true,
          departments: state.departments,
          classes: state.classes.map((c) => ({ ...c, department_code: dMap.get(c.department_id) || '-', homeroom_name: tMap.get(c.homeroom_teacher_id) || '-' })),
          teachers: state.teachers,
          rooms: state.rooms,
          subjects: state.subjects.map((s) => ({ ...s, department_code: dMap.get(s.department_id) || 'Umum' })),
          time_slots: state.time_slots,
        };
      }
      if (method === 'GET' && entity === 'users') {
        const tMap = new Map(state.teachers.map((t) => [t.id, t.name]));
        const cMap = new Map(state.classes.map((c) => [c.id, c.code]));
        return {
          ok: true,
          data: state.users.map((u) => ({
            ...u,
            teacher_name: tMap.get(u.teacher_id) || '-',
            class_code: cMap.get(u.class_id) || '-',
          })),
        };
      }
      if (method === 'GET' && entity === 'audit_logs') {
        return { ok: true, data: state.auditLogs };
      }

      if (method === 'POST') {
        if (entity === 'users') {
          const nextId = (state.users.reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
          state.users.push({
            id: nextId,
            username: String(body.username || '').trim(),
            full_name: String(body.full_name || '').trim(),
            email: String(body.email || '').trim(),
            role: body.role || 'siswa',
            teacher_id: body.teacher_id ? Number(body.teacher_id) : null,
            class_id: body.class_id ? Number(body.class_id) : null,
            is_active: 1,
            last_login_at: null,
          });
          addAudit(state, 'CREATE_USER', 'Manajemen Pengguna', `Membuat pengguna baru ${body.username} (${body.role}).`, String(nextId));
          saveState(state);
          return { ok: true, id: nextId };
        }
        if (Array.isArray(state[entity])) {
          const nextId = (state[entity].reduce((m, r) => Math.max(m, r.id), 0) || 0) + 1;
          state[entity].push({ id: nextId, is_active: 1, ...body });
          addAudit(state, 'CREATE_MASTER', 'Master Data', `Menambahkan entri baru pada ${entity} (#${nextId}).`, String(nextId));
          saveState(state);
          return { ok: true, id: nextId };
        }
      }

      if (method === 'DELETE') {
        const id = Number(params.get('id') || body.id);
        if (Array.isArray(state[entity])) {
          state[entity] = state[entity].filter((item) => item.id !== id);
          addAudit(state, 'DELETE_MASTER', entity === 'users' ? 'Manajemen Pengguna' : 'Master Data', `Menghapus entri ${entity} #${id}.`, String(id));
          saveState(state);
          return { ok: true };
        }
      }
    }

    return { ok: false, error: 'Endpoint tidak dikenali: ' + path };
  }

  global.GegerMockApi = {
    request: handleMockRequest,
    resetDemo: async function () {
      inMemoryState = null;
      localStorage.removeItem(STORAGE_KEY);
      return await ensureState();
    },
  };
})(window);
