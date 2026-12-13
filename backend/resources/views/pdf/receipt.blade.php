@extends('pdf.layout')
@section('meta')
    Receipt No: <b>{{ $doc->number }}</b><br>
    Date: {{ $doc->payment_date->format('d M Y') }}<br>
    Method: {{ $doc->method->label() }}
@endsection
@section('content')
<table class="grid"><tr>
    <td style="padding-right:8px"><div class="box"><div class="label">Received From</div><b>{{ $doc->customer->name }}</b></div></td>
    <td style="padding-left:8px"><div class="box"><div class="label">Amount Received</div><span style="font-size:16px;font-weight:bold;color:#0f2a4a">LKR {{ number_format((float) $doc->amount, 2) }}</span><br>
        @if($doc->bank_reference) Reference: {{ $doc->bank_reference }}<br>@endif
        @if($doc->cheque_no) Cheque No: {{ $doc->cheque_no }} ({{ $doc->bank_name }})@endif
    </div></td>
</tr></table>
<div class="section"><h4>Applied to invoices</h4></div>
<table class="items">
    <thead><tr><th>Invoice</th><th>Invoice Date</th><th class="r">Invoice Total</th><th class="r">Amount Applied</th><th class="r">Balance After</th></tr></thead>
    <tbody>
    @foreach($doc->allocations as $a)
        <tr><td>{{ $a->invoice->number }}</td><td>{{ $a->invoice->invoice_date->format('d M Y') }}</td><td class="r">{{ number_format((float) $a->invoice->total, 2) }}</td>
            <td class="r">{{ number_format((float) $a->amount, 2) }}</td><td class="r">{{ number_format((float) $a->invoice->outstanding(), 2) }}</td></tr>
    @endforeach
    </tbody>
</table>
@if((float) $doc->amount > (float) $doc->allocated_amount)
<p class="muted">Unallocated balance: LKR {{ number_format((float) $doc->amount - (float) $doc->allocated_amount, 2) }}</p>
@endif
<table class="sign"><tr><td></td><td></td><td><div class="line">Received by {{ $doc->receiver?->name }}<br>{{ $company->company_name }}</div></td></tr></table>
@endsection
