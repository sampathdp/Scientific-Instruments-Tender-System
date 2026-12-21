<?php

namespace App\Services;

use App\Models\CompanySetting;
use App\Models\Delivery;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\SupplierPurchaseOrder;
use Barryvdh\DomPDF\Facade\Pdf;
use Symfony\Component\HttpFoundation\Response;

/**
 * Renders business documents to PDF (DomPDF, synchronous – documents are small).
 * Streams inline for preview/print, or as attachment with ?download=1.
 */
class PdfService
{
    public function quotation(Quotation $q, bool $download = false): Response
    {
        $q->load('customer', 'contact', 'tender', 'salesperson', 'items.product');

        return $this->render('pdf.quotation', ['doc' => $q, 'title' => 'QUOTATION'], $q->displayNumber(), $download);
    }

    public function purchaseOrder(PurchaseOrder $po, bool $download = false): Response
    {
        $po->load('customer', 'quotation', 'tender', 'items', 'deliveries', 'invoices');

        return $this->render('pdf.purchase-order', ['doc' => $po, 'title' => 'PURCHASE ORDER SUMMARY'], $po->number, $download);
    }

    public function supplierPurchaseOrder(SupplierPurchaseOrder $spo, bool $download = false): Response
    {
        $spo->load('supplier', 'items.product', 'location');

        return $this->render('pdf.supplier-po', ['doc' => $spo, 'title' => 'PURCHASE ORDER'], $spo->number, $download);
    }

    public function deliveryNote(Delivery $d, bool $download = false): Response
    {
        $d->load('customer', 'purchaseOrder', 'items.product', 'items.service', 'items.serials', 'installations');

        return $this->render('pdf.delivery-note', ['doc' => $d, 'title' => 'DELIVERY NOTE'], $d->number, $download);
    }

    public function invoice(Invoice $i, bool $download = false): Response
    {
        $i->load('customer', 'purchaseOrder', 'items', 'allocations.payment', 'creditNotes');
        $title = $i->status->value === 'draft' ? 'DRAFT INVOICE' : 'TAX INVOICE';

        return $this->render('pdf.invoice', ['doc' => $i, 'title' => $title], $i->number, $download);
    }

    public function receipt(Payment $p, bool $download = false): Response
    {
        $p->load('customer', 'allocations.invoice', 'receiver');

        return $this->render('pdf.receipt', ['doc' => $p, 'title' => 'PAYMENT RECEIPT'], $p->number, $download);
    }

    public function report(array $report): Response
    {
        $landscape = count($report['columns']) > 6;

        return $this->render('pdf.report', ['report' => $report, 'title' => strtoupper($report['title'])], $report['key'], false, $landscape);
    }

    private function render(string $view, array $data, string $name, bool $download, bool $landscape = false): Response
    {
        $data['company'] = CompanySetting::current();
        $data['tz'] = config('app.display_timezone');
        $pdf = Pdf::loadView($view, $data)->setPaper('a4', $landscape ? 'landscape' : 'portrait')
            ->setOption(['isRemoteEnabled' => false, 'defaultFont' => 'DejaVu Sans']);
        $file = preg_replace('/[^A-Za-z0-9\-_.]/', '_', $name).'.pdf';

        return $download ? $pdf->download($file) : $pdf->stream($file);
    }
}
