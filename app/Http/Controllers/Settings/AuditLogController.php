<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AuditLogController extends Controller
{
    public function index(Request $request): Response|StreamedResponse
    {
        AuditLogger::ensureTable();

        $from = $request->string('from')->toString() ?: today()->subDays(14)->toDateString();
        $to = $request->string('to')->toString() ?: today()->toDateString();
        $action = $request->string('action')->toString();
        $userId = $request->string('user_id')->toString();
        $severity = $request->string('severity')->toString();

        $query = AuditLog::with(['user:id,name,email', 'branch:id,name'])
            ->whereDate('created_at', '>=', $from)
            ->whereDate('created_at', '<=', $to)
            ->when($action && $action !== 'all', fn ($q) => $q->where('action', $action))
            ->when($userId && $userId !== 'all', fn ($q) => $q->where('user_id', (int) $userId))
            ->when($severity && $severity !== 'all', fn ($q) => $q->where('severity', $severity))
            ->latest('id');

        if ($request->string('export')->toString() === 'csv') {
            $rows = $query->limit(2000)->get();

            return response()->streamDownload(function () use ($rows): void {
                $out = fopen('php://output', 'w');
                fwrite($out, "\xEF\xBB\xBF");
                fputcsv($out, ['Timestamp', 'Staff User', 'Branch', 'Action', 'Severity', 'Summary', 'IP Address', 'Details']);
                foreach ($rows as $row) {
                    fputcsv($out, [
                        $row->created_at?->format('Y-m-d H:i:s'),
                        $row->user?->name ?? 'System',
                        $row->branch?->name ?? '',
                        AuditLog::ACTIONS[$row->action] ?? $row->action,
                        strtoupper($row->severity),
                        $row->summary,
                        $row->ip_address ?? '',
                        $row->meta ? json_encode($row->meta, JSON_UNESCAPED_UNICODE) : '',
                    ]);
                }
                fclose($out);
            }, "audit_trail_{$from}_to_{$to}.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
        }

        $statsQuery = AuditLog::whereDate('created_at', '>=', $from)->whereDate('created_at', '<=', $to);

        return Inertia::render('Settings/AuditLog', [
            'filters' => [
                'from' => $from,
                'to' => $to,
                'action' => $action ?: 'all',
                'user_id' => $userId ?: 'all',
                'severity' => $severity ?: 'all',
            ],
            'actions' => AuditLog::ACTIONS,
            'staff' => User::where('tenant_id', $request->user()->tenant_id)->orderBy('name')->get(['id', 'name']),
            'stats' => [
                'total' => (clone $statsQuery)->count(),
                'danger' => (clone $statsQuery)->where('severity', 'danger')->count(),
                'warn' => (clone $statsQuery)->where('severity', 'warn')->count(),
                'price_changes' => (clone $statsQuery)->where('action', 'product.price_changed')->count(),
            ],
            'logs' => $query->paginate(30)->withQueryString(),
        ]);
    }
}
