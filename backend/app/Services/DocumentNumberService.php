<?php

namespace App\Services;

use App\Models\DocumentSequence;
use Illuminate\Support\Facades\DB;

/**
 * Transaction-safe business document numbering (e.g. QUO-2026-0001).
 * The sequence row is locked FOR UPDATE, so concurrent requests serialise;
 * unique indexes on each document's `number` column are the final guard.
 */
class DocumentNumberService
{
    public const DEFAULTS = [
        'quotation' => 'QUO',
        'tender' => 'TEN',
        'purchase_order' => 'PO',
        'purchase_request' => 'PR',
        'supplier_quotation' => 'SQ',
        'supplier_purchase_order' => 'SPO',
        'goods_receipt' => 'GRN',
        'supplier_invoice' => 'SINV',
        'supplier_payment' => 'SPAY',
        'delivery' => 'DN',
        'invoice' => 'INV',
        'credit_note' => 'CN',
        'payment' => 'PAY',
    ];

    public function next(string $type, ?int $year = null): string
    {
        $year ??= (int) now(config('app.display_timezone'))->format('Y');

        return DB::transaction(function () use ($type, $year) {
            $seq = DocumentSequence::query()
                ->where('document_type', $type)
                ->where('year', $year)
                ->lockForUpdate()
                ->first();

            if (! $seq) {
                $template = DocumentSequence::query()->where('document_type', $type)->orderByDesc('year')->first();
                DocumentSequence::query()->insertOrIgnore([
                    'document_type' => $type,
                    'prefix' => $template->prefix ?? (self::DEFAULTS[$type] ?? strtoupper($type)),
                    'year' => $year,
                    'next_number' => 1,
                    'padding' => $template->padding ?? 4,
                    'format' => $template->format ?? '{prefix}-{year}-{number}',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $seq = DocumentSequence::query()
                    ->where('document_type', $type)->where('year', $year)->lockForUpdate()->firstOrFail();
            }

            $number = strtr($seq->format, [
                '{prefix}' => $seq->prefix,
                '{year}' => (string) $year,
                '{number}' => str_pad((string) $seq->next_number, $seq->padding, '0', STR_PAD_LEFT),
            ]);

            $seq->increment('next_number');

            return $number;
        });
    }
}
