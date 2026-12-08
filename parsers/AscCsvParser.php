<?php
/**
 * GEGER TIMETABLE - aSc TimeTables CSV Parser Adapter
 * Mendukung delimiter koma (,) maupun titik koma (;), pembersihan UTF-8 BOM, dan pemetaan kolom fleksibel.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/helpers.php';

class AscCsvParser
{
    /**
     * Parse CSV file into normalized timetable rows.
     *
     * @return array<int, array<string, mixed>>
     */
    public function parse(string $filePath): array
    {
        $handle = fopen($filePath, 'rb');
        if ($handle === false) {
            throw new RuntimeException('File CSV tidak dapat dibuka.');
        }

        $firstLine = fgets($handle);
        if ($firstLine === false) {
            fclose($handle);
            throw new RuntimeException('File CSV kosong.');
        }

        // Remove UTF-8 BOM if present
        $firstLine = preg_replace('/^\xEF\xBB\xBF/', '', $firstLine) ?? $firstLine;
        $delimiter = (substr_count($firstLine, ';') > substr_count($firstLine, ',')) ? ';' : ',';
        rewind($handle);

        $headerRaw = fgetcsv($handle, 0, $delimiter, '"', '\\');
        if (!is_array($headerRaw) || count($headerRaw) < 4) {
            fclose($handle);
            throw new RuntimeException('Header CSV tidak valid. Minimal kolom: Hari, Jam, Kelas, Mapel, Guru, Ruangan.');
        }

        $headers = array_map(
            static fn($h): string => strtolower(trim(preg_replace('/^\xEF\xBB\xBF/', '', (string)$h) ?? '')),
            $headerRaw
        );

        $find = static function (array $candidates, int $fallback) use ($headers): int {
            foreach ($headers as $idx => $h) {
                foreach ($candidates as $cand) {
                    if (str_contains($h, $cand)) {
                        return $idx;
                    }
                }
            }
            return $fallback;
        };

        $map = [
            'day'     => $find(['hari', 'day'], 0),
            'period'  => $find(['jam', 'period', 'slot'], 1),
            'class'   => $find(['kelas', 'class', 'rombel'], 2),
            'subject' => $find(['mapel', 'subject', 'pelajaran'], 3),
            'teacher' => $find(['guru', 'teacher', 'pengajar'], 4),
            'room'    => $find(['ruang', 'room', 'classroom', 'lab'], 5),
            'notes'   => $find(['catatan', 'note', 'keterangan'], 6),
        ];

        $rows = [];
        $line = 1;
        while (($data = fgetcsv($handle, 0, $delimiter, '"', '\\')) !== false) {
            $line++;
            if (count(array_filter($data, static fn($v) => trim((string)$v) !== '')) === 0) {
                continue;
            }
            $rows[] = [
                'row_num'      => $line,
                'day_of_week'  => normalize_day_of_week((string)($data[$map['day']] ?? '1')),
                'period'       => max(1, (int)preg_replace('/\D+/', '', (string)($data[$map['period']] ?? '1'))),
                'class_code'   => trim((string)($data[$map['class']] ?? '')),
                'subject_code' => trim((string)($data[$map['subject']] ?? '')),
                'subject_name' => trim((string)($data[$map['subject']] ?? '')),
                'teacher_code' => trim((string)($data[$map['teacher']] ?? '')),
                'teacher_name' => trim((string)($data[$map['teacher']] ?? '')),
                'room_code'    => trim((string)($data[$map['room']] ?? '')),
                'notes'        => trim((string)($data[$map['notes']] ?? '')),
            ];
        }

        fclose($handle);
        return $rows;
    }
}
