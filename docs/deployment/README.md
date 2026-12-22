# Deployment

> Pushing to `main` deploys to production automatically (`.github/workflows/deploy.yml`) once the tests pass.
> Production deployment requires explicit authorisation from the system owner.

## Automated deploy (shared cPanel hosting, FTP only)

One domain, one origin. The frontend is a **static Next.js export** (`STATIC_EXPORT=1`, no Node server); Apache serves
it and routes `/api`, `/sanctum` and `/up` to Laravel through `laravel.php`.

```
<FTP login folder = domain folder>/
  public/        document root: static site, laravel.php, .htaccess
  bms/backend/   Laravel application (outside the document root) and its hand-made .env
```

CI builds one `release.zip`, uploads it next to the document root plus a one-shot installer
(`.github/deploy/_deploy.php`) and calls the installer over HTTPS with `DEPLOY_TOKEN`. The installer unpacks the release,
swaps the code directories, runs `migrate --force`, rebuilds the config/route/event caches and deletes itself and the zip.
Re-running it is safe; `storage/` and `.env` are never touched. The domain's PHP version (MultiPHP Manager, 8.3+) is kept.

* Secrets: `FTP_HOST`, `FTP_USERNAME`, `FTP_PASSWORD`, `DEPLOY_TOKEN` (`openssl rand -hex 32`), `FIRST_ADMIN_PASSWORD` (first install).
* Variables: `SITE_URL`; optional `REMOTE_WEB_DIR` (default `public`), `APP_DIR_REL` (default `../bms/backend`), `FTP_VERIFY_CERT`.
* First install: run the workflow manually with `first_install` and an admin email. It seeds roles/settings (never demo data)
  and creates the super administrator; both refuse to run once a user exists.
* `bms/backend/.env` must exist before the first deploy (`APP_URL` = the site URL, `SANCTUM_STATEFUL_DOMAINS` = the host).
  The config cache bakes it in: after editing it, deploy again or delete `bootstrap/cache/config.php`.
* Dynamic pages (`/customers/[id]` ...) are pre-rendered once with the id `_`; `.htaccess` serves every real id from that
  page and `useRouteParam` (`frontend/src/lib/route-param.ts`) reads the id from the URL. New `[param]` pages must
  follow the same pattern (see any `page.tsx` + `client.tsx` pair).

## Manual deployment (own server)

## Target environment

* PHP 8.3+ (extensions: `pdo_mysql`, `bcmath`, `mbstring`, `gd`, `zip`, `intl`, `fileinfo`), Composer 2
* MySQL 8.4, utf8mb4
* Node.js 20+ for the Next.js server
* A reverse proxy (nginx/Caddy) terminating HTTPS for a single public hostname

## Backend

```bash
cd backend
composer install --no-dev --optimize-autoloader
cp .env.example .env
#   APP_ENV=production, APP_DEBUG=false, APP_URL, FRONTEND_URL=https://bms.example.com
#   DB_* credentials for a least-privilege MySQL user
#   SESSION_SECURE_COOKIE=true, SANCTUM_STATEFUL_DOMAINS=bms.example.com
php artisan key:generate --force
php artisan migrate --force
php artisan config:cache && php artisan route:cache && php artisan view:cache
php artisan storage:link   # only if public product images are required; attachments stay private
```

* Serve `backend/public` with PHP-FPM (or keep Laravel internal and reachable only from the Next.js host).
* Cron: `* * * * * cd /path/backend && php artisan schedule:run >> /dev/null 2>&1` (runs `medicore:scan` hourly).
* Queue worker is optional (no queued jobs are required by the demo): `php artisan queue:work --tries=3`.
* Demo data: `php artisan db:seed --force` is **refused in production** unless `DEMO_SEED_ALLOWED=true`
  is set, because the demo accounts share a published password. Use it only for an isolated demo instance and
  change or disable the demo accounts afterwards.

## Frontend

```bash
cd frontend
npm ci
BACKEND_URL=http://127.0.0.1:8000 npm run build
BACKEND_URL=http://127.0.0.1:8000 npm start -- -p 3000
```

`BACKEND_URL` is read by the Next.js server only (rewrites); do not prefix it with `NEXT_PUBLIC_`. Put the Next.js
server behind the reverse proxy; the browser never needs direct access to Laravel.

## Reverse proxy sketch (nginx)

```nginx
server {
  listen 443 ssl http2;
  server_name bms.example.com;
  # ssl_certificate …;
  location / { proxy_pass http://127.0.0.1:3000; proxy_set_header Host $host; proxy_set_header X-Forwarded-Proto https; }
}
```

## Checklist

- [ ] `APP_DEBUG=false`, unique `APP_KEY`, HTTPS only, `SESSION_SECURE_COOKIE=true`
- [ ] Database backups scheduled and restore tested
- [ ] `storage/` and `bootstrap/cache` writable by the PHP user only
- [ ] Demo accounts removed or passwords changed; real company details entered in Settings
- [ ] `php artisan test` passing on the release build
