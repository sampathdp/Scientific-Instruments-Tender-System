@extends('pdf.layout')
@section('meta')
    No: <b>{{ $doc->number }}</b><br>
    Invoice date: {{ $doc->invoice_date->format('d M Y') }}<br>
    Due date: {{ $doc->due_date->format('d M Y') }}<br>
    @if($doc->purchaseOrder) Customer PO: {{ $doc->purchaseOrder->customer_po_number }}<br>@endif
    Status: <span class="badge">{{ $doc->status->label() }}</span>
@endsection
@section('content')
<table class="grid"><tr>
    <td style="padding-right:8px"><div class="box"><div class="label">Bill To</div><b>{{ $doc->customer->name }}</b><br>{!! nl2br(e($doc->customer->billing_address)) !!}</div></td>
    <td style="padding-left:8px"><div class="box"><div class="label">Payment</div>Terms: {{ $doc->payment_terms_days }} days<br>Our ref: {{ $doc->purchaseOrder?->number }}<br>{!! nl2br(e($company->bank_details)) !!}</div></td>
</tr></table>
@include('pdf.partials.sales-lines', ['items' => $doc->items, 'currency' => 'LKR'])
<table class="totals">
    <tr><td>Paid to date</td><td class="r">{{ number_format((float) $doc->paid_amount, 2) }}</td></tr>
    @if((float) $doc->credited_amount)<tr><td>Credit notes</td><td class="r">{{ number_format((float) $doc->credited_amount, 2) }}</td></tr>@endif
    <tr class="grand"><td>Balance Due</td><td class="r">{{ number_format((float) $doc->outstanding(), 2) }}</td></tr>
</table>
@if($company->invoice_terms)<div class="section"><h4>Terms</h4><div class="terms">{{ $company->invoice_terms }}</div></div>@endif
<table class="sign"><tr><td></td><td></td><td><div class="line">Authorised Signature<br>{{ $company->company_name }}</div></td></tr></table>
@endsection
