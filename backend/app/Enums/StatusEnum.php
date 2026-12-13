<?php

namespace App\Enums;

/**
 * Shared behaviour for workflow status enums.
 * Each enum defines its allowed transitions; services must call assertCanTransitionTo()
 * so the backend, not the UI, is the authority on valid workflow moves.
 */
trait StatusEnum
{
    public function label(): string
    {
        return ucwords(str_replace('_', ' ', $this->value));
    }

    /** @return array<int, self> */
    abstract public function allowedTransitions(): array;

    public function canTransitionTo(self $to): bool
    {
        return in_array($to, $this->allowedTransitions(), true);
    }

    public function assertCanTransitionTo(self $to): void
    {
        if (! $this->canTransitionTo($to)) {
            throw new \App\Exceptions\BusinessRuleException(
                sprintf('Status cannot change from "%s" to "%s".', $this->label(), $to->label())
            );
        }
    }

    /** @return array<int, array{value: string, label: string}> */
    public static function options(): array
    {
        return array_map(fn (self $c) => ['value' => $c->value, 'label' => $c->label()], self::cases());
    }
}
