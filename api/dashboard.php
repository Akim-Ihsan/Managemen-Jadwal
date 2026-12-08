<?php
/**
 * GEGER TIMETABLE - Dashboard & Curriculum Monitoring API (/api/dashboard.php)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

try {
    $pdo = db();
    $activeVer = $pdo->query("SELECT * FROM schedule_versions WHERE status = 'published' ORDER BY published_at DESC LIMIT 1")->fetch();
    $verId = $activeVer ? (int)$activeVer['id'] : 0;

    $kpi = [
        'total_classes'   => (int)$pdo->query('SELECT COUNT(*) FROM classes')->fetchColumn(),
        'total_teachers'  => (int)$pdo->query('SELECT COUNT(*) FROM teachers WHERE is_active = 1')->fetchColumn(),
        'total_rooms'     => (int)$pdo->query('SELECT COUNT(*) FROM rooms WHERE is_active = 1')->fetchColumn(),
        'total_subjects'  => (int)$pdo->query('SELECT COUNT(*) FROM subjects')->fetchColumn(),
        'total_sessions'  => 0,
        'active_changes'  => (int)$pdo->query("SELECT COUNT(*) FROM schedule_changes WHERE status = 'aktif'")->fetchColumn(),
        'draft_versions'  => (int)$pdo->query("SELECT COUNT(*) FROM schedule_versions WHERE status = 'draft'")->fetchColumn(),
    ];

    $deptDist = [];
    $teacherLoad = [];
    $roomUsage = [];

    if ($verId > 0) {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM schedules WHERE version_id = :vid');
        $stmt->execute([':vid' => $verId]);
        $kpi['total_sessions'] = (int)$stmt->fetchColumn();

        $stmtDept = $pdo->prepare(
            'SELECT d.id, d.code, d.name, d.color_hex, COUNT(s.id) AS total_jp
             FROM departments d
             LEFT JOIN classes c ON c.department_id = d.id
             LEFT JOIN schedules s ON s.class_id = c.id AND s.version_id = :vid
             GROUP BY d.id, d.code, d.name, d.color_hex
             ORDER BY total_jp DESC'
        );
        $stmtDept->execute([':vid' => $verId]);
        $deptDist = $stmtDept->fetchAll();

        $stmtTeacher = $pdo->prepare(
            'SELECT t.id, t.code, t.name, t.specialty, t.max_hours_per_week, COUNT(s.id) AS assigned_jp
             FROM teachers t
             LEFT JOIN schedules s ON s.teacher_id = t.id AND s.version_id = :vid
             WHERE t.is_active = 1
             GROUP BY t.id, t.code, t.name, t.specialty, t.max_hours_per_week
             ORDER BY assigned_jp DESC'
        );
        $stmtTeacher->execute([':vid' => $verId]);
        $teacherLoad = $stmtTeacher->fetchAll();

        $stmtRoom = $pdo->prepare(
            'SELECT r.id, r.code, r.name, r.room_type, r.building, COUNT(s.id) AS used_slots
             FROM rooms r
             LEFT JOIN schedules s ON s.room_id = r.id AND s.version_id = :vid
             WHERE r.is_active = 1
             GROUP BY r.id, r.code, r.name, r.room_type, r.building
             ORDER BY used_slots DESC'
        );
        $stmtRoom->execute([':vid' => $verId]);
        $roomUsage = $stmtRoom->fetchAll();
    }

    $recentAudit = $pdo->query(
        'SELECT id, username, role, action, module, target_id, description, created_at
         FROM audit_logs ORDER BY created_at DESC LIMIT 8'
    )->fetchAll();

    json_response([
        'ok'             => true,
        'active_version' => $activeVer,
        'kpi'            => $kpi,
        'dept_hours'     => $deptDist,
        'teacher_load'   => $teacherLoad,
        'room_usage'     => $roomUsage,
        'recent_audit'   => $recentAudit,
    ]);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error' => 'Gagal memuat analitik dashboard: ' . $e->getMessage()], 500);
}
