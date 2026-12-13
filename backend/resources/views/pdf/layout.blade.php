<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>{{ $title }}</title>
<style>
    @page { margin: 28px 32px 60px 32px; }
    body { font-family: 'DejaVu Sans', sans-serif; font-size: 9.5px; color: #1e293b; }
    .watermark { position: fixed; top: 38%; left: 8%; font-size: 90px; color: #0f2a4a; opacity: 0.05; transform: rotate(-30deg); letter-spacing: 12px; }
    .header { border-bottom: 3px solid #0f2a4a; padding-bottom: 10px; margin-bottom: 14px; }
    .header table { width: 100%; }
    .brand { font-size: 17px; font-weight: bold; color: #0f2a4a; }
    .brand-sub { color: #64748b; font-size: 8.5px; line-height: 1.5; }
    .doc-title { text-align: right; font-size: 18px; font-weight: bold; color: #0e7490; letter-spacing: 1px; }
    .doc-meta { text-align: right; font-size: 9px; color: #334155; line-height: 1.6; }
    .demo { display: inline-block; background: #fef3c7; color: #92400e; font-size: 7.5px; padding: 2px 6px; border-radius: 3px; font-weight: bold; }
    .grid { width: 100%; margin-bottom: 12px; }
    .grid td { vertical-align: top; width: 50%; }
    .box { border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 10px; background: #f8fafc; }
    .label { font-size: 7.5px; text-transform: uppercase; color: #64748b; letter-spacing: .6px; margin-bottom: 3px; }
    table.items { width: 100%; border-collapse: collapse; margin-top: 6px; }
    table.items th { background: #0f2a4a; color: #fff; font-size: 8px; text-transform: uppercase; padding: 6px 5px; text-align: left; letter-spacing: .4px; }
    table.items td { padding: 6px 5px; border-bottom: 1px solid #e2e8f0; }
    table.items tr:nth-child(even) td { background: #f8fafc; }
    .r { text-align: right; } .c { text-align: center; }
    .muted { color: #64748b; } .small { font-size: 8px; }
    table.totals { width: 42%; margin-left: 58%; border-collapse: collapse; margin-top: 8px; }
    table.totals td { padding: 4px 6px; }
    table.totals tr.grand td { border-top: 2px solid #0f2a4a; font-weight: bold; font-size: 11px; color: #0f2a4a; }
    .section { margin-top: 14px; }
    .section h4 { font-size: 9px; text-transform: uppercase; color: #0e7490; margin: 0 0 4px 0; letter-spacing: .6px; }
    .terms { font-size: 8.5px; color: #334155; white-space: pre-line; line-height: 1.5; }
    .sign { width: 100%; margin-top: 36px; }
    .sign td { width: 33%; padding: 0 12px; text-align: center; font-size: 8.5px; color: #475569; }
    .sign .line { border-top: 1px solid #94a3b8; padding-top: 4px; margin-top: 30px; }
    .footer { position: fixed; bottom: -40px; left: 0; right: 0; text-align: center; font-size: 7.5px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 5px; }
    .badge { display: inline-block; padding: 1px 6px; border-radius: 8px; background: #e0f2fe; color: #075985; font-size: 8px; font-weight: bold; text-transform: uppercase; }
</style>
</head>
<body>
<div class="watermark">DEMO</div>
<div class="header">
    <table><tr>
        <td>
            <div class="brand">{{ $company->company_name }}</div>
            <div class="brand-sub">
                {!! nl2br(e($company->address)) !!}<br>
                Tel: {{ $company->phone }} · {{ $company->email }}<br>
                @if($company->vat_no) VAT Reg. No: {{ $company->vat_no }} · @endif Reg. No: {{ $company->registration_no }}
            </div>
        </td>
        <td>
            <div class="doc-title">{{ $title }}</div>
            <div class="doc-meta">@yield('meta')</div>
            <div style="text-align:right;margin-top:4px"><span class="demo">DEMO ENVIRONMENT – FICTIONAL DATA</span></div>
        </td>
    </tr></table>
</div>
@yield('content')
<div class="footer">{{ $company->company_name }} · Generated {{ now($tz)->format('d M Y H:i') }} ({{ $tz }}) · This document was produced by a demonstration system and has no legal standing.</div>
</body>
</html>
