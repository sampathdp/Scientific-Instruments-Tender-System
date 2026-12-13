<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\ActivityLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function __construct(private ActivityLogger $audit) {}

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::guard('web')->attempt($credentials + ['is_active' => true], $request->boolean('remember'))) {
            throw ValidationException::withMessages(['email' => ['These credentials do not match an active account.']]);
        }
        $request->session()->regenerate();

        $user = Auth::user();
        $user->forceFill(['last_login_at' => now(), 'last_login_ip' => $request->ip()])->save();
        $this->audit->log('login', 'auth', $user, 'User signed in');

        return response()->json(['data' => $this->profile($user)]);
    }

    public function logout(Request $request): JsonResponse
    {
        if ($user = $request->user()) {
            $this->audit->log('logout', 'auth', $user, 'User signed out');
        }
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['message' => 'Signed out.']);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->profile($request->user())]);
    }

    private function profile($user): array
    {
        $user->loadMissing('role');

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'designation' => $user->designation,
            'role' => ['slug' => $user->role->slug, 'name' => $user->role->name],
            'permissions' => $user->isSuperAdmin()
                ? \App\Models\Permission::query()->pluck('name')->all()
                : $user->permissionNames(),
            'unread_notifications' => $user->appNotifications()->whereNull('read_at')->count(),
        ];
    }
}
