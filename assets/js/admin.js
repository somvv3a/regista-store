/* لوحة تحكم ريجستا ستور — تعمل بوضعين: محلي (localStorage) أو API (PHP/MySQL) */
(function () {
  "use strict";
  var PK = "regista_products_override", SK = "regista_settings_override", OK = "regista_admin_ok", OKEY = "regista_orders_v1";
  var DATA = { settings: {}, categories: [], products: [] };
  var apiBase = "";

  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function money(n) { return (Number(n) || 0).toLocaleString("en-US", { maximumFractionDigits: 0 }) + " ج.م"; }
  function toast(m) { var t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("show"); }, 2400); }
  function save() {
    localStorage.setItem(PK, JSON.stringify({ categories: DATA.categories, products: DATA.products }));
    localStorage.setItem(SK, JSON.stringify(DATA.settings));
    if (apiBase) {
      fetch(apiBase + "/products.php", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categories: DATA.categories, products: DATA.products }) })
        .then(function (r) { return r.ok ? r.json() : null; }).catch(function () {});
    }
    localStorage.setItem("regista_last_save", new Date().toISOString());
  }

  /* ---------- تحميل ---------- */
  function boot() {
    fetch("assets/data/settings.json", { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (s) {
      DATA.settings = s.store || {};
      apiBase = s.apiBase || "";
      return fetch(apiBase ? apiBase + "/products.php" : "assets/data/products.json", { cache: "no-cache" });
    }).then(function (r) { return r.json(); }).then(function (d) {
      DATA.categories = d.categories || [];
      DATA.products = d.products || [];
      // تعديلات محلية سابقة
      try {
        var ov = JSON.parse(localStorage.getItem(PK));
        if (ov && ov.products) { DATA.products = ov.products; if (ov.categories) DATA.categories = ov.categories; }
        var so = JSON.parse(localStorage.getItem(SK));
        if (so) DATA.settings = Object.assign({}, DATA.settings, so);
      } catch (e) {}
      renderModeNote();
      var pinOk = sessionStorage.getItem(OK) === "1";
      if (pinOk) unlock(); else $("#pin").focus();
    }).catch(function (e) {
      console.error(e);
      $("#mode-note").textContent = "مش قادر أحمّل بيانات المنتجات. تأكد إن assets/data/products.json موجود.";
    });
  }

  function renderModeNote() {
    var n = $("#mode-note");
    if (apiBase) {
      n.innerHTML = "متصل بقاعدة البيانات على السيرفر (PHP/MySQL) — التعديلات بتتحفظ على طول لكل الزوار.";
    } else {
      n.innerHTML = "وضع المعاينة: التعديلات بتتحفظ في المتصفح بس. عشان تثبت لكل الزوار، نزّل <b>products.json</b> من تبويب «نسخة احتياطية» وارفعه مكان <code>assets/data/products.json</code>، أو اربط لوحة PHP (شوف README).";
    }
  }

  /* ---------- الدخول ---------- */
  function unlock() {
    $("#lock-screen").style.display = "none";
    $("#admin-app").style.display = "block";
    $("#logout").style.display = "inline-flex";
    sessionStorage.setItem(OK, "1");
    renderProducts(); renderOrders(); fillSettings(); renderStatus();
  }
  $("#pin-go").addEventListener("click", function () {
    var v = $("#pin").value.trim();
    if (v === String(DATA.settings.adminPin || "1234")) unlock();
    else { toast("الرقم السري غلط"); $("#pin").value = ""; }
  });
  $("#pin").addEventListener("keydown", function (e) { if (e.key === "Enter") $("#pin-go").click(); });
  $("#logout").addEventListener("click", function () { sessionStorage.removeItem(OK); location.reload(); });

  /* ---------- تبويبات ---------- */
  $$(".tab").forEach(function (t) {
    t.addEventListener("click", function () {
      $$(".tab").forEach(function (x) { x.classList.remove("active"); });
      $$(".panel").forEach(function (x) { x.classList.remove("active"); });
      t.classList.add("active");
      $("#panel-" + t.getAttribute("data-tab")).classList.add("active");
    });
  });

  /* ---------- المنتجات ---------- */
  function catName(id) { var c = DATA.categories.filter(function (x) { return x.id === id; })[0]; return c ? c.name : id; }
  function renderProducts() {
    $("#prod-count").textContent = DATA.products.length;
    $("#prod-rows").innerHTML = DATA.products.map(function (p, i) {
      return "<tr>" +
        '<td><img src="' + esc(p.images[0]) + '" alt=""></td>' +
        "<td>" + esc(p.name) + (p.placeholder ? ' <span class="pill warn">صورة مبدئية</span>' : "") + "</td>" +
        "<td>" + esc(catName(p.cat)) + "</td>" +
        "<td>" + money(p.price) + "</td>" +
        "<td>" + (p.old ? money(p.old) : "—") + "</td>" +
        "<td>" + (p.featured ? '<span class="pill ok">مميز</span>' : "—") + "</td>" +
        '<td><div class="row-actions"><button class="mini" data-edit="' + i + '">تعديل</button><button class="mini danger" data-del="' + i + '">حذف</button></div></td>' +
      "</tr>";
    }).join("");
  }
  $("#prod-rows").addEventListener("click", function (e) {
    var ed = e.target.closest("[data-edit]"), dl = e.target.closest("[data-del]");
    if (ed) openEditor(+ed.getAttribute("data-edit"));
    if (dl) {
      var i = +dl.getAttribute("data-del");
      if (confirm("تحذف «" + DATA.products[i].name + "»؟")) { DATA.products.splice(i, 1); save(); renderProducts(); renderStatus(); toast("المنتج اتحذف"); }
    }
  });

  var editIndex = -1;
  function openEditor(i) {
    editIndex = i == null ? -1 : i;
    var p = editIndex >= 0 ? DATA.products[editIndex] : { name: "", cat: DATA.categories[0].id, price: "", old: "", badge: "", images: [""], sizes: [], colors: [], desc: "", featured: false, placeholder: false };
    $("#editor-title").textContent = editIndex >= 0 ? "تعديل منتج" : "منتج جديد";
    $("#p-cat").innerHTML = DATA.categories.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === p.cat ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("");
    $("#p-name").value = p.name || ""; $("#p-price").value = p.price || ""; $("#p-old").value = p.old || "";
    $("#p-badge").value = p.badge || ""; $("#p-img").value = (p.images && p.images[0]) || "";
    $("#p-sizes").value = (p.sizes || []).join(", "); $("#p-colors").value = (p.colors || []).join(", ");
    $("#p-desc").value = p.desc || ""; $("#p-featured").checked = !!p.featured; $("#p-placeholder").checked = !!p.placeholder;
    $("#editor").classList.add("open");
  }
  $("#add-product").addEventListener("click", function () { openEditor(-1); });
  $("#cancel-product").addEventListener("click", function () { $("#editor").classList.remove("open"); });
  $("#editor").addEventListener("click", function (e) { if (e.target.id === "editor") $("#editor").classList.remove("open"); });

  $("#save-product").addEventListener("click", function () {
    var name = $("#p-name").value.trim(), price = Number($("#p-price").value);
    if (!name) { toast("اكتب اسم المنتج"); return; }
    if (!price) { toast("اكتب سعر صحيح"); return; }
    var img = $("#p-img").value.trim() || "assets/img/products/ph-hoodie-black.svg";
    var old = Number($("#p-old").value) || 0;
    var obj = {
      id: editIndex >= 0 ? DATA.products[editIndex].id : "p-" + Date.now().toString(36),
      name: name,
      cat: $("#p-cat").value,
      price: price,
      old: old || undefined,
      images: editIndex >= 0 && DATA.products[editIndex].images.length > 1 ? [img].concat(DATA.products[editIndex].images.slice(1)) : [img],
      desc: $("#p-desc").value.trim(),
      sizes: $("#p-sizes").value.split(",").map(function (s) { return s.trim(); }).filter(Boolean),
      colors: $("#p-colors").value.split(",").map(function (s) { return s.trim(); }).filter(Boolean),
      badge: $("#p-badge").value.trim() || undefined,
      featured: $("#p-featured").checked,
      placeholder: $("#p-placeholder").checked
    };
    if (editIndex >= 0) DATA.products[editIndex] = obj; else DATA.products.unshift(obj);
    save(); renderProducts(); renderStatus(); $("#editor").classList.remove("open"); toast("تم الحفظ");
  });

  /* ---------- الطلبات ---------- */
  function renderOrders() {
    var host = $("#order-rows"), note = $("#orders-note");
    function paint(list) {
      $("#order-count").textContent = list.length;
      host.innerHTML = list.length ? list.map(function (o) {
        var d = new Date(o.ts);
        return "<tr><td>" + esc(o.id) + "</td><td>" + d.toLocaleDateString("ar-EG") + " " + d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) + "</td>" +
          "<td>" + esc(o.customer.name) + "</td><td>" + esc(o.customer.phone) + "</td><td>" + money(o.total) + "</td>" +
          '<td><span class="pill">' + esc(o.status || "new") + "</span></td>" +
          '<td><a class="mini" target="_blank" rel="noopener" href="https://wa.me/' + String(o.customer.phone).replace(/^0/, "20") + '">واتساب العميل</a></td></tr>';
      }).join("") : '<tr><td colspan="7" style="color:var(--muted);padding:18px 6px">مفيش طلبات لسه.</td></tr>';
    }
    if (apiBase) {
      note.textContent = "الطلبات جاية من قاعدة البيانات على السيرفر.";
      fetch(apiBase + "/orders.php?key=" + encodeURIComponent(DATA.settings.adminPin || ""), { cache: "no-cache" })
        .then(function (r) { return r.json(); }).then(function (d) { paint(d.orders || []); })
        .catch(function () { paint([]); });
    } else {
      note.textContent = "في وضع المعاينة، الطلبات اللي بتتعمل من نفس المتصفح بتظهر هنا. الطلب الحقيقي بيوصل على واتساب المحل.";
      var list = [];
      try { list = JSON.parse(localStorage.getItem(OKEY)) || []; } catch (e) {}
      paint(list);
    }
  }

  /* ---------- الإعدادات ---------- */
  function fillSettings() {
    var s = DATA.settings;
    $("#s-name").value = s.name || ""; $("#s-nameEn").value = s.nameEn || ""; $("#s-phone").value = s.phone || "";
    $("#s-whatsapp").value = s.whatsapp || ""; $("#s-email").value = s.email || ""; $("#s-hours").value = s.hours || "";
    $("#s-address").value = s.address || ""; $("#s-facebook").value = s.facebook || ""; $("#s-adminPin").value = s.adminPin || "";
  }
  $("#save-settings").addEventListener("click", function () {
    DATA.settings = Object.assign({}, DATA.settings, {
      name: $("#s-name").value.trim(), nameEn: $("#s-nameEn").value.trim(), phone: $("#s-phone").value.trim(),
      whatsapp: $("#s-whatsapp").value.trim().replace(/[^0-9]/g, ""), email: $("#s-email").value.trim(),
      hours: $("#s-hours").value.trim(), address: $("#s-address").value.trim(), facebook: $("#s-facebook").value.trim(),
      adminPin: $("#s-adminPin").value.trim() || "1234"
    });
    save(); toast("الإعدادات اتحفظت"); renderStatus();
  });

  /* ---------- نسخة احتياطية ---------- */
  function download(name, obj) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }
  $("#export-json").addEventListener("click", function () { download("products.json", { categories: DATA.categories, products: DATA.products }); toast("اتنزّل products.json"); });
  $("#import-json").addEventListener("change", function (e) {
    var f = e.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var d = JSON.parse(r.result);
        if (!d.products) throw new Error("no products");
        DATA.products = d.products; if (d.categories) DATA.categories = d.categories;
        save(); renderProducts(); renderStatus(); toast("تم الاستيراد — " + DATA.products.length + " منتج");
      } catch (err) { toast("الملف مش صالح"); }
    };
    r.readAsText(f);
  });
  $("#reset-local").addEventListener("click", function () {
    if (!confirm("هترجع بيانات المنتجات الأصلية وتلغي كل التعديلات المحلية. تمام؟")) return;
    localStorage.removeItem(PK); localStorage.removeItem(SK); location.reload();
  });

  function renderStatus() {
    var last = localStorage.getItem("regista_last_save");
    $("#status-cards").innerHTML = [
      ["وضع التشغيل", apiBase ? "API / قاعدة بيانات" : "معاينة محلية"],
      ["عدد المنتجات", DATA.products.length],
      ["منتجات مميزة", DATA.products.filter(function (p) { return p.featured; }).length],
      ["صور مبدئية", DATA.products.filter(function (p) { return p.placeholder; }).length],
      ["آخر حفظ", last ? new Date(last).toLocaleString("ar-EG") : "—"],
      ["الواتساب", DATA.settings.whatsapp || "—"]
    ].map(function (x) {
      return '<div class="adm-card" style="margin:0"><small style="color:var(--muted);font-size:12px">' + esc(x[0]) + '</small><div style="font-size:16px;font-weight:800;margin-top:4px">' + esc(x[1]) + "</div></div>";
    }).join("");
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
