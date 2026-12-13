# Deployment

> Nothing in this repository deploys automatically. Production deployment requires explicit authorisation from
> the system owner.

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
