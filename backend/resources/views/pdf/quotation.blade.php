@php
    $fmt = fn ($v) => number_format((float) $v, 2);
    $qty = fn ($v) => rtrim(rtrim(number_format((float) $v, 2), '0'), '.');
    $items = $doc->items;
    $byId = $items->keyBy('id');

    // Header table values (fall back to sensible derived values when not entered).
    $firstProduct = $items->first(fn ($i) => $i->product)?->product;
    $make = $doc->make ?: trim(implode(' / ', array_filter([$firstProduct?->manufacturer ?: $firstProduct?->brand])));
    $validityDays = $doc->quotation_date && $doc->expiry_date ? $doc->quotation_date->diffInDays($doc->expiry_date) : null;

    // Totals: template shows totals excluding VAT, VAT, then including VAT.
    $exVat = (float) $doc->subtotal - (float) $doc->discount_total;
    $rates = $items->filter(fn ($i) => (float) $i->tax_rate > 0)->pluck('tax_rate')->map(fn ($r) => (float) $r)->unique()->values();
    $vatLabel = $rates->count() === 1 ? 'VAT '.rtrim(rtrim(number_format($rates[0], 2), '0'), '.').'%' : 'VAT';
    $cur = $doc->currency ?: 'LKR';
@endphp
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>{{ $doc->displayNumber() }}</title>
<style>
    @page { margin: 34px 40px 60px 40px; }
    body { font-family: 'DejaVu Serif', 'DejaVu Sans', serif; font-size: 10px; color: #111; }
    h1 { text-align: center; font-size: 14px; margin: 0 0 2px 0; }
    .sub { text-align: center; font-size: 8.5px; color: #444; line-height: 1.5; margin-bottom: 6px; }
    .dateline { text-align: right; font-weight: bold; font-size: 10px; margin: 6px 0 4px 0; }
    .to { font-size: 9.5px; margin-bottom: 6px; line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; }
    table.info { margin-bottom: 10px; }
    table.info td { border: 1px solid #333; padding: 7px 8px; vertical-align: middle; }
    table.info td.k { width: 17%; font-weight: bold; }
    table.items th { border: 1px solid #333; padding: 8px 5px; font-weight: bold; text-align: center; font-size: 9.5px; }
    table.items td { border: 1px solid #333; padding: 6px 6px; vertical-align: top; }
    table.items td.nb { border-top: 0; }
    table.items td.sp { border-top: 0; padding-top: 2px; line-height: 1.6; }
    .c { text-align: center; } .r { text-align: right; } .b { font-weight: bold; }
    table.items tr.total td { border: 1px solid #333; font-weight: bold; padding: 6px 8px; }
    .section { margin-top: 14px; }
    .section h4 { font-size: 9.5px; margin: 0 0 4px 0; }
    .terms { font-size: 8.5px; line-height: 1.5; white-space: pre-line; }
    .sign { margin-top: 36px; width: 100%; }
    .sign td { width: 33%; text-align: center; font-size: 9px; padding: 0 12px; }
    .sign .line { border-top: 1px solid #555; padding-top: 4px; margin-top: 30px; }
    .footer { position: fixed; bottom: -40px; left: 0; right: 0; text-align: center; font-size: 7.5px; color: #888; }
</style>
</head>
<body>
<h1>{{ $company->company_name }}</h1>
<div class="sub">
    {!! nl2br(e($company->address)) !!}<br>
    @if($company->phone)Tel: {{ $company->phone }}@endif @if($company->email) · {{ $company->email }}@endif
</div>
<div class="dateline">Date: {{ $doc->quotation_date->format('d.m.Y') }}</div>
<div class="to">
    <b>Quotation No:</b> {{ $doc->displayNumber() }}
    @if($doc->tender) &nbsp;·&nbsp; <b>Tender Ref:</b> {{ $doc->tender->reference_no }}@endif<br>
    <b>To:</b> {{ $doc->customer->name }}@if($doc->customer->billing_address), {{ str_replace(["\r\n", "\n"], ', ', $doc->customer->billing_address) }}@endif
    @if($doc->contact)<br><b>Attn:</b> {{ $doc->contact->name }}@if($doc->contact->designation), {{ $doc->contact->designation }}@endif @endif
</div>

<table class="info">
    <tr><td class="k">Make</td><td>{{ $make ?: '–' }}</td></tr>
    <tr><td class="k">Validity</td><td>{{ $validityDays !== null ? $validityDays.' Days' : '–' }}</td></tr>
    <tr><td class="k">Availability</td><td>{{ $doc->availability ?: '–' }}</td></tr>
    <tr><td class="k">Warranty</td><td>{{ $doc->warranty ?: '–' }}</td></tr>
    <tr><td class="k">VAT No</td><td>{{ $company->vat_no ?: '–' }}</td></tr>
</table>

<table class="items">
    <thead><tr>
        <th style="width:5%">No</th><th style="width:15%">Model</th><th>Item &amp; Description</th>
        <th style="width:6%">Qty</th><th style="width:16%">Unit Price<br>({{ $cur === 'LKR' ? 'Rs' : $cur }})</th><th style="width:16%">Total Price<br>({{ $cur === 'LKR' ? 'Rs' : $cur }})</th>
    </tr></thead>
    <tbody>
    @php $n = 0; @endphp
    @foreach($items as $item)
        @php
            $parent = $item->parent_id ? $byId->get($item->parent_id) : null;
            $included = $parent && $parent->pricing_mode !== 'itemized';
            $heading = ! $parent && $item->pricing_mode === 'itemized' && $items->contains('parent_id', $item->id);
            if (! $parent) { $n++; }
            $net = fn ($i) => (float) $i->line_subtotal - (float) $i->discount_amount;
            $total = $heading ? $items->where('parent_id', $item->id)->sum($net) : $net($item);
            $model = $item->product?->model ?: $item->item_code;
            $lines = preg_split('/\r\n|\r|\n/', trim((string) $item->description));
            $title = array_shift($lines);
            $spec = array_values(array_filter(array_map('trim', $lines), fn ($l) => $l !== ''));
        @endphp
        <tr>
            <td class="c" @if($spec) rowspan="2" @endif>{{ $parent ? '' : $n }}</td>
            <td @if($parent) style="padding-left:6px" @endif>{{ $model }}</td>
            <td class="b">{{ $title }}</td>
            <td class="c">{{ $qty($item->quantity) }}</td>
            @if($included)
                <td class="c b" colspan="2">Included</td>
            @elseif($heading)
                <td class="c" @if($spec) rowspan="2" @endif></td>
                <td class="r b" @if($spec) rowspan="2" @endif>{{ $fmt($total) }}</td>
            @else
                <td class="r b" @if($spec) rowspan="2" @endif>{{ $fmt($item->unit_price) }}</td>
                <td class="r b" @if($spec) rowspan="2" @endif>{{ $fmt($total) }}</td>
            @endif
        </tr>
        @if($spec)
        <tr>
            <td class="sp" colspan="3" style="border-left:1px solid #333">
                @foreach($spec as $s){{ $s }}<br>@endforeach
            </td>
            @if($included)<td class="sp" colspan="2"></td>@endif
        </tr>
        @endif
    @endforeach
    @if((float) $doc->discount_total)
        <tr class="total"><td colspan="5" class="r">Discount</td><td class="r">({{ $fmt($doc->discount_total) }})</td></tr>
    @endif
    <tr class="total"><td colspan="5" class="r">Grand Total Excluding VAT</td><td class="r">{{ $fmt($exVat) }}</td></tr>
    <tr class="total"><td colspan="5" class="r">{{ $vatLabel }}</td><td class="r">{{ $fmt($doc->tax_total) }}</td></tr>
    <tr class="total"><td colspan="5" class="r">Grand Total Including VAT</td><td class="r">{{ $fmt($doc->total) }}</td></tr>
    </tbody>
</table>

@if($doc->terms)
<div class="section"><h4>Terms &amp; Conditions</h4><div class="terms">{{ $doc->terms }}</div></div>
@endif

<table class="sign"><tr>
    <td></td><td></td>
    <td><div class="line">Authorised Signature<br>{{ $company->company_name }}</div></td>
</tr></table>

<div class="footer">Generated {{ now($tz)->format('d M Y H:i') }} ({{ $tz }}) · Demonstration system – fictional data, no legal standing.</div>
</body>
</html>
