<?php
/**
 * GEGER TIMETABLE - Schedules Query & Management API (/api/schedules.php)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$pdo = db();

try {
    if ($method === 'GET') {
        $versionId = isset($_GET['version_id']) ? (int)$_GET['version_id'] : 0;
        if ($versionId <= 0) {
            $active = $pdo->query("SELECT id FROM schedule_versions WHERE status = 'published' ORDER BY published_at DESC LIMIT 1")->fetch();
            $versionId = $active ? (int)$active['id'] : 0;
        }

        $where = ['s.version_id = :vid'];
        $params = [':vid' => $versionId];

        if (!empty($_GET['class_id'])) {
            $where[] = 's.class_id = :cid';
            $params[':cid'] = (int)$_GET['class_id'];
        }
        if (!empty($_GET['teacher_id'])) {
            $where[] = 's.teacher_id = :tid';
            $params[':tid'] = (int)$_GET['teacher_id'];
        }
        if (!empty($_GET['room_id'])) {
            $where[] = 's.room_id = :rid';
            $params[':rid'] = (int)$_GET['room_id'];
        }
        if (!empty($_GET['day_of_week'])) {
            $where[] = 's.day_of_week = :dow';
            $params[':dow'] = (int)$_GET['day_of_week'];
        }
        if (!empty($_GET['department_id'])) {
            $where[] = 'c.department_id = :did';
            $params[':did'] = (int)$_GET['department_id'];
        }
        if (!empty($_GET['q'])) {
            $where[] = '(sub.name LIKE :q OR sub.code LIKE :q OR t.name LIKE :q OR t.code LIKE :q OR c.code LIKE :q OR r.code LIKE :q OR r.name LIKE :q)';
            $params[':q'] = '%' . trim((string)$_GET['q']) . '%';
        }

        $sql = 'SELECT s.id, s.version_id, s.day_of_week, s.time_slot_id,
                       ts.period_number, ts.label AS slot_label, ts.start_time, ts.end_time,
                       s.class_id, c.code AS class_code, c.name AS class_name, c.grade_level,
                       d.id AS department_id, d.code AS department_code, d.color_hex,
                       s.subject_id, sub.code AS subject_code, sub.name AS subject_name, sub.category AS subject_category,
                       s.teacher_id, COALESCE(t.code, "-") AS teacher_code, COALESCE(t.name, "Kegiatan Sekolah / Umum") AS teacher_name,
                       s.room_id, COALESCE(r.code, "-") AS room_code, COALESCE(r.name, "Area Sekolah / Home Class") AS room_name, COALESCE(r.room_type, "Umum") AS room_type,
                       s.lesson_ref, s.is_shared_event, s.notes
                FROM schedules s
                JOIN time_slots ts ON ts.id = s.time_slot_id
                JOIN classes c ON c.id = s.class_id
                JOIN departments d ON d.id = c.department_id
                JOIN subjects sub ON sub.id = s.subject_id
                LEFT JOIN teachers t ON t.id = s.teacher_id
                LEFT JOIN rooms r ON r.id = s.room_id
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY s.day_of_week ASC, ts.period_number ASC, c.code ASC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $items = $stmt->fetchAll();

        json_response([
            'ok'         => true,
            'version_id' => $versionId,
            'count'      => count($items),
            'data'       => $items,
        ]);
    }

    require_csrf();
    require_role(['admin', 'kurikulum']);
    $body = read_json_body();

    if ($method === 'POST') {
        $stmt = $pdo->prepare(
            'INSERT INTO schedules (version_id, day_of_week, time_slot_id, class_id, subject_id, teacher_id, room_id, notes)
             VALUES (:vid, :dow, :tsid, :cid, :sid, :tid, :rid, :notes)'
        );
        $stmt->execute([
            ':vid'   => (int)$body['version_id'],
            ':dow'   => (int)$body['day_of_week'],
            ':tsid'  => (int)$body['time_slot_id'],
            ':cid'   => (int)$body['class_id'],
            ':sid'   => (int)$body['subject_id'],
            ':tid'   => !empty($body['teacher_id']) ? (int)$body['teacher_id'] : null,
            ':rid'   => !empty($body['room_id']) ? (int)$body['room_id'] : null,
            ':notes' => trim((string)($body['notes'] ?? '')),
        ]);
        $id = $pdo->lastInsertId();
        log_audit('CREATE_SCHEDULE', 'Jadwal Inti', 'Menambahkan entri jadwal baru #' . $id, (string)$id);
        json_response(['ok' => true, 'id' => (int)$id], 201);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? $body['id'] ?? 0);
        if ($id <= 0) {
            json_response(['ok' => false, 'error' => 'ID jadwal tidak valid.'], 400);
        }
        $stmt = $pdo->prepare('DELETE FROM schedules WHERE id = :id');
        $stmt->execute([':id' => $id]);
        log_audit('DELETE_SCHEDULE', 'Jadwal Inti', 'Menghapus entri jadwal #' . $id, (string)$id);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Metode HTTP tidak didukung.'], 405);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error' => 'Kesalahan API Jadwal: ' . $e->getMessage()], 500);
}
