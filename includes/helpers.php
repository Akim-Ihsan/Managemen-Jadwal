<?php
/**
 * GEGER TIMETABLE - Shared Utility, JSON Response, Audit Log & Upload Security
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/app.php';

/**
 * Send JSON API response and terminate cleanly.
 */
function json_response(array $payload, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Read JSON body safely from php://input.
 */
function read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return $_POST ?: [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * Record an event in the audit_logs table.
 */
function log_audit(string $action, string $module, string $description, ?string $targetId = null): void
{
    try {
        $pdo = db();
        $user = $_SESSION['user'] ?? null;
        $stmt = $pdo->prepare(
            'INSERT INTO audit_logs (user_id, username, role, action, module, target_id, description, ip_address, user_agent)
             VALUES (:uid, :uname, :role, :act, :mod, :tid, :desc, :ip, :ua)'
        );
        $stmt->execute([
            ':uid'   => $user['id'] ?? null,
            ':uname' => $user['username'] ?? 'system',
            ':role'  => $user['role'] ?? 'system',
            ':act'   => substr($action, 0, 80),
            ':mod'   => substr($module, 0, 60),
            ':tid'   => $targetId !== null ? substr($targetId, 0, 64) : null,
            ':desc'  => $description,
            ':ip'    => substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45),
            ':ua'    => substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
        ]);
    } catch (Throwable $e) {
        // Audit failure should not crash non-critical reads
        error_log('[GEGER_AUDIT] ' . $e->getMessage());
    }
}

/**
 * Validate and securely store an uploaded aSc TimeTables export file.
 * Returns ['path' => ..., 'stored_name' => ..., 'original_name' => ..., 'ext' => ...]
 */
function handle_asc_upload(array $file): array
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        throw new RuntimeException('Gagal mengunggah file (kode error: ' . (int)($file['error'] ?? -1) . ').');
    }

    $size = (int)($file['size'] ?? 0);
    if ($size <= 0 || $size > MAX_UPLOAD_BYTES) {
        throw new RuntimeException('Ukuran file harus antara 1 byte hingga 5 MB.');
    }

    $originalName = basename((string)($file['name'] ?? 'upload'));
    $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
    $allowedExt = ['xml', 'html', 'htm', 'csv', 'xlsx'];

    if (!in_array($ext, $allowedExt, true)) {
        throw new RuntimeException('Format file tidak didukung. Gunakan XML, HTML, CSV, atau XLSX dari aSc TimeTables.');
    }

    $tmpPath = (string)($file['tmp_name'] ?? '');
    if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
        throw new RuntimeException('File unggahan tidak valid.');
    }

    // MIME inspection using finfo
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string)$finfo->file($tmpPath);
    $allowedMimes = [
        'text/xml',
        'application/xml',
        'text/html',
        'text/plain',
        'text/csv',
        'application/csv',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/zip',
        'application/octet-stream',
    ];
    if (!in_array($mime, $allowedMimes, true)) {
        throw new RuntimeException('Tipe konten MIME file tidak diizinkan (' . $mime . ').');
    }

    if (!is_dir(UPLOAD_DIR) && !mkdir(UPLOAD_DIR, 0750, true)) {
        throw new RuntimeException('Folder uploads tidak dapat dibuat di server hosting.');
    }

    $safeExt = $ext === 'htm' ? 'html' : $ext;
    $storedName = 'asc_' . date('Ymd_His') . '_' . bin2hex(random_bytes(8)) . '.' . $safeExt;
    $destPath = UPLOAD_DIR . DIRECTORY_SEPARATOR . $storedName;

    // Path confinement check
    $realUploadDir = realpath(UPLOAD_DIR);
    if ($realUploadDir === false) {
        throw new RuntimeException('Direktori uploads tidak ditemukan.');
    }

    if (!move_uploaded_file($tmpPath, $destPath)) {
        throw new RuntimeException('Gagal menyimpan file unggahan ke direktori aman.');
    }

    $realDest = realpath($destPath);
    if ($realDest === false || !str_starts_with($realDest, $realUploadDir . DIRECTORY_SEPARATOR)) {
        @unlink($destPath);
        throw new RuntimeException('Validasi lokasi penyimpanan file gagal.');
    }

    return [
        'path'          => $realDest,
        'stored_name'   => $storedName,
        'original_name' => $originalName,
        'ext'           => $safeExt,
    ];
}

/**
 * Helper to translate Indonesian day name or number to 1..6.
 */
function normalize_day_of_week(string|int $value): int
{
    if (is_numeric($value)) {
        $n = (int)$value;
        return ($n >= 1 && $n <= 6) ? $n : 1;
    }
    $clean = strtolower(trim($value));
    return match (true) {
        str_contains($clean, 'sen'), str_contains($clean, 'mon') => 1,
        str_contains($clean, 'sel'), str_contains($clean, 'tue') => 2,
        str_contains($clean, 'rab'), str_contains($clean, 'wed') => 3,
        str_contains($clean, 'kam'), str_contains($clean, 'thu') => 4,
        str_contains($clean, 'jum'), str_contains($clean, 'fri') => 5,
        str_contains($clean, 'sab'), str_contains($clean, 'sat') => 6,
        default => 1,
    };
}
