<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;

/**
 * Base for domain models. ULID primary keys keep internal sequence numbers
 * out of URLs and API payloads. Mass assignment is only ever fed with
 * FormRequest-validated data; computed financial fields are set by services.
 */
abstract class BaseModel extends Model
{
    use HasUlids;

    protected $guarded = ['id'];
}
