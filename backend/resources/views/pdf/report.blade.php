@extends('pdf.layout')
@section('meta')
    Period: {{ $report['filters']['from'] }} to {{ $report['filters']['to'] }}
@endsection
@section('content')
<table class="items">
    <thead><tr>@foreach($report['columns'] as $c)<th class="{{ in_array($c['type'], ['money','number','percent']) ? 'r' : '' }}">{{ $c['label'] }}</th>@endforeach</tr></thead>
    <tbody>
    @forelse($report['rows'] as $row)
        <tr>@foreach($report['columns'] as $c)
            @php($v = $row[$c['key']] ?? null)
            <td class="{{ in_array($c['type'], ['money','number','percent']) ? 'r' : '' }}">
                @if($v === null) – @elseif($c['type'] === 'money') {{ number_format((float) $v, 2) }} @elseif($c['type'] === 'percent') {{ $v }}% @elseif($c['type'] === 'status') {{ ucwords(str_replace('_', ' ', $v)) }} @else {{ $v }} @endif
            </td>
        @endforeach</tr>
    @empty
        <tr><td colspan="{{ count($report['columns']) }}" class="c muted">No records for the selected filters.</td></tr>
    @endforelse
    </tbody>
</table>
<div class="section"><h4>Summary</h4>
<table class="items" style="width:55%">
    @foreach($report['summary'] as $s)
        <tr><td>{{ $s['label'] }}</td><td class="r"><b>@if($s['type'] === 'money') LKR {{ number_format((float) $s['value'], 2) }} @elseif($s['type'] === 'percent') {{ $s['value'] }}% @else {{ $s['value'] }} @endif</b></td></tr>
    @endforeach
</table></div>
@if(!empty($report['definitions']))
<div class="section"><h4>Definitions</h4><div class="terms">@foreach($report['definitions'] as $d)• {{ $d }}<br>@endforeach</div></div>
@endif
@endsection
