<?php
// المنتجات: GET للقراءة (عام) — POST للحفظ (بيحتاج المفتاح)
require __DIR__ . '/config.php';

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $cats = db()->query('SELECT id, name, note FROM categories ORDER BY sort_order, id')->fetchAll();
        $rows = db()->query('SELECT * FROM products ORDER BY updated_at DESC')->fetchAll();
        $products = array_map(function ($r) {
            return [
                'id' => $r['id'],
                'name' => $r['name'],
                'cat' => $r['cat'],
                'price' => (int)$r['price'],
                'old' => $r['old_price'] ? (int)$r['old_price'] : null,
                'images' => json_decode($r['images'], true) ?: [],
                'desc' => $r['description'],
                'sizes' => json_decode($r['sizes'], true) ?: [],
                'colors' => json_decode($r['colors'], true) ?: [],
                'badge' => $r['badge'],
                'featured' => (bool)$r['featured'],
                'placeholder' => (bool)$r['placeholder'],
            ];
        }, $rows);
        json_out(['categories' => $cats, 'products' => $products]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        require_admin();
        $d = body_json();
        $cats = isset($d['categories']) && is_array($d['categories']) ? $d['categories'] : [];
        $products = isset($d['products']) && is_array($d['products']) ? $d['products'] : [];
        if (!$products) json_out(['error' => 'no products'], 400);

        $pdo = db();
        $pdo->beginTransaction();
        $pdo->exec('DELETE FROM categories');
        $cs = $pdo->prepare('INSERT INTO categories (id, name, note, sort_order) VALUES (?,?,?,?)');
        foreach ($cats as $i => $c) {
            $cs->execute([$c['id'], $c['name'], isset($c['note']) ? $c['note'] : null, $i]);
        }
        $pdo->exec('DELETE FROM products');
        $ps = $pdo->prepare('INSERT INTO products (id, name, cat, price, old_price, images, description, sizes, colors, badge, featured, placeholder)
                             VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
        foreach ($products as $p) {
            $ps->execute([
                $p['id'], $p['name'], $p['cat'], (int)$p['price'],
                isset($p['old']) && $p['old'] ? (int)$p['old'] : null,
                json_encode(isset($p['images']) ? $p['images'] : [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                isset($p['desc']) ? $p['desc'] : '',
                json_encode(isset($p['sizes']) ? $p['sizes'] : [], JSON_UNESCAPED_UNICODE),
                json_encode(isset($p['colors']) ? $p['colors'] : [], JSON_UNESCAPED_UNICODE),
                isset($p['badge']) ? $p['badge'] : null,
                !empty($p['featured']) ? 1 : 0,
                !empty($p['placeholder']) ? 1 : 0,
            ]);
        }
        $pdo->commit();
        json_out(['ok' => true, 'saved' => count($products)]);
    }

    json_out(['error' => 'method not allowed'], 405);
} catch (Throwable $e) {
    json_out(['error' => 'server', 'detail' => $e->getMessage()], 500);
}
