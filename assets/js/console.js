/* لوحة تحكم ريجستا ستور — Supabase مباشرة (تسجيل دخول + قراءة/كتابة) */
(function () {
  "use strict";
  var SB_URL = "https://mryslbdmcqzgpeednjuq.supabase.co";
  var SB_KEY = "sb_publishable_drd89pAg_G5K0pfpJR8AUw_0x2_TvW6";
  var ADMIN_EMAIL = "eslammosaad583@gmail.com";
  var SESSION_KEY = "regista_admin_session";

  var STATE = { products: [], categories: [], orders: [], filter: "", token: null, views: {}, sort: "name", sortViews: "", cat: "" };
  var ORDERS_PAGE = 60;
  var ordersDone = false;

  var CATS = [
    { id: "tarngat", name: "ترنجات" },
    { id: "tarakat", name: "تراكات أندية" },
    { id: "clubs", name: "تيشيرتات أندية" },
    { id: "tshirts", name: "تيشيرتات" },
    { id: "jackets", name: "جاكيتات" },
    { id: "pants", name: "بناطيل" },
    { id: "shoes", name: "أحذية" },
    { id: "sweats", name: "سويت شيرتات" },
    { id: "kids", name: "أطفال" },
    { id: "ball", name: "كرة" },
    { id: "bags", name: "شنط" }
  ];

  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  /* الأرقام العربية (٠-٩) والفارسية (۰-۹) بتتحوّل ASCII قبل الحساب،
     وإلا Number() ترجع NaN والسعر بيتحفظ فاضي من غير ما حد ياخد باله */
  function toNum(v) {
    if (v === null || v === undefined) return null;
    var s = String(v)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/[٬,\s]/g, "")
      .replace(/٫/g, ".");
    if (s === "") return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }
  function isEn() { return !!(window.I18N && window.I18N.isEn()); }
  function T(x) { return window.I18N ? window.I18N.t(x) : x; }
  function money(n) { return n === null || n === undefined || n === "" ? "على واتساب" : Number(n).toLocaleString("en-US") + (isEn() ? " EGP" : " ج.م"); }
  function note(msg) { var n = $("#c-note"); if (!n) return; if (!msg) { n.hidden = true; return; } n.hidden = false; n.className = "c-note " + (/✓/.test(msg) ? "ok" : "err"); n.textContent = msg; }

  /* الجلسة باظت أو خلصت: نمسح التوكن ونرجّع لشاشة الدخول على طول — من غير أي رسالة */
  function sessionLost() {
    clearSession();
    note("");
    var c = $("#console"); if (c) c.hidden = true;
    var l = $("#login-screen"); if (l) l.hidden = false;
    loginNote("", false);
    var b = $("#login-btn"); if (b) { b.disabled = false; b.textContent = "دخول"; }
    var pw = $("#password"); if (pw) { pw.value = ""; try { pw.focus(); } catch (e) {} }
  }

  /* ---------- الاتصال بـ Supabase ---------- */
  /* الجلسة بتتحفظ في المتصفح (access + refresh) وبتتجدد لوحدها قبل ما تنتهي،
     فالدخول بيفضل شغال أسابيع، ولو الجلسة باظت بنرجّع لشاشة الدخول على طول من غير رسائل. */
  var EXPIRY_MARGIN_MS = 120000; /* نجدّد قبل الانتهاء بدقيقتين */

  function readSession() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY));
      return (s && s.access_token) ? s : null;
    } catch (e) { return null; }
  }
  function saveSession(s) {
    if (!s || !s.access_token) return;
    var prev = readSession();
    STATE.token = s.access_token;
    var ttl = (Number(s.expires_in) || 3600) * 1000;
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        access_token: s.access_token,
        refresh_token: s.refresh_token || (prev && prev.refresh_token) || null,
        expires_at: Date.now() + ttl,
        at: Date.now()
      }));
    } catch (e) {}
  }
  function loadSession() {
    var s = readSession();
    if (!s) return false;
    STATE.token = s.access_token;
    return true;
  }
  function clearSession() { STATE.token = null; try { localStorage.removeItem(SESSION_KEY); } catch (e) {} }

  var refreshInFlight = null;
  function refreshSession() {
    if (refreshInFlight) return refreshInFlight;
    var s = readSession();
    if (!s || !s.refresh_token) return Promise.reject(new Error("no-refresh-token"));
    var mine = s.refresh_token;
    refreshInFlight = fetch(SB_URL + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { "apikey": SB_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: mine })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d.access_token) { var e = new Error("refresh-" + r.status); e.status = r.status; throw e; }
        saveSession(d);
        return d.access_token;
      });
    }).then(function (t) {
      refreshInFlight = null;
      return t;
    }, function (err) {
      refreshInFlight = null;
      /* ممكن تاب تاني في نفس المتصفح يكون جدّد قبلي وحفظ جلسة جديدة */
      var now = readSession();
      if (now && now.access_token && now.access_token !== s.access_token && now.expires_at && now.expires_at - Date.now() > EXPIRY_MARGIN_MS) {
        STATE.token = now.access_token;
        return now.access_token;
      }
      throw err;
    });
    return refreshInFlight;
  }

  /* توكن صالح للاستخدام — بيجدّد تلقائيًا لو قرب يخلص */
  function ensureToken() {
    var s = readSession();
    if (s) STATE.token = s.access_token;
    if (s && s.expires_at && (s.expires_at - Date.now()) > EXPIRY_MARGIN_MS) return Promise.resolve(STATE.token);
    if (!s || !s.refresh_token) {
      if (STATE.token) return Promise.resolve(STATE.token);
      return Promise.reject(new Error("no-session"));
    }
    return refreshSession();
  }

  function signIn(password) {
    return fetch(SB_URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { "apikey": SB_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: password })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d.access_token) {
          var e = new Error(d.error_description || d.msg || d.error || "auth-" + r.status);
          e.status = r.status; throw e;
        }
        saveSession(d);
        return d;
      });
    });
  }

  function sbOnce(path, opts) {
    opts = opts || {};
    var h = { "apikey": SB_KEY, "Authorization": "Bearer " + (STATE.token || SB_KEY) };
    if (opts.headers) for (var k in opts.headers) h[k] = opts.headers[k];
    if (opts.body) h["Content-Type"] = "application/json";
    return fetch(SB_URL + path, {
      method: opts.method || "GET",
      headers: h,
      cache: "no-store",
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.text().then(function (t) {
        var d = t ? JSON.parse(t) : null;
        if (!r.ok) { var e = new Error((d && (d.message || d.error_description || d.error)) || "http-" + r.status); e.status = r.status; throw e; }
        return d;
      });
    });
  }

  /* كل طلب: يضمن توكن صالح، ولو رجع 401 يجدّد مرة ويكرر الطلب */
  function sb(path, opts) {
    return ensureToken().catch(function () { return null; }).then(function () {
      return sbOnce(path, opts);
    }).catch(function (err) {
      if (err && err.status === 401) {
        return refreshSession().then(function () {
          return sbOnce(path, opts);
        }).catch(function () {
          /* التجديد فشل يعني الجلسة انتهت فعلًا */
          clearSession();
          var dead = new Error("session-expired");
          dead.status = 401;
          throw dead;
        });
      }
      throw err;
    });
  }

  /* ---------- الدخول ---------- */
  function loginNote(msg, ok) {
    var el = $("#login-err");
    el.textContent = msg;
    el.className = "login-err" + (msg ? (ok ? " ok" : " err") : "");
  }

  $("#login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var pw = $("#password").value;
    var btn = $("#login-btn");
    btn.disabled = true; btn.textContent = "بيدخل…";
    signIn(pw).then(function () {
      loginNote("", false);
      $("#login-screen").hidden = true;
      $("#console").hidden = false;
      boot();
    }).catch(function (err) {
      clearSession();
      loginNote((err.status === 400 || err.status === 401 || /invalid/i.test(err.message))
        ? "الباسورد غلط — جرّب تاني"
        : err.status === 429
          ? "محاولات كتير — استنى دقيقة وجرّب تاني"
          : "مش قادر أدخل دلوقتي، جرّب تاني بعد شوية", false);
      btn.disabled = false; btn.textContent = "دخول";
    });
  });

  function recover() {
    var btn = $("#forgot");
    btn.disabled = true;
    btn.textContent = "بيبعت…";
    fetch(SB_URL + "/auth/v1/recover", {
      method: "POST",
      headers: { "apikey": SB_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: ADMIN_EMAIL })
    }).then(function (r) {
      if (!r.ok) throw new Error("recover-" + r.status);
      loginNote("بعتنالك إيميل فيه رابط تغيير الباسورد على " + ADMIN_EMAIL + " — افتحه من الموبايل وغيّر الباسورد.", true);
      btn.textContent = "اتبعت ✓";
    }).catch(function () {
      loginNote("مش قادر أبعت الإيميل دلوقتي — جرّب تاني بعد شوية.", false);
      btn.disabled = false; btn.textContent = "نسيت الباسورد؟";
    });
  }
  $("#forgot").addEventListener("click", recover);

  $("#logout").addEventListener("click", function () { clearSession(); location.reload(); });

  /* ---------- شروط الاستبدال والتوصيل ---------- */
  var POLICY_MAP = { returns: "#pf-returns", condition: "#pf-condition", return_shipping: "#pf-shipping", delivery: "#pf-delivery", payment: "#pf-payment" };
  function loadPolicy() {
    sb("/rest/v1/settings?id=eq.policy&select=data").then(function (rows) {
      var d = rows && rows[0] && rows[0].data ? rows[0].data : null;
      var f = (d && (d.fields || d)) || {};
      Object.keys(POLICY_MAP).forEach(function (k) {
        var n = $(POLICY_MAP[k]);
        if (n) n.value = f[k] || "";
      });
    }).catch(function () {
      Object.keys(POLICY_MAP).forEach(function (k) { var n = $(POLICY_MAP[k]); if (n) n.value = ""; });
    });
  }
  $("#policy-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var fields = {};
    Object.keys(POLICY_MAP).forEach(function (k) { fields[k] = ($(POLICY_MAP[k]).value || "").trim(); });
    var payload = { id: "policy", data: { fields: fields, updated: new Date().toISOString().slice(0, 10) } };
    var btn = $("#policy-save");
    btn.disabled = true;
    sb("/rest/v1/settings", { method: "POST", headers: { "Prefer": "resolution=merge-duplicates,return=representation" }, body: payload })
      .then(function () { note("اتحفظت الشروط ✓"); setTimeout(function () { note(""); }, 2500); btn.disabled = false; })
      .catch(function (err) {
        if (err && err.status === 401) { btn.disabled = false; return sessionLost(); }
        note("الشروط ماتحفظتش — جرّب تاني.");
        btn.disabled = false;
      });
  });

  /* ---------- طرق الدفع (فودافون كاش / إنستاباي) ---------- */
  /* الأرقام بتتخزن في settings.id = payments — نفس مكان شروط المتجر.
     الزبون بيقراها من غير تسجيل دخول، فمفيش أي رقم مكتوب في الكود. */
  function payDigits(v) {
    return String(v == null ? "" : v)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/[^\d]/g, "");
  }
  function loadPayMethods() {
    return sb("/rest/v1/settings?id=eq.payments&select=data").then(function (rows) {
      var d = (rows && rows[0] && rows[0].data) || {};
      var vf = d.vodafone || {}, ip = d.instapay || {};
      var von = $("#pay-vodafone-on"), vnum = $("#pay-vodafone-number");
      var ion = $("#pay-instapay-on"), ipa = $("#pay-instapay-ipa");
      if (von) von.checked = vf.on === true;
      if (vnum) vnum.value = vf.number || "";
      if (ion) ion.checked = ip.on === true;
      if (ipa) ipa.value = ip.ipa || "";
      payState();
    }).catch(function (err) {
      if (err && err.status === 401) { sessionLost(); return; }
      note("مش قادر أجيب طرق الدفع دلوقتي — جرّب تحديث الصفحة.");
    });
  }
  /* معاينة حية: كل كارت بيقول للصاحب الزبون هيشوف إيه بالظبط */
  function payState() {
    var cards = document.querySelectorAll("[data-pay-card]");
    if (!cards.length) return;
    var map = {
      vodafone: { on: $("#pay-vodafone-on"), val: payDigits(($("#pay-vodafone-number") || {}).value), label: "رقم فودافون كاش" },
      instapay: { on: $("#pay-instapay-on"), val: String((($("#pay-instapay-ipa") || {}).value) || "").trim(), label: "عنوان إنستاباي" }
    };
    Array.prototype.forEach.call(cards, function (card) {
      var r = map[card.getAttribute("data-pay-card")];
      if (!r || !r.on) return;
      var live = r.on.checked && !!r.val;
      card.setAttribute("data-live", live ? "1" : "0");
      var chip = card.querySelector("[data-pay-chip]");
      var txt = card.querySelector("[data-pay-see-txt]");
      if (chip) chip.textContent = live ? "ظاهرة للزبون" : "مقفولة";
      var sw = card.querySelector(".pay-switch-txt");
      if (sw) sw.textContent = r.on.checked ? "مفعّلة" : "مقفولة";
      if (txt) {
        txt.textContent = live
          ? "الزبون هيشوف المبلغ و" + r.label + " " + r.val + " وزرار نسخ."
          : (r.on.checked ? "الرقم فاضي، فمش هتظهر للزبون." : "مش هتظهر للزبون.");
      }
    });
  }
  var payForm = $("#pay-form");
  if (payForm) {
    payForm.addEventListener("input", payState);
    payForm.addEventListener("change", payState);
  }
  if (payForm) payForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var vfOn = $("#pay-vodafone-on").checked;
    var vfNum = payDigits($("#pay-vodafone-number").value);
    var ipOn = $("#pay-instapay-on").checked;
    var ipa = String($("#pay-instapay-ipa").value || "").trim();
    /* من غير رقم، الطريقة بتختفي من المتجر لوحدها — فمش بنمنع الحفظ.
       بس لو فيه رقم مكتوب لازم يكون شكله صح، عشان الفلوس متتحولش غلط. */
    if (vfOn && vfNum && !/^01\d{9}$/.test(vfNum)) { note("رقم فودافون كاش لازم يكون ١١ رقم ويبدأ بـ 01 — راجعه."); return; }
    if (ipOn && ipa && !/@/.test(ipa)) { note("عنوان إنستاباي لازم يكون فيه @ — زي name@instapay."); return; }
    var payload = {
      id: "payments",
      data: {
        vodafone: { on: vfOn, number: vfNum },
        instapay: { on: ipOn, ipa: ipa },
        updated: new Date().toISOString().slice(0, 10)
      }
    };
    var btn = $("#pay-save");
    btn.disabled = true;
    sb("/rest/v1/settings", { method: "POST", headers: { "Prefer": "resolution=merge-duplicates,return=representation" }, body: payload })
      .then(function () {
        var off = [];
        if (!vfOn || !vfNum) off.push("فودافون كاش");
        if (!ipOn || !ipa) off.push("إنستاباي");
        note(off.length ? "اتحفظت ✓ — " + off.join(" و ") + " مش هتظهر للزبون." : "اتحفظت طرق الدفع ✓");
        setTimeout(function () { note(""); }, 3500);
        btn.disabled = false;
        payState();
      })
      .catch(function (err) {
        if (err && err.status === 401) { btn.disabled = false; return sessionLost(); }
        note("طرق الدفع ماتحفظتش — جرّب تاني.");
        btn.disabled = false;
      });
  });

  /* ---------- حساب صاحب المحل: تغيير الباسورد ---------- */
  var PW_MIN = 6;

  function accMsg(msg, ok) {
    var el = $("#acc-msg");
    if (!el) return;
    el.textContent = msg || "";
    el.className = "login-err" + (msg ? (ok ? " ok" : " err") : "");
  }

  /* تغيير باسورد الحساب من غير service-role: Supabase بيتأكد من الجلسة الحالية ويحدّثها */
  function updatePassword(newPw) {
    return ensureToken().then(function (tok) {
      return fetch(SB_URL + "/auth/v1/user", {
        method: "PUT",
        headers: { "apikey": SB_KEY, "Authorization": "Bearer " + tok, "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPw })
      }).then(function (r) {
        return r.text().then(function (t) {
          var d = null;
          try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
          if (!r.ok) {
            var e = new Error((d && (d.msg || d.message || d.error_description || d.error)) || ("http-" + r.status));
            e.status = r.status;
            e.code = d && (d.code || d.error_code);
            throw e;
          }
          return d;
        });
      });
    });
  }

  /* ---------- صور المنتج على Supabase Storage (مش base64 جوه صف المنتج) ---------- */
  var BUCKET = "products";
  function dataUrlToBlob(dataUrl) {
    return fetch(dataUrl).then(function (r) { return r.blob(); });
  }
  /* بترفع الصورة وبترجع الرابط العام بتاعها */
  function uploadPhoto(dataUrl, productId, index) {
    return ensureToken().then(function (tok) {
      return dataUrlToBlob(dataUrl).then(function (blob) {
        var ext = blob.type === "image/png" ? "png" : "jpg";
        var path = productId + "/" + Date.now().toString(36) + "-" + index + "." + ext;
        return fetch(SB_URL + "/storage/v1/object/" + BUCKET + "/" + path, {
          method: "POST",
          headers: {
            "apikey": SB_KEY,
            "Authorization": "Bearer " + tok,
            "Content-Type": blob.type || "image/jpeg",
            "cache-control": "max-age=31536000",
            "x-upsert": "true"
          },
          body: blob
        }).then(function (r) {
          if (!r.ok) {
            var err = new Error("upload-" + r.status);
            err.upload = true;
            err.status = r.status;
            throw err;
          }
          return SB_URL + "/storage/v1/object/public/" + BUCKET + "/" + path;
        });
      });
    });
  }

  function openAccount() {
    var em = $("#acc-email");
    if (em) em.textContent = ADMIN_EMAIL;
    accMsg("");
    var n = $("#acc-new"), c = $("#acc-confirm");
    if (n) n.value = "";
    if (c) c.value = "";
  }

  $("#account-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var np = ($("#acc-new").value || "");
    var cp = ($("#acc-confirm").value || "");
    var btn = $("#acc-save");

    if (!np) { accMsg("اكتب الباسورد الجديد الأول."); try { $("#acc-new").focus(); } catch (err) {} return; }
    if (np.length < PW_MIN) { accMsg("الباسورد الجديد لازم يكون " + PW_MIN + " حروف أو أرقام على الأقل."); try { $("#acc-new").focus(); } catch (err) {} return; }
    if (np !== cp) { accMsg("الباسوردين مش زي بعض — اكتب نفس الباسورد في الخانتين."); try { $("#acc-confirm").focus(); } catch (err) {} return; }

    accMsg("");
    btn.disabled = true;
    btn.textContent = "بيتغيّر…";
    updatePassword(np).then(function () {
      $("#acc-new").value = "";
      $("#acc-confirm").value = "";
      btn.disabled = false;
      btn.textContent = "تغيير الباسورد";
      accMsg("تم تغيير الباسورد ✓ — من المرة الجاية ادخل بالباسورد الجديد.", true);
    }).catch(function (err) {
      btn.disabled = false;
      btn.textContent = "تغيير الباسورد";
      if (err && err.status === 401) return sessionLost();
      if (err && err.status === 429) { accMsg("محاولات كتير — استنى شوية وجرّب تاني."); return; }
      if (err && err.status === 422) { accMsg("الباسورد الجديد مرفوض — جرّب باسورد أطول أو أصعب شوية."); return; }
      accMsg("مش قادر أغيّر الباسورد دلوقتي — جرّب تاني بعد شوية.");
    });
  });

  /* ---------- دليل المقاسات ---------- */
  var SIZE_GROUPS = [
    { id: "tshirts", name: "تيشيرتات وأطقم أندية" },
    { id: "sets", name: "ترنجات وأطقم رياضية" },
    { id: "shorts", name: "شورتات وبناطيل" },
    { id: "shoes", name: "أحذية" }
  ];
  var sizeData = {};

  function loadSizes() {
    return sb("/rest/v1/settings?id=eq.size_guide&select=data").then(function (rows) {
      var d = rows && rows[0] && rows[0].data;
      sizeData = (d && (d.groups || d)) || {};
      fillSizes();
    }).catch(function () { sizeData = {}; fillSizes(); });
  }

  function fillSizes() {
    SIZE_GROUPS.forEach(function (g) {
      var d = sizeData[g.id] || {};
      var t = $("#sg-" + g.id), i = $("#sg-" + g.id + "-img");
      if (t) t.value = d.text || "";
      if (i) {
        i.value = (d.image && String(d.image).indexOf("data:") !== 0) ? d.image : "";
        i.setAttribute("data-saved", (d.image && String(d.image).indexOf("data:") === 0) ? d.image : "");
      }
    });
  }

  var sizesForm = $("#sizes-form");
  if (sizesForm) sizesForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var groups = {};
    SIZE_GROUPS.forEach(function (g) {
      var t = $("#sg-" + g.id), i = $("#sg-" + g.id + "-img");
      var text = (t && t.value || "").trim();
      var saved = (i && i.getAttribute("data-saved")) || "";
      var url = (i && i.value || "").trim();
      var image = url || saved;
      if (text || image) groups[g.id] = { text: text, image: image };
    });
    var btn = $("#sizes-save");
    btn.disabled = true;
    sb("/rest/v1/settings", {
      method: "POST",
      headers: { "Prefer": "resolution=merge-duplicates,return=minimal" },
      body: { id: "size_guide", data: { groups: groups, updated: new Date().toISOString().slice(0, 10) } }
    }).then(function () {
      sizeData = groups;
      note("المقاسات اتحفظت ✓");
      setTimeout(function () { note(""); }, 2500);
      btn.disabled = false;
    }).catch(function (err) {
      btn.disabled = false;
      if (err && err.status === 401) return sessionLost();
      note("المقاسات ماتحفظتش — جرّب تاني.");
    });
  });

  SIZE_GROUPS.forEach(function (g) {
    var f = $("#sg-" + g.id + "-file");
    if (!f) return;
    f.addEventListener("change", function (e) {
      var file = (e.target.files || [])[0];
      if (!file) return;
      resizeToDataUrl(file, function (data) {
        var i = $("#sg-" + g.id + "-img");
        i.value = "";
        i.setAttribute("data-saved", data);
        note("الصورة جاهزة — دوس حفظ المقاسات.");
      });
      e.target.value = "";
    });
  });

  /* ---------- تبويبات ---------- */
  $$(".c-tab").forEach(function (t) {
    t.addEventListener("click", function () {
      $$(".c-tab").forEach(function (x) { x.classList.remove("active"); });
      t.classList.add("active");
      $$(".c-panel").forEach(function (p) { p.hidden = true; });
      $("#tab-" + t.getAttribute("data-tab")).hidden = false;
      var con = document.getElementById("console");
      if (con) con.classList.toggle("form-open", t.getAttribute("data-tab") === "add");
      if (t.getAttribute("data-tab") === "add") { resetForm(); showForm(false); pushFormHistory(); }
      if (t.getAttribute("data-tab") === "orders") loadOrders();
      if (t.getAttribute("data-tab") === "account") openAccount();
      if (t.getAttribute("data-tab") === "sizes") loadSizes();
      if (t.getAttribute("data-tab") === "payments") loadPayMethods();
    });
  });

  /* ---------- تحويل بين شكل الموقع وأعمدة قاعدة البيانات ---------- */
  function galleryList(v) {
    if (Array.isArray(v)) return v;
    if (typeof v === "string" && v) {
      var t = v.trim();
      if (t.charAt(0) === "[") { try { var j = JSON.parse(t); if (Array.isArray(j)) return j; } catch (e) {} }
      else return t.split(",");
    }
    return [];
  }
  function rowToProduct(r) {
    return {
      id: r.id,
      name: r.name,
      cat: r.category || "",
      price: r.price,
      old: (r.old_price === null || r.old_price === undefined || !(Number(r.old_price) > 0)) ? "" : Number(r.old_price),
      badge: r.badge || "",
      sizes: r.sizes ? String(r.sizes).split(/[\s,]+/).filter(Boolean) : [],
      colors: r.colors ? String(r.colors).split(/[,،\n]+/).map(function (x) { return x.trim(); }).filter(Boolean) : [],
      images: [r.image_url].concat(galleryList(r.gallery)).filter(function (x) { return x && String(x).trim().length > 3 && String(x).charAt(0) !== "["; }),
      desc: r.description || "",
      details: r.details || "",
      featured: r.featured === true,
      price_note: r.price_note || "",
      in_stock: r.stock !== false
    };
  }
  function productToRow(p) {
    var price = toNum(p.price), old = toNum(p.old);
    return {
      id: p.id,
      name: p.name,
      category: p.cat || "",
      price: price,
      price_note: price === null ? "السعر على واتساب" : null,
      old_price: old !== null && old > 0 ? old : null,
      badge: p.badge ? String(p.badge).trim() : null,
      sizes: (p.sizes || []).join(" ") || null,
      colors: (p.colors || []).join("، ") || null,
      description: p.desc || null,
      details: p.details ? String(p.details).trim() : null,
      featured: p.featured === true,
      image_url: p.images && p.images[0] ? p.images[0] : null,
      gallery: p.images && p.images.length > 1 ? p.images.slice(1) : null,
      stock: p.in_stock !== false
    };
  }

  function boot() {
    var accMail = $("#acc-email");
    if (accMail) accMail.textContent = ADMIN_EMAIL;
    sb("/rest/v1/products?select=*&order=name.asc").then(function (rows) {
      STATE.products = (rows || []).map(rowToProduct);
      fillCats();
      renderProducts();
      renderStats();
      note("");
    }).catch(function (err) {
      if (err && err.status === 401) return sessionLost();
      note("مش قادر أجيب المنتجات دلوقتي — جرّب تحديث الصفحة.");
    });
    loadOrders();
    loadViews();
  }

  /* مشاهدات المنتجات — عمود بيتقرا من جدول product_views */
  function loadViews() {
    return sb("/rest/v1/product_views?select=product_id,views").then(function (rows) {
      var map = {};
      (rows || []).forEach(function (r) { map[r.product_id] = Number(r.views) || 0; });
      STATE.views = map;
      renderProducts();
    }).catch(function () {});
  }

  function loadOrders(more) {
    var from = more ? STATE.orders.length : 0;
    return sb("/rest/v1/orders?select=*&order=created_at.desc&limit=" + ORDERS_PAGE + "&offset=" + from).then(function (rows) {
      var list = (rows || []).filter(function (o) { return o.status !== "deleted"; });
      ordersDone = (rows || []).length < ORDERS_PAGE;
      STATE.orders = more ? STATE.orders.concat(list) : list;
      renderOrders();
      renderStats();
    }).catch(function (err) {
      if (err && err.status === 401) return sessionLost();
      note("الطلبات مش جاية دلوقتي — جرّب تحديث الصفحة.");
    });
  }

  /* رسالة صغيرة فوق بتأكد إن الحفظ حصل */
  function savedToast(msg) {
    var t = document.getElementById("saved-toast");
    if (!t) { t = document.createElement("div"); t.id = "saved-toast"; t.className = "saved-toast"; document.body.appendChild(t); }
    t.textContent = msg || "اتحفظ ✓";
    t.classList.add("show");
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  /* نفس شرط المتجر: المنتج من غير صورة مش بيتعرض للزبون */
  function hasImage(p) { return !!(p && p.images && p.images.length); }
  function storeProducts() { return STATE.products.filter(hasImage); }

  /* تاريخ اليوم بتوقيت القاهرة — الداتابيز بتخزن UTC، فمن غير كده أول ساعتين بعد نص الليل
     يتحسبوا على اليوم اللي فات في «مبيعات النهاردة» */
  function cairoDay(d) {
    var t = d instanceof Date ? d : new Date(d);
    if (isNaN(t.getTime())) return "";
    try { return t.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }); }
    catch (e) { return t.toISOString().slice(0, 10); }
  }

  function renderStats() {
    var today = cairoDay(new Date());
    var todays = STATE.orders.filter(function (o) { return cairoDay(o.created_at) === today && o.status !== "cancelled"; });
    var waiting = STATE.orders.filter(function (o) { return !o.status || o.status === "new"; });
    var out = storeProducts().filter(function (p) { return p.in_stock === false; });
    var sales = todays.reduce(function (n, o) { return n + (Number(o.total) || 0); }, 0);
    $("#st-today").textContent = todays.length;
    $("#st-new").textContent = waiting.length;
    $("#st-out").textContent = out.length;
    $("#st-sales").textContent = sales.toLocaleString("en-US") + (isEn() ? " EGP" : " ج.م");
    var tp = $("#st-products"), tv = $("#st-views");
    if (tp) tp.textContent = storeProducts().length;
    if (tv) { var tvTotal = 0; Object.keys(STATE.views || {}).forEach(function (k) { tvTotal += Number(STATE.views[k]) || 0; }); tv.textContent = tvTotal.toLocaleString("en-US"); }
    $("#orders-dot").hidden = waiting.length === 0;
  }

  function catName(id) { var c = CATS.filter(function (x) { return x.id === id; })[0]; return c ? c.name : (id || "من غير قسم"); }

  function renderChips() {
    var host = $("#cat-chips");
    if (!host) return;
    var counts = {};
    var shown = storeProducts();
    shown.forEach(function (p) { counts[p.cat || ""] = (counts[p.cat || ""] || 0) + 1; });
    var chips = [{ id: "", name: "الكل", n: shown.length }];
    CATS.forEach(function (c) {
      if (!counts[c.id]) return;                     /* الأقسام اللي فيها منتجات بس */
      chips.push({ id: c.id, name: c.name, n: counts[c.id] });
    });
    host.innerHTML = chips.map(function (c) {
      var on = (STATE.cat || "") === c.id;
      return '<button type="button" class="c-chip' + (on ? " on" : "") + '" role="tab" aria-selected="' + (on ? "true" : "false") +
        '" data-cat="' + esc(c.id) + '">' + esc(c.name) + '<b>' + c.n + "</b></button>";
    }).join("");
  }

  function renderProducts() {
    renderChips();
    var q = STATE.filter.trim();
    var list = storeProducts().filter(function (p) {
      if (STATE.cat && (p.cat || "") !== STATE.cat) return false;
      return !q || (p.name + " " + catName(p.cat)).indexOf(q) > -1;
    });
    var mode = STATE.sort || "name";
    list = list.slice().sort(function (a, b) {
      if (mode === "views") return (STATE.views[b.id] || 0) - (STATE.views[a.id] || 0);
      if (mode === "cat") {
        var c = catName(a.cat).localeCompare(catName(b.cat), "ar");
        if (c) return c;
      }
      return String(a.name || "").localeCompare(String(b.name || ""), "ar");
    });
    var host = $("#products-list");
    if (!list.length) { host.innerHTML = '<div class="empty"><b>مفيش منتجات هنا</b>' + (STATE.cat ? "جرّب قسم تاني أو امسح البحث." : "مفيش منتج بالبحث ده.") + "</div>"; return; }
    host.innerHTML = list.map(function (p) {
      var img = p.images && p.images.length
        ? '<img src="' + esc(p.images[0]) + '" alt="" loading="lazy">'
        : '<span class="p-card-ph"><svg class="ph-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M4 16.2l4.4-4.4 3.6 3.6 3-3L20 15.6"/><circle cx="9.2" cy="9.2" r="1.3"/></svg><em>مفيش صورة</em><button type="button" class="mini ph-add" data-edit="' + esc(p.id) + '">ضيف صورة</button></span>';
      var flags = (p.in_stock === false ? '<span class="stock-pill out">' + T("غير متوفر") + '</span>' : '') +
        ((p.old && p.price && p.old > p.price) ? '<span class="stock-pill deal">عرض</span>' : '') +
        ((!p.images || !p.images.length) ? '<span class="stock-pill out">ناقصة صورة</span>' : '');
      var pills = detailPills(p).slice(0, 2).map(function (t) { return '<span class="p-pill">' + esc(t) + "</span>"; }).join("");
      return '<article class="p-card" data-id="' + esc(p.id) + '">' +
        '<div class="p-card-media">' + img +
          '<span class="p-card-views" title="عدد المشاهدات">👁 <b>' + (STATE.views[p.id] || 0) + '</b></span>' +
        '</div>' +
        '<div class="p-card-body">' +
          '<span class="p-card-cat">' + esc(catName(p.cat)) + '</span>' +
          '<h4>' + esc(p.name) + '</h4>' +
          (flags ? '<div class="p-card-flags">' + flags + '</div>' : '') +
          '<button class="p-price' + (p.price ? "" : " ask") + '" data-price="' + esc(p.id) + '">' + money(p.price) + '</button>' +
          (pills ? '<div class="p-card-pills">' + pills + '</div>' : '') +
          '<div class="p-actions">' +
            '<button class="mini stock-btn ' + (p.in_stock === false ? "is-in" : "is-out") + '" data-stock="' + esc(p.id) + '">' + (p.in_stock === false ? T("متوفر") : T("غير متوفر")) + '</button>' +
            '<button class="mini edit-btn" data-edit="' + esc(p.id) + '">تعديل</button>' +
          '</div>' +
        '</div></article>';
    }).join("");
  }

  /* نفس تفاصيل الشريط اللي على كروت المتجر، من وصف المنتج */
  var PILLS = [
    [/نص سوستة|نصف سوستة|نص سحاب/, "نص سوستة"],
    [/سوستة كاملة|سحاب كامل|بسوستة|بسحاب/, "سوستة كاملة"],
    [/سوستة|سحاب/, "سوستة"],
    [/تطريز/, "تطريز"], [/مطبوع|طبع/, "مطبوع"], [/كامو/, "نقشة كامو"], [/نقشة/, "نقشة"],
    [/شبك/, "شبك"], [/وتر بروف|مقاوم للماء|مضاد للماء/, "وتر بروف"], [/قطن/, "قطن"],
    [/بوليستر/, "بوليستر"], [/أوفر سايز|اوفر سايز|واسع/, "أوفر سايز"], [/حزام مطاطي/, "حزام مطاطي"],
    [/ياقة واقفة/, "ياقة واقفة"], [/أكمام مطاطية|اساور مطاطية/, "أكمام مطاطية"], [/جيوب/, "جيوب"],
    [/سنون/, "نعل بسنون"], [/مبطن/, "مبطن"], [/دراي|dry/i, "دراي فيت"], [/خطوط/, "خطوط"]
  ];
  function detailPills(p) {
    if (!p || p.cat === "shoes") return [];
    var text = String(p.desc || "") + " " + String(p.name || "");
    var out = [];
    for (var i = 0; i < PILLS.length && out.length < 3; i++) {
      if (out.indexOf(PILLS[i][1]) > -1) continue;
      if (PILLS[i][0].test(text)) out.push(PILLS[i][1]);
    }
    if (out.indexOf("سوستة كاملة") > -1 || out.indexOf("نص سوستة") > -1) {
      out = out.filter(function (x) { return x !== "سوستة"; });
    }
    return out;
  }

  var addBtn = $("#add-product");
  if (addBtn) addBtn.addEventListener("click", function () {
    var t = document.querySelector('.c-tab[data-tab="add"]');
    if (t) { t.click(); return; }
    var panel = document.getElementById("tab-add");
    if (panel) { document.querySelectorAll(".c-panel").forEach(function (p) { p.hidden = true; }); panel.hidden = false; }
  });

  var chipsHost = $("#cat-chips");
  if (chipsHost) chipsHost.addEventListener("click", function (e) {
    var b = e.target.closest("[data-cat]");
    if (!b) return;
    STATE.cat = b.getAttribute("data-cat") || "";
    renderProducts();
    var host = $("#products-list");
    if (host) { try { host.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (err) { host.scrollIntoView(); } }
  });

  function openEdit(id) {
    var p4 = STATE.products.filter(function (x) { return x.id === id; })[0];
    if (!p4) return;
    $$(".c-tab").forEach(function (x) { x.classList.remove("active"); });
    $$('.c-tab[data-tab="add"]')[0].classList.add("active");
    $$(".c-panel").forEach(function (x) { x.hidden = true; });
    $("#tab-add").hidden = false;
    var con2 = document.getElementById("console");
    if (con2) con2.classList.add("form-open");
    fillForm(p4);
    showForm(false);
    pushFormHistory();
  }

  $("#products-list").addEventListener("click", function (e) {
    var priceBtn = e.target.closest("[data-price]");
    var stockBtn = e.target.closest("[data-stock]");
    var editBtn = e.target.closest("[data-edit]");

    if (priceBtn) {
      var id = priceBtn.getAttribute("data-price");
      var p = STATE.products.filter(function (x) { return x.id === id; })[0];
      priceBtn.outerHTML = '<div class="p-price-edit"><input inputmode="numeric" value="' + (p.price || "") + '" data-input="' + esc(id) + '"><button class="mini" data-save="' + esc(id) + '">حفظ</button></div>';
      var inp = $('[data-input="' + id + '"]');
      if (inp) { inp.focus(); inp.select(); }
      return;
    }
    if (e.target.closest("[data-save]")) {
      var sid = e.target.closest("[data-save]").getAttribute("data-save");
      var val = $('[data-input="' + sid + '"]').value;
      var price = toNum(val);
      sb("/rest/v1/products?id=eq." + encodeURIComponent(sid), {
        method: "PATCH",
        headers: { "Prefer": "return=minimal" },
        body: { price: price, price_note: price === null ? "السعر على واتساب" : null }
      }).then(function () {
        var p2 = STATE.products.filter(function (x) { return x.id === sid; })[0];
        if (p2) p2.price = price;
        renderProducts(); renderStats(); note("السعر اتحدّث ✓"); savedToast("السعر اتحفظ ✓");
        setTimeout(function () { note(""); }, 2000);
      }).catch(function (err) { if (err && err.status === 401) { sessionLost(); return; } note("السعر ماتحفظش — جرّب تاني."); renderProducts(); });
      return;
    }
    if (stockBtn) {
      var stId = stockBtn.getAttribute("data-stock");
      var p3 = STATE.products.filter(function (x) { return x.id === stId; })[0];
      sb("/rest/v1/products?id=eq." + encodeURIComponent(stId), {
        method: "PATCH",
        headers: { "Prefer": "return=minimal" },
        body: { stock: p3.in_stock === false }
      }).then(function () {
        p3.in_stock = p3.in_stock === false; renderProducts(); renderStats();
      }).catch(function () { note("حالة المخزون ماتحفظتش — جرّب تاني."); });
      return;
    }
    if (editBtn) { openEdit(editBtn.getAttribute("data-edit")); }
  });

  var hiddenList = $("#hidden-list");
  if (hiddenList) hiddenList.addEventListener("click", function (e) {
    var b = e.target.closest("[data-edit]");
    if (b) openEdit(b.getAttribute("data-edit"));
  });
  var hiddenToggle = $("#hidden-toggle");
  if (hiddenToggle && hiddenList) hiddenToggle.addEventListener("click", function () {
    hiddenList.hidden = !hiddenList.hidden;
    hiddenToggle.textContent = hiddenList.hidden ? (isEn() ? "Show them" : "اعرضهم") : (isEn() ? "Hide" : "اخفيهم");
  });

  $("#q").addEventListener("input", function () { STATE.filter = $("#q").value; renderProducts(); });

  var sortBar = $("#c-sort");
  if (sortBar) sortBar.addEventListener("click", function (e) {
    var b = e.target.closest("[data-sort]");
    if (!b) return;
    STATE.sort = b.getAttribute("data-sort") || "name";
    sortBar.querySelectorAll("[data-sort]").forEach(function (x) {
      x.classList.toggle("is-on", x === b);
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
    renderProducts();
  });

  /* ---------- الطلبات ---------- */
  function renderOrders() {
    var host = $("#orders-list");
    if (!STATE.orders.length) { host.innerHTML = '<div class="empty">مفيش طلبات لسه</div>'; return; }
    host.innerHTML = STATE.orders.map(function (o) {
      var items = (o.items || []).map(function (it) {
        var linePrice = it.price ? money(it.price * it.qty) : "على واتساب";
        return '<div><span>' + esc(it.name) + (it.size ? " — " + esc(it.size) : "") + " × " + esc(it.qty) + "</span><span>" + linePrice + "</span></div>";
      }).join("");
      var d = new Date(o.created_at);
      var wa = "https://wa.me/" + String(o.phone || "").replace(/^0/, "20").replace(/\D/g, "");
      var st = o.status || "new";
      return '<div class="o-card" data-order="' + esc(o.id) + '">' +
        '<div class="o-head"><b>' + esc(o.customer_name || "عميل") + '</b><span>' + d.toLocaleDateString("ar-EG") + " " + d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) + '</span></div>' +
        '<div class="o-items">' + items + '</div>' +
        '<div class="o-foot"><span class="o-total">' + money(o.total) + '</span>' +
          '<a class="mini" href="' + wa + '" target="_blank" rel="noopener noreferrer">واتساب</a>' +
          '<button class="mini" data-status="delivered" data-key="' + esc(o.id) + '">تم التسليم</button>' +
          '<button class="mini" data-status="cancelled" data-key="' + esc(o.id) + '">ملغي</button>' +
          '<button class="mini danger" data-delete="' + esc(o.id) + '">حذف</button>' +
          '<span class="o-status ' + esc(st) + '">' + (st === "delivered" ? "اتسلّم" : st === "cancelled" ? "ملغي" : "جديد") + '</span>' +
        '</div></div>';
    }).join("");
    /* لو فيه طلبات أقدم من اللي اتحمل، الزرار بيجيب الدفعة اللي بعدها */
    if (!ordersDone) host.innerHTML += '<button type="button" class="mini" id="orders-more" style="margin:10px auto;display:block">شوف طلبات أقدم</button>';
  }

  $("#orders-list").addEventListener("click", function (e) {
    var more = e.target.closest("#orders-more");
    if (more) { more.disabled = true; more.textContent = "بيجيب…"; loadOrders(true); return; }
    var del = e.target.closest("[data-delete]");
    if (del) {
      var did = del.getAttribute("data-delete");
      if (!window.confirm(T("متأكد إنك عايز تشيل الطلب ده؟ مش هيرجع تاني في القايمة."))) return;
      sb("/rest/v1/orders?id=eq." + encodeURIComponent(did), {
        method: "PATCH",
        headers: { "Prefer": "return=minimal" },
        body: { status: "deleted" }
      }).then(function () {
        STATE.orders = STATE.orders.filter(function (o) { return String(o.id) !== String(did); });
        renderOrders(); renderStats(); note("الطلب اتشال ✓");
        setTimeout(function () { note(""); }, 2000);
      }).catch(function () { note("مش قادر أشيل الطلب — جرّب تاني."); });
      return;
    }
    var b = e.target.closest("[data-status]");
    if (!b) return;
    sb("/rest/v1/orders?id=eq." + encodeURIComponent(b.getAttribute("data-key")), {
      method: "PATCH",
      headers: { "Prefer": "return=minimal" },
      body: { status: b.getAttribute("data-status") }
    }).then(function () { loadOrders(); })
      .catch(function () { note("حالة الطلب ماتحفظتش — جرّب تاني."); });
  });

  /* ---------- الفورم ---------- */
  function fillCats() {
    $("#f-cat").innerHTML = CATS.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join("");
  }

  var photos = [];  /* [{src, data}] — كل الصور اللي اتاختارت، بالترتيب، وأول واحدة هي الأساسية */

  function fillForm(p) {
    var dn = $("#form-done"); if (dn) dn.hidden = true;
    var db = $("#del-product"); if (db) { db.hidden = !(p && p.id); db.removeAttribute("data-armed"); db.textContent = "حذف المنتج"; }
    var fm = $("#product-form"); if (fm) fm.hidden = false;
    $("#f-id").value = p ? p.id : "";
    $("#f-name").value = p ? p.name : "";
    $("#f-cat").value = p ? p.cat : (CATS[0] || {}).id;
    $("#f-price").value = p && p.price ? p.price : "";
    $("#f-old").value = p && p.old ? p.old : "";
    $("#f-badge").value = p && p.badge ? p.badge : "";
    $("#f-sizes").value = p ? (p.sizes || []).join(" ") : "";
    if ($("#f-colors")) $("#f-colors").value = p ? (p.colors || []).join("\u060c ") : "";
    $("#f-details").value = p && p.details ? p.details : "";
    $("#f-desc").value = p && p.desc ? p.desc : "";
    $("#f-featured").checked = !!(p && p.featured);
    $("#f-instock").checked = !(p && p.in_stock === false);
    var pImgs = (p && p.images ? p.images : []).filter(function (x) { return x && String(x).length > 3; });
    var mainIsUrl = pImgs.length > 0 && String(pImgs[0]).indexOf("data:") !== 0;
    $("#f-image-url").value = mainIsUrl ? pImgs[0] : "";
    photos = (mainIsUrl ? pImgs.slice(1) : pImgs).map(function (src) { return { src: src, data: src }; });
    paintPhotos();
    $("#save-btn").textContent = p ? "حفظ التعديلات" : "إضافة المنتج";
  }

  function resetForm() { fillForm(null); }

  /* ---------- الفورم: عنوانه، زر الرجوع، ورسالة بعد الحفظ ---------- */
  function showForm(isDone, title) {
    var form = $("#product-form"), done = $("#form-done"), head = $("#form-title");
    if (form) form.hidden = !!isDone;
    if (done) done.hidden = !isDone;
    if (head) head.textContent = title || (isDone ? "تم الحفظ" : ($("#f-id") && $("#f-id").value ? "تعديل منتج" : "منتج جديد"));
    if (!isDone && $("#f-id")) {
      var h = $("#form-title");
      if (h) h.textContent = $("#f-id").value ? "تعديل منتج" : "منتج جديد";
    }
  }
  function goProducts() {
    var t = document.querySelector('.c-tab[data-tab="products"]');
    if (t) t.click();
  }
  function pushFormHistory() {
    try { if (!history.state || history.state.panel !== "add") history.pushState({ panel: "add" }, "", location.pathname + location.search + "#add"); } catch (e) {}
  }
  var backBtn = $("#form-back");
  if (backBtn) backBtn.addEventListener("click", goProducts);
  var doneBack = $("#done-back");
  if (doneBack) doneBack.addEventListener("click", goProducts);
  var doneAgain = $("#done-again");
  if (doneAgain) doneAgain.addEventListener("click", function () { resetForm(); showForm(false); });
  window.addEventListener("popstate", function () {
    var p = document.getElementById("tab-add");
    if (p && !p.hidden) goProducts();
  });

  /* ---------- صور المنتج: كل صورة بتظهر فورًا تحت زرار الاختيار ---------- */
  function paintPhotos() {
    var box = $("#extra-previews");
    if (!box) return;
    if (!photos.length) { box.innerHTML = ""; box.style.display = "none"; return; }
    box.style.display = "flex";
    box.innerHTML = photos.map(function (p, i) {
      var main = i === 0
        ? '<span style="position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.62);color:#fff;font-size:10px;line-height:1.5;text-align:center">الأساسية</span>'
        : "";
      var warn = p.warn
        ? '<span style="position:absolute;top:0;left:0;right:0;background:#c02626;color:#fff;font-size:10px;line-height:1.6;text-align:center">مش مقروءة</span>'
        : "";
      return '<figure class="photo-thumb" style="width:86px;height:100px' + (p.warn ? ';border-color:#c02626' : '') + '">' +
        '<img src="' + p.src + '" alt="">' + warn + main +
        '<button type="button" class="mini" data-rm="' + i + '" aria-label="شيل الصورة">×</button>' +
        '</figure>';
    }).join("");
  }

  function readFileAsDataUrl(f) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result || "")); };
      r.onerror = function () { reject(new Error("read")); };
      r.readAsDataURL(f);
    });
  }

  /* نفس التصغير القديم: أقصى ضلع 640 بكسل وJPEG بجودة 0.72 */
  function shrinkPhoto(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        try {
          var max = 640, w = img.width, h = img.height;
          if (w > max || h > max) { var r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
          var c = document.createElement("canvas");
          c.width = w; c.height = h;
          c.getContext("2d").drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL("image/jpeg", 0.72));
        } catch (e) { reject(e); }
      };
      img.onerror = function () { reject(new Error("decode")); };
      img.src = dataUrl;
    });
  }

  /* نفس الدالة القديمة باسمها — صور دليل المقاسات لسه بتستخدمها */
  function resizeToDataUrl(f, cb) {
    readFileAsDataUrl(f).then(function (raw) {
      return shrinkPhoto(raw).then(cb).catch(function () { cb(raw); });
    }).catch(function () { note("صورة مش مقروءة — جرّب صورة تانية."); });
  }

  function addPhotos(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return Promise.resolve();
    var bad = [];
    var chain = Promise.resolve();
    files.forEach(function (f) {
      chain = chain.then(function () {
        return readFileAsDataUrl(f).then(function (raw) {
          var item = { src: raw, data: raw };
          photos.push(item);
          paintPhotos();                 /* الصورة تظهر على طول ببايت الصورة الأصلي */
          return shrinkPhoto(raw).then(function (small) {
            item.src = small; item.data = small;
            paintPhotos();
          }).catch(function () {
            /* مقدرناش نصغّرها (صيغة مش مدعومة زي HEIC، أو صورة ضخمة أوي):
               بنسيبها في القايمة وعليها علامة واضحة، ونقول له اسمها */
            item.warn = true;
            if (raw.length > 6000000) {
              photos = photos.filter(function (x) { return x !== item; });
              bad.push(f.name);
            }
            paintPhotos();
          });
        }).catch(function () { bad.push(f.name); });
      });
    });
    return chain.then(function () {
      if (bad.length) note("الصور دي مش مقروءة: " + bad.join("، ") + " — جرّب صورة تانية (JPG أو PNG).");
      else if (photos.some(function (x) { return x.warn; })) note("فيه صورة المتصفح مش عارف يقراها — شيلها بـ × أو حوّلها JPG الأول.");
      else note("");
    });
  }

  var photoPreviewBox = $("#photo-preview");
  if (photoPreviewBox) photoPreviewBox.style.display = "none";

  var photoClearBtn = $("#photo-clear");
  if (photoClearBtn) photoClearBtn.addEventListener("click", function () {
    photos = []; paintPhotos();
    var i = $("#f-photo"); if (i) i.value = "";
  });

  var extrasBox = $("#extra-previews");
  if (extrasBox) extrasBox.addEventListener("click", function (e) {
    var b = e.target.closest("[data-rm]");
    if (!b) return;
    photos.splice(Number(b.getAttribute("data-rm")), 1);
    paintPhotos();
  });

  var photoInput = $("#f-photo");
  var lastPick = "";
  function onPhotoPick(e) {
    var files = e.target && e.target.files;
    if (!files || !files.length) return;
    var sig = files.length + "|" + files[0].name + "|" + files[0].size + "|" + files[files.length - 1].name;
    if (sig === lastPick) return;   /* change و input ممكن يشتغلوا الاتنين لنفس الاختيار */
    lastPick = sig;
    addPhotos(files);
  }
  if (photoInput) {
    /* بنفضّي الخانة قبل ما تفتح، عشان تقدر تختار نفس الصور تاني — وبنسيبها بعد الاختيار
       عشان الخانة تفضل مكتوب فيها عدد الصور اللي اتاختارت */
    photoInput.addEventListener("click", function () { lastPick = ""; this.value = ""; });
    photoInput.addEventListener("change", onPhotoPick);
    photoInput.addEventListener("input", onPhotoPick);
  }

  $("#reset-btn").addEventListener("click", resetForm);

  /* حذف منتج — بخطوتين، مفيش نافذة تأكيد بتوقف الصفحه */
  var delBtn = $("#del-product");
  if (delBtn) delBtn.addEventListener("click", function () {
    var id = $("#f-id").value;
    if (!id) return;
    if (delBtn.getAttribute("data-armed") !== "1") {
      delBtn.setAttribute("data-armed", "1");
      delBtn.textContent = "متأكد؟ دوس تاني";
      setTimeout(function () { if (delBtn.getAttribute("data-armed") === "1") { delBtn.removeAttribute("data-armed"); delBtn.textContent = "حذف المنتج"; } }, 4000);
      return;
    }
    delBtn.disabled = true;
    sb("/rest/v1/products?id=eq." + encodeURIComponent(id), { method: "DELETE", headers: { "Prefer": "return=minimal" } })
      .then(function () {
        STATE.products = STATE.products.filter(function (x) { return x.id !== id; });
        renderProducts(); renderStats();
        savedToast("المنتج اتحذف");
        goProducts();
        delBtn.disabled = false;
        delBtn.removeAttribute("data-armed");
        delBtn.textContent = "حذف المنتج";
      })
      .catch(function (err) {
        delBtn.disabled = false;
        if (err && err.status === 401) return sessionLost();
        note("المنتج ماتحذفش — جرّب تاني.");
      });
  });

  $("#product-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var images = [];
    photos.forEach(function (p) { if (p && p.data && images.indexOf(p.data) < 0) images.push(p.data); });
    var urlVal = $("#f-image-url").value.trim();
    if (urlVal && images.indexOf(urlVal) < 0) images.push(urlVal);
    var isNew = !$("#f-id").value;
    var pid = $("#f-id").value || ("p" + Date.now().toString(36));

    function buildProduct(imgList) {
      return {
        id: pid,
        name: $("#f-name").value,
        cat: $("#f-cat").value,
        price: toNum($("#f-price").value),
        old: toNum($("#f-old").value),
        badge: $("#f-badge").value.trim(),
        sizes: $("#f-sizes").value.split(/[\s,]+/).filter(Boolean),
        colors: ($("#f-colors") ? $("#f-colors").value : "").split(/[,،\n]+/).map(function (s) { return s.trim(); }).filter(Boolean),
        desc: $("#f-desc").value,
        details: $("#f-details").value.trim(),
        featured: $("#f-featured").checked,
        images: imgList,
        in_stock: $("#f-instock").checked
      };
    }

    var product = buildProduct(images);
    if (!product.name || !product.name.trim()) { note(T("اكتب اسم المنتج الأول")); return; }
    if (product.old !== null && !(product.old > 0)) { note("السعر قبل الخصم لازم يكون رقم أكبر من صفر — أو سيبه فاضي."); return; }
    if (product.old !== null && (!product.price || !(product.old > product.price))) { note("السعر قبل الخصم لازم يكون أكبر من السعر الحالي، وإلا مفيش خصم يتحسب."); return; }
    if (product.old !== null && !product.badge) product.badge = "عرض";

    var btn = $("#save-btn");
    btn.disabled = true;
    note("");
    /* الصورة اللي لسه data: بتترفع على Storage وبنحفظ رابطها، والصورة اللي رابط أصلًا بتفضل زي ما هي */
    var uploads = images.map(function (src, i) {
      return String(src).indexOf("data:") === 0 ? uploadPhoto(src, pid, i) : Promise.resolve(src);
    });
    Promise.all(uploads).then(function (urls) {
      var saved = buildProduct(urls);
      var row = productToRow(saved);
      var req = isNew
        ? sb("/rest/v1/products", { method: "POST", headers: { "Prefer": "return=representation" }, body: row })
        : sb("/rest/v1/products?id=eq." + encodeURIComponent(saved.id), { method: "PATCH", headers: { "Prefer": "return=representation" }, body: row });
      return req.then(function (rows) { return rowToProduct((rows && rows[0]) || row); });
    }).then(function (savedRow) {
      var i = STATE.products.findIndex(function (x) { return x.id === savedRow.id; });
      if (i >= 0) STATE.products[i] = savedRow; else STATE.products.unshift(savedRow);
      renderProducts(); renderStats();
      var doneTitle = $("#form-done-title");
      if (doneTitle) doneTitle.textContent = isNew ? "المنتج اتحفظ ✓" : "التعديل اتحفظ ✓";
      showForm(true, "تم الحفظ");
      try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (err2) { window.scrollTo(0, 0); }
      savedToast(isNew ? "المنتج اتحفظ ✓" : "التعديل اتحفظ ✓");
      btn.disabled = false;
    }).catch(function (err) {
      btn.disabled = false;
      if (err && err.status === 401) return sessionLost();
      if (err && err.upload) { note("الصور ماترفعتش — جرّب تاني (المنتج ما اتحفظش)."); return; }
      note("المنتج ماتحفظش — جرّب تاني.");
    });
  });

  /* ---------- تشغيل ---------- */
  function openConsole() {
    $("#login-screen").hidden = true;
    $("#console").hidden = false;
    boot();
  }
  if (loadSession()) {
    /* جلسة محفوظة: نجدّدها قبل ما نفتح اللوحة، ولو فشل التجديد نرجع لشاشة الدخول على طول */
    ensureToken().then(openConsole).catch(function () {
      sessionLost();
    });
  }
})();
