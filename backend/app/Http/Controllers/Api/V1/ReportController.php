<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\PdfService;
use App\Services\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function __construct(private ReportService $reports) {}

    public function index(Request $request): JsonResponse
    {
        $u = $request->user();

        return response()->json(['data' => collect(ReportService::REPORTS)->map(fn ($r, $k) => [
            'key' => $k, 'title' => $r[0], 'financial' => $r[1] === 'reports.financial', 'allowed' => $u->hasPermission($r[1]),
        ])->values()]);
    }

    public function show(Request $request, string $key): JsonResponse
    {
        return response()->json(['data' => $this->run($request, $key)]);
    }

    public function csv(Request $request, string $key): StreamedResponse
    {
        $report = $this->run($request, $key);

        return response()->streamDownload(function () use ($report) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // UTF-8 BOM for Excel
            fputcsv($out, [$report['title']]);
            fputcsv($out, ['Period', $report['filters']['from'].' to '.$report['filters']['to']]);
            fputcsv($out, []);
            fputcsv($out, array_column($report['columns'], 'label'));
            foreach ($report['rows'] as $row) {
                fputcsv($out, array_map(fn ($c) => $this->csvSafe($row[$c['key']] ?? ''), $report['columns']));
            }
            fputcsv($out, []);
            foreach ($report['summary'] as $s) {
                fputcsv($out, [$s['label'], $s['value']]);
            }
            fclose($out);
        }, "{$key}-".now()->format('Ymd-His').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function pdf(Request $request, string $key, PdfService $pdf)
    {
        return $pdf->report($this->run($request, $key));
    }

    private function run(Request $request, string $key): array
    {
        abort_unless(isset(ReportService::REPORTS[$key]), 404);
        abort_unless($request->user()->hasPermission(ReportService::REPORTS[$key][1]), 403);
        $filters = $request->validate([
            'from' => ['nullable', 'date'], 'to' => ['nullable', 'date', 'after_or_equal:from'],
            'customer_id' => ['nullable', 'string'], 'supplier_id' => ['nullable', 'string'], 'salesperson_id' => ['nullable', 'string'],
            'product_id' => ['nullable', 'string'], 'status' => ['nullable', 'string', 'max:40'], 'institution_type' => ['nullable', 'string', 'max:40'],
        ]);

        return $this->reports->run($key, array_filter($filters, fn ($v) => $v !== null && $v !== ''));
    }

    /** Neutralise spreadsheet formula injection. */
    private function csvSafe(mixed $v): mixed
    {
        return is_string($v) && $v !== '' && in_array($v[0], ['=', '+', '-', '@'], true) && ! is_numeric($v) ? "'".$v : $v;
    }
}
