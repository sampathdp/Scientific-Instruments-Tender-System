<?php

use App\Exceptions\BusinessRuleException;
use App\Http\Middleware\EnsureUserIsActive;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        // Sanctum SPA (cookie) authentication with CSRF protection for the Next.js frontend.
        $middleware->statefulApi();
        $middleware->alias(['active' => EnsureUserIsActive::class]);
        $middleware->throttleApi('api');
        // The API never redirects guests (there is no web login route): it always answers 401 JSON.
        $middleware->redirectGuestsTo(fn (Request $r) => $r->is('api/*') ? null : config('app.frontend_url').'/login');
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->shouldRenderJsonWhen(fn (Request $r) => $r->is('api/*') || $r->expectsJson());

        $exceptions->render(fn (BusinessRuleException $e) => response()->json([
            'message' => $e->getMessage(),
            'errors' => $e->errors() ?: (object) [],
        ], 422));

        $exceptions->render(function (NotFoundHttpException $e, Request $r) {
            if ($r->is('api/*') && $e->getPrevious() instanceof ModelNotFoundException) {
                return response()->json(['message' => 'Record not found.'], 404);
            }
        });

        $exceptions->render(function (HttpException $e, Request $r) {
            if ($r->is("api/*") && $e->getStatusCode() === 403 && ! $e instanceof AccessDeniedHttpException) {
                return response()->json(['message' => $e->getMessage() ?: 'You do not have permission to perform this action.'], 403);
            }
        });

        $exceptions->render(function (AccessDeniedHttpException|AuthorizationException $e, Request $r) {
            if ($r->is('api/*')) {
                return response()->json(['message' => 'You do not have permission to perform this action.'], 403);
            }
        });
    })->create();
