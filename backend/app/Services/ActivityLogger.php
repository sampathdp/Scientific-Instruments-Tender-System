<?php

namespace App\Services;

use App\Models\ActivityLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Request;

/** Writes the audit trail. Sensitive attributes are always stripped. */
class ActivityLogger
{
    private const REDACTED = ['password', 'remember_token', 'token', 'api_token', 'current_password', 'password_confirmation'];

    public function log(string $action, string $module, ?Model $subject = null, ?string $description = null, array $changes = [], ?string $label = null): ActivityLog
    {
        return ActivityLog::create([
            'user_id' => Auth::id(),
            'action' => $action,
            'module' => $module,
            'subject_type' => $subject?->getMorphClass(),
            'subject_id' => $subject?->getKey(),
            'subject_label' => $label ?? $this->labelFor($subject),
            'description' => $description,
            'changes' => $changes ? $this->sanitize($changes) : null,
            'ip_address' => Request::ip(),
            'user_agent' => substr((string) Request::userAgent(), 0, 250),
        ]);
    }

    /** Diff of dirty attributes for an update, old → new. Call before save(). */
    public function diff(Model $model): array
    {
        $changes = [];
        foreach ($model->getDirty() as $key => $new) {
            if (in_array($key, ['updated_at', 'created_at'], true)) {
                continue;
            }
            $changes[$key] = ['old' => $model->getOriginal($key), 'new' => $new];
        }

        return $changes;
    }

    private function sanitize(array $changes): array
    {
        $clean = Arr::except($changes, self::REDACTED);
        array_walk_recursive($clean, function (&$value) {
            if ($value instanceof \BackedEnum) {
                $value = $value->value;
            } elseif ($value instanceof \DateTimeInterface) {
                $value = $value->format(DATE_ATOM);
            }
        });

        return $clean;
    }

    private function labelFor(?Model $subject): ?string
    {
        if (! $subject) {
            return null;
        }

        return $subject->getAttribute('number')
            ?? $subject->getAttribute('sku')
            ?? $subject->getAttribute('code')
            ?? $subject->getAttribute('name')
            ?? $subject->getAttribute('email');
    }
}
