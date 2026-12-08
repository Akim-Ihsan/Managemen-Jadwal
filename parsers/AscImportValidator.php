<?php
/**
 * GEGER TIMETABLE - aSc TimeTables Import Validator & Conflict Engine
 * Mendeteksi bentrok guru, bentrok ruangan, bentrok kelas, serta kelengkapan master data
 * dengan dukungan auto-sinkronisasi master dari XML aSc TimeTables dan kegiatan serentak multi-kelas.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/app.php';

class AscImportValidator
{
    private const DAY_NAMES = [
        1 => 'Senin',
        2 => 'Selasa',
        3 => 'Rabu',
        4 => 'Kamis',
        5 => 'Jumat',
        6 => 'Sabtu',
    ];

    /**
     * Validate parsed rows against master database (+ optional XML master metadata) and detect conflicts.
     *
     * @param array<int, array<string, mixed>> $rows
     * @param array<string, mixed>|null $xmlMeta
     * @return array<string, mixed>
     */
    public function validate(array $rows, ?array $xmlMeta = null): array
    {
        $pdo = db();

        // Load lookup maps from master tables
        $classesByCode = [];
        foreach ($pdo->query('SELECT id, code, name FROM classes') as $c) {
            $classesByCode[strtoupper($c['code'])] = $c;
            $classesByCode[strtoupper($c['name'])] = $c;
        }

        $subjectsByCode = [];
        foreach ($pdo->query('SELECT id, code, name FROM subjects') as $s) {
            $subjectsByCode[strtoupper($s['code'])] = $s;
            $subjectsByCode[strtoupper($s['name'])] = $s;
        }

        $teachersByCode = [];
        foreach ($pdo->query('SELECT id, code, name FROM teachers') as $t) {
            $teachersByCode[strtoupper($t['code'])] = $t;
            $teachersByCode[strtoupper($t['name'])] = $t;
        }

        $roomsByCode = [];
        foreach ($pdo->query('SELECT id, code, name FROM rooms') as $r) {
            $roomsByCode[strtoupper($r['code'])] = $r;
            $roomsByCode[strtoupper($r['name'])] = $r;
        }

        $slotsByPeriod = [];
        foreach ($pdo->query('SELECT id, period_number, label, is_break FROM time_slots') as $ts) {
            $slotsByPeriod[(int)$ts['period_number']] = $ts;
        }

        $deptsByCode = [];
        foreach ($pdo->query('SELECT id, code FROM departments') as $d) {
            $deptsByCode[strtoupper($d['code'])] = $d;
        }

        // Index XML metadata for auto-sync awareness
        $metaPeriods = [];
        $metaClasses = [];
        $metaSubjects = [];
        $metaTeachers = [];
        $metaRooms = [];
        $metaSync = null;

        if (is_array($xmlMeta) && !empty($xmlMeta['periods'])) {
            foreach (($xmlMeta['periods'] ?? []) as $p) {
                $metaPeriods[(int)$p['period_number']] = $p;
            }
            foreach (($xmlMeta['classes'] ?? []) as $c) {
                $metaClasses[strtoupper((string)$c['code'])] = $c;
            }
            foreach (($xmlMeta['subjects'] ?? []) as $s) {
                $metaSubjects[strtoupper((string)$s['code'])] = $s;
            }
            foreach (($xmlMeta['teachers'] ?? []) as $t) {
                $metaTeachers[strtoupper((string)$t['code'])] = $t;
            }
            foreach (($xmlMeta['rooms'] ?? []) as $r) {
                $metaRooms[strtoupper((string)$r['code'])] = $r;
            }

            $countNew = static function (array $items, array $existingMap, string $key = 'code'): int {
                $n = 0;
                foreach ($items as $it) {
                    $k = strtoupper((string)($it[$key] ?? ''));
                    if ($k !== '' && !isset($existingMap[$k])) {
                        $n++;
                    }
                }
                return $n;
            };

            $newPeriods = 0;
            foreach ($metaPeriods as $pNum => $_) {
                if (!isset($slotsByPeriod[$pNum])) {
                    $newPeriods++;
                }
            }

            $metaSync = [
                'available'   => true,
                'periods'     => ['total' => count($metaPeriods), 'new' => $newPeriods],
                'departments' => ['total' => count($xmlMeta['departments'] ?? []), 'new' => $countNew($xmlMeta['departments'] ?? [], $deptsByCode)],
                'classes'     => ['total' => count($metaClasses), 'new' => $countNew($xmlMeta['classes'] ?? [], $classesByCode)],
                'teachers'    => ['total' => count($metaTeachers), 'new' => $countNew($xmlMeta['teachers'] ?? [], $teachersByCode)],
                'subjects'    => ['total' => count($metaSubjects), 'new' => $countNew($xmlMeta['subjects'] ?? [], $subjectsByCode)],
                'rooms'       => ['total' => count($metaRooms), 'new' => $countNew($xmlMeta['rooms'] ?? [], $roomsByCode)],
            ];
        }

        $teacherSlotSeen = [];
        $roomSlotSeen = [];
        $classSlotSeen = [];

        $validatedRows = [];
        $conflicts = [];
        $warnings = [];
        $validCount = 0;
        $sharedEventCount = 0;
        $unassignedTeacherCount = 0;

        foreach ($rows as $row) {
            $day = (int)($row['day_of_week'] ?? 1);
            $dayLabel = self::DAY_NAMES[$day] ?? ('Hari ' . $day);
            $period = isset($row['period']) ? (int)$row['period'] : 1;
            $lessonId = trim((string)($row['lesson_id'] ?? ('ROW-' . ($row['row_num'] ?? 0))));
            $isShared = !empty($row['is_shared_event']);
            if ($isShared) {
                $sharedEventCount++;
            }

            $classKey = strtoupper(trim((string)($row['class_code'] ?? '')));
            $subjKey = strtoupper(trim((string)($row['subject_code'] ?? '')));
            $teachKey = strtoupper(trim((string)($row['teacher_code'] ?? '')));
            $roomKey = strtoupper(trim((string)($row['room_code'] ?? '')));

            if ($teachKey === '') {
                $unassignedTeacherCount++;
            }

            $rowIssues = [];
            $rowStatus = 'valid';
            $needsAutoSync = false;

            $slot = $slotsByPeriod[$period] ?? null;
            $hasMetaSlot = isset($metaPeriods[$period]);
            if (!$slot && !$hasMetaSlot) {
                $rowIssues[] = "Jam ke-{$period} tidak terdaftar pada master Jam Pelajaran.";
                $rowStatus = 'error';
            } elseif ($slot && (int)$slot['is_break'] === 1 && !$hasMetaSlot) {
                $rowIssues[] = "Jam ke-{$period} adalah slot istirahat.";
                $rowStatus = 'warning';
            } elseif (!$slot && $hasMetaSlot) {
                $needsAutoSync = true;
            }

            $classRec = $classesByCode[$classKey] ?? null;
            $subjRec = $subjectsByCode[$subjKey] ?? null;
            $teachRec = $teachKey !== '' ? ($teachersByCode[$teachKey] ?? null) : null;
            $roomRec = $roomKey !== '' ? ($roomsByCode[$roomKey] ?? null) : null;

            if (!$classRec) {
                if (isset($metaClasses[$classKey])) {
                    $needsAutoSync = true;
                } else {
                    $rowIssues[] = "Kelas '{$row['class_code']}' belum ada di Master Kelas.";
                    $rowStatus = 'warning';
                }
            }
            if (!$subjRec) {
                if (isset($metaSubjects[$subjKey])) {
                    $needsAutoSync = true;
                } else {
                    $rowIssues[] = "Mapel '{$row['subject_code']}' belum ada di Master Mapel.";
                    $rowStatus = 'warning';
                }
            }
            if ($teachKey !== '' && !$teachRec) {
                if (isset($metaTeachers[$teachKey])) {
                    $needsAutoSync = true;
                } else {
                    $rowIssues[] = "Guru '{$row['teacher_code']}' belum ada di Master Guru.";
                    $rowStatus = 'warning';
                }
            }
            if ($roomKey !== '' && !$roomRec) {
                if (isset($metaRooms[$roomKey])) {
                    $needsAutoSync = true;
                } else {
                    $rowIssues[] = "Ruangan '{$row['room_code']}' belum ada di Master Ruangan.";
                    $rowStatus = 'warning';
                }
            }

            // Conflict checks: ignore same lesson_id on shared multi-class events
            $slotKey = "{$day}-{$period}";
            if ($teachKey !== '') {
                $tk = "{$slotKey}-{$teachKey}";
                if (isset($teacherSlotSeen[$tk]) && $teacherSlotSeen[$tk]['lesson_id'] !== $lessonId) {
                    $prev = $teacherSlotSeen[$tk];
                    $tLabel = !empty($row['teacher_name']) ? "{$row['teacher_code']} ({$row['teacher_name']})" : $row['teacher_code'];
                    $msg = "Bentrok Guru {$tLabel} pada {$dayLabel} Jam ke-{$period}: kelas {$prev['class_code']} (#{$prev['row_num']}) & {$row['class_code']} (#{$row['row_num']}).";
                    $rowIssues[] = $msg;
                    $conflicts[] = ['type' => 'teacher', 'row' => $row['row_num'], 'message' => $msg];
                    $rowStatus = 'conflict';
                } elseif (!isset($teacherSlotSeen[$tk])) {
                    $teacherSlotSeen[$tk] = [
                        'row_num'    => $row['row_num'],
                        'lesson_id'  => $lessonId,
                        'class_code' => $row['class_code'] ?? '',
                    ];
                }
            }

            if ($roomKey !== '') {
                $rk = "{$slotKey}-{$roomKey}";
                if (isset($roomSlotSeen[$rk]) && $roomSlotSeen[$rk]['lesson_id'] !== $lessonId) {
                    $prev = $roomSlotSeen[$rk];
                    $msg = "Bentrok Ruangan {$row['room_code']} pada {$dayLabel} Jam ke-{$period}: kelas {$prev['class_code']} (#{$prev['row_num']}) & {$row['class_code']} (#{$row['row_num']}).";
                    $rowIssues[] = $msg;
                    $conflicts[] = ['type' => 'room', 'row' => $row['row_num'], 'message' => $msg];
                    $rowStatus = 'conflict';
                } elseif (!isset($roomSlotSeen[$rk])) {
                    $roomSlotSeen[$rk] = [
                        'row_num'    => $row['row_num'],
                        'lesson_id'  => $lessonId,
                        'class_code' => $row['class_code'] ?? '',
                    ];
                }
            }

            if ($classKey !== '') {
                $ck = "{$slotKey}-{$classKey}";
                if (isset($classSlotSeen[$ck])) {
                    $prev = $classSlotSeen[$ck];
                    $msg = "Bentrok Kelas {$row['class_code']} pada {$dayLabel} Jam ke-{$period} (baris #{$prev['row_num']} & #{$row['row_num']}).";
                    $rowIssues[] = $msg;
                    $conflicts[] = ['type' => 'class', 'row' => $row['row_num'], 'message' => $msg];
                    $rowStatus = 'conflict';
                } else {
                    $classSlotSeen[$ck] = ['row_num' => $row['row_num'], 'lesson_id' => $lessonId];
                }
            }

            if ($rowStatus === 'valid') {
                $validCount++;
            } elseif ($rowStatus === 'warning') {
                $warnings[] = ['row' => $row['row_num'], 'messages' => $rowIssues];
            }

            $validatedRows[] = array_merge($row, [
                'status'          => $rowStatus,
                'issues'          => $rowIssues,
                'needs_auto_sync' => $needsAutoSync,
                'time_slot_id'    => $slot ? (int)$slot['id'] : null,
                'class_id'        => $classRec ? (int)$classRec['id'] : null,
                'subject_id'      => $subjRec ? (int)$subjRec['id'] : null,
                'teacher_id'      => $teachRec ? (int)$teachRec['id'] : null,
                'room_id'         => $roomRec ? (int)$roomRec['id'] : null,
            ]);
        }

        return [
            'summary' => [
                'total_rows'              => count($validatedRows),
                'valid_rows'              => $validCount,
                'conflict_count'          => count($conflicts),
                'warning_count'           => count($warnings),
                'shared_event_rows'       => $sharedEventCount,
                'unassigned_teacher_rows' => $unassignedTeacherCount,
            ],
            'meta_sync' => $metaSync,
            'meta'      => $xmlMeta,
            'conflicts' => $conflicts,
            'warnings'  => $warnings,
            'rows'      => $validatedRows,
        ];
    }
}
