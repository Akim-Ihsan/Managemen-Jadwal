<?php
/**
 * GEGER TIMETABLE - Incidental Schedule Changes API (/api/changes.php)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$pdo = db();

try {
    if ($method === 'GET') {
        $rows = $pdo->query(
            'SELECT sc.*,
                    c.code AS class_code, c.name AS class_name,
                    ts.period_number, ts.label AS slot_label,
                    t1.name AS original_teacher_name,
                    t2.name AS substitute_teacher_name,
                    r1.code AS original_room_code,
                    r2.code AS new_room_code
             FROM schedule_changes sc
             JOIN classes c ON c.id = sc.class_id
             JOIN time_slots ts ON ts.id = sc.time_slot_id
             LEFT JOIN teachers t1 ON t1.id = sc.original_teacher_id
             LEFT JOIN teachers t2 ON t2.id = sc.substitute_teacher_id
             LEFT JOIN rooms r1 ON r1.id = sc.original_room_id
             LEFT JOIN rooms r2 ON r2.id = sc.new_room_id
             ORDER BY sc.effective_date DESC, sc.created_at DESC'
        )->fetchAll();

        json_response(['ok' => true, 'data' => $rows]);
    }

    require_csrf();
    $user = require_role(['admin', 'kurikulum', 'guru']);
    $body = read_json_body();

    if ($method === 'POST') {
        $allowedTypes = ['substitusi_guru', 'pindah_ruang', 'tukar_jam', 'daring_tugas', 'jam_kosong'];
        $type = (string)($body['change_type'] ?? 'substitusi_guru');
        if (!in_array($type, $allowedTypes, true)) {
            json_response(['ok' => false, 'error' => 'Jenis perubahan tidak valid.'], 400);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO schedule_changes
                (effective_date, day_of_week, time_slot_id, class_id, change_type,
                 original_teacher_id, substitute_teacher_id, original_room_id, new_room_id, reason, status, created_by)
             VALUES (:edate, :dow, :tsid, :cid, :ctype, :ot, :st, :oroom, :nroom, :reason, "aktif", :uid)'
        );
        $stmt->execute([
            ':edate'  => (string)($body['effective_date'] ?? date('Y-m-d')),
            ':dow'    => max(1, min(6, (int)($body['day_of_week'] ?? date('N')))),
            ':tsid'   => (int)$body['time_slot_id'],
            ':cid'    => (int)$body['class_id'],
            ':ctype'  => $type,
            ':ot'     => !empty($body['original_teacher_id']) ? (int)$body['original_teacher_id'] : null,
            ':st'     => !empty($body['substitute_teacher_id']) ? (int)$body['substitute_teacher_id'] : null,
            ':oroom'  => !empty($body['original_room_id']) ? (int)$body['original_room_id'] : null,
            ':nroom'  => !empty($body['new_room_id']) ? (int)$body['new_room_id'] : null,
            ':reason' => trim((string)($body['reason'] ?? '')),
            ':uid'    => $user['id'],
        ]);
        $id = (int)$pdo->lastInsertId();
        log_audit('CREATE_CHANGE', 'Perubahan Jadwal', "Mencatat perubahan jadwal ({$type}) untuk kelas ID {$body['class_id']}.", (string)$id);
        json_response(['ok' => true, 'id' => $id], 201);
    }

    if ($method === 'PATCH' || $method === 'PUT') {
        $id = (int)($body['id'] ?? 0);
        $status = (string)($body['status'] ?? 'selesai');
        if (!in_array($status, ['aktif', 'selesai', 'dibatalkan'], true)) {
            json_response(['ok' => false, 'error' => 'Status tidak valid.'], 400);
        }
        $stmt = $pdo->prepare('UPDATE schedule_changes SET status = :st WHERE id = :id');
        $stmt->execute([':st' => $status, ':id' => $id]);
        log_audit('UPDATE_CHANGE', 'Perubahan Jadwal', "Mengubah status perubahan #{$id} menjadi {$status}.", (string)$id);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Metode HTTP tidak didukung.'], 405);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error' => 'Kesalahan API Perubahan Jadwal: ' . $e->getMessage()], 500);
}
