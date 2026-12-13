<?php

namespace App\Exceptions;

use RuntimeException;

/** Thrown when a request is well-formed but violates a business/workflow rule. Rendered as HTTP 422. */
class BusinessRuleException extends RuntimeException
{
    /** @param array<string, array<int, string>> $errors */
    public function __construct(string $message, private array $errors = [])
    {
        parent::__construct($message);
    }

    /** @return array<string, array<int, string>> */
    public function errors(): array
    {
        return $this->errors;
    }
}
