<?php

namespace Database\Seeders;

use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Service;
use App\Models\Supplier;
use App\Models\TaxRate;
use Illuminate\Database\Seeder;

/** Fictional customers, suppliers, products and services for the demo company. */
class MasterDataSeeder extends Seeder
{
    public function run(): void
    {
        $vat = TaxRate::where('code', 'VAT18')->value('id');
        $exempt = TaxRate::where('code', 'EXEMPT')->value('id');

        $cats = [];
        foreach (['Patient Monitoring Equipment', 'Diagnostic Equipment', 'Laboratory Equipment', 'Surgical Equipment', 'Hospital Furniture', 'Medical Consumables'] as $c) {
            $cats[$c] = ProductCategory::firstOrCreate(['name' => $c, 'type' => 'product'])->id;
        }
        $svcCat = ProductCategory::firstOrCreate(['name' => 'Installation and Maintenance Services', 'type' => 'service'])->id;
        $trainCat = ProductCategory::firstOrCreate(['name' => 'Training and Calibration Services', 'type' => 'service'])->id;

        // [sku, name, category, brand, model, manufacturer, unit, cost, price, min stock, serialised, exempt]
        $products = [
            ['PMN-1001', 'Multi-Parameter Patient Monitor 12"', 'Patient Monitoring Equipment', 'Vitalis', 'VM-12', 'Vitalis Medical Systems (Germany)', 'Unit', 620000, 865000, 3, true, false],
            ['PMN-1002', 'Multi-Parameter Patient Monitor 15" with EtCO2', 'Patient Monitoring Equipment', 'Vitalis', 'VM-15C', 'Vitalis Medical Systems (Germany)', 'Unit', 910000, 1275000, 2, true, false],
            ['PMN-1003', 'Central Monitoring Station (16 beds)', 'Patient Monitoring Equipment', 'Vitalis', 'VCS-16', 'Vitalis Medical Systems (Germany)', 'Unit', 2450000, 3390000, 1, true, false],
            ['PMN-1004', 'Pulse Oximeter, Handheld', 'Patient Monitoring Equipment', 'OxiSense', 'OS-H200', 'OxiSense Technologies (Taiwan)', 'Unit', 38500, 56500, 10, false, false],
            ['PMN-1005', 'Fetal Monitor, Twin', 'Patient Monitoring Equipment', 'CardioNova', 'CN-FT2', 'CardioNova Healthcare (Korea)', 'Unit', 465000, 648000, 2, true, false],
            ['PMN-1006', 'Infusion Pump, Volumetric', 'Patient Monitoring Equipment', 'FlowMed', 'FM-V300', 'FlowMed Devices (Japan)', 'Unit', 182000, 259000, 5, true, false],
            ['PMN-1007', 'Syringe Pump, Single Channel', 'Patient Monitoring Equipment', 'FlowMed', 'FM-S100', 'FlowMed Devices (Japan)', 'Unit', 148000, 212000, 5, true, false],
            ['PMN-1008', 'ICU Ventilator, Adult/Paediatric', 'Patient Monitoring Equipment', 'AeroLife', 'AL-V900', 'AeroLife Respiratory (Sweden)', 'Unit', 4150000, 5680000, 1, true, false],
            ['DGN-2001', '12-Channel ECG Machine', 'Diagnostic Equipment', 'CardioNova', 'CN-E12', 'CardioNova Healthcare (Korea)', 'Unit', 285000, 398000, 3, true, false],
            ['DGN-2002', 'Portable Ultrasound System with 2 Probes', 'Diagnostic Equipment', 'MediScan', 'MS-P60', 'MediScan Imaging (China)', 'Unit', 2850000, 3950000, 1, true, false],
            ['DGN-2003', 'Colour Doppler Ultrasound System', 'Diagnostic Equipment', 'MediScan', 'MS-C90', 'MediScan Imaging (China)', 'Unit', 6200000, 8450000, 1, true, false],
            ['DGN-2004', 'Mobile Digital X-Ray Unit', 'Diagnostic Equipment', 'RayTech', 'RT-MDX', 'RayTech Imaging (Italy)', 'Unit', 11800000, 15900000, 1, true, false],
            ['DGN-2005', 'Holter Monitoring System', 'Diagnostic Equipment', 'CardioNova', 'CN-H3', 'CardioNova Healthcare (Korea)', 'Set', 520000, 735000, 1, true, false],
            ['DGN-2006', 'Digital Spirometer', 'Diagnostic Equipment', 'AeroLife', 'AL-S20', 'AeroLife Respiratory (Sweden)', 'Unit', 215000, 298000, 2, true, false],
            ['DGN-2007', 'Diagnostic Set (Otoscope/Ophthalmoscope)', 'Diagnostic Equipment', 'OptiMed', 'OM-DS5', 'OptiMed Instruments (UK)', 'Set', 46500, 68500, 6, false, false],
            ['DGN-2008', 'Defibrillator with AED Mode', 'Diagnostic Equipment', 'CardioNova', 'CN-D7', 'CardioNova Healthcare (Korea)', 'Unit', 845000, 1180000, 2, true, false],
            ['LAB-3001', 'Fully Automated Haematology Analyser (5-part)', 'Laboratory Equipment', 'LabCore', 'LC-H500', 'LabCore Diagnostics (Spain)', 'Unit', 3950000, 5450000, 1, true, false],
            ['LAB-3002', 'Semi-Automated Biochemistry Analyser', 'Laboratory Equipment', 'LabCore', 'LC-B200', 'LabCore Diagnostics (Spain)', 'Unit', 980000, 1365000, 1, true, false],
            ['LAB-3003', 'Laboratory Centrifuge, 24 Tubes', 'Laboratory Equipment', 'SpinLab', 'SL-24', 'SpinLab Scientific (Germany)', 'Unit', 165000, 235000, 3, true, false],
            ['LAB-3004', 'Binocular Laboratory Microscope', 'Laboratory Equipment', 'OptiMed', 'OM-BX40', 'OptiMed Instruments (UK)', 'Unit', 142000, 198000, 3, true, false],
            ['LAB-3005', 'Electrolyte Analyser (Na/K/Cl)', 'Laboratory Equipment', 'LabCore', 'LC-E3', 'LabCore Diagnostics (Spain)', 'Unit', 690000, 965000, 1, true, false],
            ['LAB-3006', 'Biosafety Cabinet Class II', 'Laboratory Equipment', 'SpinLab', 'SL-BSC2', 'SpinLab Scientific (Germany)', 'Unit', 1250000, 1745000, 1, true, false],
            ['LAB-3007', 'Laboratory Refrigerator 300L', 'Laboratory Equipment', 'ColdChain', 'CC-LR300', 'ColdChain Systems (India)', 'Unit', 312000, 438000, 2, true, false],
            ['LAB-3008', 'Micropipette Set (4 pcs)', 'Laboratory Equipment', 'SpinLab', 'SL-MP4', 'SpinLab Scientific (Germany)', 'Set', 52000, 76500, 5, false, false],
            ['SRG-4001', 'Electrosurgical Unit 300W', 'Surgical Equipment', 'SurgiTech', 'ST-ES300', 'SurgiTech International (USA)', 'Unit', 1150000, 1595000, 1, true, false],
            ['SRG-4002', 'LED Operating Theatre Light (Dual Dome)', 'Surgical Equipment', 'SurgiTech', 'ST-OL2', 'SurgiTech International (USA)', 'Unit', 1680000, 2340000, 1, true, false],
            ['SRG-4003', 'Electro-Hydraulic Operating Table', 'Surgical Equipment', 'SurgiTech', 'ST-OT8', 'SurgiTech International (USA)', 'Unit', 2380000, 3290000, 1, true, false],
            ['SRG-4004', 'Anaesthesia Workstation', 'Surgical Equipment', 'AeroLife', 'AL-A700', 'AeroLife Respiratory (Sweden)', 'Unit', 5200000, 7150000, 1, true, false],
            ['SRG-4005', 'Surgical Suction Machine', 'Surgical Equipment', 'FlowMed', 'FM-SU60', 'FlowMed Devices (Japan)', 'Unit', 128000, 182000, 3, true, false],
            ['SRG-4006', 'Autoclave, Horizontal 150L', 'Surgical Equipment', 'SteriPro', 'SP-H150', 'SteriPro Engineering (Turkey)', 'Unit', 2150000, 2980000, 1, true, false],
            ['SRG-4007', 'General Surgery Instrument Set (86 pcs)', 'Surgical Equipment', 'SurgiTech', 'ST-GS86', 'SurgiTech International (USA)', 'Set', 245000, 345000, 2, false, false],
            ['SRG-4008', 'Laparoscopy Tower (Camera, Light Source, Insufflator)', 'Surgical Equipment', 'SurgiTech', 'ST-LAP4K', 'SurgiTech International (USA)', 'Set', 8900000, 12250000, 1, true, false],
            ['FUR-5001', 'ICU Bed, 5-Function Electric', 'Hospital Furniture', 'CareFrame', 'CF-ICU5', 'CareFrame Hospital Furniture (Malaysia)', 'Unit', 465000, 655000, 2, true, false],
            ['FUR-5002', 'Hospital Bed, 3-Crank Manual', 'Hospital Furniture', 'CareFrame', 'CF-M3', 'CareFrame Hospital Furniture (Malaysia)', 'Unit', 118000, 168000, 5, false, false],
            ['FUR-5003', 'Patient Stretcher Trolley', 'Hospital Furniture', 'CareFrame', 'CF-ST1', 'CareFrame Hospital Furniture (Malaysia)', 'Unit', 92000, 132000, 4, false, false],
            ['FUR-5004', 'Bedside Locker, Stainless Steel', 'Hospital Furniture', 'CareFrame', 'CF-BL2', 'CareFrame Hospital Furniture (Malaysia)', 'Unit', 34500, 49500, 10, false, false],
            ['FUR-5005', 'Over-Bed Table, Adjustable', 'Hospital Furniture', 'CareFrame', 'CF-OT1', 'CareFrame Hospital Furniture (Malaysia)', 'Unit', 21000, 31500, 10, false, false],
            ['FUR-5006', 'Wheelchair, Folding Standard', 'Hospital Furniture', 'CareFrame', 'CF-WC18', 'CareFrame Hospital Furniture (Malaysia)', 'Unit', 26500, 38900, 8, false, false],
            ['FUR-5007', 'Delivery Bed, Hydraulic', 'Hospital Furniture', 'CareFrame', 'CF-DB3', 'CareFrame Hospital Furniture (Malaysia)', 'Unit', 385000, 545000, 1, true, false],
            ['FUR-5008', 'Examination Couch, 2-Section', 'Hospital Furniture', 'CareFrame', 'CF-EC2', 'CareFrame Hospital Furniture (Malaysia)', 'Unit', 48000, 69500, 4, false, false],
            ['CON-6001', 'SpO2 Sensor, Adult Reusable', 'Medical Consumables', 'Vitalis', 'VS-A1', 'Vitalis Medical Systems (Germany)', 'Piece', 6200, 9450, 40, false, true],
            ['CON-6002', 'ECG Electrodes (Pack of 50)', 'Medical Consumables', 'CardioNova', 'CN-EL50', 'CardioNova Healthcare (Korea)', 'Pack', 1850, 2850, 100, false, true],
            ['CON-6003', 'NIBP Cuff, Adult', 'Medical Consumables', 'Vitalis', 'VC-A2', 'Vitalis Medical Systems (Germany)', 'Piece', 4100, 6350, 40, false, true],
            ['CON-6004', 'Infusion Set, Pump Compatible', 'Medical Consumables', 'FlowMed', 'FM-IS1', 'FlowMed Devices (Japan)', 'Piece', 640, 980, 500, false, true],
            ['CON-6005', 'Haematology Reagent Kit (Monthly)', 'Medical Consumables', 'LabCore', 'LC-RK5', 'LabCore Diagnostics (Spain)', 'Kit', 78500, 112000, 10, false, true],
            ['CON-6006', 'Ventilator Breathing Circuit, Adult', 'Medical Consumables', 'AeroLife', 'AL-BC1', 'AeroLife Respiratory (Sweden)', 'Piece', 3150, 4850, 60, false, true],
            ['CON-6007', 'Electrosurgical Pencil, Disposable', 'Medical Consumables', 'SurgiTech', 'ST-EP1', 'SurgiTech International (USA)', 'Piece', 1450, 2250, 100, false, true],
            ['CON-6008', 'Ultrasound Gel 5L', 'Medical Consumables', 'MediScan', 'MS-G5', 'MediScan Imaging (China)', 'Can', 2650, 3950, 30, false, true],
            ['CON-6009', 'Thermal Paper Roll for ECG', 'Medical Consumables', 'CardioNova', 'CN-TP1', 'CardioNova Healthcare (Korea)', 'Roll', 780, 1250, 100, false, true],
            ['CON-6010', 'Sterilisation Indicator Tape', 'Medical Consumables', 'SteriPro', 'SP-IT1', 'SteriPro Engineering (Turkey)', 'Roll', 1150, 1750, 50, false, true],
        ];
        foreach ($products as [$sku, $name, $cat, $brand, $model, $mfr, $unit, $cost, $price, $min, $serial, $isExempt]) {
            Product::query()->updateOrCreate(['sku' => $sku], [
                'name' => $name, 'category_id' => $cats[$cat], 'brand' => $brand, 'model' => $model, 'manufacturer' => $mfr,
                'description' => "{$brand} {$model} – {$name}. Supplied with standard accessories, user manual and manufacturer warranty.",
                'unit' => $unit, 'purchase_price' => $cost, 'selling_price' => $price, 'tax_rate_id' => $isExempt ? $exempt : $vat,
                'min_stock_level' => $min, 'is_serialized' => $serial, 'track_batches' => ! $serial && $isExempt, 'is_active' => true,
            ]);
        }

        $services = [
            ['SRV-7001', 'Installation & Commissioning – Monitoring Equipment', $svcCat, 'Job', 45000, 18000],
            ['SRV-7002', 'Installation & Commissioning – Imaging Equipment', $svcCat, 'Job', 185000, 82000],
            ['SRV-7003', 'Installation & Commissioning – Laboratory Analyser', $svcCat, 'Job', 95000, 38000],
            ['SRV-7004', 'Operating Theatre Equipment Installation', $svcCat, 'Job', 225000, 98000],
            ['SRV-7005', 'Annual Preventive Maintenance Contract (per device)', $svcCat, 'Year', 68000, 29000],
            ['SRV-7006', 'Comprehensive Maintenance Contract (per device)', $svcCat, 'Year', 145000, 72000],
            ['SRV-7007', 'Emergency Breakdown Repair Visit', $svcCat, 'Visit', 28500, 12500],
            ['SRV-7008', 'Clinical User Training (1 day)', $trainCat, 'Day', 55000, 21000],
            ['SRV-7009', 'Biomedical Engineer Training (3 days)', $trainCat, 'Course', 165000, 70000],
            ['SRV-7010', 'Calibration & Electrical Safety Testing (per device)', $trainCat, 'Device', 18500, 7200],
        ];
        foreach ($services as [$code, $name, $cat, $unit, $price, $cost]) {
            Service::query()->updateOrCreate(['code' => $code], [
                'name' => $name, 'category_id' => $cat, 'unit' => $unit, 'selling_price' => $price, 'cost' => $cost, 'tax_rate_id' => $vat,
                'description' => "{$name} carried out by Scientific Instruments certified biomedical engineers.", 'is_active' => true,
            ]);
        }

        // [name, type, city, province, terms, credit limit]
        $customers = [
            ['Central Provincial General Hospital', 'general_hospital', 'Kandy', 'Central', 45, 60000000],
            ['Southern Teaching Hospital', 'teaching_hospital', 'Galle', 'Southern', 60, 80000000],
            ['District General Hospital – Kegalle Region', 'general_hospital', 'Kegalle', 'Sabaragamuwa', 45, 35000000],
            ['Regional Medical Supply Division – North Central', 'medical_supply_division', 'Anuradhapura', 'North Central', 60, 50000000],
            ['Western Provincial Teaching Hospital', 'teaching_hospital', 'Colombo', 'Western', 60, 90000000],
            ['Uva Provincial General Hospital', 'general_hospital', 'Badulla', 'Uva', 45, 40000000],
            ['Base Hospital – Hill Country East', 'base_hospital', 'Nuwara Eliya', 'Central', 30, 15000000],
            ['Base Hospital – Coastal South', 'base_hospital', 'Matara', 'Southern', 30, 15000000],
            ['Northern Teaching Hospital', 'teaching_hospital', 'Jaffna', 'Northern', 60, 70000000],
            ['Eastern District General Hospital', 'general_hospital', 'Batticaloa', 'Eastern', 45, 35000000],
            ['Divisional Hospital – Lakeside', 'divisional_hospital', 'Polonnaruwa', 'North Central', 30, 6000000],
            ['Divisional Hospital – Riverside', 'divisional_hospital', 'Ratnapura', 'Sabaragamuwa', 30, 6000000],
            ['Regional Medical Supply Division – Southern', 'medical_supply_division', 'Galle', 'Southern', 60, 45000000],
            ['Provincial Department of Health Services – Western', 'provincial_health_department', 'Colombo', 'Western', 60, 75000000],
            ['North Western Provincial General Hospital', 'general_hospital', 'Kurunegala', 'North Western', 45, 50000000],
            ['Lanka Care Private Hospital (Demo)', 'private_hospital', 'Colombo', 'Western', 30, 25000000],
            ['Serenity Women\'s & Children\'s Hospital (Demo)', 'private_hospital', 'Negombo', 'Western', 30, 20000000],
            ['National Reference Laboratory (Demo)', 'laboratory', 'Colombo', 'Western', 45, 30000000],
            ['Base Hospital – Plantation Valley', 'base_hospital', 'Hatton', 'Central', 30, 12000000],
            ['Divisional Hospital – Palm Coast', 'divisional_hospital', 'Puttalam', 'North Western', 30, 6000000],
        ];
        $contactNames = ['Dr. Anura Rathnayake', 'Dr. Shiromi de Alwis', 'Mr. Pradeep Gunawardena', 'Ms. Ishara Senanayake', 'Dr. Mahesh Kumarasinghe',
            'Mr. Lalith Abeysekara', 'Ms. Hasini Dissanayake', 'Dr. Ravindra Ekanayake', 'Ms. Thilini Karunaratne', 'Mr. Dinesh Herath'];
        foreach ($customers as $i => [$name, $type, $city, $prov, $terms, $limit]) {
            $code = 'CUS-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT);
            $addr = "Administration Building\nHospital Road, {$city}\n{$prov} Province";
            $c = Customer::query()->updateOrCreate(['code' => $code], [
                'name' => $name, 'institution_type' => $type, 'registration_no' => 'INST/'.strtoupper(substr($prov, 0, 3)).'/'.(1200 + $i * 7),
                'contact_person' => $contactNames[$i % 10], 'phone' => '+94 '.(20 + $i % 70).' 22'.str_pad((string) (2000 + $i * 37), 5, '0', STR_PAD_LEFT),
                'email' => 'procurement'.($i + 1).'@institution.demo', 'billing_address' => "Director / Accounts Division\n{$addr}",
                'delivery_address' => "Stores Department\n{$addr}", 'city' => $city, 'province' => $prov,
                'payment_terms_days' => $terms, 'credit_limit' => $limit, 'is_active' => true,
                'notes' => $type === 'private_hospital' ? 'Private sector customer.' : 'Government institution – procurement via tender/shopping method.',
            ]);
            if ($c->contacts()->count() === 0) {
                $c->contacts()->create(['name' => $contactNames[$i % 10], 'designation' => 'Director', 'department' => 'Administration', 'phone' => $c->phone, 'email' => $c->email, 'is_primary' => true]);
                $c->contacts()->create(['name' => $contactNames[($i + 3) % 10], 'designation' => 'Chief Pharmacist / Stores Officer', 'department' => 'Medical Supplies', 'phone' => '+94 77 5'.str_pad((string) (10000 + $i * 913), 6, '0', STR_PAD_LEFT), 'is_primary' => false]);
                $c->addresses()->create(['label' => 'Main Stores', 'address' => $c->delivery_address, 'city' => $city, 'is_default' => true]);
            }
        }

        $suppliers = [
            ['Vitalis Medical Systems GmbH (Demo)', 'Germany', 60], ['CardioNova Healthcare Co. (Demo)', 'South Korea', 45],
            ['MediScan Imaging Ltd (Demo)', 'China', 45], ['LabCore Diagnostics S.L. (Demo)', 'Spain', 60],
            ['SurgiTech International Inc. (Demo)', 'USA', 60], ['CareFrame Hospital Furniture Sdn Bhd (Demo)', 'Malaysia', 30],
            ['AeroLife Respiratory AB (Demo)', 'Sweden', 60], ['FlowMed Devices K.K. (Demo)', 'Japan', 45],
            ['Island Medical Distributors (Pvt) Ltd (Demo)', 'Sri Lanka', 30], ['Lanka Lab Supplies (Pvt) Ltd (Demo)', 'Sri Lanka', 30],
            ['SteriPro Engineering A.S. (Demo)', 'Turkey', 45], ['ColdChain Systems Pvt Ltd (Demo)', 'India', 30],
        ];
        $banks = ['Deutsche Handelsbank (demo)', 'Seoul Commerce Bank (demo)', 'Shenzhen Trade Bank (demo)', 'Banco Mediterraneo (demo)', 'First Atlantic Bank (demo)', 'Kuala Commerce Bank (demo)', 'Nordic Trade Bank (demo)', 'Osaka Industrial Bank (demo)', 'Ceylon Commercial Bank (demo)', 'Lanka Merchant Bank (demo)', 'Bosporus Bank (demo)', 'Deccan Trade Bank (demo)'];
        foreach ($suppliers as $i => [$name, $country, $terms]) {
            Supplier::query()->updateOrCreate(['code' => 'SUP-'.str_pad((string) ($i + 1), 3, '0', STR_PAD_LEFT)], [
                'name' => $name, 'registration_no' => 'REG-'.(55100 + $i * 13), 'contact_person' => ['Mr. Jonas Weber', 'Ms. Ji-woo Park', 'Mr. Li Wei', 'Ms. Lucia Ortega', 'Mr. Daniel Brooks', 'Ms. Nur Aisyah', 'Mr. Erik Lund', 'Mr. Kenji Sato', 'Mr. Roshan Peiris', 'Ms. Anoma Jayawardena', 'Mr. Emre Kaya', 'Mr. Arjun Mehta'][$i],
                'phone' => '+'.(30 + $i).' 555 01'.str_pad((string) $i, 2, '0', STR_PAD_LEFT), 'email' => 'orders'.($i + 1).'@supplier.demo',
                'address' => "Export Sales Office\n{$country}", 'country' => $country, 'bank_name' => $banks[$i], 'bank_branch' => 'Head Office',
                'bank_account_name' => $name, 'bank_account_no' => 'DEMO-'.(880000 + $i * 1111), 'payment_terms_days' => $terms, 'is_active' => true,
            ]);
        }
    }
}
