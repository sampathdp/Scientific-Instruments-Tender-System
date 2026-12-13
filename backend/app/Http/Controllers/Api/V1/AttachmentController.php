<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Services\ActivityLogger;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * Supporting documents for business records. Files are stored on the private local disk
 * (storage/app/private), never in the public web root, and are only streamed to users who hold
 * the view permission of the owning module.
 */
class AttachmentController extends Controller
{
    /** attachable type => [view permission, manage permission] */
    private const TYPES = [
        'customer' => ['customers.view', 'customers.manage'],
        'supplier' => ['suppliers.view', 'suppliers.manage'],
        'product' => ['products.view', 'products.manage'],
        'tender' => ['tenders.view', 'tenders.manage'],
        'quotation' => ['quotations.view', 'quotations.manage'],
        'purchase_order' => ['purchase_orders.view', 'purchase_orders.manage'],
        'supplier_quotation' => ['purchasing.view', 'purchasing.manage'],
        'supplier_purchase_order' => ['purchasing.view', 'purchasing.manage'],
        'goods_receipt' => ['inventory.view', 'inventory.receive'],
        'supplier_invoice' => ['purchasing.view', 'supplier_payments.manage'],
        'delivery' => ['deliveries.view', 'deliveries.manage'],
        'invoice' => ['invoices.view', 'invoices.manage'],
        'payment' => ['payments.view', 'payments.manage'],
    ];

    private const MIMES = 'pdf,jpg,jpeg,png,webp,doc,docx,xls,xlsx,csv,txt';

    public function index(Request $request, string $type, string $id): JsonResponse
    {
        $owner = $this->owner($request, $type, $id, 0);

        return response()->json(['data' => $owner->attachments()->with('uploader:id,name')->get()]);
    }

    public function store(Request $request, string $type, string $id, ActivityLogger $audit): JsonResponse
    {
        $owner = $this->owner($request, $type, $id, 1);
        $v = $request->validate([
            'file' => ['required', 'file', 'max:10240', 'mimes:'.self::MIMES],
            'category' => ['nullable', 'string', 'max:50', 'alpha_dash'],
        ]);
        $file = $v['file'];
        $path = $file->store("attachments/{$type}/{$owner->getKey()}", 'local');
        $attachment = $owner->attachments()->create([
            'category' => $v['category'] ?? 'supporting',
            'original_name' => mb_substr(basename($file->getClientOriginalName()), 0, 200),
            'disk' => 'local',
            'path' => $path,
            'mime_type' => $file->getMimeType() ?? 'application/octet-stream',
            'size' => $file->getSize(),
            'uploaded_by' => $request->user()->id,
        ]);
        $audit->log('document_uploaded', $type, $owner, "Uploaded {$attachment->original_name}");

        return response()->json(['data' => $attachment->load('uploader:id,name')], 201);
    }

    public function download(Request $request, Attachment $attachment)
    {
        $this->owner($request, $attachment->attachable_type, $attachment->attachable_id, 0);
        abort_unless(Storage::disk($attachment->disk)->exists($attachment->path), 404);

        return Storage::disk($attachment->disk)->download($attachment->path, $attachment->original_name, [
            'Content-Type' => $attachment->mime_type, 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function destroy(Request $request, Attachment $attachment, ActivityLogger $audit): JsonResponse
    {
        $owner = $this->owner($request, $attachment->attachable_type, $attachment->attachable_id, 1);
        Storage::disk($attachment->disk)->delete($attachment->path);
        $attachment->delete();
        $audit->log('document_deleted', $attachment->attachable_type, $owner, "Deleted {$attachment->original_name}");

        return response()->json(['message' => 'Document deleted.']);
    }

    private function owner(Request $request, string $type, string $id, int $level): Model
    {
        abort_unless(isset(self::TYPES[$type]), 404);
        abort_unless($request->user()->hasPermission(self::TYPES[$type][$level]), 403);
        $class = Relation::getMorphedModel($type);

        return $class::query()->findOrFail($id);
    }
}
