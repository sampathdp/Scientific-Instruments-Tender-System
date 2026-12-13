<?php

namespace App\Enums;

enum InstitutionType: string
{
    case TeachingHospital = 'teaching_hospital';
    case GeneralHospital = 'general_hospital';
    case BaseHospital = 'base_hospital';
    case DivisionalHospital = 'divisional_hospital';
    case MedicalSupplyDivision = 'medical_supply_division';
    case ProvincialHealthDepartment = 'provincial_health_department';
    case PrivateHospital = 'private_hospital';
    case Laboratory = 'laboratory';
    case Other = 'other';

    public function label(): string
    {
        return ucwords(str_replace('_', ' ', $this->value));
    }

    public static function options(): array
    {
        return array_map(fn (self $c) => ['value' => $c->value, 'label' => $c->label()], self::cases());
    }
}
