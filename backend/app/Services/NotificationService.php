<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/** In-app notifications. Dedupe keys make scheduled scans idempotent. */
class NotificationService
{
    /** @param iterable<User>|Collection<int, User> $users */
    public function notify(iterable $users, string $type, string $title, string $message, ?string $link = null, string $severity = 'info', ?string $dedupeKey = null): int
    {
        $count = 0;
        foreach ($users as $user) {
            if ($dedupeKey && AppNotification::where('user_id', $user->id)->where('dedupe_key', $dedupeKey)->exists()) {
                continue;
            }
            AppNotification::create([
                'user_id' => $user->id,
                'type' => $type,
                'severity' => $severity,
                'title' => $title,
                'message' => $message,
                'link' => $link,
                'dedupe_key' => $dedupeKey,
            ]);
            $count++;
        }

        return $count;
    }

    /** Active users that hold the given permission (super admins always included). */
    public function usersWithPermission(string $permission): Collection
    {
        return User::query()
            ->where('is_active', true)
            ->whereHas('role', function (Builder $q) use ($permission) {
                $q->where('slug', 'super_admin')
                    ->orWhereHas('permissions', fn (Builder $p) => $p->where('name', $permission));
            })
            ->get();
    }
}
