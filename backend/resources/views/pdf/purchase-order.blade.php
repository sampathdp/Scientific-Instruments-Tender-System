@extends('pdf.layout')
@section('meta')
    No: <b>{{ $doc->number }}</b><br>
    Customer PO: {{ $doc->customer_po_number }}<br>
    PO Date: {{ $doc->po_date->format('d M Y') }}<br>
    @if($doc->delivery_deadline) Delivery by: {{ $doc->delivery_deadline->format('d M Y') }}<br>@endif
    Status: <span class="badge">{{ $doc->status->label() }}</span>
@endsection
@section('content')
<table class="grid"><tr>
    <td style="padding-right:8px"><div class="box">
        <div class="label">Customer</div><b>{{ $doc->customer->name }}</b><br>{!! nl2br(e($doc->delivery_address)) !!}
    </div></td>
    <td style="padding-left:8px"><div class="box">
        <div class="label">References</div>
        Quotation: {{ $doc->quotation?->displayNumber() ?? '–' }}<br>
        Tender: {{ $doc->tender?->reference_no ?? '–' }}<br>
        Payment terms: {{ $doc->payment_terms_days }} days
    </div></td>
</tr></table>
<table class="items">
    <thead><tr><th>#</th><th>Code</th><th>Description</th><th class="r">Ordered</th><th class="r">Delivered</th><th class="r">Invoiced</th><th class="r">Unit Price</th><th class="r">Amount</th></tr></thead>
    <tbody>
    @php
        $items = $doc->items;
        $byId = $items->keyBy("id");
        $n = 0;
    @endphp
    @foreach($items as $item)
        @php
            $parent = $item->parent_id ? $byId->get($item->parent_id) : null;
            $included = $parent && $parent->pricing_mode !== "itemized";
            $heading = ! $parent && $item->pricing_mode === "itemized" && $items->contains("parent_id", $item->id);
            if (! $parent) { $n++; }
            $amount = $heading ? $items->where("parent_id", $item->id)->sum(fn ($c) => (float) $c->line_total) : (float) $item->line_total;
        @endphp
        <tr @if($parent) style="font-size:9px"@endif><td>{{ $parent ? "" : $n }}</td><td>{{ $item->item_code }}</td>
            <td @if($parent) style="padding-left:14px"@endif>@if($parent)<span class="muted">&ndash;</span> @endif{!! nl2br(e($item->description)) !!}</td>
            <td class="r">{{ (float) $item->quantity }}</td><td class="r">{{ (float) $item->delivered_quantity }}</td><td class="r">{{ (float) $item->invoiced_quantity }}</td>
            @if($included)
                <td class="r muted">Included</td><td class="r muted">Included</td>
            @elseif($heading)
                <td class="r muted">Sum of items below</td><td class="r">{{ number_format($amount, 2) }}</td>
            @else
                <td class="r">{{ number_format((float) $item->unit_price, 2) }}</td><td class="r">{{ number_format($amount, 2) }}</td>
            @endif
        </tr>
    @endforeach
    </tbody>
</table>
<table class="totals">
    <tr><td>Subtotal</td><td class="r">{{ number_format((float) $doc->subtotal, 2) }}</td></tr>
    <tr><td>Discount</td><td class="r">({{ number_format((float) $doc->discount_total, 2) }})</td></tr>
    <tr><td>Tax</td><td class="r">{{ number_format((float) $doc->tax_total, 2) }}</td></tr>
    <tr class="grand"><td>PO Value (LKR)</td><td class="r">{{ number_format((float) $doc->total, 2) }}</td></tr>
</table>
<div class="section"><h4>Deliveries</h4>
    @forelse($doc->deliveries as $d) {{ $d->number }} – {{ $d->status->label() }} @if($d->delivered_date)({{ $d->delivered_date->format('d M Y') }})@endif<br> @empty <span class="muted">None yet</span> @endforelse
</div>
<div class="section"><h4>Invoices</h4>
    @forelse($doc->invoices as $inv) {{ $inv->number }} – LKR {{ number_format((float) $inv->total, 2) }} – {{ $inv->status->label() }}<br> @empty <span class="muted">None yet</span> @endforelse
</div>
@endsection
