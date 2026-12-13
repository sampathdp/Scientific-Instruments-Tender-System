<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\PaymentRequest;
use App\Http\Resources\BaseResource;
use App\Models\Payment;
use App\Services\PaymentService;
use App\Services\PdfService;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    public function index(Request $request)
    {
        $q = Payment::query()->with('customer:id,name', 'receiver:id,name')->withCount('allocations');

        return BaseResource::collection(ListQuery::apply($q, $request, ['number', 'bank_reference', 'cheque_no', 'customer.name'],
            ['customer_id' => 'customer_id', 'method' => 'method', 'date_from' => 'payment_date', 'date_to' => 'payment_date'],
            ['number', 'payment_date', 'amount', 'created_at'], 'payment_date'));
    }

    public function show(Payment $payment): JsonResponse
    {
        return response()->json(['data' => $payment->load('customer:id,name,code', 'receiver:id,name', 'allocations.invoice:id,number,invoice_date,total,paid_amount,credited_amount,status', 'attachments')]);
    }

    public function store(PaymentRequest $request, PaymentService $payments): JsonResponse
    {
        return response()->json(['data' => $payments->record($request->validated())->load('allocations.invoice:id,number')], 201);
    }

    public function receipt(Request $request, Payment $payment, PdfService $pdf)
    {
        return $pdf->receipt($payment, $request->boolean('download'));
    }
}
