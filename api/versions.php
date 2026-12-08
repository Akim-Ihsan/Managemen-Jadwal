<?php
/**
 * GEGER TIMETABLE - Schedule Versioning API (Draft, Publish, Archive) (/api/versions.php)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$pdo = db();

try {
    if ($method === 'GET') {
        $rows = $pdo->query(
            'SELECT v.*,
                    u1.full_name AS created_by_name,
                    u2.full_name AS published_by_name,
                    (SELECT COUNT(*) FROM schedules s WHERE s.version_id = v.id) AS total_entries
             FROM schedule_versions v
             LEFT JOIN users u1 ON u1.id = v.created_by
             LEFT JOIN users u2 ON u2.id = v.published_by
             ORDER BY FIELD(v.status, "published", "draft", "archived"), v.created_at DESC'
        )->fetchAll();

        json_response(['ok' => true, 'data' => $rows]);
    }

    require_csrf();
    $user = require_role(['admin', 'kurikulum']);
    $body = read_json_body();
    $action = (string)($body['action'] ?? $_GET['action'] ?? '');

    if ($method === 'POST' && $action === 'publish') {
        $id = (int)($body['id'] ?? 0);
        if ($id <= 0) {
            json_response(['ok' => false, 'error' => 'ID versi tidak valid.'], 400);
        }

        $pdo->beginTransaction();
        $pdo->exec("UPDATE schedule_versions SET status = 'archived' WHERE status = 'published'");
        $stmt = $pdo->prepare(
            "UPDATE schedule_versions
             SET status = 'published', published_by = :uid, published_at = NOW()
             WHERE id = :id"
        );
        $stmt->execute([':uid' => $user['id'], ':id' => $id]);
        $pdo->commit();

        log_audit('PUBLISH_VERSION', 'Versioning Jadwal', "Mempublikasikan versi jadwal #{$id} menjadi jadwal aktif.", (string)$id);
        json_response(['ok' => true, 'message' => 'Versi jadwal berhasil dipublikasikan sebagai jadwal aktif.']);
    }

    if ($method === 'POST' && $action === 'archive') {
        $id = (int)($body['id'] ?? 0);
        $stmt = $pdo->prepare("UPDATE schedule_versions SET status = 'archived' WHERE id = :id");
        $stmt->execute([':id' => $id]);
        log_audit('ARCHIVE_VERSION', 'Versioning Jadwal', "Mengarsipkan versi jadwal #{$id}.", (string)$id);
        json_response(['ok' => true, 'message' => 'Versi jadwal berhasil diarsipkan.']);
    }

    if ($method === 'POST' && $action === 'create_draft') {
        $code = trim((string)($body['version_code'] ?? ('V' . date('Y.m.d-Hi'))));
        $title = trim((string)($body['title'] ?? 'Draft Jadwal Baru'));
        $stmt = $pdo->prepare(
            "INSERT INTO schedule_versions (version_code, title, academic_year, semester, source_format, status, notes, created_by)
             VALUES (:code, :title, :ay, :sem, 'manual', 'draft', :notes, :uid)"
        );
        $stmt->execute([
            ':code'  => $code,
            ':title' => $title,
            ':ay'    => trim((string)($body['academic_year'] ?? '2026/2027')),
            ':sem'   => in_array($body['semester'] ?? 'Ganjil', ['Ganjil', 'Genap'], true) ? $body['semester'] : 'Ganjil',
            ':notes' => trim((string)($body['notes'] ?? '')),
            ':uid'   => $user['id'],
        ]);
        $newId = (int)$pdo->lastInsertId();
        log_audit('CREATE_DRAFT', 'Versioning Jadwal', "Membuat draft versi jadwal {$code}.", (string)$newId);
        json_response(['ok' => true, 'id' => $newId], 201);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? $body['id'] ?? 0);
        $check = $pdo->prepare('SELECT status, version_code FROM schedule_versions WHERE id = :id');
        $check->execute([':id' => $id]);
        $ver = $check->fetch();
        if (!$ver) {
            json_response(['ok' => false, 'error' => 'Versi tidak ditemukan.'], 404);
        }
        if ($ver['status'] === 'published') {
            json_response(['ok' => false, 'error' => 'Versi yang sedang aktif (published) tidak dapat dihapus langsung.'], 409);
        }
        $del = $pdo->prepare('DELETE FROM schedule_versions WHERE id = :id');
        $del->execute([':id' => $id]);
        log_audit('DELETE_VERSION', 'Versioning Jadwal', "Menghapus versi {$ver['version_code']}.", (string)$id);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Aksi versioning tidak dikenal.'], 400);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    json_response(['ok' => false, 'error' => 'Kesalahan Versioning API: ' . $e->getMessage()], 500);
}
