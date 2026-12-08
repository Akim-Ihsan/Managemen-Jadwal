<?php
/**
 * GEGER TIMETABLE - Authentication, PHP Session Security & RBAC Middleware
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

/**
 * Return currently authenticated user payload from PHP Session.
 */
function current_user(): ?array
{
    return isset($_SESSION['user']) && is_array($_SESSION['user'])
        ? $_SESSION['user']
        : null;
}

/**
 * Ensure caller is authenticated.
 */
function require_auth(): array
{
    $user = current_user();
    if ($user === null) {
        json_response(['ok' => false, 'error' => 'Sesi login tidak ditemukan atau telah berakhir.'], 401);
    }
    return $user;
}

/**
 * Enforce Role-Based Access Control (RBAC).
 */
function require_role(array $allowedRoles): array
{
    $user = require_auth();
    if (!in_array($user['role'], $allowedRoles, true)) {
        json_response([
            'ok'    => false,
            'error' => 'Akses ditolak. Peran Anda (' . $user['role'] . ') tidak memiliki izin untuk aksi ini.',
        ], 403);
    }
    return $user;
}

/**
 * Require valid CSRF token on mutating HTTP requests.
 */
function require_csrf(): void
{
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        if (!verify_csrf()) {
            json_response(['ok' => false, 'error' => 'Token CSRF tidak valid. Muat ulang halaman lalu coba lagi.'], 403);
        }
    }
}

/**
 * Authenticate user against MySQL users table with bcrypt verification.
 */
function attempt_login(string $username, string $password): array
{
    $username = trim($username);
    if ($username === '' || $password === '') {
        return ['ok' => false, 'error' => 'Username dan kata sandi wajib diisi.'];
    }

    $pdo = db();
    $stmt = $pdo->prepare(
        'SELECT id, username, full_name, email, password_hash, role, teacher_id, class_id, is_active
         FROM users
         WHERE username = :u
         LIMIT 1'
    );
    $stmt->execute([':u' => $username]);
    $row = $stmt->fetch();

    if (!$row || !(int)$row['is_active']) {
        return ['ok' => false, 'error' => 'Akun tidak ditemukan atau sedang dinonaktifkan.'];
    }

    if (!password_verify($password, (string)$row['password_hash'])) {
        return ['ok' => false, 'error' => 'Username atau kata sandi salah.'];
    }

    // Prevent session fixation
    session_regenerate_id(true);
    $_SESSION['_csrf_token'] = bin2hex(random_bytes(32));

    $userData = [
        'id'         => (int)$row['id'],
        'username'   => $row['username'],
        'full_name'  => $row['full_name'],
        'email'      => $row['email'],
        'role'       => $row['role'],
        'teacher_id' => $row['teacher_id'] !== null ? (int)$row['teacher_id'] : null,
        'class_id'   => $row['class_id'] !== null ? (int)$row['class_id'] : null,
    ];
    $_SESSION['user'] = $userData;

    $upd = $pdo->prepare('UPDATE users SET last_login_at = NOW() WHERE id = :id');
    $upd->execute([':id' => $userData['id']]);

    log_audit('LOGIN', 'Autentikasi', 'Pengguna berhasil masuk ke sistem GEGER TIMETABLE.', (string)$userData['id']);

    return ['ok' => true, 'user' => $userData, 'csrf_token' => csrf_token()];
}

/**
 * Terminate PHP session securely.
 */
function logout_user(): void
{
    if (current_user() !== null) {
        log_audit('LOGOUT', 'Autentikasi', 'Pengguna keluar dari sesi sistem.');
    }
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            (bool)$params['secure'],
            (bool)$params['httponly']
        );
    }
    session_destroy();
}
