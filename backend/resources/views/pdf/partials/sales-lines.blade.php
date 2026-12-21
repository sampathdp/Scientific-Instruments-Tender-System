<table class="items">
    <thead><tr>
        <th style="width:4%">#</th><th style="width:12%">Code</th><th>Description</th>
        <th class="r" style="width:7%">Qty</th><th style="width:6%">Unit</th><th class="r" style="width:12%">Unit Price</th>
        <th class="r" style="width:7%">Disc %</th><th class="r" style="width:7%">Tax %</th><th class="r" style="width:13%">Amount</th>
    </tr></thead>
    <tbody>
    @php
        // Sub-items follow their main line. Single-price items show "Price included" on sub-items;
        // separately priced items show the sum of their sub-items on the heading line.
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
        <tr @if($parent) style="font-size:9px"@endif>
            <td>{{ $parent ? "" : $n }}</td>
            <td @if($parent) style="padding-left:12px"@endif>{{ $item->item_code }}</td>
            <td @if($parent) style="padding-left:14px"@endif>@if($parent)<span class="muted">&ndash;</span> @endif{!! nl2br(e($item->description)) !!} @if($item->item_type === "service")<span class="muted small">(service)</span>@endif</td>
            <td class="r">{{ rtrim(rtrim(number_format((float) $item->quantity, 2), "0"), ".") }}</td>
            <td>{{ $item->unit }}</td>
            @if($included)
                <td class="r muted" colspan="3">Price included</td>
                <td class="r muted">Included</td>
            @elseif($heading)
                <td class="r muted" colspan="3">Sum of items below</td>
                <td class="r">{{ number_format($amount, 2) }}</td>
            @else
                <td class="r">{{ number_format((float) $item->unit_price, 2) }}</td>
                <td class="r">{{ (float) $item->discount_percent ? number_format((float) $item->discount_percent, 2) : "–" }}</td>
                <td class="r">{{ (float) $item->tax_rate ? rtrim(rtrim(number_format((float) $item->tax_rate, 2), "0"), ".") : "–" }}</td>
                <td class="r">{{ number_format($amount, 2) }}</td>
            @endif
        </tr>
    @endforeach
    </tbody>
</table>
<table class="totals">
    <tr><td>Subtotal</td><td class="r">{{ number_format((float) $doc->subtotal, 2) }}</td></tr>
    @if((float) $doc->discount_total)<tr><td>Discount @if((float) $doc->discount_percent)(incl. {{ (float) $doc->discount_percent }}% overall)@endif</td><td class="r">({{ number_format((float) $doc->discount_total, 2) }})</td></tr>@endif
    <tr><td>Tax</td><td class="r">{{ number_format((float) $doc->tax_total, 2) }}</td></tr>
    <tr class="grand"><td>Total ({{ $currency ?? 'LKR' }})</td><td class="r">{{ number_format((float) $doc->total, 2) }}</td></tr>
</table>
