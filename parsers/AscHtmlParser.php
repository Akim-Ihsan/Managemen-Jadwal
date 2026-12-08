<?php
/**
 * GEGER TIMETABLE - aSc TimeTables HTML Parser Adapter
 * Mengurai tabel HTML hasil ekspor aSc TimeTables menggunakan DOMDocument & DOMXPath.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/helpers.php';

class AscHtmlParser
{
    /**
     * Parse HTML export file into normalized timetable rows.
     *
     * @return array<int, array<string, mixed>>
     */
    public function parse(string $filePath): array
    {
        $raw = file_get_contents($filePath);
        if ($raw === false || trim($raw) === '') {
            throw new RuntimeException('File HTML kosong atau tidak dapat dibaca.');
        }

        $dom = new DOMDocument();
        $prev = libxml_use_internal_errors(true);
        $dom->loadHTML('<?xml encoding="UTF-8">' . $raw, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);

        $xpath = new DOMXPath($dom);
        $tables = $xpath->query('//table');
        if (!$tables || $tables->length === 0) {
            throw new RuntimeException('Tidak ditemukan elemen <table> pada file HTML aSc TimeTables.');
        }

        $rows = [];
        $line = 0;

        foreach ($tables as $table) {
            $trList = $xpath->query('.//tr', $table);
            if (!$trList || $trList->length < 2) {
                continue;
            }

            // Inspect header cells
            $headers = [];
            $headerCells = $xpath->query('./th|./td', $trList->item(0));
            if ($headerCells) {
                foreach ($headerCells as $hc) {
                    $headers[] = strtolower(trim(preg_replace('/\s+/', ' ', $hc->textContent) ?? ''));
                }
            }

            $map = $this->mapColumns($headers);

            for ($i = 1; $i < $trList->length; $i++) {
                $cells = $xpath->query('./td|./th', $trList->item($i));
                if (!$cells || $cells->length < 5) {
                    continue;
                }
                $vals = [];
                foreach ($cells as $cell) {
                    $vals[] = trim(preg_replace('/\s+/', ' ', $cell->textContent) ?? '');
                }

                $classCode = $vals[$map['class']] ?? '';
                $subjectCode = $vals[$map['subject']] ?? '';
                if ($classCode === '' && $subjectCode === '') {
                    continue;
                }

                $line++;
                $rows[] = [
                    'row_num'      => $line,
                    'day_of_week'  => normalize_day_of_week($vals[$map['day']] ?? '1'),
                    'period'       => max(1, (int)preg_replace('/\D+/', '', $vals[$map['period']] ?? '1')),
                    'class_code'   => $classCode,
                    'subject_code' => $subjectCode,
                    'subject_name' => $subjectCode,
                    'teacher_code' => $vals[$map['teacher']] ?? '',
                    'teacher_name' => $vals[$map['teacher']] ?? '',
                    'room_code'    => $vals[$map['room']] ?? '',
                    'notes'        => $vals[$map['notes']] ?? '',
                ];
            }
        }

        return $rows;
    }

    private function mapColumns(array $headers): array
    {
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

        return [
            'day'     => $find(['hari', 'day'], 0),
            'period'  => $find(['jam', 'period', 'slot'], 1),
            'class'   => $find(['kelas', 'class', 'rombel'], 2),
            'subject' => $find(['mapel', 'subject', 'pelajaran'], 3),
            'teacher' => $find(['guru', 'teacher', 'pengajar'], 4),
            'room'    => $find(['ruang', 'room', 'classroom', 'lab'], 5),
            'notes'   => $find(['catatan', 'note', 'keterangan'], 6),
        ];
    }
}
