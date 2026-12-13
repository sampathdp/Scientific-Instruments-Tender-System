@extends('pdf.layout')
@section('meta')
    No: <b>{{ $doc->number }}</b><br>
    Order date: {{ $doc->order_date->format('d M Y') }}<br>
    @if($doc->expected_date) Expected: {{ $doc->expected_date->format('d M Y') }}<br>@endif
    Status: <span class="badge">{{ $doc->status->label() }}</span>
@endsection
@section('content')
<table class="grid"><tr>
    <td style="padding-right:8px"><div class="box"><div class="label">Supplier</div><b>{{ $doc->supplier->name }}</b><br>{!! nl2br(e($doc->supplier->address)) !!}<br>{{ $doc->supplier->phone }} · {{ $doc->supplier->email }}</div></td>
    <td style="padding-left:8px"><div class="box"><div class="label">Deliver To</div><b>{{ $doc->location?->name }}</b><br>{!! nl2br(e($doc->location?->address)) !!}</div></td>
</tr></table>
<table class="items">
    <thead><tr><th>#</th><th>SKU</th><th>Description</th><th class="r">Qty</th><th class="r">Unit Cost</th><th class="r">Tax %</th><th class="r">Amount</th></tr></thead>
    <tbody>
    @foreach($doc->items as $i => $item)
        <tr><td>{{ $i + 1 }}</td><td>{{ $item->product->sku }}</td><td>{{ $item->description ?: $item->product->name }}</td>
            <td class="r">{{ (float) $item->quantity }}</td><td class="r">{{ number_format((float) $item->unit_cost, 2) }}</td>
            <td class="r">{{ (float) $item->tax_rate }}</td><td class="r">{{ number_format((float) $item->line_total, 2) }}</td></tr>
    @endforeach
    </tbody>
</table>
<table class="totals">
    <tr><td>Subtotal</td><td class="r">{{ number_format((float) $doc->subtotal, 2) }}</td></tr>
    <tr><td>Tax</td><td class="r">{{ number_format((float) $doc->tax_total, 2) }}</td></tr>
    <tr class="grand"><td>Total (LKR)</td><td class="r">{{ number_format((float) $doc->total, 2) }}</td></tr>
</table>
@if($doc->notes)<div class="section"><h4>Notes</h4><div class="terms">{{ $doc->notes }}</div></div>@endif
<table class="sign"><tr><td></td><td></td><td><div class="line">Authorised by<br>{{ $company->company_name }}</div></td></tr></table>
@endsection
