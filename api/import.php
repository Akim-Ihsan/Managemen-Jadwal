<?php
/**
 * GEGER TIMETABLE - aSc TimeTables Multi-Format Import & Preview API (/api/import.php)
 * Mendukung XML, HTML, CSV, XLSX dengan preview validasi, auto-sinkronisasi Master Data
 * dari XML aSc TimeTables, dan commit aman ke versi DRAFT sebelum publikasi.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';
require_once dirname(__DIR__) . '/parsers/AscXmlParser.php';
require_once dirname(__DIR__) . '/parsers/AscHtmlParser.php';
require_once dirname(__DIR__) . '/parsers/AscCsvParser.php';
require_once dirname(__DIR__) . '/parsers/AscXlsxParser.php';
require_once dirname(__DIR__) . '/parsers/AscImportValidator.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$action = (string)($_GET['action'] ?? 'batches');
$pdo = db();

try {
    if ($method === 'GET' && $action === 'batches') {
        require_role(['admin', 'kurikulum']);
        $rows = $pdo->query(
            'SELECT b.id, b.version_id, b.source_format, b.original_filename,
                    b.total_rows, b.valid_rows, b.conflict_count, b.warning_count,
                    b.status, b.created_at, u.full_name AS uploaded_by_name
             FROM import_batches b
             LEFT JOIN users u ON u.id = b.uploaded_by
             ORDER BY b.created_at DESC LIMIT 25'
        )->fetchAll();
        json_response(['ok' => true, 'data' => $rows]);
    }

    require_csrf();
    $user = require_role(['admin', 'kurikulum']);

    if ($method === 'POST' && $action === 'preview') {
        if (empty($_FILES['asc_file'])) {
            json_response(['ok' => false, 'error' => 'Silakan pilih file ekspor aSc TimeTables (XML, HTML, CSV, atau XLSX).'], 400);
        }

        $upload = handle_asc_upload($_FILES['asc_file']);
        $xmlMeta = null;

        if ($upload['ext'] === 'xml') {
            $parser = new AscXmlParser();
            $full = $parser->parseFull($upload['path']);
            $parsedRows = $full['rows'];
            $xmlMeta = $full['meta'];
        } else {
            $parser = match ($upload['ext']) {
                'html' => new AscHtmlParser(),
                'csv'  => new AscCsvParser(),
                'xlsx' => new AscXlsxParser(),
                default => throw new RuntimeException('Adapter parser untuk format ' . $upload['ext'] . ' tidak ditemukan.'),
            };
            $parsedRows = $parser->parse($upload['path']);
        }

        $validator = new AscImportValidator();
        $report = $validator->validate($parsedRows, $xmlMeta);

        $stmt = $pdo->prepare(
            'INSERT INTO import_batches
                (source_format, original_filename, stored_filename, total_rows, valid_rows, conflict_count, warning_count, status, validation_report_json, uploaded_by)
             VALUES (:fmt, :orig, :stored, :tot, :val, :conf, :warn, "preview", :json, :uid)'
        );
        $stmt->execute([
            ':fmt'    => $upload['ext'],
            ':orig'   => $upload['original_name'],
            ':stored' => $upload['stored_name'],
            ':tot'    => $report['summary']['total_rows'],
            ':val'    => $report['summary']['valid_rows'],
            ':conf'   => $report['summary']['conflict_count'],
            ':warn'   => $report['summary']['warning_count'],
            ':json'   => json_encode($report, JSON_UNESCAPED_UNICODE),
            ':uid'    => $user['id'],
        ]);
        $batchId = (int)$pdo->lastInsertId();

        log_audit('PREVIEW_ASC_IMPORT', 'Import aSc', "Preview file {$upload['original_name']} ({$upload['ext']}): {$report['summary']['total_rows']} baris, {$report['summary']['conflict_count']} bentrok.", (string)$batchId);

        // Strip raw meta arrays from client payload (keep meta_sync summary for compact response)
        $clientReport = $report;
        unset($clientReport['meta']);

        json_response([
            'ok'       => true,
            'batch_id' => $batchId,
            'format'   => $upload['ext'],
            'filename' => $upload['original_name'],
            'report'   => $clientReport,
        ]);
    }

    if ($method === 'POST' && $action === 'commit_draft') {
        $body = read_json_body();
        $batchId = (int)($body['batch_id'] ?? 0);
        $title = trim((string)($body['title'] ?? 'Draft Import aSc TimeTables'));
        $versionCode = trim((string)($body['version_code'] ?? ('V' . date('Y.m.d-His'))));
        $academicYear = trim((string)($body['academic_year'] ?? '2026/2027'));
        $semester = in_array($body['semester'] ?? 'Ganjil', ['Ganjil', 'Genap'], true) ? $body['semester'] : 'Ganjil';
        $notes = trim((string)($body['notes'] ?? 'Diimpor melalui adapter aSc TimeTables (status Draft).'));
        $autoSyncMaster = !isset($body['auto_sync_master']) || (bool)$body['auto_sync_master'];
        $includeConflicts = !empty($body['include_conflicts']);

        $stmt = $pdo->prepare('SELECT * FROM import_batches WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $batchId]);
        $batch = $stmt->fetch();
        if (!$batch) {
            json_response(['ok' => false, 'error' => 'Batch preview import tidak ditemukan.'], 404);
        }

        $report = json_decode((string)$batch['validation_report_json'], true);
        if (!is_array($report) || empty($report['rows'])) {
            json_response(['ok' => false, 'error' => 'Data baris hasil preview kosong.'], 400);
        }

        $pdo->beginTransaction();

        // Optional: Auto-sync Master Data directly from aSc XML definitions
        $syncedCounts = ['periods' => 0, 'departments' => 0, 'teachers' => 0, 'rooms' => 0, 'classes' => 0, 'subjects' => 0];
        $meta = is_array($report['meta'] ?? null) ? $report['meta'] : null;

        if ($autoSyncMaster && $meta !== null) {
            if (!empty($meta['periods'])) {
                $pUpsert = $pdo->prepare(
                    'INSERT INTO time_slots (period_number, label, start_time, end_time, is_break)
                     VALUES (:pnum, :lbl, :st, :et, :brk)
                     ON DUPLICATE KEY UPDATE label = VALUES(label), start_time = VALUES(start_time), end_time = VALUES(end_time), is_break = VALUES(is_break)'
                );
                foreach ($meta['periods'] as $p) {
                    $pUpsert->execute([
                        ':pnum' => (int)$p['period_number'],
                        ':lbl'  => substr((string)$p['label'], 0, 40),
                        ':st'   => (string)$p['start_time'],
                        ':et'   => (string)$p['end_time'],
                        ':brk'  => (int)($p['is_break'] ?? 0),
                    ]);
                    $syncedCounts['periods']++;
                }
            }

            if (!empty($meta['departments'])) {
                $dUpsert = $pdo->prepare(
                    'INSERT INTO departments (code, name, color_hex)
                     VALUES (:code, :name, :color)
                     ON DUPLICATE KEY UPDATE name = VALUES(name)'
                );
                foreach ($meta['departments'] as $d) {
                    $dUpsert->execute([
                        ':code'  => substr((string)$d['code'], 0, 24),
                        ':name'  => substr((string)$d['name'], 0, 120),
                        ':color' => substr((string)($d['color_hex'] ?? '#1E3A8A'), 0, 10),
                    ]);
                    $syncedCounts['departments']++;
                }
            }

            if (!empty($meta['teachers'])) {
                $tUpsert = $pdo->prepare(
                    'INSERT INTO teachers (code, name, email, phone, max_hours_per_week, is_active)
                     VALUES (:code, :name, :email, :phone, :maxh, 1)
                     ON DUPLICATE KEY UPDATE name = VALUES(name), is_active = 1'
                );
                foreach ($meta['teachers'] as $t) {
                    $tUpsert->execute([
                        ':code'  => substr((string)$t['code'], 0, 32),
                        ':name'  => substr((string)$t['name'], 0, 140),
                        ':email' => !empty($t['email']) ? substr((string)$t['email'], 0, 120) : null,
                        ':phone' => !empty($t['phone']) ? substr((string)$t['phone'], 0, 32) : null,
                        ':maxh'  => (int)($t['max_hours_per_week'] ?? 24),
                    ]);
                    $syncedCounts['teachers']++;
                }
            }

            if (!empty($meta['rooms'])) {
                $rUpsert = $pdo->prepare(
                    'INSERT INTO rooms (code, name, building, room_type, capacity, is_active)
                     VALUES (:code, :name, :bld, :rtype, :cap, 1)
                     ON DUPLICATE KEY UPDATE name = VALUES(name), room_type = VALUES(room_type), is_active = 1'
                );
                foreach ($meta['rooms'] as $r) {
                    $rUpsert->execute([
                        ':code'  => substr((string)$r['code'], 0, 32),
                        ':name'  => substr((string)$r['name'], 0, 100),
                        ':bld'   => substr((string)($r['building'] ?? 'Gedung Utama'), 0, 60),
                        ':rtype' => in_array($r['room_type'] ?? 'Teori', ['Teori', 'Laboratorium', 'Bengkel', 'Aula', 'Lapangan'], true) ? $r['room_type'] : 'Teori',
                        ':cap'   => (int)($r['capacity'] ?? 36),
                    ]);
                    $syncedCounts['rooms']++;
                }
            }

            // Build fresh dept + teacher ID maps for classes upsert
            $deptIdMap = [];
            foreach ($pdo->query('SELECT id, code FROM departments') as $d) {
                $deptIdMap[strtoupper($d['code'])] = (int)$d['id'];
            }
            $teacherIdMap = [];
            foreach ($pdo->query('SELECT id, code FROM teachers') as $t) {
                $teacherIdMap[strtoupper($t['code'])] = (int)$t['id'];
            }
            $fallbackDeptId = (int)(reset($deptIdMap) ?: 1);

            if (!empty($meta['classes'])) {
                $cUpsert = $pdo->prepare(
                    'INSERT INTO classes (department_id, code, name, grade_level, homeroom_teacher_id, student_count)
                     VALUES (:did, :code, :name, :grade, :htid, :scnt)
                     ON DUPLICATE KEY UPDATE department_id = VALUES(department_id), name = VALUES(name), grade_level = VALUES(grade_level), homeroom_teacher_id = COALESCE(VALUES(homeroom_teacher_id), homeroom_teacher_id)'
                );
                foreach ($meta['classes'] as $c) {
                    $dKey = strtoupper((string)($c['department_code'] ?? ''));
                    $htKey = strtoupper((string)($c['homeroom_teacher_code'] ?? ''));
                    $cUpsert->execute([
                        ':did'   => $deptIdMap[$dKey] ?? $fallbackDeptId,
                        ':code'  => substr((string)$c['code'], 0, 32),
                        ':name'  => substr((string)$c['name'], 0, 80),
                        ':grade' => in_array($c['grade_level'] ?? 'X', ['X', 'XI', 'XII'], true) ? $c['grade_level'] : 'X',
                        ':htid'  => ($htKey !== '' && isset($teacherIdMap[$htKey])) ? $teacherIdMap[$htKey] : null,
                        ':scnt'  => (int)($c['student_count'] ?? 36),
                    ]);
                    $syncedCounts['classes']++;
                }
            }

            if (!empty($meta['subjects'])) {
                $sUpsert = $pdo->prepare(
                    'INSERT INTO subjects (code, name, category, weekly_hours_target)
                     VALUES (:code, :name, :cat, :wh)
                     ON DUPLICATE KEY UPDATE name = VALUES(name), category = VALUES(category)'
                );
                foreach ($meta['subjects'] as $s) {
                    $cat = in_array($s['category'] ?? 'Produktif', ['Normatif', 'Adaptif', 'Produktif', 'Muatan Lokal', 'Kokurikuler'], true)
                        ? $s['category']
                        : 'Produktif';
                    $sUpsert->execute([
                        ':code' => substr((string)$s['code'], 0, 32),
                        ':name' => substr((string)$s['name'], 0, 140),
                        ':cat'  => $cat,
                        ':wh'   => (int)($s['weekly_hours_target'] ?? 4),
                    ]);
                    $syncedCounts['subjects']++;
                }
            }
        }

        // Reload fresh ID maps so newly synced master entities resolve cleanly
        $slotIdByPeriod = [];
        foreach ($pdo->query('SELECT id, period_number FROM time_slots') as $ts) {
            $slotIdByPeriod[(int)$ts['period_number']] = (int)$ts['id'];
        }
        $classIdByCode = [];
        foreach ($pdo->query('SELECT id, code, name FROM classes') as $c) {
            $classIdByCode[strtoupper($c['code'])] = (int)$c['id'];
            $classIdByCode[strtoupper($c['name'])] = (int)$c['id'];
        }
        $subjectIdByCode = [];
        foreach ($pdo->query('SELECT id, code, name FROM subjects') as $s) {
            $subjectIdByCode[strtoupper($s['code'])] = (int)$s['id'];
            $subjectIdByCode[strtoupper($s['name'])] = (int)$s['id'];
        }
        $teacherIdByCode = [];
        foreach ($pdo->query('SELECT id, code, name FROM teachers') as $t) {
            $teacherIdByCode[strtoupper($t['code'])] = (int)$t['id'];
            $teacherIdByCode[strtoupper($t['name'])] = (int)$t['id'];
        }
        $roomIdByCode = [];
        foreach ($pdo->query('SELECT id, code, name FROM rooms') as $r) {
            $roomIdByCode[strtoupper($r['code'])] = (int)$r['id'];
            $roomIdByCode[strtoupper($r['name'])] = (int)$r['id'];
        }

        // Always commit to DRAFT — never overwrite active published schedule directly!
        $vStmt = $pdo->prepare(
            "INSERT INTO schedule_versions
                (version_code, title, academic_year, semester, source_format, source_filename, status, notes, created_by)
             VALUES (:code, :title, :ay, :sem, :fmt, :fname, 'draft', :notes, :uid)"
        );
        $vStmt->execute([
            ':code'  => $versionCode,
            ':title' => $title,
            ':ay'    => $academicYear,
            ':sem'   => $semester,
            ':fmt'   => $batch['source_format'],
            ':fname' => $batch['original_filename'],
            ':notes' => $notes,
            ':uid'   => $user['id'],
        ]);
        $versionId = (int)$pdo->lastInsertId();

        $ins = $pdo->prepare(
            'INSERT INTO schedules (version_id, day_of_week, time_slot_id, class_id, subject_id, teacher_id, room_id, lesson_ref, is_shared_event, notes)
             VALUES (:vid, :dow, :tsid, :cid, :sid, :tid, :rid, :lref, :shared, :notes)'
        );

        $inserted = 0;
        $skipped = 0;
        foreach ($report['rows'] as $row) {
            if (($row['status'] ?? '') === 'conflict' && !$includeConflicts) {
                $skipped++;
                continue;
            }

            $period = isset($row['period']) ? (int)$row['period'] : 1;
            $tsId = $slotIdByPeriod[$period] ?? (!empty($row['time_slot_id']) ? (int)$row['time_slot_id'] : null);
            $cKey = strtoupper(trim((string)($row['class_code'] ?? '')));
            $sKey = strtoupper(trim((string)($row['subject_code'] ?? '')));
            $tKey = strtoupper(trim((string)($row['teacher_code'] ?? '')));
            $rKey = strtoupper(trim((string)($row['room_code'] ?? '')));

            $cId = $classIdByCode[$cKey] ?? (!empty($row['class_id']) ? (int)$row['class_id'] : null);
            $sId = $subjectIdByCode[$sKey] ?? (!empty($row['subject_id']) ? (int)$row['subject_id'] : null);
            $tId = $tKey !== '' ? ($teacherIdByCode[$tKey] ?? (!empty($row['teacher_id']) ? (int)$row['teacher_id'] : null)) : null;
            $rId = $rKey !== '' ? ($roomIdByCode[$rKey] ?? (!empty($row['room_id']) ? (int)$row['room_id'] : null)) : null;

            if (!$tsId || !$cId || !$sId) {
                $skipped++;
                continue;
            }

            $ins->execute([
                ':vid'    => $versionId,
                ':dow'    => (int)$row['day_of_week'],
                ':tsid'   => $tsId,
                ':cid'    => $cId,
                ':sid'    => $sId,
                ':tid'    => $tId,
                ':rid'    => $rId,
                ':lref'   => !empty($row['lesson_id']) ? substr((string)$row['lesson_id'], 0, 40) : null,
                ':shared' => !empty($row['is_shared_event']) ? 1 : 0,
                ':notes'  => substr((string)($row['notes'] ?? ''), 0, 200),
            ]);
            $inserted++;
        }

        $updBatch = $pdo->prepare('UPDATE import_batches SET status = "committed", version_id = :vid WHERE id = :bid');
        $updBatch->execute([':vid' => $versionId, ':bid' => $batchId]);

        $pdo->commit();

        log_audit(
            'COMMIT_ASC_DRAFT',
            'Import aSc',
            "Menyimpan {$inserted} sesi jadwal ke versi DRAFT {$versionCode} (dilewati: {$skipped}). Sinkron master: {$syncedCounts['classes']} kelas, {$syncedCounts['teachers']} guru, {$syncedCounts['subjects']} mapel, {$syncedCounts['rooms']} ruang, {$syncedCounts['periods']} jam.",
            $versionCode
        );

        json_response([
            'ok'            => true,
            'version_id'    => $versionId,
            'version_code'  => $versionCode,
            'inserted_rows' => $inserted,
            'skipped_rows'  => $skipped,
            'synced_master' => $syncedCounts,
            'message'       => "Berhasil menyimpan {$inserted} sesi jadwal ke versi DRAFT {$versionCode}. Jadwal aktif tidak berubah sebelum Anda mempublikasikannya di menu Versioning Jadwal.",
        ], 201);
    }

    json_response(['ok' => false, 'error' => 'Aksi import tidak valid.'], 400);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    json_response(['ok' => false, 'error' => $e->getMessage()], 400);
}
