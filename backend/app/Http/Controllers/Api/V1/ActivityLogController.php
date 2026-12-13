<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\BaseResource;
use App\Models\ActivityLog;
use App\Support\ListQuery;
use Illuminate\Http\Request;

class ActivityLogController extends Controller
{
    public function index(Request $request)
    {
        $q = ActivityLog::query()->with('user:id,name');
        if ($request->filled('subject_id')) {
            $q->where('subject_id', $request->query('subject_id'));
        }

        return BaseResource::collection(ListQuery::apply($q, $request, ['action', 'subject_label', 'description', 'user.name'],
            ['module' => 'module', 'user_id' => 'user_id', 'action' => 'action', 'date_from' => 'created_at', 'date_to' => 'created_at'], ['created_at']));
    }
}
