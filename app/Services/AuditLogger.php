<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Lightweight immutable audit trail recorder for owner anti-theft oversight.
 * Never throws into business transactions if the audit table hasn't been migrated yet.
 */
class AuditLogger
{
    public static function ensureTable(): void
    {
        if (! Schema::hasTable('audit_logs')) {
            Artisan::call('migrate', [
                '--path' => 'database/migrations/2026_12_15_120000_create_audit_logs_table.php',
                '--force' => true,
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $meta
     */
    public static function record(
        string $action,
        string $summary,
        array $meta = [],
        string $severity = 'info',
        ?string $subjectType = null,
        ?int $subjectId = null,
        ?User $actor = null,
    ): void {
        try {
            if (! Schema::hasTable('audit_logs')) {
                return;
            }

            $user = $actor ?? auth()->user();
            if (! $user instanceof User) {
                return;
            }

            AuditLog::create([
                'tenant_id' => $user->tenant_id,
                'branch_id' => $user->branch_id,
                'user_id' => $user->id,
                'action' => $action,
                'severity' => $severity,
                'subject_type' => $subjectType,
                'subject_id' => $subjectId,
                'summary' => mb_substr($summary, 0, 255),
                'meta' => $meta ?: null,
                'ip_address' => request()?->ip(),
                'created_at' => now(),
            ]);
        } catch (Throwable) {
            // Audit logging must never interrupt a live POS transaction.
        }
    }
}
