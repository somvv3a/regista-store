/* ريجستا ستور — المنطق المشترك + صفحات المتجر */
(function () {
  "use strict";
  var CART_KEY = "regista_cart_v1";
  var ORDERS_KEY = "regista_orders_v1";
  var CFG = { store: {}, categories: [], products: [] };

  /* ---------- أدوات ---------- */
  function isEn() { return !!(window.I18N && window.I18N.isEn()); }
  function T(x) { return window.I18N ? window.I18N.t(x) : x; }
  // عنوان الصفحة بيتثبت بعد الترجمة عشان ما يرجعش للعنوان الافتراضي
  function setDocTitle(t) { document.title = t; document.__arTitle = t; }
  function money(n) {
    var v = Number(n) || 0;
    return v.toLocaleString("en-US", { maximumFractionDigits: 0 }) + " " + (isEn() ? "EGP" : (CFG.store.currency || "ج.م"));
  }
  function el(sel, root) { return (root || document).querySelector(sel); }
  function els(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function toast(msg) {
    var t = el("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }
  function api(path) { return (CFG.apiBase || "") + path; }

  /* ---------- صور: نسخ WebP أخف + بلور صغير قبل ما الصورة توصل ---------- */
  var IMGMAP = {};
  var MAP_WAIT = fetch("assets/data/img-map.json", { cache: "force-cache" })
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (j) { IMGMAP = j || {}; })
    .catch(function () {});
  var SZ_CARD = "(max-width:520px) 46vw, (max-width:900px) 30vw, 260px";
  var SZ_CAT = "(max-width:759px) 44vw, 220px";
  var SZ_PD = "(max-width:759px) 100vw, 560px";
  var SZ_LINE = "76px";
  function mapKey(u) {
    var x = String(u || "").trim();
    if (!x || x.indexOf("http") === 0 || x.indexOf("data:") === 0 || x.charAt(0) === "/") return "";
    return x.replace(/\.(jpe?g|png|webp)$/i, "");
  }
  function imgSet(u) {
    var k = mapKey(u), e = k && IMGMAP[k];
    if (!e) return "";
    var out = [];
    if (e.s) out.push(k + "-420.webp " + e.s + "w");
    if (e.m) out.push(k + "-640.webp " + e.m + "w");
    if (e.l) out.push(k + "-820.webp " + e.l + "w");
    return out.join(",");
  }
  function imgAttrs(u, sizes) {
    var ss = imgSet(u);
    return ss ? ' srcset="' + ss + '" sizes="' + (sizes || "100vw") + '"' : "";
  }
  function imgBlur(u) {
    var k = mapKey(u), e = k && IMGMAP[k];
    return e && e.b ? e.b : "";
  }
  /* طبقة البلور بتحل محل الصورة لحد ما تتحمّل، وبنشيلها بعد كده */
  function blurLayer(u, cls) {
    var b = imgBlur(u);
    return b ? '<img class="' + (cls || "img-blur") + '" src="' + b + '" alt="" aria-hidden="true">' : "";
  }

  /* ---------- بيانات ---------- */
  function loadData() {
    var s = fetch("assets/data/settings.json", { cache: "no-cache" }).then(function (r) { return r.json(); });
    var p = fetch("assets/data/products.json", { cache: "no-cache" }).then(function (r) { return r.json(); });
    var mapWait = Promise.race([MAP_WAIT, new Promise(function (r) { setTimeout(r, 900); })]);
    return Promise.all([s, p, mapWait]).then(function (res) {
      CFG.store = res[0].store || {};
      CFG.demo = res[0].demo !== false;
      CFG.apiBase = res[0].apiBase || "";
      CFG.categories = res[1].categories || [];
      CFG.localAll = res[1].products || [];
      CFG.products = CFG.localAll.filter(function (x) { return !x.hidden && x.images && x.images.length; });
      // تعديلات محلية من لوحة التحكم (وضع المعاينة)
      try {
        var ov = JSON.parse(localStorage.getItem("regista_products_override"));
        if (ov && ov.products) { CFG.products = ov.products; if (ov.categories) CFG.categories = ov.categories; }
        var so = JSON.parse(localStorage.getItem("regista_settings_override"));
        if (so) CFG.store = Object.assign({}, CFG.store, so);
      } catch (e) {}
      return Promise.all([loadRemoteCatalog(), loadPayments()]).then(function () {});
    });
  }

  // كتالوج من Supabase (REST) مع كاش محلي وfallback على products.json
  var SB = { url: "https://mryslbdmcqzgpeednjuq.supabase.co", key: "sb_publishable_drd89pAg_G5K0pfpJR8AUw_0x2_TvW6" };
  function sbHeaders(extra) {
    var h = { "apikey": SB.key, "Authorization": "Bearer " + SB.key };
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }

  /* ---------- طرق الدفع (فودافون كاش / إنستاباي) ----------
     الأرقام بتيجي من إعدادات المحل في لوحة التحكم (settings.id = payments).
     مفيش رقم مكتوب في الكود، وأي طريقة مقفولة أو من غير رقم مش بتظهر للزبون خالص. */
  var PAY = { methods: [] };
  function digits(v) {
    return String(v == null ? "" : v)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/[^\d]/g, "");
  }
  function payMethodsFrom(d) {
    d = d || {};
    var out = [];
    var vf = d.vodafone || {}, ip = d.instapay || {};
    var num = digits(vf.number);
    if (vf.on === true && num) out.push({ id: "vodafone", name: "فودافون كاش", label: "رقم فودافون كاش", value: num });
    var ipa = String(ip.ipa || "").trim();
    if (ip.on === true && ipa) out.push({ id: "instapay", name: "إنستاباي", label: "عنوان إنستاباي", value: ipa });
    return out;
  }
  function loadPayments() {
    var got = fetch(SB.url + "/rest/v1/settings?id=eq.payments&select=data", { cache: "no-store", headers: sbHeaders() })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) { PAY.methods = payMethodsFrom(rows && rows[0] && rows[0].data); })
      .catch(function () { PAY.methods = []; });
    /* لو الإعدادات اتأخرت أو وقعت، المتجر بيفتح عادي من غير طرق الدفع */
    var cap = new Promise(function (r) { setTimeout(r, 3000); });
    return Promise.race([got, cap]);
  }
  function payAmount(total, unpriced) {
    if (!(total > 0)) return T("السعر على واتساب");
    return money(total) + (unpriced ? " + " + T("سعر على واتساب") : "");
  }
  /* علامة كل طريقة: شكل بسيط بلون البراند، مش شعار متطابق */
  var PAY_MARKS = {
    vodafone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7.2 12 17l6-9.8"/></svg>',
    instapay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 9.2h12.2M13.4 5.6l3.6 3.6-3.6 3.6M19.6 14.8H7.4M10.6 11.2 7 14.8l3.6 3.6"/></svg>'
  };
  function payValueHtml(v) {
    var s = esc(v);
    var at = s.lastIndexOf("@");
    if (at > 0 && at < s.length - 1) return s.slice(0, at + 1) + "<wbr>" + s.slice(at + 1);
    return s;
  }
  function payCardHtml(m, amount) {
    var copyLbl = T("انسخ");
    var amountText = !/[0-9]/.test(amount);
    return '<article class="pay-card pay-card--' + esc(m.id) + '">' +
        '<div class="pay-card-head">' +
          '<span class="pay-mark" aria-hidden="true">' + (PAY_MARKS[m.id] || "") + '</span>' +
          '<b class="pay-name">' + esc(T(m.name)) + '</b>' +
        '</div>' +
        '<div class="pay-amount' + (amountText ? " pay-amount--text" : "") + '">' +
          '<span class="pay-amount-lbl">' + esc(T("المبلغ المطلوب")) + '</span>' +
          '<span class="pay-amount-val">' + esc(amount) + '</span>' +
        '</div>' +
        '<div class="pay-dest">' +
          '<small>' + esc(T(m.label)) + '</small>' +
          '<div class="pay-field">' +
            '<span class="pay-dest-val">' + payValueHtml(m.value) + '</span>' +
            '<button type="button" class="pay-copy" data-copy="' + esc(m.value) + '" aria-label="' + esc(copyLbl) + '">' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5.6A2.1 2.1 0 0 0 12.9 3.5H6.6A2.1 2.1 0 0 0 4.5 5.6v6.3A2.1 2.1 0 0 0 6.6 14"/></svg>' +
              '<span class="pay-copy-txt" aria-live="polite">' + esc(copyLbl) + '</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</article>';
  }
  function payBlockHtml(total, unpriced, opts) {
    if (!PAY.methods.length) return "";
    opts = opts || {};
    var amount = payAmount(total, unpriced);
    var head = opts.title === false ? "" :
      '<div class="pay-top"><h3 class="pay-title">' + esc(T("طرق الدفع")) + '</h3>' +
      '<span class="pay-badge">' + esc(T("تحويل يدوي")) + '</span></div>';
    var steps = '<ol class="pay-steps">' +
        '<li>' + esc(T("اختار الطريقة")) + '</li>' +
        '<li>' + esc(T("حوّل المبلغ")) + '</li>' +
        '<li>' + esc(T("ابعت صورة التحويل على واتساب")) + '</li>' +
      '</ol>';
    return head +
      '<p class="pay-lead">' + esc(T("التحويل بيتم من تطبيق المحفظة أو البنك، والمحل بيأكد الطلب بنفسه بعد ما توصله صورة التحويل.")) + '</p>' +
      steps +
      '<div class="pay-cards">' + PAY.methods.map(function (m) { return payCardHtml(m, amount); }).join("") + '</div>' +
      '<p class="pay-note">' + esc(T("المبلغ ده قيمة المنتجات بس — الشحن بيتحدد مع المندوب على واتساب.")) + '</p>';
  }
  function copyText(v, btn) {
    function done() {
      if (!btn) return;
      var lbl = btn.querySelector(".pay-copy-txt");
      btn.setAttribute("data-copied", "1");
      if (lbl) lbl.textContent = T("اتنسخ ✓");
      clearTimeout(btn.__payT);
      btn.__payT = setTimeout(function () {
        btn.removeAttribute("data-copied");
        if (lbl) lbl.textContent = T("انسخ");
      }, 1800);
    }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = v; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "-1000px"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      document.body.removeChild(ta);
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(v).then(done).catch(fallback);
        return;
      }
    } catch (e) {}
    fallback();
  }
  function normImages(v) {
    var arr = [];
    if (Array.isArray(v)) arr = v.slice();
    else if (typeof v === "string" && v) {
      var t = v.trim();
      if (t.charAt(0) === "[") { try { var j = JSON.parse(t); if (Array.isArray(j)) arr = j; } catch (e) { arr = []; } }
      else arr = t.split(",");
    }
    return arr.map(function (x) { return String(x == null ? "" : x).trim(); })
      .filter(function (x) { return x.length > 3 && x.charAt(0) !== "["; });
  }
  // قسم الحذاء (استارز / ترتان) — بيتحدد من أول كلمة في اسم المنتج زي ما الكتالوج بيسجلها
  function shoeSection(r) {
    var v = String(r.section || r.subcat || r.subcategory || r.shoe_type || r.tag || "").trim().toLowerCase();
    if (v.indexOf("star") > -1 || v.indexOf("استارز") > -1 || v.indexOf("ستارز") > -1) return "stars";
    if (v.indexOf("ترتان") > -1 || v.indexOf("taratan") > -1) return "taratan";
    var n = String(r.name || "").replace(/^\s+/, "");
    if (/^(استارز|ستارز)/.test(n)) return "stars";
    if (/^ترتان/.test(n)) return "taratan";
    return "";
  }
  var SHOE_SECTIONS = [{ id: "stars", name: "استارز" }, { id: "taratan", name: "ترتان" }];
  function rowToProduct(r) {
    var sizes = r.sizes ? String(r.sizes).split(/[\s,]+/).filter(Boolean) : [];
    var colors = r.colors ? String(r.colors).split(/[,،\n]+/).map(function (s) { return s.trim(); }).filter(Boolean) : [];
    var images = normImages([r.image_url].concat(normImages(r.gallery)));
    return {
      id: r.id, name: r.name, cat: r.category || "", sec: shoeSection(r), price: r.price,
      old: (r.old_price === null || r.old_price === undefined || !(Number(r.old_price) > 0)) ? null : Number(r.old_price),
      badge: r.badge || null,
      images: images, sizes: sizes, colors: colors, desc: r.description || "", details: r.details || "",
      price_note: r.price_note || "", in_stock: r.stock !== false, featured: r.featured === true
    };
  }
  function applyCatalog(products) {
    // نكمّل بيانات العرض (خصومات/شارات/تفاصيل) من الملف المحلي لو موجودة
    var local = {};
    (CFG.localAll || CFG.products || []).forEach(function (p) { local[p.id] = p; });
    products.forEach(function (p) {
      var l = local[p.id];
      if (!l) return;
      if (!p.old && l.old) p.old = l.old;
      if (!p.badge && l.badge) p.badge = l.badge;
      if (l.details) p.details = l.details;
      if (!p.desc && l.desc) p.desc = l.desc;
      p.images = normImages(p.images);
      if (!p.images.length && l.images) p.images = normImages(l.images);
      if (!p.sizes.length && l.sizes && l.sizes.length) p.sizes = l.sizes.slice();
      if (!p.colors.length && l.colors && l.colors.length) p.colors = l.colors.slice();
      if (l.featured) p.featured = true;
      if (l.placeholder) p.placeholder = true;
      if (l.hidden) p.hidden = true;
    });
    CFG.products = products.filter(function (x) { return !x.hidden && x.images && x.images.length; });
  }
  function loadRemoteCatalog() {
    return fetch(SB.url + "/rest/v1/products?select=*&order=name.asc", { cache: "no-store", headers: sbHeaders() })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        if (rows && rows.length) {
          var products = rows.map(rowToProduct);
          applyCatalog(products);
          try { localStorage.setItem("regista_catalog_cache", JSON.stringify({ categories: CFG.categories, products: products, ts: Date.now() })); } catch (e) {}
          return;
        }
        throw new Error("empty");
      })
      .catch(function () {
        try {
          var c = JSON.parse(localStorage.getItem("regista_catalog_cache"));
          if (c && c.products && c.products.length) {
            CFG.categories = c.categories || CFG.categories;
            CFG.products = c.products;
            var n = document.getElementById("catalog-note");
            if (n) { n.style.display = "block"; n.textContent = "المنتجات بتتحدث دلوقتي — اللي معروض آخر نسخة محفوظة عندك."; }
          }
        } catch (e) {}
      });
  }

  /* عدّاد المشاهدات: مرة واحدة لكل زيارة، وبعد ما الصفحة تخلص تحميل — مش بيأخر حاجة */
  function countView(id) {
    if (!id) return;
    try { if (sessionStorage.getItem("rv_" + id)) return; sessionStorage.setItem("rv_" + id, "1"); } catch (e) {}
    setTimeout(function () {
      fetch(SB.url + "/rest/v1/rpc/increment_view", {
        method: "POST",
        headers: sbHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ p_id: id }),
        keepalive: true
      }).catch(function () {});
    }, 1500);
  }

  /* ---------- السلة ---------- */
  function getCart() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } }
  function saveCart(c) { localStorage.setItem(CART_KEY, JSON.stringify(c)); paintCount(); }
  function cartCount() { return getCart().reduce(function (n, l) { return n + (Number(l.qty) || 0); }, 0); }
  function paintCount() { els("[data-cart-count]").forEach(function (n) { n.textContent = cartCount(); }); }
  function addToCart(id, size, color, qty) {
    var prod = productById(id);
    if (prod && prod.in_stock === false) { toast(T("المنتج ده خلص دلوقتي — كلمنا نجيبهولك")); return; }
    var c = getCart();
    var key = [id, size || "", color || ""].join("|");
    var line = c.filter(function (l) { return [l.id, l.size || "", l.color || ""].join("|") === key; })[0];
    if (line) { line.qty += qty; if (prod) { line.name = prod.name; line.price = prod.price; } }
    else c.push({ id: id, size: size || "", color: color || "", qty: qty, name: prod ? prod.name : "", price: prod ? prod.price : null });
    saveCart(c);
  }
  function setQty(idx, qty) {
    var c = getCart();
    if (!c[idx]) return;
    if (qty <= 0) c.splice(idx, 1); else c[idx].qty = qty;
    saveCart(c);
  }
  function productById(id) { return CFG.products.filter(function (p) { return p.id === id; })[0]; }
  function liveCats() {
    return (CFG.categories || []).filter(function (c) {
      return (CFG.products || []).some(function (p) { return p.cat === c.id; });
    });
  }
  function catName(id) { var c = CFG.categories.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ""; }

  /* ---------- الترتيب: اللي عليه سعر يطلع الأول ---------- */
  // الزائر لازم يلاقي حاجة يقدر يشتريها من غير ما يدور في نص المنتجات اللي سعرها على واتساب
  function buyRank(p) {
    if (!(Number(p && p.price) > 0)) return 2;          // من غير سعر: آخر حاجة
    return p.in_stock === false ? 1 : 0;                 // عليه سعر بس خلص: قبل اللي من غير سعر
  }
  function buyableFirst(a, b) { return buyRank(a) - buyRank(b); }

  /* ---------- كروت ---------- */
  function phTile(name, small, price) {
    return '<div class="ph-tile">' +
      '<span class="ph-mark">R</span>' +
      '<span class="ph-name">' + esc(name) + '</span>' +
      (price ? '<span class="ph-price">' + money(price) + '</span>' : '') +
      '<small>' + (small || "الصورة قريباً من المحل") + '</small></div>';
  }
  function waLink(text) { return "https://wa.me/" + CFG.store.whatsapp + "?text=" + encodeURIComponent(text); }
  /* شريط صغير بيتحرك على صورة كل كارت — بيعرض تفاصيل المنتج نفسها من وصفه */
  var DETAILS = [
    [/نص سوستة|نصف سوستة|نص سحاب/, "نص سوستة"],
    [/سوستة كاملة|سحاب كامل|بسوستة|بسحاب/, "سوستة كاملة"],
    [/سوستة|سحاب/, "سوستة"],
    [/تطريز/, "تطريز"],
    [/مطبوع|طبع/, "مطبوع"],
    [/كامو/, "نقشة كامو"],
    [/نقشة/, "نقشة"],
    [/شبك/, "شبك"],
    [/وتر بروف|مقاوم للماء|مضاد للماء/, "وتر بروف"],
    [/قطن/, "قطن"],
    [/بوليستر/, "بوليستر"],
    [/أوفر سايز|اوفر سايز|واسع/, "أوفر سايز"],
    [/حزام مطاطي/, "حزام مطاطي"],
    [/ياقة واقفة/, "ياقة واقفة"],
    [/أكمام مطاطية|اساور مطاطية/, "أكمام مطاطية"],
    [/جيوب/, "جيوب"],
    [/سنون/, "نعل بسنون"],
    [/مبطن/, "مبطن"],
    [/دراي|dry/i, "دراي فيت"],
    [/خطوط/, "خطوط"]
  ];
  function bandTags(p) {
    if (!p || p.cat === "shoes") return [];           /* الأحذية من غير شريط */
    var text = String(p.desc || "") + " " + String(p.details || "") + " " + String(p.name || "");
    var out = [];
    for (var i = 0; i < DETAILS.length && out.length < 4; i++) {
      var re = DETAILS[i][0], label = DETAILS[i][1];
      if (out.indexOf(label) > -1) continue;
      if (re.test(text)) out.push(label);
    }
    /* لو السوستة اتقالت بتفصيلها، مش محتاجين الكلمة العامة */
    if (out.indexOf("سوستة كاملة") > -1 || out.indexOf("نص سوستة") > -1) {
      out = out.filter(function (x) { return x !== "سوستة"; });
    }
    return out;
  }
  function bandHTML(p) {
    var list = bandTags(p);
    if (!list.length) return "";
    var tags = list.map(function (t) { return '<span class="band-tag">' + esc(t) + "</span>"; }).join("");
    /* أقل من تلات: يفضل واقف زي ما هو. تلات أو أكتر: يمشي في شريط متواصل */
    if (list.length < 3) return '<div class="card-band" aria-hidden="true"><span class="band-set">' + tags + "</span></div>";
    /* تلات نسخ: عشان الشريط يغطي عرض الكارت كله وإحنا بنلف، من غير فراغ في الآخر */
    return '<div class="card-band" aria-hidden="true"><span class="band-set">' + tags + '</span><span class="band-set">' + tags + '</span><span class="band-set">' + tags + "</span></div>";
  }
  function cardHTML(p) {
    var off = p.old && p.price && p.old > p.price ? Math.round((1 - p.price / p.old) * 100) : 0;
    var badge = p.badge || (off ? T("عرض") : "");
    var stockBadge = p.in_stock === false ? '<span class="card-stock out">' + T("غير متوفر") + '</span>' : '';
    var hasImg = p.images && p.images.length && p.images[0];
    var href = "product.html?id=" + encodeURIComponent(p.id);
    var frames = hasImg ? p.images.slice(0, 4).map(function (src, i) {
      return '<img class="card-frame' + (i === 0 ? " on" : "") + '" data-i="' + i + '" src="' + esc(src) + '"' + imgAttrs(src, SZ_CARD) +
        ' alt="' + (i === 0 ? esc(p.name) : "") + '"' + (i === 0 ? "" : ' aria-hidden="true"') + ' loading="lazy" decoding="async">';
    }).join("") : "";
    var media = '<a class="card-media' + (hasImg ? "" : " ph") + '" href="' + href + '">' +
        (badge ? '<span class="card-badge">' + esc(badge) + '</span>' : '') +
        (off ? '<span class="card-off">-' + off + '%</span>' : '') +
        (hasImg ? frames + blurLayer(p.images[0], "img-blur card-blur") + bandHTML(p) : phTile(p.name, null, p.price)) +
      '</a>';
    var priceHtml = p.price
      ? '<div class="card-price"><b>' + money(p.price) + '</b>' + (p.old ? '<s>' + money(p.old) + '</s>' : '') + '</div>'
      : '<div class="card-price"><b class="ask">السعر على واتساب</b></div>';
    /* منتج بأكثر من مقاس: الزبون يختار بنفسه في صفحة المنتج — مش بناخد أول مقاس عنه */
    var pickSize = (p.sizes || []).length > 1;
    var action = (p.price && p.in_stock === false)
      ? '<a class="card-add" href="' + waLink(T("استفسار عن: ") + p.name) + '" target="_blank" rel="noopener noreferrer">' + T("اسأل على واتساب") + '</a>'
      : (p.price
        ? (pickSize
          ? '<a class="card-add" href="' + href + '">' + T("اختار المقاس") + '</a>'
          : '<button class="card-add" data-add="' + esc(p.id) + '">أضف للسلة</button>')
        : '<a class="card-add" href="' + waLink(T("استفسار عن: ") + p.name) + '" target="_blank" rel="noopener noreferrer">اسأل على واتساب</a>');
    return '<article class="card">' + media +
        '<div class="card-body">' +
          '<span class="card-cat">' + esc(catName(p.cat)) + '</span>' +
          stockBadge +
          '<h3 class="card-title"><a href="' + href + '">' + esc(p.name) + '</a></h3>' +
          priceHtml + action +
        '</div></article>';
  }
  function skeleton(host, n) {
    if (!host || host.getAttribute("data-ready") === "1") return;
    var out = "";
    for (var i = 0; i < (n || 4); i++) out += '<div class="card skel"><div class="skel-media"></div><div class="card-body"><div class="skel-line"></div><div class="skel-line short"></div></div></div>';
    host.innerHTML = out;
  }
  function paintGrid(host, list) {
    if (host) host.setAttribute("data-ready", "1");
    if (!host) return;
    host.innerHTML = list.length ? list.map(cardHTML).join("") : '<div class="empty" style="grid-column:1/-1"><b>مفيش منتجات هنا</b>جرّب كلمة بحث تانية أو قسم مختلف.</div>';
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-add]");
    if (!b) return;
    var p = productById(b.getAttribute("data-add"));
    if (!p) return;
    addToCart(p.id, (p.sizes || [])[0] || "", (p.colors || [])[0] || "", 1);
    toast(T("اتضاف للسلة — ") + p.name);
  });

  /* ---------- هيدر ---------- */
  function initChrome() {
    paintCount();
    /* زرار «انسخ» اللي جوه كروت الدفع */
    if (!document.__payCopyBound) {
      document.__payCopyBound = true;
      document.addEventListener("click", function (e) {
        var b = e.target && e.target.closest ? e.target.closest("[data-copy]") : null;
        if (b) copyText(b.getAttribute("data-copy"), b);
      });
    }
    // زرار واتساب عائم في كل صفحة
    if (!el("#wa-float") && document.body.getAttribute("data-page") !== "console") {
      var wa = document.createElement("a");
      wa.id = "wa-float";
      wa.className = "wa-float";
      wa.href = "https://wa.me/" + (CFG.store.whatsapp || "201025534429");
      wa.target = "_blank";
      wa.rel = "noopener";
      wa.setAttribute("aria-label", "كلّمنا على واتساب");
      wa.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.5 15.2L2 22l4.9-1.4A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.2 1.2-1.7 1.2-.4 0-1 .1-3.2-.9-2.6-1.2-4.2-4-4.3-4.2-.1-.2-1-1.4-1-2.6 0-1.2.6-1.8.8-2 .2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .6l-.4.6c-.1.2-.3.3-.1.6.1.2.6 1 1.3 1.6.9.8 1.6 1 1.9 1.2.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.8.9c.2.1.4.2.4.3.1.2.1.7-.1 1.2z"/></svg>';
      document.body.appendChild(wa);
    }
    var bar = el("#demo-bar");
    if (bar) {
      if (localStorage.getItem("regista_demo_hidden") === "1") bar.remove();
      var x = el("button", bar);
      if (x) x.addEventListener("click", function () { localStorage.setItem("regista_demo_hidden", "1"); bar.remove(); });
    }
    var toggle = el(".menu-toggle"), drawer = el("#drawer");
    if (toggle && drawer) {
      toggle.addEventListener("click", function () { drawer.classList.add("open"); });
      els("[data-close-drawer]").forEach(function (n) { n.addEventListener("click", function () { drawer.classList.remove("open"); }); });
    }
    // بيانات المتجر في كل الصفحات
    els("[data-store='phone']").forEach(function (n) { n.textContent = CFG.store.phone; n.href = "tel:" + CFG.store.phoneIntl; });
    els("[data-store='wa']").forEach(function (n) { n.href = "https://wa.me/" + CFG.store.whatsapp; });
    els("[data-store='address']").forEach(function (n) { n.textContent = CFG.store.address; });
    els("[data-store='email']").forEach(function (n) { n.textContent = CFG.store.email; n.href = "mailto:" + CFG.store.email; });
    els("[data-store='fb']").forEach(function (n) { n.href = CFG.store.facebook; });
    els("[data-store='hours']").forEach(function (n) { n.textContent = CFG.store.hours; });
    els("[data-store='map']").forEach(function (n) { n.href = CFG.store.mapUrl; });
    paintSocial();
  }

  /* ---------- سوشيال ---------- */
  var SOCIAL = [
    { key: "facebook", label: "فيسبوك", icon: '<path d="M13.4 21v-7.6h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4.1 1.5-4.1 4.1v2.1H7.5v3h2.6V21h3.3z"/>' },
    { key: "instagram", label: "انستجرام", placeholder: true, icon: '<path d="M7.6 2h8.8A5.6 5.6 0 0 1 22 7.6v8.8A5.6 5.6 0 0 1 16.4 22H7.6A5.6 5.6 0 0 1 2 16.4V7.6A5.6 5.6 0 0 1 7.6 2zm0 2A3.6 3.6 0 0 0 4 7.6v8.8A3.6 3.6 0 0 0 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6A3.6 3.6 0 0 0 16.4 4H7.6zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm5.4-3.1a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4z"/>' },
    { key: "tiktok", label: "تيك توك", icon: '<path d="M16.6 2h-3v13.1a2.6 2.6 0 1 1-2-2.5v-3a5.6 5.6 0 1 0 5 5.5V9.3a6.8 6.8 0 0 0 3.4 1V7.2a3.9 3.9 0 0 1-3.4-3.6V2z"/>' }
  ];
  function socialHtml() {
    var out = "";
    SOCIAL.forEach(function (s) {
      var url = String((CFG.store || {})[s.key] || "").trim();
      var svg = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" focusable="false" fill="currentColor">' + s.icon + "</svg>";
      if (!/^https?:\/\//i.test(url)) {
        if (s.placeholder) out += '<span class="social-btn is-inert" role="img" aria-label="' + esc(s.label) + '" title="' + esc(s.label) + '">' + svg + "</span>";
        return;
      }
      out += '<a class="social-btn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(s.label) + '" title="' + esc(s.label) + '">' + svg + "</a>";
    });
    return out;
  }
  function paintSocial() {
    var html = socialHtml();
    els("[data-social]").forEach(function (n) {
      if (html) { n.innerHTML = html; n.hidden = false; } else { n.hidden = true; }
    });
    var panel = el(".drawer-panel");
    if (panel && html && !el("[data-social]", panel)) {
      var row = document.createElement("div");
      row.className = "social-row social-row-drawer";
      row.setAttribute("data-social", "");
      row.innerHTML = html;
      panel.appendChild(row);
    }
  }

  /* ---------- الرئيسية ---------- */
  function initHome() {
    skeleton(el("#home-featured"), 4);
    var sc = document.getElementById("stat-cats");
    if (sc) sc.textContent = liveCats().length + " " + T("أقسام");
    var catHost = el("#home-cats");
    if (catHost) {
      var imgFor = {};
      liveCats().forEach(function (c) {
        var p = CFG.products.filter(function (x) { return x.cat === c.id && x.images && x.images.length; })[0];
        imgFor[c.id] = p ? p.images[1] || p.images[0] : "";
      });
      catHost.innerHTML = liveCats().map(function (c) {
        var src = imgFor[c.id];
        var media = src
          ? '<img src="' + esc(src) + '"' + imgAttrs(src, SZ_CAT) + ' alt="' + esc(c.name) + '" loading="lazy">'
          : '<div class="ph-tile cat-ph"><span>' + esc(c.name) + '</span><small>صور قريباً</small></div>';
        return '<a class="cat" href="shop.html?cat=' + encodeURIComponent(c.id) + '">' + media + '<div><b>' + esc(c.name) + '</b><span>' + esc(c.note || "") + '</span></div></a>';
      }).join("");
    }
    paintGrid(el("#home-featured"), CFG.products.filter(function (p) { return p.featured; }).sort(buyableFirst).slice(0, 8));
    paintGrid(el("#home-offers"), CFG.products.filter(function (p) { return p.old && p.old > p.price; }).slice(0, 4));
  }

  /* ---------- البحث: بيتجاهل فروق رسم الحروف ويقبل كلمات مرادفة ---------- */
  // «أحذية» و«احذيه» و«جزمة» و«shoes» كلهم لازم يوصلوا لنفس المنتجات
  var HARAKAT_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  function normTxt(s) {
    return String(s == null ? "" : s).toLowerCase()
      .replace(HARAKAT_RE, "")
      .replace(/[أإآٱٲٳ]/g, "ا")
      .replace(/[ىئ]/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/ة/g, "ه")
      .replace(/[^\u0621-\u064Aa-z0-9\u0660-\u0669]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  // مجموعات كلمات ليها نفس المعنى في المحل — أي كلمة في المجموعة بتجيب الباقي
  var SYN_GROUPS = [
    ["احذيه", "حذاء", "جزمه", "جزم", "كوتشي", "شوز", "صابو", "بوت", "shoe", "shoes", "sneaker", "sneakers", "boot", "boots"],
    ["تيشيرت", "تيشرت", "تيشيرتات", "قميص", "tshirt", "tshirts", "shirt", "shirts", "tee"],
    ["جاكيت", "جاكيتات", "جاكت", "جواكت", "jacket", "jackets"],
    ["بنطلون", "بناطيل", "بنطال", "شروال", "pants", "trousers", "joggers"],
    ["ترنج", "ترنجات", "تراك", "تراكات", "طقم", "اطقم", "tracksuit", "tracksuits", "track", "sets"],
    ["سويت", "سويتشيرت", "هودي", "sweatshirt", "sweatshirts", "hoodie"],
    ["كره", "كورة", "ball", "football"],
    ["شنطه", "شنط", "bag", "bags"],
    ["اطفال", "طفل", "ولادي", "kids", "kid"],
    ["اديداس", "adidas"],
    ["نايك", "nike"],
    ["بوما", "puma"],
    ["ريبوك", "reebok"],
    ["امبرو", "umbro"],
    ["كابا", "kappa"],
    ["ديادورا", "diadora"],
    ["ميزونو", "mizuno"]
  ];
  var SYN = {};
  SYN_GROUPS.forEach(function (g) {
    var words = g.map(normTxt).filter(Boolean);
    words.forEach(function (w) {
      var set = SYN[w] || (SYN[w] = []);
      words.forEach(function (x) { if (set.indexOf(x) < 0) set.push(x); });
    });
  });
  // الكلمة ومعاها مرادفاتها، ومعاها نسختها من غير «ال» في الأول
  function queryTerms(tok) {
    var out = (SYN[tok] || [tok]).slice();
    if (tok.length > 3 && tok.slice(0, 2) === "ال") {
      var bare = tok.slice(2);
      (SYN[bare] || [bare]).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
    }
    return out;
  }
  // نص المنتج اللي البحث بيدور فيه، بيتحسب مرة واحدة
  function searchHay(p) {
    if (p._hay != null) return p._hay;
    var c = CFG.categories.filter(function (x) { return x.id === p.cat; })[0] || {};
    var parts = [p.name, p.name_en || "", c.name || "", c.name_en || "", (p.colors || []).join(" "), p.desc || "", p.details || "", p.badge || ""];
    p._hay = normTxt(parts.join(" "));
    return p._hay;
  }
  // كلمة إنجليزي أو رقم: لازم تكون كلمة كاملة (مش جوه كلمة تانية)
  function hitTerm(hay, term) {
    if (!term) return false;
    if (/^[a-z0-9]+$/.test(term)) return (" " + hay + " ").indexOf(" " + term + " ") > -1;
    return hay.indexOf(term) > -1;
  }
  // كل كلمة في البحث لازم تتحقق، وكل كلمة بتقبل مرادفاتها
  function matchQuery(p, q) {
    var toks = normTxt(q).split(" ").filter(Boolean);
    if (!toks.length) return true;
    var hay = searchHay(p);
    for (var i = 0; i < toks.length; i++) {
      var terms = queryTerms(toks[i]), hit = false;
      for (var j = 0; j < terms.length; j++) {
        if (hitTerm(hay, terms[j])) { hit = true; break; }
      }
      if (!hit) return false;
    }
    return true;
  }

  /* ---------- المتجر ---------- */
  function initShop() {
    skeleton(el("#shop-grid"), 8);
    var grid = el("#shop-grid"), search = el("#shop-search"), sort = el("#shop-sort"), count = el("#shop-count");
    var params = new URLSearchParams(location.search);
    var SORTS = ["featured", "price-asc", "price-desc"];
    var state = {
      cat: params.get("cat") || "all",
      sec: params.get("sec") || "",
      q: params.get("q") || "",
      sort: params.get("sort") || "featured"
    };
    if (SORTS.indexOf(state.sort) < 0) state.sort = "featured";
    var knownCats = ["all"].concat(liveCats().map(function (c) { return c.id; }));
    if (knownCats.indexOf(state.cat) < 0) state.cat = "all";
    if (search) search.value = state.q;
    var chips = el("#shop-chips");
    // صف تاني أصغر تحت «احذيه» — بيظهر بس لما القسم يكون مفتوح
    var subHost = document.createElement("div");
    subHost.className = "chips chips-sub";
    subHost.id = "shop-subchips";
    subHost.hidden = true;
    if (chips && chips.parentNode) chips.parentNode.insertBefore(subHost, chips.nextSibling);
    var hasSections = CFG.products.some(function (p) { return p.cat === "shoes" && p.sec; });
    if (!hasSections) state.sec = "";
    if (SHOE_SECTIONS.map(function (x) { return x.id; }).indexOf(state.sec) < 0) state.sec = "";
    function secCount(id) { return CFG.products.filter(function (p) { return p.cat === "shoes" && p.sec === id; }).length; }
    function paintChips() {
      var list = [{ id: "all", name: "كل المنتجات" }].concat(liveCats());
      chips.innerHTML = list.map(function (c) {
        var on = c.id === state.cat;
        return '<button class="chip' + (on ? " active" : "") + '" data-cat="' + c.id + '">' + esc(c.name) + "</button>";
      }).join("");
      var showSub = hasSections && state.cat === "shoes";
      subHost.hidden = !showSub;
      if (!showSub) { subHost.innerHTML = ""; return; }
      var all = CFG.products.filter(function (p) { return p.cat === "shoes"; }).length;
      var html = '<button class="chip chip-sub' + (!state.sec ? " active" : "") + '" data-sec="">الكل (' + all + ")</button>";
      html += SHOE_SECTIONS.map(function (sec) {
        var n = secCount(sec.id);
        if (!n) return "";
        var on = state.sec === sec.id;
        return '<button class="chip chip-sub' + (on ? " active" : "") + '" data-sec="' + sec.id + '">' + esc(sec.name) + " (" + n + ")</button>";
      }).join("");
      subHost.innerHTML = html;
    }
    if (chips) {
      paintChips();
      function onChip(e) {
        var s = e.target.closest("[data-sec]");
        if (s) {
          state.cat = "shoes"; state.sec = s.getAttribute("data-sec") || "";
          paintChips(); render(); return;
        }
        var b = e.target.closest("[data-cat]"); if (!b) return;
        var c = b.getAttribute("data-cat");
        if (c !== state.cat) state.sec = "";
        state.cat = c;
        paintChips(); render();
      }
      chips.addEventListener("click", onChip);
      subHost.addEventListener("click", onChip);
    }
    // الفلتر بيتكتب في العنوان، فالتحديث واللينك والرجوع بيرجعوا لنفس الشوفة
    function syncUrl() {
      try {
        var u = new URL(location.href);
        var p = u.searchParams;
        if (state.cat && state.cat !== "all") p.set("cat", state.cat); else p.delete("cat");
        if (state.cat === "shoes" && state.sec) p.set("sec", state.sec); else p.delete("sec");
        var q = state.q.trim();
        if (q) p.set("q", q); else p.delete("q");
        if (state.sort && state.sort !== "featured") p.set("sort", state.sort); else p.delete("sort");
        var next = u.pathname + (p.toString() ? "?" + p.toString() : "") + u.hash;
        if (next !== location.pathname + location.search + location.hash) history.replaceState(null, "", next);
      } catch (e) {}
    }
    function render() {
      syncUrl();
      var list = CFG.products.filter(function (p) {
        var okCat = state.cat === "all" || p.cat === state.cat;
        if (okCat && state.sec) okCat = p.cat === "shoes" && p.sec === state.sec;
        var okQ = matchQuery(p, state.q);
        return okCat && okQ;
      });
      // المنتجات اللي من غير سعر تروح في الآخر، مش الأول
      if (state.sort === "price-asc") list.sort(function (a, b) { return (Number(a.price) || Infinity) - (Number(b.price) || Infinity); });
      else if (state.sort === "price-desc") list.sort(function (a, b) { return (Number(b.price) || -1) - (Number(a.price) || -1); });
      else list.sort(function (a, b) {
        // الأول: اللي عليه سعر (والمتوفر قبل اللي خلص)، وبعدها اللي عندها صورة حقيقية، وبعدها المميز
        var r = buyableFirst(a, b);
        if (r) return r;
        var ai = a.images && a.images.length ? 0 : 1, bi = b.images && b.images.length ? 0 : 1;
        if (ai !== bi) return ai - bi;
        return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
      });
      paintGrid(grid, list);
      if (count) count.textContent = list.length + " " + T("منتج");
    }
    if (search) search.addEventListener("input", function () { state.q = search.value; render(); });
    if (sort) {
      sort.value = state.sort;
      sort.addEventListener("change", function () { state.sort = sort.value; render(); });
    }
    render();
  }

  /* ---------- صفحة المنتج ---------- */
  // الوصف: كل سطر نقطة، ومن غير HTML جاي من الداتا
  function descHTML(text) {
    var raw = String(text == null ? "" : text).replace(/\r/g, "").trim();
    if (!raw) return "";
    var lines = raw.split(/\n+/).map(function (s) { return s.replace(/^[•\-*\u2022\u00b7]\s*/, "").trim(); }).filter(Boolean);
    if (!lines.length) return "";
    if (lines.length === 1) return "<p>" + esc(lines[0]) + "</p>";
    return "<ul>" + lines.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>";
  }
  // خانة ناقصة: زرار واتساب بدل ما نخترع مقاسات أو ألوان
  function askChip(p, what) {
    var txt = T("استفسار عن: ") + p.name + "\n" + T("عايز أعرف ") + T(what) + "\n\n" + location.href;
    return '<a class="opt-ask" href="' + waLink(txt) + '" target="_blank" rel="noopener noreferrer">' + T("اسأل على واتساب") + "</a>";
  }
  function initProduct() {
    var id = new URLSearchParams(location.search).get("id");
    var p = productById(id);
    if (!p) {
      var box = el(".pd");
      if (box) box.outerHTML = '<div class="empty" style="padding:48px 0"><b>المنتج ده مش موجود</b>يمكن يكون اتشال أو اللينك قديم — <a href="shop.html" style="color:var(--gold)">شوف باقي المنتجات</a></div>';
      var cr = el("#pd-cat"); if (cr) cr.textContent = "مش موجود";
      setDocTitle(T("المنتج مش موجود") + " | " + (CFG.store.nameEn || CFG.store.name || "ريجستا ستور"));
      return;
    }
    setDocTitle((isEn() && p.name_en ? p.name_en : p.name) + " | " + (CFG.store.nameEn || CFG.store.name || "ريجستا ستور"));
    var main = el("#pd-main"), thumbs = el("#pd-thumbs");
    function setImg(src) {
      if (!main) return;
      main.src = src;
      var ss = imgSet(src);
      if (ss) { main.setAttribute("srcset", ss); main.setAttribute("sizes", SZ_PD); }
      else { main.removeAttribute("srcset"); main.removeAttribute("sizes"); }
      var bl = el(".gallery-main .pd-blur");
      if (bl) { var b2 = imgBlur(src); if (b2) bl.src = b2; }
      /* الشكل بيتشال أول ما الصورة الحقيقية توصل، حتى لو مفيش طبقة بلور */
      var gm0 = el(".gallery-main");
      var ready = function () { if (gm0) gm0.classList.add("img-ready"); };
      if (main.complete && main.naturalWidth) ready();
      else { main.addEventListener("load", ready, { once: true }); main.addEventListener("error", ready, { once: true }); }
    }
    var hasImg = p.images && p.images.length;
    if (main && hasImg) {
      main.alt = p.name;
      var gm = el(".gallery-main");
      if (gm && !el(".pd-blur", gm)) gm.insertAdjacentHTML("beforeend", blurLayer(p.images[0], "img-blur pd-blur"));
      setImg(p.images[0]);
    }
    if (main && !hasImg) { main.remove(); el(".gallery-main").innerHTML = phTile(p.name, "الصورة قريباً من المحل", p.price); }
    if (thumbs && !hasImg) { thumbs.style.display = "none"; }
    if (thumbs) {
      thumbs.innerHTML = p.images.map(function (src, i) {
        return '<button class="' + (i === 0 ? "active" : "") + '" data-src="' + esc(src) + '"><img src="' + esc(src) + '"' + imgAttrs(src, "88px") + ' alt="' + esc(p.name) + ' — صورة ' + (i + 1) + '"></button>';
      }).join("");
      thumbs.addEventListener("click", function (e) {
        var b = e.target.closest("[data-src]"); if (!b) return;
        setImg(b.getAttribute("data-src"));
        els("button", thumbs).forEach(function (x) { x.classList.toggle("active", x === b); });
      });
    }
    el("#pd-cat").textContent = catName(p.cat);
    el("#pd-title").textContent = p.name;
    var stk = el(".stock");
    if (stk) {
      stk.classList.toggle("out", p.in_stock === false);
      stk.innerHTML = p.in_stock === false ? '<i></i> ' + T("غير متوفر") : '<i></i> ' + T("متوفر في المحل");
    }
    el("#pd-price").innerHTML = p.price
      ? '<b>' + money(p.price) + "</b>" + (p.old ? '<s>' + money(p.old) + "</s>" : "") + (p.old ? '<span class="save">' + T("وفّر") + " " + money(p.old - p.price) + "</span>" : "")
      : '<b class="ask">السعر على واتساب</b>';
    var pdDesc = el("#pd-desc");
    if (pdDesc) {
      var descHtml = descHTML(p.desc);
      pdDesc.innerHTML = descHtml;
      pdDesc.hidden = !descHtml;
    }
    var phNote = el("#pd-ph"); if (phNote) phNote.style.display = hasImg ? "none" : "block";
    var pdDetails = el("#pd-details");
    if (pdDetails) pdDetails.textContent = p.details ? p.details : "—";
    if (!p.details) { var dr = el("#pd-details-row"); if (dr) dr.style.display = "none"; }
    var pdDate = el("#pd-date");
    if (pdDate) pdDate.textContent = p.date ? p.date : "—";
    var qtyRow = el("#pd-qty") ? el("#pd-qty").closest(".qty") : null;
    if (!p.price) {
      var ab = el("#pd-add");
      if (qtyRow) qtyRow.style.display = "none";
      if (ab) ab.style.display = "none";
    } else if (p.in_stock === false) {
      var ab2 = el("#pd-add");
      if (qtyRow) qtyRow.style.display = "none";
      if (ab2) { ab2.disabled = true; ab2.textContent = T("غير متوفر — اطلبه على واتساب"); }
    }
    var sizeHost = el("#pd-sizes"), colorHost = el("#pd-colors");
    var chosen = { size: (p.sizes || [])[0] || "", color: (p.colors || [])[0] || "", qty: 1 };
    if (sizeHost && !(p.sizes || []).length) { sizeHost.innerHTML = askChip(p, "المقاسات"); sizeHost.parentNode.classList.add("opt-group-ask"); }
    if (colorHost && !(p.colors || []).length) { colorHost.innerHTML = askChip(p, "الألوان"); colorHost.parentNode.classList.add("opt-group-ask"); }
    if (sizeHost) {
      sizeHost.innerHTML = (p.sizes || []).length ? (p.sizes || []).map(function (s, i) { return '<button class="opt' + (i === 0 ? " active" : "") + '" data-size="' + esc(s) + '">' + esc(s) + "</button>"; }).join("") : sizeHost.innerHTML;
      sizeHost.addEventListener("click", function (e) {
        var b = e.target.closest("[data-size]"); if (!b) return;
        chosen.size = b.getAttribute("data-size");
        els(".opt", sizeHost).forEach(function (x) { x.classList.toggle("active", x === b); });
      });
    }
    if (colorHost) {
      colorHost.innerHTML = (p.colors || []).length ? (p.colors || []).map(function (c, i) { return '<button class="opt' + (i === 0 ? " active" : "") + '" data-color="' + esc(c) + '">' + esc(c) + "</button>"; }).join("") : colorHost.innerHTML;
      colorHost.addEventListener("click", function (e) {
        var b = e.target.closest("[data-color]"); if (!b) return;
        chosen.color = b.getAttribute("data-color");
        els(".opt", colorHost).forEach(function (x) { x.classList.toggle("active", x === b); });
      });
    }
    var qtyInput = el("#pd-qty");
    el("#pd-minus").addEventListener("click", function () { chosen.qty = Math.max(1, chosen.qty - 1); qtyInput.value = chosen.qty; });
    el("#pd-plus").addEventListener("click", function () { chosen.qty = Math.min(20, chosen.qty + 1); qtyInput.value = chosen.qty; });
    el("#pd-add").addEventListener("click", function () { addToCart(p.id, chosen.size, chosen.color, chosen.qty); toast(T("اتضاف للسلة — ") + p.name); });
    var shareBtn = el("#pd-share");
    if (shareBtn) shareBtn.addEventListener("click", function () {
      var url = location.origin + location.pathname + "?id=" + encodeURIComponent(p.id);
      var txt = p.name + "\n" + url;
      window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank");
    });
    el("#pd-wa").addEventListener("click", function () {
      var txt = T("استفسار عن: ") + p.name + (p.price ? T("\nالسعر: ") + money(p.price) : "") + (chosen.size ? T("\nالمقاس: ") + chosen.size : "") + (chosen.color ? T("\nاللون: ") + chosen.color : "") + T("\nالكمية: ") + chosen.qty + "\n\n" + location.href;
      window.open("https://wa.me/" + CFG.store.whatsapp + "?text=" + encodeURIComponent(txt), "_blank");
    });
    try {
      var ld = {
        "@context": "https://schema.org", "@type": "Product",
        name: (isEn() && p.name_en ? p.name_en : p.name),
        image: (p.images || []).map(function (u) { return u.indexOf("http") === 0 || u.indexOf("data:") === 0 ? u : location.origin + "/" + u; }),
        description: p.desc || p.name,
        sku: p.id,
        brand: { "@type": "Brand", name: "Regista Store" },
        offers: p.price ? {
          "@type": "Offer", price: String(p.price), priceCurrency: "EGP",
          availability: p.in_stock === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
          url: location.origin + "/product?id=" + p.id,
          seller: { "@type": "Organization", name: "Regista Store" }
        } : undefined
      };
      var sc = document.getElementById("pd-ldjson");
      if (!sc) { sc = document.createElement("script"); sc.type = "application/ld+json"; sc.id = "pd-ldjson"; document.head.appendChild(sc); }
      sc.textContent = JSON.stringify(ld);
    } catch (e) {}
    var rel = el("#pd-related");
    if (rel) paintGrid(rel, CFG.products.filter(function (x) { return x.cat === p.cat && x.id !== p.id; }).sort(buyableFirst).slice(0, 4));
    countView(p.id);
  }

  /* ---------- السلة وإتمام الطلب ---------- */
  function initCart() {
    var host = el("#cart-lines"), sum = el("#cart-summary"), empty = el("#cart-empty"), form = el("#checkout-form"), pay = el("#pay-methods");
    function render() {
      var c = getCart();
      if (!c.length) {
        host.innerHTML = "";
        if (empty) empty.style.display = "block";
        if (sum) sum.style.display = "none";
        if (form) form.style.display = "none";
        if (pay) { pay.innerHTML = ""; pay.hidden = true; }
        return;
      }
      if (empty) empty.style.display = "none";
      if (sum) sum.style.display = "block";
      if (form) form.style.display = "grid";
      var total = 0, unpriced = 0;
      host.innerHTML = c.map(function (l, i) {
        /* لو المنتج اتشال من المتجر بعد ما اتضاف للسلة، نعرض الاسم والسعر اللي اتسجلوا وقتها */
        var p = productById(l.id) || { name: l.name || l.id, price: (l.price === undefined ? null : l.price), images: [] };
        var hasPrice = p.price !== null && p.price !== undefined && p.price !== "" && !isNaN(Number(p.price));
        if (!hasPrice) unpriced += l.qty;
        var lineTotal = (Number(p.price) || 0) * l.qty;
        total += lineTotal;
        var opts = [l.size, l.color].filter(Boolean).join(" • ");
        return '<div class="line">' +
          (p.images && p.images.length ? '<img src="' + esc(p.images[0]) + '"' + imgAttrs(p.images[0], SZ_LINE) + ' alt="' + esc(p.name) + '">' : '<div class="ph-tile line-ph"><small>صورة قريباً</small></div>') +
          '<div><h4>' + esc(p.name) + "</h4>" + (opts ? "<small>" + esc(opts) + "</small>" : "") +
            '<div class="qty"><button data-dec="' + i + '">−</button><input value="' + l.qty + '" data-qty="' + i + '" inputmode="numeric"><button data-inc="' + i + '">+</button></div></div>' +
          '<div class="line-end"><b>' + (hasPrice ? money(lineTotal) : "على واتساب") + '</b><button class="line-remove" data-del="' + i + '">شيل</button></div>' +
        "</div>";
      }).join("");
      var ship = 0;
      el("#sum-sub").textContent = money(total) + (unpriced ? " + " + unpriced + " " + T("قطعة على واتساب") : "");
      el("#sum-ship").textContent = ship ? money(ship) : T("بيتحدد مع المندوب");
      el("#sum-total").textContent = money(total + ship) + (unpriced ? " + " + T("سعر على واتساب") : "");
      window.__cartTotal = total;
      if (pay) {
        var payHtml = payBlockHtml(total, unpriced);
        pay.innerHTML = payHtml;
        pay.hidden = !payHtml;
      }
    }
    host.addEventListener("click", function (e) {
      var inc = e.target.closest("[data-inc]"), dec = e.target.closest("[data-dec]"), del = e.target.closest("[data-del]");
      if (inc) { var i = +inc.getAttribute("data-inc"); var c = getCart(); setQty(i, c[i].qty + 1); render(); }
      if (dec) { var j = +dec.getAttribute("data-dec"); var c2 = getCart(); setQty(j, c2[j].qty - 1); render(); }
      if (del) { setQty(+del.getAttribute("data-del"), 0); render(); }
    });
    host.addEventListener("change", function (e) {
      var q = e.target.closest("[data-qty]"); if (!q) return;
      setQty(+q.getAttribute("data-qty"), Math.max(1, parseInt(q.value, 10) || 1)); render();
    });
    render();

    if (form) form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = el("#co-name").value.trim(), phone = el("#co-phone").value.trim(), addr = el("#co-addr").value.trim(), notes = el("#co-notes").value.trim();
      if (!name || !phone || !addr) { toast(T("اكتب الاسم والموبايل والعنوان")); return; }
      if (!/^0?1[0-9]{9}$/.test(phone.replace(/\s|-/g, ""))) { toast(T("رقم الموبايل مش مظبوط")); return; }
      var c = getCart();
      if (!c.length) { toast(T("السلة فاضية")); return; }
      var unpricedLines = 0;
      var lines = c.map(function (l, i) {
        var p = productById(l.id) || { name: l.name || l.id, price: (l.price === undefined ? null : l.price) };
        var opts = [l.size, l.color].filter(Boolean).join(" / ");
        var hasPrice = p.price !== null && p.price !== undefined && p.price !== "" && !isNaN(Number(p.price));
        if (!hasPrice) unpricedLines++;
        return (i + 1) + ") " + p.name + (opts ? " — " + opts : "") + " × " + l.qty + " = " + (hasPrice ? money(Number(p.price) * l.qty) : T("السعر على واتساب"));
      });
      var total = c.reduce(function (n, l) { var p = productById(l.id) || { price: l.price }; return n + (Number(p.price) || 0) * l.qty; }, 0);
      var msg = T("طلب جديد من موقع ") + (CFG.store.nameEn || CFG.store.name || "ريجستا ستور") + "\n\n" + lines.join("\n") + T("\n\nالإجمالي: ") + money(total) + (unpricedLines ? T(" + سعر على واتساب") : "") +
        T("\n\nالاسم: ") + name + T("\nالموبايل: ") + phone + T("\nالعنوان: ") + addr + (notes ? T("\nملاحظات: ") + notes : "") + "\n\n" + location.origin + location.pathname +
        (PAY.methods.length
          ? T("\n\nالدفع: ") + PAY.methods.map(function (m) { return T(m.label) + " " + m.value; }).join(" / ") +
            T("\nحوّل المبلغ وابعت صورة التحويل هنا عشان نأكد الطلب.")
          : "");
      var order = { id: "ORD-" + Date.now().toString().slice(-6), ts: new Date().toISOString(), items: c, total: total, customer: { name: name, phone: phone, address: addr, notes: notes }, status: "new" };
      try { var o = JSON.parse(localStorage.getItem(ORDERS_KEY)) || []; o.unshift(order); localStorage.setItem(ORDERS_KEY, JSON.stringify(o)); } catch (err) {}
      // إرسال الطلب للباك-إند (Netlify Blobs) — لو وقع، الطلب بيكمل على واتساب عادي
      var payload = {
        id: order.id,
        total: total,
        customer: { name: name, phone: phone, address: addr, notes: notes },
        items: c.map(function (l) {
          var pp = productById(l.id) || { name: l.name || l.id, price: (l.price === undefined ? null : l.price) };
          return { id: l.id, name: pp.name, size: l.size || "", price: pp.price || 0, qty: l.qty };
        })
      };
      // الطلب بيتسجل عن طريق Edge Function بتراجع الطلب قبل ما تكتبه — المفتاح العام مش بيكتب في orders خلاص
      // لو الفحص رفض الطلب أو الخدمة وقعت، الطلب بيكمل على واتساب عادي
      var save = fetch(SB.url + "/functions/v1/place-order", {
        method: "POST",
        headers: sbHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          customer_name: payload.customer.name,
          phone: payload.customer.phone,
          address: payload.customer.address + (payload.customer.notes ? " — " + payload.customer.notes : ""),
          items: payload.items,
          total: Math.round(payload.total)
        }),
        keepalive: true   /* الطلب يكمّل حتى لو الصفحة اتحوّلت */
      }).then(function (r) { return r.ok; }).catch(function () { return false; });
      if (CFG.apiBase) {
        fetch(api("/orders.php"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(order), keepalive: true }).catch(function () {});
      }
      /* واتساب لازم يتفتح هنا على طول جوه نفس ضغطة الزرار، وإلا المتصفح بيمنعه */
      var waUrl = "https://wa.me/" + CFG.store.whatsapp + "?text=" + encodeURIComponent(msg);
      var waWin = null;
      try { waWin = window.open(waUrl, "_blank"); } catch (err2) { waWin = null; }
      /* بنستنى الحفظ (بحد أقصى ٤ ثواني) قبل ما نفضّي السلة ونحوّل،
         عشان الطلب ما يضيعش من اللوحة لو النت بطيء أو الصفحة اتحوّلت بدري */
      var capped = new Promise(function (resolve) { setTimeout(function () { resolve("timeout"); }, 4000); });
      Promise.race([save, capped]).then(function (ok) {
        if (ok === true || ok === "timeout") {
          /* اتسجل، أو لسه بيسجل وkeepalive هيكمّله */
          try { localStorage.removeItem(CART_KEY); } catch (e) {}
          location.href = waWin ? "index.html?ordered=1&total=" + Math.round(total) : waUrl;
        } else {
          /* الحفظ فشل: السلة تفضل موجودة عشان يقدر يبعت تاني */
          try { localStorage.setItem("regista_order_pending", "1"); } catch (e) {}
          location.href = waWin ? "index.html?ordered=1&savefail=1&total=" + Math.round(total) : waUrl;
        }
      });
    });
  }


  /* ---------- صفحة الاستبدال والتوصيل ---------- */
  function initPolicy() {
    var nodes = els("[data-policy]");
    if (!nodes.length) return;
    var FALLBACK = "لسه المحل مكتبش الشرط دا هنا — كلمنا على واتساب 01025534429 وإحنا نقولك بالظبط.";
    function paint(fields, updated) {
      nodes.forEach(function (n) {
        var v = fields && fields[n.getAttribute("data-policy")];
        v = v ? String(v).trim() : "";
        if (v) { n.textContent = v; n.classList.remove("is-empty"); }
        else { n.textContent = FALLBACK; n.classList.add("is-empty"); }
      });
      var note = el("#policy-note");
      if (note) {
        note.textContent = updated
          ? "آخر تحديث للشروط: " + updated
          : "الشروط دي بتتحدث من لوحة تحكم المحل.";
      }
    }
    fetch("assets/data/policy.json", { cache: "no-cache" }).then(function (r) { return r.json(); })
      .then(function (local) { paint(local.fields || {}, local.updated || ""); })
      .catch(function () { paint({}, ""); });
    fetch(SB.url + "/rest/v1/settings?id=eq.policy&select=data,updated_at", { cache: "no-store", headers: sbHeaders() })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        if (!rows || !rows.length || !rows[0] || !rows[0].data) return;
        var d = rows[0].data;
        var fields = d.fields || d;
        var up = d.updated || (rows[0].updated_at ? String(rows[0].updated_at).slice(0, 10) : "");
        paint(fields, up);
      })
      .catch(function () {});
  }

  /* ---------- دليل المقاسات ---------- */
  var SIZE_GROUPS = [
    { id: "tshirts", name: "تيشيرتات وأطقم أندية" },
    { id: "sets", name: "ترنجات وأطقم رياضية" },
    { id: "shorts", name: "شورتات وبناطيل" },
    { id: "shoes", name: "أحذية" }
  ];
  function initSizes() {
    var host = el("#size-guide");
    if (!host) return;
    host.innerHTML = SIZE_GROUPS.map(function () { return '<div class="size-card"><div class="skel-line"></div><div class="skel-line short"></div></div>'; }).join("");
    function paint(groups, updated) {
      host.innerHTML = SIZE_GROUPS.map(function (g) {
        var d = (groups && groups[g.id]) || {};
        var text = String(d.text || "").trim();
        var image = String(d.image || "").trim();
        var rows = text ? text.split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean) : [];
        var inner = "";
        if (image) inner += '<img class="size-img" src="' + esc(image) + '" alt="' + esc(g.name) + '" loading="lazy">';
        if (rows.length) inner += '<ul class="size-lines">' + rows.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + "</ul>";
        if (!inner) inner = '<p class="size-empty">المقاسات لسه مش مكتوبة عندنا للقسم ده. ابعتلنا على واتساب ونساعدك تختار.</p>';
        return '<article class="size-card"><h2>' + esc(g.name) + "</h2>" + inner + "</article>";
      }).join("");
      var note = el("#size-note");
      if (note) {
        if (updated) { note.hidden = false; note.textContent = "آخر تحديث للمقاسات: " + updated; }
        else note.hidden = true;
      }
    }
    fetch(SB.url + "/rest/v1/settings?id=eq.size_guide&select=data,updated_at", { cache: "no-store", headers: sbHeaders() })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        var d = rows && rows[0] && rows[0].data;
        var groups = d && (d.groups || d);
        var up = d && d.updated ? d.updated : (rows && rows[0] && rows[0].updated_at ? String(rows[0].updated_at).slice(0, 10) : "");
        paint(groups || {}, up);
      })
      .catch(function () { paint({}, ""); });
  }

  /* ---------- بعد إنشاء الطلب: ورقة طرق الدفع ---------- */
  function initOrderedPay(total) {
    var html = payBlockHtml(total, 0, { title: false });
    if (!html) return;
    var wrap = document.createElement("div");
    wrap.className = "pay-sheet-wrap";
    wrap.innerHTML = '<div class="pay-sheet" role="dialog" aria-modal="true" aria-label="' + esc(T("طرق الدفع")) + '">' +
      '<button type="button" class="pay-sheet-x" aria-label="' + esc(T("إغلاق")) + '" data-pay-close>&times;</button>' +
      '<h2>' + esc(T("تم إنشاء الطلب — كمّل الدفع")) + '</h2>' +
      '<div class="pay-block">' + html + '</div>' +
      '<p class="hint" style="margin-top:10px">' + esc(T("الطلب نفسه اتبعت على واتساب — كمّل عليه.")) + '</p>' +
      '</div>';
    document.body.appendChild(wrap);
    function close() {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      try {
        var u = new URL(location.href);
        u.searchParams.delete("ordered"); u.searchParams.delete("savefail"); u.searchParams.delete("total");
        history.replaceState(null, "", u.pathname + (u.search ? u.search : "") + u.hash);
      } catch (e) {}
    }
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap || (e.target.closest && e.target.closest("[data-pay-close]"))) close();
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  }

  /* ---------- تشغيل ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    loadData().then(function () {
      initChrome();
      var page = document.body.getAttribute("data-page");
      if (page === "home") initHome();
      if (page === "shop") initShop();
      if (page === "product") initProduct();
      if (page === "cart") initCart();
      if (page === "policy") initPolicy();
      if (page === "sizes") initSizes();
      var params = new URLSearchParams(location.search);
      if (params.get("ordered") === "1") initOrderedPay(Number(params.get("total")) || 0);
      if (params.get("savefail") === "1") toast(T("السلة لسه محفوظة — لو مش متأكد إن رسالة الواتساب اتبعتت، ابعت الطلب تاني"));
      else if (params.get("ordered") === "1") toast(T("تم إنشاء الطلب — كمّل على واتساب"));
    }).catch(function (e) {
      console.error(e);
      toast("في مشكلة في تحميل بيانات المتجر");
    });
  });

  window.Regista = { money: money, getCart: getCart, products: function () { return CFG.products; }, cfg: function () { return CFG; } };
})();

/* روابط الأقسام في القائمة الجانبية — sets/gear أسماء قديمة */
(function () {
  var MAP = { sets: "tarngat", gear: "shoes" };
  function fix() {
    try {
      var u = new URL(location.href);
      var c = u.searchParams.get("cat");
      if (c && MAP[c]) { u.searchParams.set("cat", MAP[c]); location.replace(u.pathname + u.search + u.hash); return; }
    } catch (e) {}
    try {
      var links = document.querySelectorAll('.drawer-panel a[href*="cat="]');
      for (var i = 0; i < links.length; i++) {
        var a = links[i], h = a.getAttribute("href") || "";
        Object.keys(MAP).forEach(function (k) {
          if (h.indexOf("cat=" + k) > -1) a.setAttribute("href", h.replace("cat=" + k, "cat=" + MAP[k]));
        });
      }
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fix); else fix();
})();
