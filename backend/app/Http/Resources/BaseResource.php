<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Default resource: serialises the model's attributes (casts applied, hidden fields removed)
 * and loaded relations, then merges per-resource extras. Lists select only the columns they need
 * in the query, so payloads stay small.
 */
class BaseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $data = $this->resource->toArray();
        foreach ($data as $key => $value) {
            if ($value instanceof \BackedEnum) {
                $data[$key] = $value->value;
            }
        }

        return array_merge($data, $this->extra($request));
    }

    protected function extra(Request $request): array
    {
        return [];
    }
}
