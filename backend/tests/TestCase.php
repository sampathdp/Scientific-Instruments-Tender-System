<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Behave like the SPA: Sanctum treats requests from the frontend origin as stateful (session + CSRF).
        $this->withHeader('Referer', config('app.frontend_url').'/');
    }
}
