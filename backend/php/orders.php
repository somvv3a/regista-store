<?php
// الطلبات: POST من صفحة السلة (عام) — GET للعرض (بيحتاج المفتاح)
require __DIR__ . '/config.php';

try {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $d = body_json();
        $c = isset($d['customer']) && is_array($d['customer']) ? $d['customer'] : [];
        $items = isset($d['items']) && is_array($d['items']) ? $d['items'] : [];
        $name = trim(isset($c['name']) ? $c['name'] : '');
        $phone = preg_replace('/[^0-9+]/', '', isset($c['phone']) ? $c['phone'] : '');
        $addr = trim(isset($c['address']) ? $c['address'] : '');
        if (!$name || !$phone || !$addr || !$items) json_out(['error' => 'incomplete'], 400);
        if (count($items) > MAX_ORDER_ITEMS) json_out(['error' => 'too many items'], 400);

        $st = db()->prepare('INSERT INTO orders (ref, customer_name, customer_phone, customer_address, notes, items, total, status)
                             VALUES (?,?,?,?,?,?,?,?)');
        $st->execute([
            isset($d['id']) ? $d['id'] : ('ORD-' . time()),
            mb_substr($name, 0, 120),
            mb_substr($phone, 0, 30),
            mb_substr($addr, 0, 400),
            isset($c['notes']) ? mb_substr($c['notes'], 0, 1000) : '',
            json_encode($items, JSON_UNESCAPED_UNICODE),
            (int)(isset($d['total']) ? $d['total'] : 0),
            'new',
        ]);
        json_out(['ok' => true, 'id' => (int)db()->lastInsertId()]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        require_admin();
        $rows = db()->query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200')->fetchAll();
        $orders = array_map(function ($r) {
            return [
                'id' => $r['ref'],
                'ts' => $r['created_at'],
                'status' => $r['status'],
                'total' => (int)$r['total'],
                'items' => json_decode($r['items'], true) ?: [],
                'customer' => [
                    'name' => $r['customer_name'],
                    'phone' => $r['customer_phone'],
                    'address' => $r['customer_address'],
                    'notes' => $r['notes'],
                ],
            ];
        }, $rows);
        json_out(['orders' => $orders]);
    }

    json_out(['error' => 'method not allowed'], 405);
} catch (Throwable $e) {
    json_out(['error' => 'server', 'detail' => $e->getMessage()], 500);
}
