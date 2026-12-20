#!/usr/bin/env node
/**
 * استيراد منتجات من ملف CSV إلى كتالوج الموقع + توليد SQL لـ Supabase.
 *
 * الاستخدام:
 *   node tools/import-products.mjs products.csv
 *   node tools/import-products.mjs products.csv --write      # يحدّث assets/data/products.json
 *
 * أعمدة الملف (الهيدر مطلوب، وأي عمود ناقص يفضل زي ما هو):
 *   id,name,category,price,sizes,description,image
 *   - id: كود المنتج (لو فاضي بيتولد من الاسم)
 *   - category: tarngat | tarakat | clubs | tshirts | jackets | pants | shoes | sweats
 *   - price: رقم، أو فاضي = «السعر على واتساب»
 *   - sizes: بينهم مسافة أو فاصلة، مثال: M L XL 2XL
 *   - image: مسار داخل الموقع (assets/img/products/x.jpg) أو رابط صورة كامل
 *
 * قواعد الأمان المطبقة:
 *   - مفيش سعر أو مقاس بيتخترع: القيم الفاضية بتتسجل فاضية.
 *   - مفيش صورة تتحط على أكتر من منتج: أي صورة مستخدمة قبل كده بتترفض.
 *   - المنتج اللي من غير صورة بيتسجل placeholder:true.
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const write = args.includes("--write");
if (!file) {
  console.error("usage: node tools/import-products.mjs <products.csv> [--write]");
  process.exit(1);
}

const root = process.cwd();
const catalogPath = path.join(root, "assets/data/products.json");
const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ""));
}

const rows = parseCsv(fs.readFileSync(file, "utf8"));
const header = rows.shift().map((h) => h.trim().toLowerCase());
const col = (name) => header.indexOf(name);

const usedImages = new Set();
for (const p of catalog.products) for (const img of p.images || []) usedImages.add(img);

const byId = new Map(catalog.products.map((p) => [p.id, p]));
const report = { added: [], updated: [], skippedImages: [] };

for (const r of rows) {
  const get = (k) => (col(k) >= 0 ? String(r[col(k)] ?? "").trim() : "");
  const name = get("name");
  if (!name) continue;
  const id = get("id") || "p" + Buffer.from(name).toString("hex").slice(0, 8);
  const priceRaw = get("price").replace(/[^\d.]/g, "");
  const image = get("image");
  const sizes = get("sizes").split(/[\s,]+/).filter(Boolean);

  let images = [];
  if (image) {
    if (usedImages.has(image)) report.skippedImages.push({ id, image, reason: "already used" });
    else { images = [image]; usedImages.add(image); }
  }

  const patch = {
    id,
    name,
    cat: get("category") || (byId.get(id)?.cat ?? ""),
    price: priceRaw === "" ? null : Number(priceRaw),
    sizes,
    desc: get("description") || byId.get(id)?.desc || "",
    images,
    placeholder: images.length === 0,
  };

  const existing = byId.get(id);
  if (existing) { Object.assign(existing, patch); report.updated.push(id); }
  else { const p = { ...patch, old: null, details: "", badge: null }; catalog.products.push(p); byId.set(id, p); report.added.push(id); }
}

const dupCheck = new Map();
for (const p of catalog.products) for (const img of p.images || []) dupCheck.set(img, (dupCheck.get(img) || 0) + 1);
const dups = [...dupCheck].filter(([, n]) => n > 1);
if (dups.length) { console.error("رفضت الحفظ: صور مكررة:", dups); process.exit(2); }

if (write) {
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n", "utf8");
  console.log("كتبت", catalogPath);
}

const esc = (v) => (v === null || v === undefined ? "null" : "'" + String(v).replace(/'/g, "''") + "'");
const sql = ["-- شغّل السطور دي في Supabase SQL Editor (سطر واحد كل مرة)"];
for (const id of [...report.added, ...report.updated]) {
  const p = byId.get(id);
  sql.push(
    `insert into public.products (id,name,category,price,price_note,sizes,description,image_url,stock) values (${esc(p.id)},${esc(p.name)},${esc(p.cat)},${p.price === null ? "null" : p.price},${p.price === null ? "'السعر على واتساب'" : "null"},${esc((p.sizes || []).join(" ") || null)},${esc(p.desc || null)},${esc(p.images?.[0] || null)},true) on conflict (id) do update set name=excluded.name,category=excluded.category,price=excluded.price,price_note=excluded.price_note,sizes=excluded.sizes,description=excluded.description,image_url=excluded.image_url;`
  );
}
fs.writeFileSync(path.join(root, "tools/import-products.sql"), sql.join("\n") + "\n", "utf8");

console.log(JSON.stringify({
  added: report.added.length,
  updated: report.updated.length,
  skippedImages: report.skippedImages,
  withPhotos: catalog.products.filter((p) => (p.images || []).length).length,
  total: catalog.products.length,
  sql: "tools/import-products.sql",
}, null, 2));
