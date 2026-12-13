<?php

namespace App\Support;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

/**
 * Server-side search, filtering, sorting and pagination for list endpoints.
 * Only whitelisted columns can be sorted or filtered.
 */
final class ListQuery
{
    /**
     * @param  array<int, string>  $searchable  columns (supports "relation.column")
     * @param  array<string, string>  $filters  request key => column
     * @param  array<int, string>  $sortable
     */
    public static function apply(Builder $query, Request $request, array $searchable = [], array $filters = [], array $sortable = [], string $defaultSort = 'created_at', string $defaultDir = 'desc'): LengthAwarePaginator
    {
        $term = trim((string) $request->query('search', ''));
        if ($term !== '' && $searchable) {
            $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $term).'%';
            $query->where(function (Builder $q) use ($searchable, $like) {
                foreach ($searchable as $col) {
                    if (str_contains($col, '.')) {
                        [$rel, $c] = explode('.', $col, 2);
                        $q->orWhereHas($rel, fn (Builder $r) => $r->where($c, 'like', $like));
                    } else {
                        $q->orWhere($col, 'like', $like);
                    }
                }
            });
        }

        foreach ($filters as $key => $column) {
            $value = $request->query($key);
            if ($value === null || $value === '') {
                continue;
            }
            if (str_ends_with($key, '_from')) {
                $query->where($column, '>=', $value);
            } elseif (str_ends_with($key, '_to')) {
                $query->where($column, '<=', $value);
            } elseif (is_string($value) && str_contains($value, ',')) {
                $query->whereIn($column, explode(',', $value));
            } else {
                $query->where($column, $value);
            }
        }

        $sort = (string) $request->query('sort', $defaultSort);
        $dir = strtolower((string) $request->query('direction', $defaultDir)) === 'asc' ? 'asc' : 'desc';
        if (! in_array($sort, $sortable, true)) {
            $sort = $defaultSort;
        }
        $query->orderBy($sort, $dir);
        if ($sort !== 'created_at') {
            $query->orderByDesc($query->getModel()->getTable().'.created_at');
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);

        return $query->paginate($perPage)->withQueryString();
    }
}
