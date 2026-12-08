# GEGER TIMETABLE
**Integrated School Scheduling & Information System**  
**SMK Negeri 1 Geger — Kabupaten Madiun, Jawa Timur**

Aplikasi informasi jadwal sekolah modern berbasis **PHP Native 8.x**, **MySQL/MariaDB (PDO)**, **HTML5/CSS3/Vanilla JavaScript (ES6)**, **Bootstrap 5**, dan **Chart.js** yang dirancang agar dapat langsung diunggah ke shared hosting sekolah (cPanel / DirectAdmin / Plesk) melalui File Manager atau FTP **tanpa perintah terminal, tanpa Composer, tanpa Node.js, dan tanpa VPS**.

---

## Struktur Folder Siap Unggah ke Hosting (`public_html/`)

```text
/
├── .htaccess                    # Proteksi direktori sensitif (config, includes, parsers, database.sql)
├── index.php                    # Entry point utama (PHP Session + Bootstrap 5 + Chart.js + Fetch API)
├── install.php                  # Wizard instalasi awal database & akun admin tanpa terminal
├── logout.php                   # Pengakhiran sesi PHP secara aman
├── database.sql                 # Skema lengkap 12 tabel MySQL/MariaDB (Foreign Key, Index, Seed Data)
├── README.md                    # Panduan instalasi dan operasional
├── config/
│   ├── database.php             # Konfigurasi koneksi PDO tunggal untuk hosting
│   └── app.php                  # Session hardening, CSRF token, PDO connector, XSS helper
├── includes/
│   ├── auth.php                 # Autentikasi sesi PHP, bcrypt password_verify, dan RBAC
│   └── helpers.php              # JSON API responder, Audit Logger, dan validasi upload aSc
├── parsers/
│   ├── AscXmlParser.php         # Adapter parser ekspor XML aSc TimeTables (anti-XXE)
│   ├── AscHtmlParser.php        # Adapter parser ekspor HTML aSc TimeTables (DOMDocument/XPath)
│   ├── AscCsvParser.php         # Adapter parser ekspor CSV aSc TimeTables (auto delimiter & BOM)
│   ├── AscXlsxParser.php        # Adapter parser ekspor XLSX pure-PHP (ZipArchive + SimpleXML)
│   └── AscImportValidator.php   # Mesin validasi & deteksi bentrok guru/ruangan/kelas
├── api/
│   ├── auth.php                 # REST API Login, Logout, Session Me
│   ├── dashboard.php            # Analitik KPI, distribusi jurusan, beban guru, utilisasi ruang
│   ├── schedules.php            # Query jadwal (kelas/guru/ruang/hari/pencarian) & CRUD
│   ├── versions.php             # Siklus versi jadwal: Draft → Published → Archived
│   ├── changes.php              # Perubahan jadwal insidental (inval/pindah ruang/daring)
│   ├── import.php               # Upload aSc, preview validasi, dan commit ke Draft
│   └── master.php               # Master data, Manajemen Pengguna RBAC, dan Audit Log
├── uploads/
│   └── .htaccess                # Menonaktifkan eksekusi skrip PHP pada folder unggahan
└── assets/
    ├── css/geger.css            # Tema institusional Navy Blue, Purple, Cyan + Print PDF A4
    ├── img/logo-smkn1geger.png  # Logo resmi SMK Negeri 1 Geger Madiun
    └── js/
        ├── app.js               # Aplikasi frontend 20 modul dengan Fetch API
        └── mock-api.js          # Adapter mock lokal (hanya untuk preview pengembangan statis)
```

---

## Panduan Instalasi di Shared Hosting (Tanpa Terminal)

1. **Unggah Berkas**  
   Kompres berkas PHP di atas (`index.php`, `install.php`, `logout.php`, `database.sql`, `.htaccess`, `config/`, `includes/`, `parsers/`, `api/`, `uploads/`, `assets/`) lalu unggah ke folder `public_html/` (atau subdomain seperti `jadwal.smkn1geger.sch.id`) melalui **cPanel File Manager** atau **FTP**, lalu ekstrak.
2. **Buat Database MySQL di cPanel**  
   Buka menu *MySQL Databases* di cPanel, buat 1 database baru (misal `smkn1geg_timetable`), buat user database, lalu berikan hak akses **All Privileges**.
3. **Jalankan Wizard Instalasi Browser**  
   Buka `https://domain-sekolah-anda.sch.id/install.php`.
   - Pastikan seluruh indikator kesiapan PHP 8.x, PDO MySQL, XML/DOM, Zip, dan Fileinfo berstatus **Siap**.
   - Masukkan Host, Nama Database, Username, dan Password MySQL cPanel.
   - Tentukan Username & Kata Sandi Administrator Sekolah (minimal 8 karakter).
   - Klik **Uji Koneksi & Instal Sekarang**.
4. **Selesai & Terkunci Otomatis**  
   Installer akan menulis `config/database.php`, mengimpor seluruh tabel & data awal dari `database.sql`, membuat akun admin terenkripsi (`password_hash`), dan mengunci `install.php` dengan berkas `config/.installed`.

---

## 20 Modul Terintegrasi

1. **Dashboard Administrator** — KPI operasional, grafik Chart.js jurusan & ruang, perubahan aktif, audit log.
2. **Dashboard Guru** — Agenda mengajar harian, beban JP mingguan, daftar kelas, notifikasi substitusi.
3. **Dashboard Siswa** — Portal jadwal kelas, info perubahan ruang/guru, akses cepat QR & PDF.
4. **Jadwal Kelas** — Filter jurusan & kelas, matriks mingguan Senin–Jumat, detail sesi.
5. **Jadwal Guru** — Matriks jadwal per pendidik & perbandingan terhadap kuota 24 JP.
6. **Jadwal Ruangan** — Okupansi ruang/lab/bengkel + pencari ruangan kosong berdasarkan hari & jam.
7. **Jadwal Hari Ini** — Tampilan seluruh kelas per hari dengan indikator perubahan aktif.
8. **Jadwal Mingguan** — Matriks lintas rombongan belajar serentak.
9. **Pencarian Jadwal** — Pencarian global lintas mapel, guru, kelas, ruangan, dan kategori.
10. **Import Jadwal aSc** — Adapter mandiri untuk XML, HTML, CSV, dan XLSX dengan preview sebelum simpan Draft.
11. **Validasi Import** — Deteksi otomatis bentrok guru, bentrok ruangan, bentrok kelas, dan master belum terdaftar.
12. **Versioning Jadwal** — Manajemen **Draft → Published (Aktif) → Archived** dengan transaksi atomik.
13. **Perubahan Jadwal** — Pencatatan substitusi guru/inval, pindah ruangan, tukar jam, dan tugas daring.
14. **QR Code Kelas** — Generator QR Code siap cetak untuk ditempel di pintu kelas/ruangan.
15. **Digital Display** — Mode TV Signage layar penuh untuk lobi sekolah dengan jam real-time & running info piket.
16. **Export PDF** — Pratinjau cetak A4 Landscape lengkap Kop Surat resmi SMK Negeri 1 Geger Madiun + ekspor CSV.
17. **Manajemen Pengguna** — CRUD akun berbasis peran RBAC (`admin`, `kurikulum`, `guru`, `siswa`).
18. **Manajemen Master Data** — Pengelolaan Jurusan, Kelas, Guru, Mata Pelajaran, Ruangan, dan Jam Pelajaran.
19. **Monitoring Kurikulum** — Grafik beban JP pendidik & okupansi laboratorium/bengkel.
20. **Audit Log** — Pencatatan kronologis seluruh aktivitas penting beserta ekspor CSV.

---

## Keamanan yang Diterapkan

- **SQL Injection Prevention**: Seluruh query memakai PDO Prepared Statements (`ATTR_EMULATE_PREPARES => false`).
- **Password Hashing**: Seluruh kata sandi disimpan dengan `password_hash(..., PASSWORD_BCRYPT)`.
- **CSRF Protection**: Token unik sesi (`random_bytes(32)`) divalidasi via `hash_equals()` pada setiap aksi `POST/PUT/PATCH/DELETE`.
- **Session Hardening**: Cookie sesi `HttpOnly`, `SameSite=Lax`, `use_strict_mode=1`, dan `session_regenerate_id(true)` saat login.
- **Role-Based Access Control (RBAC)**: Validasi peran di level server PHP API.
- **Upload & Parser Hardening**: Allowlist ekstensi (`xml`, `html`, `csv`, `xlsx`), validasi MIME `finfo`, batas 5 MB, proteksi XXE, dan `uploads/.htaccess` yang menonaktifkan eksekusi PHP.
- **XSS Prevention**: Sanitasi output konsisten dengan `htmlspecialchars()` di PHP dan escaping DOM di JavaScript.
