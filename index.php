<?php
/**
 * GEGER TIMETABLE — Integrated School Scheduling & Information System
 * SMK Negeri 1 Geger - Kabupaten Madiun
 * Main Entry Point (PHP Native 8.x + MySQL/MariaDB + Bootstrap 5 + Chart.js + Fetch API)
 */

declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';

// Redirect to zero-terminal web installer if not yet installed on shared hosting
if (!file_exists(APP_ROOT . '/config/.installed') && !isset($_GET['skip_install'])) {
    header('Location: install.php');
    exit;
}

$csrf = csrf_token();
?>
<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>GEGER TIMETABLE — SMKN 1 Geger Madiun</title>
  <meta name="description" content="Integrated School Scheduling & Information System berbasis PHP Native 8.x, MySQL/MariaDB, Bootstrap 5, Chart.js, dan integrasi aSc TimeTables untuk SMKN 1 Geger Madiun.">
  <meta name="geger-runtime-mode" content="php">
  <meta name="csrf-token" content="<?= e($csrf) ?>">
  <link rel="icon" type="image/png" href="assets/img/logo-smkn1geger.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
  <link href="assets/css/geger.css" rel="stylesheet">
</head>
<body>
  <div class="mobile-backdrop" id="mobileBackdrop"></div>

  <div class="app-shell">
    <!-- Institutional Sidebar -->
    <aside class="app-sidebar" id="appSidebar" aria-label="Navigasi Utama">
      <div class="sidebar-brand">
        <img src="assets/img/logo-smkn1geger.png" alt="Logo SMK Negeri 1 Geger Madiun">
        <div class="min-w-0">
          <div class="sidebar-brand-title">GEGER TIMETABLE</div>
          <div class="sidebar-brand-sub">SMKN 1 Geger · Madiun</div>
        </div>
      </div>

      <nav class="sidebar-scroll" id="sidebarNav"></nav>

      <div class="sidebar-footer" id="sidebarUserInfo"></div>
    </aside>

    <!-- Main Application Workspace -->
    <div class="app-main">
      <header class="app-topbar">
        <div class="topbar-left">
          <button type="button" class="btn btn-outline-navy btn-sm d-lg-none" id="btnToggleMobileSidebar" aria-label="Buka Menu">
            <i class="bi bi-list fs-5"></i>
          </button>
          <div class="min-w-0">
            <div class="topbar-title" id="topbarModuleTitle">Dashboard Administrator</div>
            <div class="topbar-meta font-mono" id="topbarVersionMeta">SMKN 1 Geger Madiun</div>
          </div>
        </div>
        <div class="topbar-actions">
          <button type="button" class="btn btn-outline-navy btn-sm d-none d-sm-inline-flex align-items-center gap-1" data-nav="pencarian-jadwal">
            <i class="bi bi-search"></i><span>Cari</span>
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="btnOpenLoginModal">
            <i class="bi bi-person-circle me-1"></i>Akun
          </button>
        </div>
      </header>

      <main class="app-content" id="moduleViewport"></main>
    </div>
  </div>

  <!-- Mobile-First Compact Bottom Navigation (<= 15% Viewport Cap) -->
  <nav class="mobile-bottom-nav no-print" aria-label="Navigasi Cepat Mobile">
    <button type="button" class="mobile-bottom-btn" data-nav="dashboard-admin"><i class="bi bi-speedometer2"></i><span>Beranda</span></button>
    <button type="button" class="mobile-bottom-btn" data-nav="jadwal-kelas"><i class="bi bi-grid-3x3-gap"></i><span>Kelas</span></button>
    <button type="button" class="mobile-bottom-btn" data-nav="jadwal-hari-ini"><i class="bi bi-calendar-event"></i><span>Hari Ini</span></button>
    <button type="button" class="mobile-bottom-btn" data-nav="pencarian-jadwal"><i class="bi bi-search"></i><span>Cari</span></button>
    <button type="button" class="mobile-bottom-btn" data-nav="qr-kelas"><i class="bi bi-qr-code"></i><span>QR</span></button>
  </nav>

  <!-- Generic Bootstrap 5 Modal -->
  <div class="modal fade" id="genericModal" tabindex="-1" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content border-0 shadow">
        <div class="modal-header border-bottom py-3">
          <h2 class="modal-title h6 fw-bold" id="genericModalTitle">Detail</h2>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
        </div>
        <div class="modal-body p-4" id="genericModalBody"></div>
      </div>
    </div>
  </div>

  <!-- Toast Notification Container -->
  <div class="toast-container position-fixed bottom-0 end-0 p-3" id="toastContainer" style="z-index:2100;"></div>

  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"></script>
  <script src="assets/js/app.js"></script>
</body>
</html>
