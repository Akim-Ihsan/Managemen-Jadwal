<?php
/**
 * GEGER TIMETABLE - aSc TimeTables XLSX Parser Adapter (Pure PHP 8.x, Zero Composer)
 * Membaca workbook Excel (.xlsx) langsung menggunakan ZipArchive + SimpleXML agar berjalan
 * di shared hosting tanpa perintah terminal maupun pustaka eksternal.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/helpers.php';

class AscXlsxParser
{
    /**
     * Parse XLSX worksheet 1 into normalized timetable rows.
     *
     * @return array<int, array<string, mixed>>
     */
    public function parse(string $filePath): array
    {
        if (!class_exists('ZipArchive')) {
            throw new RuntimeException('Ekstensi PHP ZipArchive tidak aktif pada hosting ini.');
        }

        $zip = new ZipArchive();
        if ($zip->open($filePath) !== true) {
            throw new RuntimeException('File XLSX tidak valid atau rusak.');
        }

        $sharedStrings = [];
        $ssXml = $zip->getFromName('xl/sharedStrings.xml');
        if ($ssXml !== false && !preg_match('/<!(?:DOCTYPE|ENTITY)\b/i', $ssXml)) {
            $ss = simplexml_load_string($ssXml, SimpleXMLElement::class, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
            if ($ss instanceof SimpleXMLElement) {
                foreach ($ss->si as $si) {
                    if (isset($si->t)) {
                        $sharedStrings[] = (string)$si->t;
                    } else {
                        $text = '';
                        foreach ($si->r as $run) {
                            $text .= (string)$run->t;
                        }
                        $sharedStrings[] = $text;
                    }
                }
            }
        }

        $sheetXml = $zip->getFromName('xl/worksheets/sheet1.xml');
        $zip->close();

        if ($sheetXml === false) {
            throw new RuntimeException('Worksheet pertama (sheet1.xml) tidak ditemukan dalam arsip XLSX.');
        }
        if (preg_match('/<!(?:DOCTYPE|ENTITY)\b/i', $sheetXml)) {
            throw new RuntimeException('Konten XML dalam XLSX ditolak demi keamanan.');
        }

        $sheet = simplexml_load_string($sheetXml, SimpleXMLElement::class, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        if (!$sheet instanceof SimpleXMLElement || !isset($sheet->sheetData->row)) {
            throw new RuntimeException('Gagal mengurai struktur sheet XLSX.');
        }

        $matrix = [];
        foreach ($sheet->sheetData->row as $rowNode) {
            $rowVals = [];
            foreach ($rowNode->c as $cell) {
                $ref = (string)$cell['r'];
                $colIdx = $this->colRefToIndex($ref);
                $type = (string)$cell['t'];
                $val = '';
                if ($type === 's') {
                    $idx = (int)$cell->v;
                    $val = $sharedStrings[$idx] ?? '';
                } elseif ($type === 'inlineStr') {
                    $val = (string)($cell->is->t ?? '');
                } else {
                    $val = (string)($cell->v ?? '');
                }
                $rowVals[$colIdx] = trim($val);
            }
            if (!empty($rowVals)) {
                $maxCol = max(array_keys($rowVals));
                $filled = [];
                for ($c = 0; $c <= $maxCol; $c++) {
                    $filled[] = $rowVals[$c] ?? '';
                }
                $matrix[] = $filled;
            }
        }

        if (count($matrix) < 2) {
            return [];
        }

        $headers = array_map(static fn($h): string => strtolower(trim((string)$h)), $matrix[0]);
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
        for ($r = 1; $r < count($matrix); $r++) {
            $data = $matrix[$r];
            if (count(array_filter($data, static fn($v) => trim((string)$v) !== '')) === 0) {
                continue;
            }
            $rows[] = [
                'row_num'      => $r + 1,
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

        return $rows;
    }

    private function colRefToIndex(string $cellRef): int
    {
        $letters = preg_replace('/[^A-Z]/', '', strtoupper($cellRef)) ?? 'A';
        $index = 0;
        $len = strlen($letters);
        for ($i = 0; $i < $len; $i++) {
            $index = $index * 26 + (ord($letters[$i]) - ord('A') + 1);
        }
        return max(0, $index - 1);
    }
}
