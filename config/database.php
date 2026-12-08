<?php
/**
 * GEGER TIMETABLE - Konfigurasi Database PDO (Shared Hosting Ready)
 * Sesuaikan kredensial berikut dengan database cPanel / DirectAdmin hosting sekolah,
 * atau gunakan halaman install.php untuk konfigurasi otomatis tanpa terminal.
 */

declare(strict_types=1);

return [
    'host'    => getenv('GEGER_DB_HOST') ?: 'localhost',
    'port'    => getenv('GEGER_DB_PORT') ?: '3306',
    'dbname'  => getenv('GEGER_DB_NAME') ?: 'smkn1geger_timetable',
    'user'    => getenv('GEGER_DB_USER') ?: 'root',
    'pass'    => getenv('GEGER_DB_PASS') ?: '',
    'charset' => 'utf8mb4',
];
