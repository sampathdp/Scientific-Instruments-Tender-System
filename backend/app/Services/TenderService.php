<?php

namespace App\Services;

use App\Enums\TenderStatus;
use App\Models\Tender;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class TenderService
{
    public function __construct(private DocumentNumberService $numbers, private ActivityLogger $audit) {}

    public function create(array $data): Tender
    {
        return DB::transaction(function () use ($data) {
            $tender = new Tender($data);
            $tender->number = $this->numbers->next('tender');
            $tender->status = TenderStatus::Identified;
            $tender->salesperson_id ??= Auth::id();
            $tender->created_by = Auth::id();
            $tender->status_changed_at = now();
            $tender->save();
            $this->audit->log('created', 'tenders', $tender, "Tender {$tender->reference_no} recorded");

            return $tender;
        });
    }

    public function update(Tender $tender, array $data): Tender
    {
        $tender->fill($data);
        $changes = $this->audit->diff($tender);
        $tender->save();
        $this->audit->log('updated', 'tenders', $tender, null, $changes);

        return $tender;
    }

    public function changeStatus(Tender $tender, TenderStatus $to, ?string $notes = null, ?string $awardedValue = null): Tender
    {
        return DB::transaction(function () use ($tender, $to, $notes, $awardedValue) {
            $tender = Tender::query()->lockForUpdate()->findOrFail($tender->id);
            $from = $tender->status;
            $from->assertCanTransitionTo($to);
            $tender->status = $to;
            $tender->status_changed_at = now();
            if ($notes) {
                $tender->outcome_notes = $notes;
            }
            if ($to === TenderStatus::Awarded && $awardedValue !== null) {
                $tender->awarded_value = $awardedValue;
            }
            $tender->save();
            $this->audit->log('status_changed', 'tenders', $tender, $notes, ['status' => ['old' => $from->value, 'new' => $to->value]]);

            return $tender;
        });
    }

    /** Used by other workflows (e.g. quotation submission) to move a tender forward when the move is valid. */
    public function advanceIfAllowed(Tender $tender, TenderStatus $to, string $note): void
    {
        if ($tender->status === TenderStatus::Identified && in_array($to, [TenderStatus::Submitted], true)) {
            $this->changeStatus($tender, TenderStatus::Preparing, 'Auto: quotation in progress');
            $tender->refresh();
        }
        if ($tender->status->canTransitionTo($to)) {
            $awarded = $tender->awarded_value !== null ? (string) $tender->awarded_value : null;
            $this->changeStatus($tender, $to, $note, $awarded);
            $tender->refresh();
        }
    }
}
