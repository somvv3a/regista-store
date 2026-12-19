-- ريجستا ستور — جداول قاعدة البيانات
-- شغّل الملف ده من phpMyAdmin على الاستضافة بعد ما تعمل قاعدة بيانات فاضية

CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  note VARCHAR(160) DEFAULT NULL,
  sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(60) NOT NULL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  cat VARCHAR(40) NOT NULL,
  price INT NOT NULL DEFAULT 0,
  old_price INT DEFAULT NULL,
  images JSON NOT NULL,
  description TEXT,
  sizes JSON NOT NULL,
  colors JSON NOT NULL,
  badge VARCHAR(60) DEFAULT NULL,
  featured TINYINT(1) NOT NULL DEFAULT 0,
  placeholder TINYINT(1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY cat_idx (cat)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ref VARCHAR(40) NOT NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL,
  customer_address VARCHAR(400) NOT NULL,
  notes TEXT,
  items JSON NOT NULL,
  total INT NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'new',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY created_idx (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO categories (id, name, note, sort_order) VALUES
('sets', 'أطقم وترنجات', 'طقم هودي + بنطلون', 1),
('jackets', 'جاكيتات', 'تراك جاكيت وويند بريكر', 2),
('hoodies', 'سويت شيرتات وهودي', 'قطن وخامات تقيلة', 3),
('clubs', 'أطقم أندية', 'تيشيرت + شورت', 4),
('gear', 'جزم وأدوات رياضية', 'بوت، شرابات، واقي', 5);
