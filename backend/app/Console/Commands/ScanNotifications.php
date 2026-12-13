<?php

namespace App\Console\Commands;

use App\Services\NotificationScanner;
use Illuminate\Console\Command;

class ScanNotifications extends Command
{
    protected $signature = 'medicore:scan';

    protected $description = 'Expire quotations, flag overdue invoices and raise deadline / low-stock notifications';

    public function handle(NotificationScanner $scanner): int
    {
        foreach ($scanner->run() as $k => $v) {
            $this->line(str_pad($k, 28).$v);
        }

        return self::SUCCESS;
    }
}
