@extends('pdf.layout')
@section('meta')
    No: <b>{{ $doc->displayNumber() }}</b><br>
    Date: {{ $doc->quotation_date->format('d M Y') }}<br>
    Valid until: {{ $doc->expiry_date->format('d M Y') }}<br>
    @if($doc->tender) Tender Ref: {{ $doc->tender->reference_no }}<br>@endif
    Status: <span class="badge">{{ $doc->status->label() }}</span>
@endsection
@section('content')
<table class="grid"><tr>
    <td style="padding-right:8px"><div class="box">
        <div class="label">Quotation To</div>
        <b>{{ $doc->customer->name }}</b><br>
        {!! nl2br(e($doc->customer->billing_address)) !!}
        @if($doc->contact)<br>Attn: {{ $doc->contact->name }}@if($doc->contact->designation), {{ $doc->contact->designation }}@endif @endif
    </div></td>
    <td style="padding-left:8px"><div class="box">
        <div class="label">Details</div>
        Prepared by: {{ $doc->salesperson?->name }}<br>
        Currency: {{ $doc->currency }}<br>
        @if($doc->submission_deadline) Submission deadline: {{ $doc->submission_deadline->setTimezone($tz)->format('d M Y H:i') }}<br>@endif
        @if($doc->tender) Tender: {{ $doc->tender->title }} @endif
    </div></td>
</tr></table>
@include('pdf.partials.sales-lines', ['items' => $doc->items, 'currency' => $doc->currency])
@if($doc->terms)
<div class="section"><h4>Terms &amp; Conditions</h4><div class="terms">{{ $doc->terms }}</div></div>
@endif
<table class="sign"><tr>
    <td></td><td></td>
    <td><div class="line">Authorised Signature<br>{{ $company->company_name }}</div></td>
</tr></table>
@endsection
