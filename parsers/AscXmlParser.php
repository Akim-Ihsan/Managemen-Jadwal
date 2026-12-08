<?php
/**
 * GEGER TIMETABLE - aSc TimeTables XML Parser Adapter
 * Mendukung struktur resmi ekspor XML aSc TimeTables (windows-1252 / UTF-8,
 * periods 0..11+, classes, subjects, teachers, classrooms, lessons, cards,
 * kegiatan serentak multi-kelas, dan guru/ruang opsional) serta format XML datar.
 * Dilindungi terhadap serangan XXE.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/helpers.php';

class AscXmlParser
{
    private const KNOWN_DEPARTMENTS = [
        'TSM'  => ['name' => 'Teknik Sepeda Motor',                 'color' => '#0F766E'],
        'TBSM' => ['name' => 'Teknik & Bisnis Sepeda Motor',        'color' => '#0F766E'],
        'TKJ'  => ['name' => 'Teknik Komputer & Jaringan',          'color' => '#0891B2'],
        'TJKT' => ['name' => 'Teknik Jaringan Komputer & Telekom.', 'color' => '#0891B2'],
        'AK'   => ['name' => 'Akuntansi',                           'color' => '#1E3A8A'],
        'AKL'  => ['name' => 'Akuntansi & Keuangan Lembaga',        'color' => '#1E3A8A'],
        'MP'   => ['name' => 'Manajemen Perkantoran',               'color' => '#4F46E5'],
        'MPLB' => ['name' => 'Manajemen Perkantoran & Layanan Bisnis','color' => '#4F46E5'],
        'OTKP' => ['name' => 'Otomatisasi Tata Kelola Perkantoran', 'color' => '#4F46E5'],
        'LPS'  => ['name' => 'Layanan Perbankan Syariah',           'color' => '#6D28D9'],
        'PBS'  => ['name' => 'Perbankan Syariah',                   'color' => '#6D28D9'],
        'RPL'  => ['name' => 'Rekayasa Perangkat Lunak',            'color' => '#7C3AED'],
        'TKR'  => ['name' => 'Teknik Kendaraan Ringan',             'color' => '#0D9488'],
    ];

    /**
     * Backwards-compatible parse returning rows only.
     *
     * @return array<int, array<string, mixed>>
     */
    public function parse(string $filePath): array
    {
        $result = $this->parseFull($filePath);
        return $result['rows'];
    }

    /**
     * Parse XML file into full master metadata + normalized timetable rows.
     *
     * @return array{meta: array<string, mixed>, rows: array<int, array<string, mixed>>}
     */
    public function parseFull(string $filePath): array
    {
        $raw = file_get_contents($filePath);
        if ($raw === false || trim($raw) === '') {
            throw new RuntimeException('File XML kosong atau tidak dapat dibaca.');
        }

        // XXE defense: reject DOCTYPE / ENTITY declarations
        if (preg_match('/<!(?:DOCTYPE|ENTITY)\b/i', $raw)) {
            throw new RuntimeException('File XML ditolak demi keamanan (deklarasi DOCTYPE/ENTITY tidak diizinkan).');
        }

        $utf8 = $this->normalizeXmlEncoding($raw);

        $prev = libxml_use_internal_errors(true);
        $xml = simplexml_load_string($utf8, SimpleXMLElement::class, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);

        if (!$xml instanceof SimpleXMLElement) {
            throw new RuntimeException('Struktur XML tidak valid. Pastikan file berasal dari ekspor XML aSc TimeTables.');
        }

        // Format 1: Official aSc TimeTables XML (<timetable> with <cards> & <lessons>)
        if (isset($xml->cards) && isset($xml->lessons)) {
            return $this->parseAscNativeXml($xml);
        }

        // Format 2: Flat XML (<schedules><entry .../></schedules>)
        return [
            'meta' => [
                'source'      => 'flat_xml',
                'periods'     => [],
                'departments' => [],
                'teachers'    => [],
                'rooms'       => [],
                'classes'     => [],
                'subjects'    => [],
            ],
            'rows' => $this->parseFlatXml($xml),
        ];
    }

    private function normalizeXmlEncoding(string $raw): string
    {
        // Strip UTF-8 BOM if present
        $raw = preg_replace('/^\xEF\xBB\xBF/', '', $raw) ?? $raw;

        if (preg_match('/<\?xml[^>]+encoding=["\']([^"\']+)["\']/i', $raw, $m)) {
            $enc = strtoupper(trim($m[1]));
            if ($enc !== 'UTF-8' && $enc !== 'UTF8') {
                if (function_exists('mb_convert_encoding')) {
                    $converted = @mb_convert_encoding($raw, 'UTF-8', $enc);
                    if (is_string($converted) && $converted !== '') {
                        $raw = $converted;
                    }
                } elseif (function_exists('iconv')) {
                    $converted = @iconv($enc, 'UTF-8//IGNORE', $raw);
                    if (is_string($converted) && $converted !== '') {
                        $raw = $converted;
                    }
                }
                $raw = preg_replace(
                    '/(<\?xml[^>]+encoding=["\'])([^"\']+)(["\'])/i',
                    '$1UTF-8$3',
                    $raw,
                    1
                ) ?? $raw;
            }
        }
        return $raw;
    }

    private function normalizeTime(string $t): string
    {
        $t = trim($t);
        if (preg_match('/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/', $t, $m)) {
            return sprintf('%02d:%02d:%02d', (int)$m[1], (int)$m[2], isset($m[3]) ? (int)$m[3] : 0);
        }
        return '07:00:00';
    }

    /**
     * Infer grade level & department code from aSc class short/name (e.g. "X TSM 1", "XII LPS 2").
     *
     * @return array{grade: string, dept_code: string}
     */
    private function inferClassInfo(string $short, string $name): array
    {
        $src = strtoupper(trim($short !== '' ? $short : $name));
        $grade = 'X';
        $deptCode = 'UMUM';

        if (preg_match('/^(XII|XI|X)\s+([A-Z0-9]+)/', $src, $m)) {
            $grade = $m[1];
            $deptCode = $m[2];
        } elseif (preg_match('/^(XII|XI|X)\b/', $src, $m)) {
            $grade = $m[1];
        }

        return ['grade' => $grade, 'dept_code' => $deptCode];
    }

    private function inferRoomType(string $short, string $name): string
    {
        $s = strtoupper($short . ' ' . $name);
        if (str_contains($s, 'LAPANGAN')) return 'Lapangan';
        if (str_contains($s, 'MASJID') || str_contains($s, 'AULA') || str_contains($s, 'HALL')) return 'Aula';
        if (str_contains($s, 'LAB') || str_contains($s, 'KOMPUTER')) return 'Laboratorium';
        if (str_contains($s, 'BENGKEL') || str_contains($s, 'WORKSHOP')) return 'Bengkel';
        return 'Teori';
    }

    private function inferRoomBuilding(string $short, string $name): string
    {
        $s = strtoupper($short . ' ' . $name);
        if (str_contains($s, 'LAPANGAN') || str_contains($s, 'MASJID')) return 'Area Sekolah';
        if (str_starts_with(strtoupper(trim($short)), 'HC.')) return 'Home Class';
        return 'Gedung Utama';
    }

    private function inferSubjectCategory(string $short, string $name): string
    {
        $code = strtoupper(trim($short));
        $nm = strtoupper(trim($name));

        if (
            str_contains($code, 'UPACARA') || str_contains($code, 'APEL') ||
            str_contains($code, 'YASIN') || $code === 'BQ' || str_starts_with($code, 'T.')
        ) {
            return 'Kokurikuler';
        }
        if (in_array($code, ['PABP', 'BIN', 'BIND', 'PP', 'SEJ', 'PJOK', 'SB', 'BJ', 'BK'], true)) {
            return 'Normatif';
        }
        if (in_array($code, ['MTK', 'BIG', 'BING', 'BJER', 'IPAS', 'TIK', 'KKA'], true)) {
            return 'Adaptif';
        }
        if (str_contains($nm, 'BAHASA') || str_contains($nm, 'MATEMATIKA') || str_contains($nm, 'INFORMATIKA')) {
            return 'Adaptif';
        }
        return 'Produktif';
    }

    private function isSharedFacilityRoom(string $short, string $name): bool
    {
        $s = strtoupper($short . ' ' . $name);
        return str_contains($s, 'MASJID') || str_contains($s, 'LAPANGAN') || str_contains($s, 'AULA');
    }

    private function parseAscNativeXml(SimpleXMLElement $xml): array
    {
        // 1. Periods (preserve period="0" Pembiasaan Pagi through period="11"+)
        $periodsMeta = [];
        $periodsByNum = [];
        if (isset($xml->periods->period)) {
            foreach ($xml->periods->period as $p) {
                $pRaw = trim((string)$p['period']);
                $pNum = is_numeric($pRaw) ? max(0, (int)$pRaw) : 1;
                $short = trim((string)$p['short']);
                $name = trim((string)$p['name']);
                if ($pNum === 0) {
                    $label = $short !== '' ? $short : ($name !== '' ? $name : 'Pembiasaan Pagi');
                } else {
                    $label = ($name !== '' && !is_numeric($name)) ? $name : 'Jam Ke-' . ($short !== '' ? $short : $pNum);
                }
                $rec = [
                    'period_number' => $pNum,
                    'label'         => substr($label, 0, 40),
                    'start_time'    => $this->normalizeTime((string)$p['starttime']),
                    'end_time'      => $this->normalizeTime((string)$p['endtime']),
                    'is_break'      => 0,
                ];
                $periodsMeta[] = $rec;
                $periodsByNum[$pNum] = $rec;
            }
        }
        usort($periodsMeta, static fn(array $a, array $b): int => $a['period_number'] <=> $b['period_number']);

        // 2. Teachers
        $teachersById = [];
        $teachersMeta = [];
        if (isset($xml->teachers->teacher)) {
            foreach ($xml->teachers->teacher as $t) {
                $id = (string)$t['id'];
                $code = trim((string)($t['short'] ?: $t['name']));
                $name = trim((string)($t['name'] ?: $t['short']));
                $rec = [
                    'asc_id'             => $id,
                    'code'               => substr($code, 0, 32),
                    'name'               => substr($name, 0, 140),
                    'email'              => trim((string)$t['email']),
                    'phone'              => trim((string)$t['mobile']),
                    'max_hours_per_week' => 24,
                ];
                $teachersById[$id] = $rec;
                $teachersMeta[] = $rec;
            }
        }

        // 3. Classrooms / Rooms
        $roomsById = [];
        $roomsMeta = [];
        if (isset($xml->classrooms->classroom)) {
            foreach ($xml->classrooms->classroom as $r) {
                $id = (string)$r['id'];
                $code = trim((string)($r['short'] ?: $r['name']));
                $name = trim((string)($r['name'] ?: $r['short']));
                $rec = [
                    'asc_id'    => $id,
                    'code'      => substr($code, 0, 32),
                    'name'      => substr($name, 0, 100),
                    'building'  => $this->inferRoomBuilding($code, $name),
                    'room_type' => $this->inferRoomType($code, $name),
                    'capacity'  => 36,
                ];
                $roomsById[$id] = $rec;
                $roomsMeta[] = $rec;
            }
        }

        // 4. Classes + inferred Departments
        $classesById = [];
        $classesMeta = [];
        $departmentsMap = [];
        if (isset($xml->classes->class)) {
            foreach ($xml->classes->class as $c) {
                $id = (string)$c['id'];
                $code = trim((string)($c['short'] ?: $c['name']));
                $name = trim((string)($c['name'] ?: $c['short']));
                $info = $this->inferClassInfo($code, $name);
                $deptCode = $info['dept_code'];

                if (!isset($departmentsMap[$deptCode])) {
                    $known = self::KNOWN_DEPARTMENTS[$deptCode] ?? ['name' => 'Kompetensi Keahlian ' . $deptCode, 'color' => '#1E3A8A'];
                    $departmentsMap[$deptCode] = [
                        'code'      => substr($deptCode, 0, 24),
                        'name'      => $known['name'],
                        'color_hex' => $known['color'],
                    ];
                }

                $homeTeacherId = trim((string)$c['teacherid']);
                $homeRoomIds = array_values(array_filter(explode(',', trim((string)$c['classroomids']))));
                $homeRoomId = $homeRoomIds[0] ?? '';

                $rec = [
                    'asc_id'                => $id,
                    'code'                  => substr($code, 0, 32),
                    'name'                  => substr($name, 0, 80),
                    'grade_level'           => $info['grade'],
                    'department_code'       => $deptCode,
                    'homeroom_teacher_code' => $homeTeacherId !== '' && isset($teachersById[$homeTeacherId]) ? $teachersById[$homeTeacherId]['code'] : null,
                    'home_room_id'          => $homeRoomId,
                    'home_room_code'        => $homeRoomId !== '' && isset($roomsById[$homeRoomId]) ? $roomsById[$homeRoomId]['code'] : null,
                    'student_count'         => 36,
                ];
                $classesById[$id] = $rec;
                $classesMeta[] = $rec;
            }
        }

        // 5. Subjects
        $subjectsById = [];
        $subjectsMeta = [];
        if (isset($xml->subjects->subject)) {
            foreach ($xml->subjects->subject as $s) {
                $id = (string)$s['id'];
                $code = trim((string)($s['short'] ?: $s['name']));
                $name = trim((string)($s['name'] ?: $s['short']));
                $rec = [
                    'asc_id'              => $id,
                    'code'                => substr($code, 0, 32),
                    'name'                => substr($name, 0, 140),
                    'category'            => $this->inferSubjectCategory($code, $name),
                    'weekly_hours_target' => 4,
                ];
                $subjectsById[$id] = $rec;
                $subjectsMeta[] = $rec;
            }
        }

        // 6. Lessons
        $lessons = [];
        if (isset($xml->lessons->lesson)) {
            foreach ($xml->lessons->lesson as $l) {
                $lid = (string)$l['id'];
                $lessons[$lid] = [
                    'id'          => $lid,
                    'class_ids'   => array_values(array_filter(explode(',', trim((string)$l['classids'])))),
                    'subject_id'  => trim((string)$l['subjectid']),
                    'teacher_ids' => array_values(array_filter(explode(',', trim((string)$l['teacherids'])))),
                    'room_ids'    => array_values(array_filter(explode(',', trim((string)$l['classroomids'])))),
                ];
            }
        }

        // 7. Cards -> normalized schedule rows
        $rows = [];
        $rowNum = 0;
        foreach ($xml->cards->card as $card) {
            $lessonId = trim((string)$card['lessonid']);
            if (!isset($lessons[$lessonId])) {
                continue;
            }
            $lesson = $lessons[$lessonId];
            $pRaw = trim((string)$card['period']);
            $period = is_numeric($pRaw) ? max(0, (int)$pRaw) : 1;

            // Expand ALL '1' bits in days bitmask (e.g. "10000" -> [1], "10100" -> [1, 3])
            $daysBitmask = trim((string)$card['days']);
            $dayNums = [];
            if ($daysBitmask !== '' && preg_match('/^[01]+$/', $daysBitmask)) {
                $len = strlen($daysBitmask);
                for ($i = 0; $i < $len; $i++) {
                    if ($daysBitmask[$i] === '1') {
                        $dayNums[] = $i + 1;
                    }
                }
            }
            if (empty($dayNums)) {
                $dayNums[] = normalize_day_of_week((string)($card['day'] ?: '1'));
            }

            $cardRoomIds = array_values(array_filter(explode(',', trim((string)$card['classroomids']))));
            $classCount = count($lesson['class_ids']);
            $isShared = $classCount > 1;
            $subj = $subjectsById[$lesson['subject_id']] ?? ['code' => '', 'name' => ''];

            $teacherId = $lesson['teacher_ids'][0] ?? '';
            $tchr = $teacherId !== '' && isset($teachersById[$teacherId])
                ? $teachersById[$teacherId]
                : ['code' => '', 'name' => ''];

            $pInfo = $periodsByNum[$period] ?? null;

            foreach ($dayNums as $dayNum) {
                foreach ($lesson['class_ids'] as $idx => $cid) {
                    $rowNum++;
                    $cls = $classesById[$cid] ?? ['code' => $cid, 'home_room_id' => ''];

                    // Resolve room cleanly for both single-class lessons and multi-class shared events
                    $roomId = '';
                    if ($isShared) {
                        if (count($lesson['room_ids']) === $classCount) {
                            $roomId = $lesson['room_ids'][$idx];
                        } elseif (
                            count($cardRoomIds) === 1 &&
                            isset($roomsById[$cardRoomIds[0]]) &&
                            $this->isSharedFacilityRoom($roomsById[$cardRoomIds[0]]['code'], $roomsById[$cardRoomIds[0]]['name'])
                        ) {
                            $roomId = $cardRoomIds[0];
                        } elseif (!empty($cls['home_room_id'])) {
                            $roomId = (string)$cls['home_room_id'];
                        } else {
                            $roomId = $cardRoomIds[0] ?? ($lesson['room_ids'][0] ?? '');
                        }
                    } else {
                        $roomId = $cardRoomIds[0]
                            ?? ($lesson['room_ids'][0]
                            ?? (!empty($cls['home_room_id']) ? (string)$cls['home_room_id'] : ''));
                    }

                    $roomRec = ($roomId !== '' && isset($roomsById[$roomId])) ? $roomsById[$roomId] : ['code' => '', 'name' => ''];

                    $rows[] = [
                        'row_num'         => $rowNum,
                        'lesson_id'       => $lessonId,
                        'is_shared_event' => $isShared,
                        'day_of_week'     => $dayNum,
                        'period'          => $period,
                        'period_label'    => $pInfo ? $pInfo['label'] : ('Jam Ke-' . $period),
                        'start_time'      => $pInfo ? substr($pInfo['start_time'], 0, 5) : '',
                        'end_time'        => $pInfo ? substr($pInfo['end_time'], 0, 5) : '',
                        'class_code'      => $cls['code'],
                        'subject_code'    => $subj['code'],
                        'subject_name'    => $subj['name'],
                        'teacher_code'    => $tchr['code'],
                        'teacher_name'    => $tchr['name'],
                        'room_code'       => $roomRec['code'],
                        'room_name'       => $roomRec['name'],
                        'notes'           => $isShared ? 'Kegiatan Bersama Sekolah (aSc)' : '',
                    ];
                }
            }
        }

        return [
            'meta' => [
                'source'        => 'asc_native_xml',
                'asctt_version' => trim((string)$xml['ascttversion']),
                'periods'       => $periodsMeta,
                'departments'   => array_values($departmentsMap),
                'teachers'      => $teachersMeta,
                'rooms'         => $roomsMeta,
                'classes'       => $classesMeta,
                'subjects'      => $subjectsMeta,
            ],
            'rows' => $rows,
        ];
    }

    private function parseFlatXml(SimpleXMLElement $xml): array
    {
        $rows = [];
        $line = 0;
        foreach ($xml->children() as $item) {
            $line++;
            $dayVal = (string)($item['day'] ?? $item->day ?? $item->hari ?? '1');
            $pRaw = trim((string)($item['period'] ?? $item->period ?? $item->jam ?? '1'));
            $period = is_numeric($pRaw) ? max(0, (int)$pRaw) : 1;
            $rows[] = [
                'row_num'         => $line,
                'lesson_id'       => 'FLAT-' . $line,
                'is_shared_event' => false,
                'day_of_week'     => normalize_day_of_week($dayVal),
                'period'          => $period,
                'class_code'      => trim((string)($item['class'] ?? $item->class ?? $item->kelas ?? '')),
                'subject_code'    => trim((string)($item['subject'] ?? $item->subject ?? $item->mapel ?? '')),
                'subject_name'    => trim((string)($item['subject_name'] ?? $item->subject_name ?? '')),
                'teacher_code'    => trim((string)($item['teacher'] ?? $item->teacher ?? $item->guru ?? '')),
                'teacher_name'    => trim((string)($item['teacher_name'] ?? $item->teacher_name ?? '')),
                'room_code'       => trim((string)($item['room'] ?? $item->room ?? $item->ruangan ?? '')),
                'notes'           => trim((string)($item['notes'] ?? $item->notes ?? $item->catatan ?? '')),
            ];
        }
        return $rows;
    }
}
