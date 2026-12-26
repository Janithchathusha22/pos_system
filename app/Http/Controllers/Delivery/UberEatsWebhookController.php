<?php

namespace App\Http\Controllers\Delivery;

use App\Http\Controllers\Controller;
use App\Models\DeliveryOrder;
use App\Models\DeliveryPlatform;
use App\Services\Delivery\DeliveryOrderService;
use App\Services\Delivery\UberEatsOrders;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;
use Throwable;

/**
 * Uber Eats calls this for every order. Uber sends the call again when the answer is not 200.
 */
class UberEatsWebhookController extends Controller
{
    public function __invoke(Request $request, UberEatsOrders $orders, DeliveryOrderService $service): Response
    {
        $platform = DeliveryPlatform::uberEats();
        abort_if($platform === null || ! $platform->is_enabled, 404);

        $expected = hash_hmac('sha256', $request->getContent(), (string) $platform->credentials['client_secret']);
        abort_unless(hash_equals($expected, strtolower((string) $request->header('X-Uber-Signature'))), 401);

        $orderId = $request->input('meta.resource_id');
        $storeId = $request->input('meta.user_id');

        // The order id becomes part of an API address, so only a real UUID is used.
        if (! Str::isUuid($orderId)) {
            return response('');
        }

        switch ($request->input('event_type')) {
            case 'orders.notification':
            case 'orders.scheduled.notification':
                try {
                    $orders->receive($orderId, (string) $storeId);
                } catch (Throwable $e) {
                    report($e);

                    return response('', 500);
                }
                break;

            case 'orders.cancel':
            case 'orders.failure':
                $order = DeliveryOrder::where('platform', DeliveryPlatform::UBER_EATS)->where('external_id', $orderId)->first();
                if ($order !== null) {
                    $service->cancelledByPlatform($order);
                }
                break;
        }

        return response('');
    }
}
