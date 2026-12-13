@extends('pdf.layout')
@section('meta')
    No: <b>{{ $doc->number }}</b><br>
    PO: {{ $doc->purchaseOrder->number }} (Cust. PO {{ $doc->purchaseOrder->customer_po_number }})<br>
    @if($doc->dispatched_date) Dispatched: {{ $doc->dispatched_date->format('d M Y') }}<br>@endif
    @if($doc->delivered_date) Delivered: {{ $doc->delivered_date->format('d M Y') }}<br>@endif
    Status: <span class="badge">{{ $doc->status->label() }}</span>
@endsection
@section('content')
<table class="grid"><tr>
    <td style="padding-right:8px"><div class="box"><div class="label">Deliver To</div><b>{{ $doc->customer->name }}</b><br>{!! nl2br(e($doc->delivery_address)) !!}</div></td>
    <td style="padding-left:8px"><div class="box"><div class="label">Transport</div>Vehicle: {{ $doc->vehicle_no ?: '–' }}<br>Driver: {{ $doc->driver_name ?: '–' }}<br>Installation required: {{ $doc->requires_installation ? 'Yes' : 'No' }}</div></td>
</tr></table>
<table class="items">
    <thead><tr><th>#</th><th>Code</th><th>Description</th><th>Serial / Batch</th><th class="r">Qty Dispatched</th><th class="r">Qty Received</th></tr></thead>
    <tbody>
    @foreach($doc->items as $i => $item)
        <tr><td>{{ $i + 1 }}</td><td>{{ $item->product?->sku ?? $item->service?->code }}</td><td>{{ $item->description }}</td>
            <td class="small">{{ $item->serials->pluck('serial_number')->join(', ') ?: ($item->batch_number ?: '–') }}</td>
            <td class="r">{{ (float) $item->quantity }}</td><td class="r">{{ $item->delivered_quantity !== null ? (float) $item->delivered_quantity : '' }}</td></tr>
    @endforeach
    </tbody>
</table>
@if($doc->notes)<div class="section"><h4>Notes</h4><div class="terms">{{ $doc->notes }}</div></div>@endif
<div class="section"><h4>Received in good condition</h4>
    Name: {{ $doc->recipient_name ?: '______________________________' }} &nbsp;&nbsp; Designation: {{ $doc->recipient_designation ?: '____________________' }}
</div>
<table class="sign"><tr>
    <td><div class="line">Dispatched by</div></td><td><div class="line">Driver</div></td><td><div class="line">Recipient Signature &amp; Official Stamp</div></td>
</tr></table>
@endsection
