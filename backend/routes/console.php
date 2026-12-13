<?php

use Illuminate\Support\Facades\Schedule;

// Run `php artisan schedule:work` (dev) or a cron calling `schedule:run` every minute (prod).
Schedule::command('medicore:scan')->hourly()->withoutOverlapping();
