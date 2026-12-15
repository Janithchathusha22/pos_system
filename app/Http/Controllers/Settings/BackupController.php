<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class BackupController extends Controller
{
    public function download(Request $request): StreamedResponse|BinaryFileResponse
    {
        $user = $request->user();
        $tenant = $user->tenant;
        $tenantId = $tenant->id;
        $format = $request->string('format')->toString() ?: 'json';
        $slug = Str::slug($tenant->name ?: 'altrix-pos');
        $stamp = now()->format('Y-m-d_His');

        if ($format === 'sqlite' && config('database.default') === 'sqlite') {
            $dbPath = config('database.connections.sqlite.database');
            if (is_string($dbPath) && file_exists($dbPath)) {
                AuditLogger::record(
                    'backup.downloaded',
                    'Downloaded raw SQLite database snapshot',
                    ['format' => 'sqlite'],
                    'info',
                    'tenant',
                    $tenantId,
                    $user,
                );

                return response()->download($dbPath, "altrix_db_{$slug}_{$stamp}.sqlite");
            }
        }

        $branchIds = Branch::where('tenant_id', $tenantId)->pluck('id')->all();

        $fetchTenant = fn (string $table) => Schema::hasTable($table)
            ? DB::table($table)->where('tenant_id', $tenantId)->get()
            : [];

        $fetchBranch = fn (string $table) => Schema::hasTable($table)
            ? DB::table($table)->whereIn('branch_id', $branchIds)->get()
            : [];

        $saleIds = Schema::hasTable('sales')
            ? DB::table('sales')->where('tenant_id', $tenantId)->pluck('id')->all()
            : [];

        $payload = [
            'meta' => [
                'app' => 'ALTRIX POS',
                'exported_at' => now()->toIso8601String(),
                'exported_by' => $user->email,
                'database_driver' => config('database.default'),
                'tenant_id' => $tenantId,
                'shop_name' => $tenant->name,
            ],
            'tenant' => $tenant->toArray(),
            'branches' => $fetchTenant('branches'),
            'users' => User::where('tenant_id', $tenantId)->get(['id', 'branch_id', 'name', 'email', 'locale', 'created_at']),
            'categories' => $fetchTenant('categories'),
            'products' => $fetchTenant('products'),
            'product_batches' => $fetchBranch('product_batches'),
            'serial_numbers' => $fetchBranch('serial_numbers'),
            'stock_levels' => $fetchBranch('stock_levels'),
            'suppliers' => $fetchTenant('suppliers'),
            'grns' => $fetchTenant('grns'),
            'customers' => $fetchTenant('customers'),
            'doctors' => $fetchTenant('doctors'),
            'prescriptions' => $fetchTenant('prescriptions'),
            'sales' => $fetchTenant('sales'),
            'sale_items' => Schema::hasTable('sale_items') && count($saleIds) > 0
                ? DB::table('sale_items')->whereIn('sale_id', $saleIds)->get()
                : [],
            'payments' => Schema::hasTable('payments') && count($saleIds) > 0
                ? DB::table('payments')->whereIn('sale_id', $saleIds)->get()
                : [],
            'sale_returns' => $fetchTenant('sale_returns'),
            'expenses' => $fetchTenant('expenses'),
            'pc_build_quotes' => $fetchTenant('pc_build_quotes'),
            'repair_jobs' => $fetchTenant('repair_jobs'),
            'warranty_claims' => $fetchTenant('warranty_claims'),
            'vehicles' => $fetchTenant('vehicles'),
            'vehicle_rentals' => $fetchTenant('vehicle_rentals'),
            'gym_members' => $fetchTenant('gym_members'),
            'gym_schedules' => $fetchTenant('gym_schedules'),
            'gym_iot_devices' => $fetchTenant('gym_iot_devices'),
            'gym_attendances' => $fetchTenant('gym_attendances'),
            'audit_logs' => $fetchTenant('audit_logs'),
        ];

        AuditLogger::record(
            'backup.downloaded',
            "Downloaded complete JSON shop backup ({$tenant->name})",
            ['format' => 'json', 'sales_count' => count($saleIds)],
            'info',
            'tenant',
            $tenantId,
            $user,
        );

        $json = json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

        return response()->streamDownload(function () use ($json): void {
            echo $json;
        }, "altrix_backup_{$slug}_{$stamp}.json", [
            'Content-Type' => 'application/json; charset=UTF-8',
        ]);
    }
}
