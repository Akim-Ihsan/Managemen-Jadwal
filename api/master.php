<?php
/**
 * GEGER TIMETABLE - Master Data, Users RBAC & Audit Logs API (/api/master.php)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$entity = (string)($_GET['entity'] ?? 'bootstrap');
$pdo = db();

try {
    // Public/Authenticated bootstrap of reference master tables for filters & dropdowns
    if ($method === 'GET' && $entity === 'bootstrap') {
        json_response([
            'ok'          => true,
            'departments' => $pdo->query('SELECT * FROM departments ORDER BY code')->fetchAll(),
            'classes'     => $pdo->query('SELECT c.*, d.code AS department_code, t.name AS homeroom_name FROM classes c JOIN departments d ON d.id = c.department_id LEFT JOIN teachers t ON t.id = c.homeroom_teacher_id ORDER BY c.grade_level DESC, c.code')->fetchAll(),
            'teachers'    => $pdo->query('SELECT * FROM teachers ORDER BY name')->fetchAll(),
            'rooms'       => $pdo->query('SELECT * FROM rooms ORDER BY code')->fetchAll(),
            'subjects'    => $pdo->query('SELECT s.*, d.code AS department_code FROM subjects s LEFT JOIN departments d ON d.id = s.department_id ORDER BY s.name')->fetchAll(),
            'time_slots'  => $pdo->query('SELECT * FROM time_slots ORDER BY period_number')->fetchAll(),
        ]);
    }

    if ($method === 'GET' && $entity === 'users') {
        require_role(['admin']);
        $rows = $pdo->query(
            'SELECT u.id, u.username, u.full_name, u.email, u.role, u.teacher_id, u.class_id, u.is_active, u.last_login_at, u.created_at,
                    t.name AS teacher_name, c.code AS class_code
             FROM users u
             LEFT JOIN teachers t ON t.id = u.teacher_id
             LEFT JOIN classes c ON c.id = u.class_id
             ORDER BY u.role, u.username'
        )->fetchAll();
        json_response(['ok' => true, 'data' => $rows]);
    }

    if ($method === 'GET' && $entity === 'audit_logs') {
        require_role(['admin', 'kurikulum']);
        $limit = min(200, max(10, (int)($_GET['limit'] ?? 100)));
        $stmt = $pdo->prepare(
            'SELECT id, user_id, username, role, action, module, target_id, description, ip_address, created_at
             FROM audit_logs
             ORDER BY created_at DESC
             LIMIT :lim'
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->execute();
        json_response(['ok' => true, 'data' => $stmt->fetchAll()]);
    }

    // Mutations require CSRF + RBAC
    require_csrf();
    $body = read_json_body();

    if ($entity === 'users') {
        require_role(['admin']);
        if ($method === 'POST') {
            $pw = (string)($body['password'] ?? '');
            if (strlen($pw) < 8) {
                json_response(['ok' => false, 'error' => 'Kata sandi minimal 8 karakter.'], 400);
            }
            $role = in_array($body['role'] ?? 'siswa', ['admin', 'kurikulum', 'guru', 'siswa'], true) ? $body['role'] : 'siswa';
            $stmt = $pdo->prepare(
                'INSERT INTO users (username, full_name, email, password_hash, role, teacher_id, class_id, is_active)
                 VALUES (:u, :fn, :em, :ph, :role, :tid, :cid, 1)'
            );
            $stmt->execute([
                ':u'    => trim((string)$body['username']),
                ':fn'   => trim((string)$body['full_name']),
                ':em'   => trim((string)($body['email'] ?? '')),
                ':ph'   => password_hash($pw, PASSWORD_BCRYPT),
                ':role' => $role,
                ':tid'  => !empty($body['teacher_id']) ? (int)$body['teacher_id'] : null,
                ':cid'  => !empty($body['class_id']) ? (int)$body['class_id'] : null,
            ]);
            $id = (int)$pdo->lastInsertId();
            log_audit('CREATE_USER', 'Manajemen Pengguna', "Membuat akun {$body['username']} ({$role}).", (string)$id);
            json_response(['ok' => true, 'id' => $id], 201);
        }
        if ($method === 'DELETE') {
            $id = (int)($_GET['id'] ?? $body['id'] ?? 0);
            if ($id === (int)(current_user()['id'] ?? 0)) {
                json_response(['ok' => false, 'error' => 'Anda tidak dapat menghapus akun Anda sendiri.'], 400);
            }
            $stmt = $pdo->prepare('DELETE FROM users WHERE id = :id');
            $stmt->execute([':id' => $id]);
            log_audit('DELETE_USER', 'Manajemen Pengguna', "Menghapus pengguna #{$id}.", (string)$id);
            json_response(['ok' => true]);
        }
    }

    // Master Data CRUD (Admin & Kurikulum)
    require_role(['admin', 'kurikulum']);
    $allowedEntities = ['departments', 'classes', 'teachers', 'rooms', 'subjects', 'time_slots'];
    if (!in_array($entity, $allowedEntities, true)) {
        json_response(['ok' => false, 'error' => 'Entitas master data tidak dikenal.'], 400);
    }

    if ($method === 'POST') {
        if ($entity === 'departments') {
            $stmt = $pdo->prepare('INSERT INTO departments (code, name, head_name, color_hex) VALUES (:c, :n, :h, :col)');
            $stmt->execute([
                ':c'   => strtoupper(trim((string)$body['code'])),
                ':n'   => trim((string)$body['name']),
                ':h'   => trim((string)($body['head_name'] ?? '')),
                ':col' => preg_match('/^#[0-9a-fA-F]{6}$/', (string)($body['color_hex'] ?? '')) ? $body['color_hex'] : '#1E3A8A',
            ]);
        } elseif ($entity === 'classes') {
            $stmt = $pdo->prepare('INSERT INTO classes (department_id, code, name, grade_level, homeroom_teacher_id, student_count) VALUES (:d, :c, :n, :g, :h, :s)');
            $stmt->execute([
                ':d' => (int)$body['department_id'],
                ':c' => trim((string)$body['code']),
                ':n' => trim((string)$body['name']),
                ':g' => in_array($body['grade_level'] ?? 'X', ['X', 'XI', 'XII'], true) ? $body['grade_level'] : 'X',
                ':h' => !empty($body['homeroom_teacher_id']) ? (int)$body['homeroom_teacher_id'] : null,
                ':s' => max(1, (int)($body['student_count'] ?? 36)),
            ]);
        } elseif ($entity === 'teachers') {
            $stmt = $pdo->prepare('INSERT INTO teachers (nip, code, name, email, phone, specialty, max_hours_per_week) VALUES (:nip, :c, :n, :em, :ph, :sp, :mh)');
            $stmt->execute([
                ':nip' => trim((string)($body['nip'] ?? '')),
                ':c'   => strtoupper(trim((string)$body['code'])),
                ':n'   => trim((string)$body['name']),
                ':em'  => trim((string)($body['email'] ?? '')),
                ':ph'  => trim((string)($body['phone'] ?? '')),
                ':sp'  => trim((string)($body['specialty'] ?? '')),
                ':mh'  => max(1, min(40, (int)($body['max_hours_per_week'] ?? 24))),
            ]);
        } elseif ($entity === 'rooms') {
            $stmt = $pdo->prepare('INSERT INTO rooms (code, name, building, room_type, capacity) VALUES (:c, :n, :b, :t, :cap)');
            $stmt->execute([
                ':c'   => strtoupper(trim((string)$body['code'])),
                ':n'   => trim((string)$body['name']),
                ':b'   => trim((string)($body['building'] ?? 'Gedung Utama')),
                ':t'   => in_array($body['room_type'] ?? 'Teori', ['Teori', 'Laboratorium', 'Bengkel', 'Aula', 'Lapangan'], true) ? $body['room_type'] : 'Teori',
                ':cap' => max(1, (int)($body['capacity'] ?? 36)),
            ]);
        } elseif ($entity === 'subjects') {
            $stmt = $pdo->prepare('INSERT INTO subjects (code, name, category, department_id, weekly_hours_target) VALUES (:c, :n, :cat, :d, :wh)');
            $stmt->execute([
                ':c'   => strtoupper(trim((string)$body['code'])),
                ':n'   => trim((string)$body['name']),
                ':cat' => in_array($body['category'] ?? 'Produktif', ['Normatif', 'Adaptif', 'Produktif', 'Muatan Lokal', 'Kokurikuler'], true) ? $body['category'] : 'Produktif',
                ':d'   => !empty($body['department_id']) ? (int)$body['department_id'] : null,
                ':wh'  => max(1, (int)($body['weekly_hours_target'] ?? 4)),
            ]);
        } elseif ($entity === 'time_slots') {
            $stmt = $pdo->prepare('INSERT INTO time_slots (period_number, label, start_time, end_time, is_break) VALUES (:p, :l, :st, :et, :br)');
            $stmt->execute([
                ':p'  => (int)$body['period_number'],
                ':l'  => trim((string)$body['label']),
                ':st' => (string)$body['start_time'],
                ':et' => (string)$body['end_time'],
                ':br' => !empty($body['is_break']) ? 1 : 0,
            ]);
        }
        $id = (int)$pdo->lastInsertId();
        log_audit('CREATE_MASTER', 'Master Data', "Menambahkan data baru pada {$entity} #{$id}.", (string)$id);
        json_response(['ok' => true, 'id' => $id], 201);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? $body['id'] ?? 0);
        // Safe table allowlist already validated above
        $stmt = $pdo->prepare("DELETE FROM `{$entity}` WHERE id = :id");
        $stmt->execute([':id' => $id]);
        log_audit('DELETE_MASTER', 'Master Data', "Menghapus data pada {$entity} #{$id}.", (string)$id);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Metode tidak didukung.'], 405);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error' => 'Kesalahan Master API: ' . $e->getMessage()], 400);
}
