<?php

/*
| Permission catalogue and default role grants.
| Super Administrator implicitly holds every permission (see AppServiceProvider Gate::before).
*/

return [
    'permissions' => [
        'dashboard' => ['dashboard.view' => 'View management dashboard'],
        'customers' => ['customers.view' => 'View customers & institutions', 'customers.manage' => 'Create and edit customers'],
        'suppliers' => ['suppliers.view' => 'View suppliers', 'suppliers.manage' => 'Create and edit suppliers'],
        'products' => ['products.view' => 'View products & services', 'products.manage' => 'Create and edit products & services'],
        'tenders' => ['tenders.view' => 'View tenders', 'tenders.manage' => 'Create, edit and progress tenders'],
        'quotations' => [
            'quotations.view' => 'View quotations',
            'quotations.manage' => 'Create, edit, submit and revise quotations',
            'quotations.approve' => 'Approve or reject quotations',
        ],
        'purchase_orders' => [
            'purchase_orders.view' => 'View customer purchase orders',
            'purchase_orders.manage' => 'Create customer purchase orders',
            'purchase_orders.change_status' => 'Change purchase order status',
        ],
        'purchasing' => [
            'purchasing.view' => 'View purchasing records',
            'purchasing.manage' => 'Manage purchase requests, supplier quotations and supplier POs',
            'supplier_payments.manage' => 'Record supplier invoices and payments',
        ],
        'inventory' => [
            'inventory.view' => 'View stock',
            'inventory.receive' => 'Post goods receipts',
            'inventory.manage' => 'Stock adjustments, allocations and locations',
        ],
        'deliveries' => ['deliveries.view' => 'View deliveries', 'deliveries.manage' => 'Create and progress deliveries and installations'],
        'invoices' => [
            'invoices.view' => 'View invoices',
            'invoices.manage' => 'Create draft invoices',
            'invoices.issue' => 'Issue and cancel invoices',
            'credit_notes.manage' => 'Raise credit notes',
        ],
        'payments' => ['payments.view' => 'View customer payments', 'payments.manage' => 'Record customer payments'],
        'reports' => ['reports.view' => 'View operational reports', 'reports.financial' => 'View financial & profitability reports'],
        'users' => ['users.view' => 'View users', 'users.manage' => 'Manage users, roles and permissions'],
        'activity_logs' => ['activity_logs.view' => 'View audit trail'],
        'settings' => ['settings.view' => 'View settings', 'settings.manage' => 'Change company settings, tax rates and numbering'],
    ],

    'roles' => [
        'super_admin' => ['name' => 'Super Administrator', 'description' => 'Full system access', 'permissions' => ['*']],
        'management' => [
            'name' => 'Management',
            'description' => 'Read access to everything, approvals and financial reporting',
            'permissions' => [
                'dashboard.view', 'customers.view', 'suppliers.view', 'products.view', 'tenders.view',
                'quotations.view', 'quotations.approve', 'purchase_orders.view', 'purchase_orders.change_status',
                'purchasing.view', 'inventory.view', 'deliveries.view', 'invoices.view', 'payments.view',
                'reports.view', 'reports.financial', 'users.view', 'activity_logs.view', 'settings.view',
            ],
        ],
        'salesperson' => [
            'name' => 'Salesperson',
            'description' => 'Customers, tenders, quotations and customer purchase orders',
            'permissions' => [
                'dashboard.view', 'customers.view', 'customers.manage', 'products.view', 'tenders.view', 'tenders.manage',
                'quotations.view', 'quotations.manage', 'purchase_orders.view', 'purchase_orders.manage',
                'inventory.view', 'deliveries.view', 'invoices.view', 'payments.view', 'reports.view',
            ],
        ],
        'finance_officer' => [
            'name' => 'Finance Officer',
            'description' => 'Invoicing, payments, supplier settlements and financial reports',
            'permissions' => [
                'dashboard.view', 'customers.view', 'suppliers.view', 'products.view', 'quotations.view',
                'purchase_orders.view', 'purchasing.view', 'supplier_payments.manage', 'inventory.view', 'deliveries.view',
                'invoices.view', 'invoices.manage', 'invoices.issue', 'credit_notes.manage',
                'payments.view', 'payments.manage', 'reports.view', 'reports.financial',
            ],
        ],
        'purchasing_officer' => [
            'name' => 'Purchasing Officer',
            'description' => 'Suppliers, purchasing workflow and goods receipts',
            'permissions' => [
                'dashboard.view', 'customers.view', 'suppliers.view', 'suppliers.manage', 'products.view', 'products.manage',
                'purchase_orders.view', 'purchasing.view', 'purchasing.manage', 'inventory.view', 'inventory.receive',
                'inventory.manage', 'reports.view',
            ],
        ],
        'operations_officer' => [
            'name' => 'Operations / Delivery Officer',
            'description' => 'Inventory, deliveries and installations',
            'permissions' => [
                'dashboard.view', 'customers.view', 'products.view', 'purchase_orders.view', 'purchase_orders.change_status',
                'inventory.view', 'inventory.receive', 'inventory.manage', 'deliveries.view', 'deliveries.manage', 'reports.view',
            ],
        ],
    ],
];
