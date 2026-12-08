<?php
/**
 * GEGER TIMETABLE - Authentication API (/api/auth.php)
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

$action = (string)($_GET['action'] ?? 'me');
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

try {
    if ($action === 'me' && $method === 'GET') {
        json_response([
            'ok'         => true,
            'user'       => current_user(),
            'csrf_token' => csrf_token(),
        ]);
    }

    if ($action === 'login' && $method === 'POST') {
        require_csrf();
        $body = read_json_body();
        $result = attempt_login((string)($body['username'] ?? ''), (string)($body['password'] ?? ''));
        json_response($result, $result['ok'] ? 200 : 401);
    }

    if ($action === 'logout' && $method === 'POST') {
        require_csrf();
        logout_user();
        json_response(['ok' => true, 'message' => 'Berhasil keluar dari sesi.']);
    }

    json_response(['ok' => false, 'error' => 'Aksi autentikasi tidak dikenal.'], 400);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error' => 'Kesalahan server autentikasi: ' . $e->getMessage()], 500);
}
