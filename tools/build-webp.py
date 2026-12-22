#!/usr/bin/env python3
"""يبني نسخ WebP أصغر لكل صور المنتجات + خرائط صغيرة (blur) للتحميل التدريجي.

- الأصل .jpg/.png بيفضل زي ما هو في الريبو (مش بنمسحه ولا بنغيّره).
- لكل صورة بنطلع:  <name>-420.webp  و  <name>-820.webp  (بالعرض اللي بتترسم بيه فعلاً)
- وبنكتب assets/data/img-map.json فيه عرض كل نسخة + صورة 16px مشفّرة (data URI) للـ blur-up.

بيشتغل أكتر من مرة بأمان: بيتخطى أي ملف اتعمل خلاص.
    python3 tools/build-webp.py
"""
import base64, io, json, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIRS = [os.path.join(ROOT, "assets", "img", "products")]
OUT_JSON = os.path.join(ROOT, "assets", "data", "img-map.json")
SMALL, MID, LARGE = 420, 640, 820
Q = {420: 80, 640: 84, 820: 86}   # الجودة أهم من الحجم: الصور تفضل حادة
FORCE = True

def rel(p):
    return os.path.relpath(p, ROOT).replace(os.sep, "/")

def build():
    out = {}
    if os.path.exists(OUT_JSON):
        try: out = json.load(open(OUT_JSON))
        except Exception: out = {}
    files = []
    for d in SRC_DIRS:
        for f in sorted(os.listdir(d)):
            if f.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                files.append(os.path.join(d, f))
    made = skipped = 0
    for i, p in enumerate(files, 1):
        key = os.path.splitext(rel(p))[0]
        try:
            with Image.open(p) as im:
                im = im.convert("RGB")
                w0, h0 = im.size
                orig = os.path.getsize(p)
                entry = {"b": None, "s": 0, "m": 0, "l": 0}
                for tag, tw in (("s", SMALL), ("m", MID), ("l", LARGE)):
                    if tw > w0 + 80:
                        continue
                    w = min(tw, w0)
                    h = max(1, round(h0 * w / w0))
                    dest = f"{key}-{tw}.webp"
                    dp = os.path.join(ROOT, dest)
                    if FORCE or not os.path.exists(dp):
                        buf = io.BytesIO()
                        im.resize((w, h), Image.LANCZOS).save(buf, "WEBP", quality=Q[tw], method=6)
                        data = buf.getvalue()
                        if len(data) >= orig * 1.0:      # مكسبش حاجة؟ سيب الأصل
                            continue
                        open(dp, "wb").write(data)
                        made += 1
                    entry[tag] = w
                # صورة صغيرة جدًا للـ blur
                bw = 16
                bh = max(1, round(h0 * bw / w0))
                buf = io.BytesIO()
                im.resize((bw, bh), Image.LANCZOS).save(buf, "WEBP", quality=30, method=6)
                entry["b"] = "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()
                if entry["s"]:
                    out[key] = entry
                else:
                    skipped += 1
        except Exception as e:
            print("skip", key, e, file=sys.stderr)
        if i % 40 == 0:
            print(f"{i}/{len(files)} …", flush=True)
    json.dump(out, open(OUT_JSON, "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"done: {len(out)} images mapped, {made} webp written this run, {skipped} skipped")
    print("manifest KB", round(os.path.getsize(OUT_JSON) / 1024, 1))

if __name__ == "__main__":
    build()
