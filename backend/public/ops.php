<?php

/**
 * Deployment operations endpoint for hosting without SSH (called by .github/workflows/deploy.yml).
 *
 *   POST /backend/ops.php?action=<name>      header  X-Ops-Token: <OPS_TOKEN from the server .env>
 *
 *   fix-storage   create the storage/ and bootstrap/cache folders Laravel needs and make them writable
 *   reset         clear config, route, view, event and application caches, reset OPcache
 *   migrate       run only the listed migration files          body: paths=database/migrations/a.php,...
 *   migrate-all   run every pending migration
 *   seed          first install only: roles, permissions, company settings, tax rates, numbering,
 *                 locations (FoundationSeeder, never the demo data); refused once any user exists
 *   create-admin  first install only: create the super administrator   body: email, name, password
 *                 (password >= 12 characters); refused once any user exists
 *
 * Security: the endpoint is disabled unless OPS_TOKEN in the server .env is at least 40 characters.
 * The token is accepted from the X-Ops-Token header only (never the URL), compared in constant time,
 * and every response to a wrong token or a non-POST request is the same 403. Delete this file from the
 * server (and the repository) if you do not want remote migrations.
 *
 * Paths below that start with the app-root marker are rewritten by the deploy workflow, because on the
 * server this folder is not next to the Laravel app. Keep them in exactly this form.
 */

declare(strict_types=1);

header('Content-Type: application/json');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

function ops_respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function ops_forbidden(): never
{
    sleep(1); // slows down token guessing
    ops_respond(403, ['error' => 'forbidden']);
}

require __DIR__.'/../vendor/autoload.php';

// The token is read straight from the .env file: when the configuration is cached, Laravel does not load
// .env into the environment at all, and authentication must not depend on the state of the caches.
$env = Dotenv\Dotenv::createArrayBacked(__DIR__.'/../')->safeLoad();
$expected = (string) ($env['OPS_TOKEN'] ?? '');
$given = (string) ($_SERVER['HTTP_X_OPS_TOKEN'] ?? '');

if (strlen($expected) < 40) {
    ops_respond(503, ['error' => 'ops endpoint disabled: set OPS_TOKEN (>= 40 characters) in the server .env']);
}
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || $given === '' || ! hash_equals($expected, $given)) {
    ops_forbidden();
}

$action = (string) ($_GET['action'] ?? '');
$actions = ['fix-storage', 'reset', 'migrate', 'migrate-all', 'seed', 'create-admin'];
if (! in_array($action, $actions, true)) {
    ops_respond(400, ['error' => 'unknown action', 'actions' => $actions]);
}

set_time_limit(600);
ignore_user_abort(true);

try {
    $app = require_once __DIR__.'/../bootstrap/app.php';
    $kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
    $kernel->bootstrap();

    Illuminate\Support\Facades\Log::info('ops.php', ['action' => $action, 'ip' => $_SERVER['REMOTE_ADDR'] ?? null]);

    $artisan = static function (string $command, array $options = []) use ($kernel): array {
        $code = $kernel->call($command, $options);
        $output = trim($kernel->output());
        if ($code !== 0) {
            ops_respond(500, ['error' => "{$command} failed", 'output' => $output]);
        }

        return ['ok' => true, 'output' => $output];
    };

    switch ($action) {
        case 'fix-storage':
            $dirs = [
                'storage/app/private', 'storage/app/public',
                'storage/framework/cache/data', 'storage/framework/sessions', 'storage/framework/views',
                'storage/logs', 'bootstrap/cache',
            ];
            $report = [];
            foreach ($dirs as $dir) {
                $path = base_path($dir);
                if (! is_dir($path)) {
                    @mkdir($path, 0775, true);
                }
                @chmod($path, 0775);
                $report[$dir] = is_dir($path) && is_writable($path);
            }
            $failed = array_keys(array_filter($report, static fn (bool $ok): bool => ! $ok));
            if ($failed !== []) {
                ops_respond(500, ['error' => 'not writable: '.implode(', ', $failed), 'directories' => $report]);
            }
            ops_respond(200, ['ok' => true, 'directories' => $report]);

        case 'reset':
            // File-based caches first: they must be cleared even when the database cache store is unusable.
            $out = [];
            foreach (['config:clear', 'route:clear', 'view:clear', 'event:clear'] as $command) {
                $out[$command] = $artisan($command)['output'];
            }
            if (function_exists('opcache_reset')) {
                @opcache_reset();
            }
            // The application cache may live in the database, which has no tables before the first migration.
            $out['cache:clear'] = $artisan('cache:clear')['output'];
            ops_respond(200, ['ok' => true, 'output' => $out]);

        case 'migrate':
            $paths = array_values(array_filter(array_map('trim', explode(',', (string) ($_POST['paths'] ?? '')))));
            if ($paths === []) {
                ops_respond(400, ['error' => 'paths is required (comma-separated database/migrations/*.php)']);
            }
            foreach ($paths as $path) {
                if (preg_match('#^database/migrations/[A-Za-z0-9_]+\.php$#', $path) !== 1 || ! is_file(base_path($path))) {
                    ops_respond(400, ['error' => 'invalid or missing migration file', 'path' => $path]);
                }
            }
            sort($paths);
            ops_respond(200, $artisan('migrate', ['--force' => true, '--path' => $paths]) + ['paths' => $paths]);

        case 'migrate-all':
            ops_respond(200, $artisan('migrate', ['--force' => true]));

        case 'seed':
            if (App\Models\User::withTrashed()->exists()) {
                ops_respond(409, ['error' => 'refusing to seed: users already exist (first install only)']);
            }
            ops_respond(200, $artisan('db:seed', ['--class' => Database\Seeders\FoundationSeeder::class, '--force' => true]));

        case 'create-admin':
            if (App\Models\User::withTrashed()->exists()) {
                ops_respond(409, ['error' => 'refusing to create an administrator: users already exist (first install only)']);
            }
            $email = strtolower(trim((string) ($_POST['email'] ?? '')));
            $name = trim((string) ($_POST['name'] ?? ''));
            $password = (string) ($_POST['password'] ?? '');
            if (filter_var($email, FILTER_VALIDATE_EMAIL) === false || $name === '' || mb_strlen($name) > 255) {
                ops_respond(422, ['error' => 'a valid email and a name are required']);
            }
            if (mb_strlen($password) < 12) {
                ops_respond(422, ['error' => 'password must be at least 12 characters']);
            }
            $roleId = App\Models\Role::query()->where('slug', App\Models\Role::SUPER_ADMIN)->value('id');
            if ($roleId === null) {
                ops_respond(409, ['error' => 'super administrator role missing: run the seed action first']);
            }
            App\Models\User::query()->create([
                'name' => $name, 'email' => $email, 'password' => $password, 'role_id' => $roleId, 'is_active' => true,
            ]);
            ops_respond(200, ['ok' => true, 'created' => $email]);
    }
} catch (Throwable $e) {
    // Never echo request data; the message of a failed migration or query is what the operator needs.
    ops_respond(500, ['error' => get_class($e).': '.mb_substr($e->getMessage(), 0, 800)]);
}
