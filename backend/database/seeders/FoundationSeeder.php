<?php

namespace Database\Seeders;

use App\Models\CompanySetting;
use App\Models\DocumentSequence;
use App\Models\InventoryLocation;
use App\Models\Permission;
use App\Models\Role;
use App\Models\TaxRate;
use App\Models\User;
use App\Services\DocumentNumberService;
use Illuminate\Database\Seeder;

/**
 * Roles, permissions, company settings, tax rates, numbering and locations.
 * Required by both the demo dataset and the automated tests.
 */
class FoundationSeeder extends Seeder
{
    public const PASSWORD = 'Admin@123';

    public function run(): void
    {
        foreach (config('permissions.permissions') as $module => $perms) {
            foreach ($perms as $name => $desc) {
                Permission::updateOrCreate(['name' => $name], ['module' => $module, 'description' => $desc]);
            }
        }
        foreach (config('permissions.roles') as $slug => $def) {
            $role = Role::updateOrCreate(['slug' => $slug], ['name' => $def['name'], 'description' => $def['description'], 'is_system' => true]);
            $ids = $def['permissions'] === ['*'] ? Permission::pluck('id') : Permission::whereIn('name', $def['permissions'])->pluck('id');
            $role->permissions()->sync($ids);
        }

        CompanySetting::query()->updateOrCreate(['id' => 1], [
            'company_name' => 'MediCore Medical Solutions (Pvt) Ltd',
            'legal_name' => 'MediCore Medical Solutions (Private) Limited',
            'registration_no' => 'PV 00281734',
            'vat_no' => '114928374-7000',
            'address' => "No. 218, Baseline Road\nColombo 09, Sri Lanka",
            'phone' => '+94 11 268 4410',
            'email' => 'sales@medicore.demo',
            'website' => 'www.medicore.demo',
            'currency' => 'LKR',
            'timezone' => 'Asia/Colombo',
            'bank_details' => "Bank: Ceylon Commercial Bank PLC (demo)\nA/C Name: MediCore Medical Solutions (Pvt) Ltd\nA/C No: 1002 4471 8832 · Branch: Borella",
            'quotation_terms' => "1. Prices are quoted in Sri Lankan Rupees and include delivery within Sri Lanka.\n2. Delivery: 4-6 weeks from receipt of a confirmed purchase order, subject to prior sale.\n3. Warranty: 12 months comprehensive warranty on equipment from the date of installation.\n4. Payment: 30 days from the date of invoice.\n5. Installation, commissioning and user training are included where stated.",
            'invoice_terms' => "Payment due within the agreed credit period. Please quote the invoice number on all remittances.\nCheques to be drawn in favour of MediCore Medical Solutions (Pvt) Ltd.",
            'default_payment_terms_days' => 30,
            'default_quotation_validity_days' => 60,
            'allow_negative_stock' => false,
            'notification_rules' => CompanySetting::DEFAULT_RULES,
        ]);
        CompanySetting::flush();

        TaxRate::query()->updateOrCreate(['code' => 'VAT18'], ['name' => 'VAT', 'rate' => 18, 'is_default' => true, 'is_active' => true]);
        TaxRate::query()->updateOrCreate(['code' => 'EXEMPT'], ['name' => 'VAT Exempt', 'rate' => 0, 'is_default' => false, 'is_active' => true]);

        $year = (int) now(config('app.display_timezone'))->format('Y');
        foreach (DocumentNumberService::DEFAULTS as $type => $prefix) {
            DocumentSequence::query()->firstOrCreate(['document_type' => $type, 'year' => $year], ['prefix' => $prefix, 'next_number' => 1, 'padding' => 4]);
        }

        InventoryLocation::query()->updateOrCreate(['code' => 'WH-CMB'], ['name' => 'Colombo Main Warehouse', 'address' => "No. 41, Kelanitissa Road\nColombo 14", 'is_default' => true]);
        InventoryLocation::query()->updateOrCreate(['code' => 'WH-KDY'], ['name' => 'Kandy Regional Store', 'address' => "No. 12, Peradeniya Road\nKandy", 'is_default' => false]);
    }

    /** @return array<string, User> */
    public static function demoUsers(): array
    {
        $defs = [
            'admin' => ['Super Administrator', 'admin@medicore.demo', 'Ruwan Jayasinghe', 'System Administrator', Role::SUPER_ADMIN],
            'manager' => ['Management', 'manager@medicore.demo', 'Dilani Wickramasinghe', 'Managing Director', Role::MANAGEMENT],
            'sales' => ['Salesperson', 'sales@medicore.demo', 'Kasun Perera', 'Senior Sales Executive', Role::SALES],
            'sales2' => ['Salesperson', 'nimali@medicore.demo', 'Nimali Fernando', 'Sales Executive', Role::SALES],
            'finance' => ['Finance Officer', 'finance@medicore.demo', 'Chamari Silva', 'Finance Officer', Role::FINANCE],
            'purchasing' => ['Purchasing Officer', 'purchasing@medicore.demo', 'Tharindu Bandara', 'Procurement Officer', Role::PURCHASING],
            'operations' => ['Operations Officer', 'operations@medicore.demo', 'Saman Kumara', 'Logistics & Installation Lead', Role::OPERATIONS],
        ];
        $users = [];
        foreach ($defs as $key => [$_, $email, $name, $designation, $slug]) {
            $users[$key] = User::query()->updateOrCreate(['email' => $email], [
                'name' => $name, 'designation' => $designation, 'password' => self::PASSWORD,
                'role_id' => Role::where('slug', $slug)->value('id'), 'is_active' => true, 'phone' => '+94 77 '.random_int(100, 999).' '.random_int(1000, 9999),
            ]);
        }

        return $users;
    }
}
