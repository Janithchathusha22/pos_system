<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Supplier;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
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

    /**
     * Safe Tenant JSON Database Restore (Back Up -> Restore Database):
     * Restores missing or updated Categories, Suppliers, Customers, and Products for this shop.
     */
    public function restore(Request $request): RedirectResponse
    {
        $request->validate([
            'backup_file' => ['required', 'file', 'mimes:json,txt', 'max:20480'],
        ]);

        $user = $request->user();
        $tenantId = $user->tenant_id;
        $raw = file_get_contents($request->file('backup_file')->getRealPath());
        $payload = json_decode($raw ?: '', true);

        if (! is_array($payload) || ($payload['meta']['app'] ?? null) !== 'ALTRIX POS') {
            return back()->with('error', __('Invalid ALTRIX POS JSON backup file.'));
        }

        $counts = DB::transaction(function () use ($payload, $tenantId): array {
            $restored = ['categories' => 0, 'suppliers' => 0, 'customers' => 0, 'products' => 0];
            $categoryMap = [];

            foreach ($payload['categories'] ?? [] as $cat) {
                $name = is_string($cat['name'] ?? null) ? json_decode($cat['name'], true) : ($cat['name'] ?? []);
                if (! is_array($name) || empty($name['en'])) {
                    continue;
                }
                $existing = Category::where('tenant_id', $tenantId)
                    ->get()
                    ->first(fn (Category $c) => ($c->name['en'] ?? '') === $name['en']);

                if (! $existing) {
                    $existing = Category::create([
                        'tenant_id' => $tenantId,
                        'name' => $name,
                        'color' => $cat['color'] ?? null,
                        'sort_order' => (int) ($cat['sort_order'] ?? 0),
                    ]);
                    $restored['categories']++;
                }
                if (isset($cat['id'])) {
                    $categoryMap[$cat['id']] = $existing->id;
                }
            }

            foreach ($payload['suppliers'] ?? [] as $sup) {
                if (empty($sup['name'])) {
                    continue;
                }
                $exists = Supplier::where('tenant_id', $tenantId)->where('name', $sup['name'])->exists();
                if (! $exists) {
                    Supplier::create([
                        'tenant_id' => $tenantId,
                        'name' => $sup['name'],
                        'company_name' => $sup['company_name'] ?? null,
                        'phone' => $sup['phone'] ?? null,
                        'email' => $sup['email'] ?? null,
                        'address' => $sup['address'] ?? null,
                        'credit_days' => (int) ($sup['credit_days'] ?? 30),
                        'balance_due' => (float) ($sup['balance_due'] ?? 0),
                    ]);
                    $restored['suppliers']++;
                }
            }

            foreach ($payload['customers'] ?? [] as $cust) {
                if (empty($cust['name'])) {
                    continue;
                }
                $exists = Customer::where('tenant_id', $tenantId)
                    ->where(function ($q) use ($cust): void {
                        $q->where('name', $cust['name']);
                        if (! empty($cust['phone'])) {
                            $q->orWhere('phone', $cust['phone']);
                        }
                    })
                    ->exists();

                if (! $exists) {
                    Customer::create([
                        'tenant_id' => $tenantId,
                        'name' => $cust['name'],
                        'phone' => $cust['phone'] ?? null,
                        'credit_limit' => (float) ($cust['credit_limit'] ?? 0),
                        'balance' => (float) ($cust['balance'] ?? 0),
                        'loyalty_points' => (int) ($cust['loyalty_points'] ?? 0),
                    ]);
                    $restored['customers']++;
                }
            }

            foreach ($payload['products'] ?? [] as $prod) {
                $name = is_string($prod['name'] ?? null) ? json_decode($prod['name'], true) : ($prod['name'] ?? []);
                if (! is_array($name) || empty($name['en'])) {
                    continue;
                }

                $exists = ! empty($prod['sku'])
                    ? Product::where('tenant_id', $tenantId)->where('sku', $prod['sku'])->exists()
                    : Product::where('tenant_id', $tenantId)->get()->contains(fn (Product $p) => ($p->name['en'] ?? '') === $name['en']);

                if (! $exists) {
                    Product::create([
                        'tenant_id' => $tenantId,
                        'category_id' => isset($prod['category_id'], $categoryMap[$prod['category_id']]) ? $categoryMap[$prod['category_id']] : null,
                        'name' => $name,
                        'brand_name' => $prod['brand_name'] ?? null,
                        'generic_name' => $prod['generic_name'] ?? null,
                        'strength' => $prod['strength'] ?? null,
                        'sku' => $prod['sku'] ?? null,
                        'barcode' => $prod['barcode'] ?? null,
                        'type' => $prod['type'] ?? 'standard',
                        'base_unit' => $prod['base_unit'] ?? 'pcs',
                        'cost_price' => (float) ($prod['cost_price'] ?? 0),
                        'sell_price' => (float) ($prod['sell_price'] ?? 0),
                        'wholesale_price' => isset($prod['wholesale_price']) ? (float) $prod['wholesale_price'] : null,
                        'reorder_level' => (float) ($prod['reorder_level'] ?? 0),
                        'warranty_months' => (int) ($prod['warranty_months'] ?? 0),
                        'track_stock' => (bool) ($prod['track_stock'] ?? true),
                        'is_taxable' => (bool) ($prod['is_taxable'] ?? true),
                        'is_active' => (bool) ($prod['is_active'] ?? true),
                    ]);
                    $restored['products']++;
                }
            }

            return $restored;
        });

        AuditLogger::record(
            'backup.restored',
            "Restored shop backup (Products: {$counts['products']}, Customers: {$counts['customers']}, Suppliers: {$counts['suppliers']})",
            $counts,
            'warn',
            'tenant',
            $tenantId,
            $user,
        );

        return back()->with('success', __('Backup restored! Added :p products, :c customers, :s suppliers, :cat categories.', [
            'p' => $counts['products'],
            'c' => $counts['customers'],
            's' => $counts['suppliers'],
            'cat' => $counts['categories'],
        ]));
    }
}
