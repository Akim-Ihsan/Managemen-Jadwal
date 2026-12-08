<?php
/**
 * GEGER TIMETABLE - Core Application Bootstrap & PDO Connector
 * PHP Native 8.x | PDO Prepared Statements | Session & CSRF Security
 */

declare(strict_types=1);

define('APP_NAME', 'GEGER TIMETABLE');
define('APP_SUBTITLE', 'Integrated School Scheduling & Information System');
define('SCHOOL_NAME', 'SMK Negeri 1 Geger');
define('SCHOOL_LOCATION', 'Kabupaten Madiun, Jawa Timur');
define('APP_ROOT', dirname(__DIR__));
define('UPLOAD_DIR', APP_ROOT . '/uploads');
define('MAX_UPLOAD_BYTES', 5 * 1024 * 1024); // 5 MB

// Secure HTTP headers (compatible with shared hosting Apache/LiteSpeed)
if (!headers_sent()) {
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
}

// Harden PHP session before starting
if (session_status() === PHP_SESSION_NONE) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['SERVER_PORT'] ?? null) == 443)
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');

    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'domain'   => '',
        'secure'   => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_name('GEGER_TT_SESS');
    session_start();
}

/**
 * Return shared PDO instance with strict prepared statements.
 */
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $cfg = require APP_ROOT . '/config/database.php';
    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=%s',
        $cfg['host'],
        $cfg['port'] ?? '3306',
        $cfg['dbname'],
        $cfg['charset'] ?? 'utf8mb4'
    );

    $pdo = new PDO($dsn, (string)$cfg['user'], (string)$cfg['pass'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);

    return $pdo;
}

/**
 * Generate or retrieve CSRF token stored in PHP session.
 */
function csrf_token(): string
{
    if (empty($_SESSION['_csrf_token']) || !is_string($_SESSION['_csrf_token'])) {
        $_SESSION['_csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['_csrf_token'];
}

/**
 * Verify CSRF token from header (X-CSRF-Token) or request body (_csrf).
 */
function verify_csrf(?string $provided = null): bool
{
    $sessionToken = $_SESSION['_csrf_token'] ?? '';
    if ($sessionToken === '') {
        return false;
    }

    $token = $provided
        ?? ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)
        ?? ($_POST['_csrf'] ?? null);

    if (!is_string($token) || $token === '') {
        return false;
    }

    return hash_equals($sessionToken, $token);
}

/**
 * Escape output for HTML contexts (XSS prevention).
 */
function e(?string $value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
