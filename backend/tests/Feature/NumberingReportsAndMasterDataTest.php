<?php

use App\Models\Customer;
use App\Models\DocumentSequence;
use App\Services\DocumentNumberService;
use App\Services\ReportService;

it('issues sequential, unique, formatted document numbers', function () {
    $svc = app(DocumentNumberService::class);
    $year = (int) now(config('app.display_timezone'))->format('Y');

    $numbers = collect(range(1, 5))->map(fn () => $svc->next('invoice'));

    expect($numbers->unique())->toHaveCount(5)
        ->and($numbers->first())->toBe(sprintf('INV-%d-0001', $year))
        ->and($numbers->last())->toBe(sprintf('INV-%d-0005', $year));
});

it('starts a fresh sequence for a new year using the configured prefix', function () {
    expect(app(DocumentNumberService::class)->next('quotation', 2031))->toBe('QUO-2031-0001');
    expect(DocumentSequence::where('document_type', 'quotation')->where('year', 2031)->value('next_number'))->toBe(2);
});

it('does not allow lowering a sequence below numbers already issued', function () {
    actingAsDemo('admin');
    $seq = DocumentSequence::where('document_type', 'payment')->firstOrFail();
    app(DocumentNumberService::class)->next('payment');
    app(DocumentNumberService::class)->next('payment');

    $this->putJson("/api/v1/settings/sequences/{$seq->id}", ['next_number' => 1])->assertStatus(422);
});

it('serves every report with columns, rows and definitions', function (string $key) {
    actingAsDemo('admin');
    $this->getJson("/api/v1/reports/{$key}")
        ->assertOk()
        ->assertJsonStructure(['data' => ['key', 'title', 'columns', 'rows', 'summary', 'definitions']]);
})->with(array_keys(ReportService::REPORTS));

it('exports CSV with a guard against spreadsheet formula injection', function () {
    actingAsDemo('admin');
    Customer::query()->orderBy('code')->first()->update(['name' => '=HYPERLINK("http://x")']);

    $csv = $this->get('/api/v1/reports/customer-sales/csv')->assertOk()->streamedContent();
    expect($csv)->not->toContain(',=HYPERLINK');
});

it('validates and creates a customer, then archives it', function () {
    actingAsDemo('sales');

    $this->postJson('/api/v1/customers', ['name' => ''])->assertStatus(422)->assertJsonValidationErrors('name');

    $c = $this->postJson('/api/v1/customers', [
        'name' => 'Demo Base Hospital - Kegalle', 'institution_type' => 'base_hospital', 'email' => 'procurement@kegalle.demo',
        'payment_terms_days' => 30, 'credit_limit' => 5000000,
    ])->assertCreated()->json('data');

    expect($c['code'])->toStartWith('CUS-');
    $this->getJson("/api/v1/customers/{$c['id']}")->assertOk()->assertJsonPath('data.name', 'Demo Base Hospital - Kegalle');
});

it('searches across modules for authorised users', function () {
    actingAsDemo('admin');
    $this->getJson('/api/v1/search?q=hosp')->assertOk();
});
