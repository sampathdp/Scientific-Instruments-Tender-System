<?php

use App\Models\ActivityLog;
use App\Models\User;
use Database\Seeders\FoundationSeeder;

it('logs in with valid demo credentials and returns the user with permissions', function () {
    $this->get('/sanctum/csrf-cookie');
    $response = $this->postJson('/api/v1/auth/login', ['email' => 'finance@medicore.demo', 'password' => FoundationSeeder::PASSWORD]);

    $response->assertOk()->assertJsonPath('data.email', 'finance@medicore.demo');
    expect($response->json('data.permissions'))->toContain('invoices.issue')->not->toContain('users.manage');
    expect($response->json('data'))->not->toHaveKey('password');
});

it('rejects a wrong password without revealing which field was wrong', function () {
    $this->postJson('/api/v1/auth/login', ['email' => 'finance@medicore.demo', 'password' => 'wrong-password'])
        ->assertStatus(422)
        ->assertJsonValidationErrors('email');
});

it('refuses login for a deactivated user', function () {
    User::query()->where('email', 'sales@medicore.demo')->update(['is_active' => false]);

    $this->postJson('/api/v1/auth/login', ['email' => 'sales@medicore.demo', 'password' => FoundationSeeder::PASSWORD])
        ->assertStatus(422);
});

it('never writes passwords or tokens into the activity log', function () {
    $this->postJson('/api/v1/auth/login', ['email' => 'admin@medicore.demo', 'password' => FoundationSeeder::PASSWORD])->assertOk();

    $all = ActivityLog::query()->get()->toJson();
    expect($all)->not->toContain(FoundationSeeder::PASSWORD);
});

it('requires authentication for protected endpoints', function () {
    $this->getJson('/api/v1/dashboard')->assertUnauthorized();
    $this->getJson('/api/v1/invoices')->assertUnauthorized();
    // Without an Accept header the API must still answer 401 JSON, never a redirect or a 500.
    $this->get('/api/v1/auth/me')->assertUnauthorized()->assertJson(['message' => 'Unauthenticated.']);
});

it('enforces role permissions on the backend', function (string $who, string $method, string $uri, int $status) {
    actingAsDemo($who);
    $this->json($method, $uri)->assertStatus($status);
})->with([
    'sales cannot list users' => ['sales', 'GET', '/api/v1/users', 403],
    'sales cannot see business profitability' => ['sales', 'GET', '/api/v1/reports/business-profitability', 403],
    'sales cannot record payments' => ['sales', 'POST', '/api/v1/payments', 403],
    'purchasing cannot issue invoices' => ['purchasing', 'GET', '/api/v1/invoices', 403],
    'operations cannot manage settings' => ['operations', 'PUT', '/api/v1/settings', 403],
    'finance can view invoices' => ['finance', 'GET', '/api/v1/invoices', 200],
    'management can view profitability' => ['manager', 'GET', '/api/v1/reports/business-profitability', 200],
    'admin can list users' => ['admin', 'GET', '/api/v1/users', 200],
]);

it('returns JSON error bodies for forbidden requests', function () {
    actingAsDemo('sales');
    $this->getJson('/api/v1/reports/business-profitability')
        ->assertForbidden()
        ->assertJsonStructure(['message'])
        ->assertJsonMissingPath('trace');
});

it('prevents an admin from deactivating their own account', function () {
    $admin = actingAsDemo('admin');
    $this->putJson("/api/v1/users/{$admin->id}", ['is_active' => false])->assertStatus(422);
    expect($admin->fresh()->is_active)->toBeTrue();
});

it('refuses to seed the demo accounts in production unless explicitly allowed', function () {
    app()->detectEnvironment(fn () => 'production');
    try {
        expect(fn () => (new \Database\Seeders\DatabaseSeeder)->run())->toThrow(RuntimeException::class, 'Refusing to seed');
    } finally {
        app()->detectEnvironment(fn () => 'testing');
    }
});
