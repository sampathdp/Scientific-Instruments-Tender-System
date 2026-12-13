<table class="items">
    <thead><tr>
        <th style="width:4%">#</th><th style="width:12%">Code</th><th>Description</th>
        <th class="r" style="width:7%">Qty</th><th style="width:6%">Unit</th><th class="r" style="width:12%">Unit Price</th>
        <th class="r" style="width:7%">Disc %</th><th class="r" style="width:7%">Tax %</th><th class="r" style="width:13%">Amount</th>
    </tr></thead>
    <tbody>
    @foreach($items as $i => $item)
        <tr>
            <td>{{ $i + 1 }}</td>
            <td>{{ $item->item_code }}</td>
            <td>{{ $item->description }} @if($item->item_type === 'service')<span class="muted small">(service)</span>@endif</td>
            <td class="r">{{ rtrim(rtrim(number_format((float) $item->quantity, 2), '0'), '.') }}</td>
            <td>{{ $item->unit }}</td>
            <td class="r">{{ number_format((float) $item->unit_price, 2) }}</td>
            <td class="r">{{ (float) $item->discount_percent ? number_format((float) $item->discount_percent, 2) : '–' }}</td>
            <td class="r">{{ (float) $item->tax_rate ? rtrim(rtrim(number_format((float) $item->tax_rate, 2), '0'), '.') : '–' }}</td>
            <td class="r">{{ number_format((float) $item->line_total, 2) }}</td>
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
