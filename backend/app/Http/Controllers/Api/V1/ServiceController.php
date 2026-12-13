<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ServiceRequest;
use App\Http\Resources\BaseResource;
use App\Models\Service;
use App\Services\ActivityLogger;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ServiceController extends Controller
{
    public function __construct(private ActivityLogger $audit) {}

    public function index(Request $request)
    {
        return BaseResource::collection(ListQuery::apply(
            Service::query()->with('category:id,name', 'taxRate:id,name,rate'), $request,
            ['name', 'code'], ['category_id' => 'category_id', 'is_active' => 'is_active'], ['name', 'code', 'selling_price', 'created_at'], 'name', 'asc'));
    }

    public function show(Service $service): JsonResponse
    {
        return response()->json(['data' => $service->load('category', 'taxRate')]);
    }

    public function store(ServiceRequest $request): JsonResponse
    {
        $service = Service::create($request->validated());
        $this->audit->log('created', 'products', $service, "Service {$service->code} created");

        return response()->json(['data' => $service], 201);
    }

    public function update(ServiceRequest $request, Service $service): JsonResponse
    {
        $service->fill($request->validated());
        $changes = $this->audit->diff($service);
        $service->save();
        $this->audit->log('updated', 'products', $service, null, $changes);

        return response()->json(['data' => $service]);
    }

    public function destroy(Service $service): JsonResponse
    {
        $service->update(['is_active' => false]);
        $service->delete();
        $this->audit->log('archived', 'products', $service);

        return response()->json(['message' => 'Service archived.']);
    }
}
