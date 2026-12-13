<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\BusinessRuleException;
use App\Http\Controllers\Controller;
use App\Http\Requests\UserRequest;
use App\Http\Resources\UserResource;
use App\Models\ActivityLog;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Support\ListQuery;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class UserController extends Controller
{
    public function __construct(private ActivityLogger $audit) {}

    public function index(Request $request)
    {
        return UserResource::collection(ListQuery::apply(User::query()->with('role'), $request,
            ['name', 'email', 'designation'], ['role_id' => 'role_id', 'is_active' => 'is_active'], ['name', 'email', 'last_login_at', 'created_at'], 'name', 'asc'));
    }

    public function show(User $user): JsonResponse
    {
        return response()->json(['data' => [
            'user' => new UserResource($user->load('role')),
            'activity' => ActivityLog::where('user_id', $user->id)->latest('created_at')->limit(25)->get(['id', 'action', 'module', 'subject_label', 'description', 'ip_address', 'created_at']),
        ]]);
    }

    public function store(UserRequest $request): JsonResponse
    {
        $user = User::create($request->validated());
        $this->audit->log('created', 'users', $user, "User {$user->email} created", ['role_id' => $user->role_id]);

        return (new UserResource($user->load('role')))->response()->setStatusCode(201);
    }

    public function update(UserRequest $request, User $user): UserResource
    {
        $data = $request->validated();
        if (empty($data['password'])) {
            unset($data['password']);
        }
        if ($user->id === $request->user()->id && (array_key_exists('is_active', $data) && ! $data['is_active'] || isset($data['role_id']) && (int) $data['role_id'] !== $user->role_id)) {
            throw new BusinessRuleException('You cannot deactivate yourself or change your own role.');
        }
        $user->fill($data);
        $changes = $this->audit->diff($user);
        $user->save();
        if (isset($changes['is_active']) && ! $user->is_active) {
            DB::table('sessions')->where('user_id', $user->id)->delete(); // force sign-out
        }
        $this->audit->log('updated', 'users', $user, isset($changes['password']) ? 'Password reset' : null, $changes);

        return new UserResource($user->load('role'));
    }
}
