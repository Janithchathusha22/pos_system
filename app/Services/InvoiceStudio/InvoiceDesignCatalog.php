<?php

namespace App\Services\InvoiceStudio;

use App\Models\InvoiceDesign;
use App\Models\User;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\In;

/**
 * Built-in templates plus the designs a user owns. Every place that accepts or prints a template asks here.
 */
class InvoiceDesignCatalog
{
    /**
     * @return list<array<string, mixed>>
     */
    public function templatesFor(User $user): array
    {
        $designs = InvoiceDesign::usableBy($user)->orderBy('name')->get()->map(fn (InvoiceDesign $design): array => [
            'key' => $design->key(),
            'name' => $design->name,
            'desc' => $design->description ?? '',
            'design' => $design->toCanvas(),
        ]);

        return [...array_values(config('invoice_plans.templates', [])), ...$designs->all()];
    }

    /**
     * $current stays valid, so an issued invoice can still be edited after its design is no longer available.
     */
    public function templateRule(User $user, ?string $current = null): In
    {
        return Rule::in([
            ...array_keys(config('invoice_plans.templates', ['modern' => []])),
            ...InvoiceDesign::usableBy($user)->get(['id'])->map(fn (InvoiceDesign $design) => $design->key()),
            ...($current !== null ? [$current] : []),
        ]);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function resolve(?string $template, User $user): ?array
    {
        if ($template === null || ! str_starts_with($template, InvoiceDesign::KEY_PREFIX)) {
            return null;
        }

        return InvoiceDesign::usableBy($user)->find((int) substr($template, strlen(InvoiceDesign::KEY_PREFIX)))?->toCanvas();
    }
}
