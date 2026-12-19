<?php
// إعدادات الاتصال بقاعدة البيانات — غيّر القيم دي ببيانات الاستضافة بتاعتك
define('DB_HOST', 'localhost');
define('DB_NAME', 'regista_store');
define('DB_USER', 'root');
define('DB_PASS', '');

// الرقم السري اللي بيحمي التعديل على المنتجات (لازم يطابق adminPin في لوحة التحكم)
define('ADMIN_KEY', '1234');

// حدود بسيطة لحماية الطلبات من السبام
define('MAX_ORDER_ITEMS', 40);

function db() {
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
    }
    return $pdo;
}

function json_out($data, $code = 200) {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function body_json() {
    $raw = file_get_contents('php://input');
    $d = json_decode($raw, true);
    return is_array($d) ? $d : [];
}

function require_admin() {
    $key = isset($_GET['key']) ? $_GET['key'] : (isset($_SERVER['HTTP_X_ADMIN_KEY']) ? $_SERVER['HTTP_X_ADMIN_KEY'] : '');
    if (!hash_equals(ADMIN_KEY, (string)$key)) {
        json_out(['error' => 'unauthorized'], 401);
    }
}
