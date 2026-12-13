<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\Role;
use App\Services\ActivityLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RoleController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => [
            'roles' => Role::query()->withCount('users')->with('permissions:id,name')->orderBy('id')->get()
                ->map(fn ($r) => ['id' => $r->id, 'slug' => $r->slug, 'name' => $r->name, 'description' => $r->description, 'users_count' => $r->users_count, 'permissions' => $r->permissions->pluck('name')]),
            'permissions' => Permission::query()->orderBy('module')->orderBy('id')->get(['id', 'name', 'module', 'description'])->groupBy('module'),
        ]]);
    }

    public function updatePermissions(Request $request, Role $role, ActivityLogger $audit): JsonResponse
    {
        abort_if($role->slug === Role::SUPER_ADMIN, 422, 'Super Administrator permissions cannot be changed.');
        $v = $request->validate(['permissions' => ['present', 'array'], 'permissions.*' => ['string', 'exists:permissions,name']]);
        $before = $role->permissions()->pluck('name')->all();
        $role->permissions()->sync(Permission::whereIn('name', $v['permissions'])->pluck('id'));
        $audit->log('permissions_changed', 'users', $role, "Permissions updated for role {$role->name}", [
            'added' => array_values(array_diff($v['permissions'], $before)), 'removed' => array_values(array_diff($before, $v['permissions'])),
        ], $role->name);

        return response()->json(['message' => 'Permissions updated.']);
    }
}
