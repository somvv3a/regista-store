/* ريجستا ستور — مساعد صغير بيجاوب من بيانات المنتج بس.
   مفيش API ولا خدمة ذكاء خارجية: كل إجابة إما نص من بيانات المنتج، أو تحويل على واتساب. */
(function () {
  "use strict";

  var COLOUR_WORDS = ["احمر", "اسود", "ابيض", "ازرق", "كحلي", "اخضر", "اصفر", "رمادي", "بني", "بيج",
    "برتقالي", "وردي", "بنفسجي", "ذهبي", "فضي", "سماوي", "تركواز", "اوف وايت", "كافيه", "لبني", "موف", "زيتي"];
  var SIZE_TOKEN = /(^|\s)(xxxl|xxl|xl|xs|s|m|l|[2-6]xl|\d{2})(?=\s|$)/;
  /* أسئلة مش من شغلنا: توصيل ودفع واستبدال ومواعيد — بتروح على واتساب على طول */
  var OUT_OF_SCOPE = ["توصيل", "شحن", "دفع", "استبدال", "استرجاع", "مرتجع", "خصم", "خصومات", "عرض", "عروض",
    "فاتوره", "ضمان", "عنوان", "فين المحل", "امتي", "ميعاد", "مواعيد", "كوبون", "تقسيط", "فوري", "انستاباي", "فودافون كاش"];

  function norm(s) {
    return String(s == null ? "" : s)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[؟?!.,،:;"'()\-]/g, " ")
      .replace(/\s+/g, " ")
      .trim().toLowerCase();
  }
  function has(t, words) { for (var i = 0; i < words.length; i++) if (t.indexOf(words[i]) > -1) return true; return false; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }

  function cfg() { return (window.Regista && window.Regista.cfg()) || { store: {} }; }
  function products() { return (window.Regista && window.Regista.products()) || []; }
  function money(n) {
    if (window.Regista && window.Regista.money) return window.Regista.money(n);
    return Number(n).toLocaleString("en-US") + " ج.م";
  }
  function waLink(text) {
    var num = (cfg().store || {}).whatsapp || "201025534429";
    return "https://wa.me/" + num + "?text=" + encodeURIComponent(text);
  }
  function pageProduct() {
    var id = new URLSearchParams(location.search).get("id");
    if (!id) return null;
    var list = products();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function findProduct(q) {
    var list = products(), n = norm(q), best = null, bestLen = 0;
    list.forEach(function (p) {
      var pn = norm(p.name);
      if (pn && pn.length > bestLen && n.indexOf(pn) > -1) { best = p; bestLen = pn.length; }
    });
    if (best) return best;
    var words = n.split(" ").filter(function (w) { return w.length >= 3; });
    var cands = list.filter(function (p) {
      var pn = norm(p.name);
      return words.some(function (w) { return pn.indexOf(w) > -1; });
    });
    return cands.length === 1 ? cands[0] : null;
  }

  /* الإجابة: نص من البيانات، أو تحويل على واتساب. مفيش تخمين. */
  function answerFor(p, raw) {
    var q = norm(raw);
    if (!q) return { text: "اكتب سؤالك وأنا أرد من بيانات المنتج." };
    if (has(q, ["سلام", "اهلا", "هاي", "مرحبا", "ازيك"])) return { text: "أهلاً بيك. اسألني عن المقاس أو اللون أو السعر أو التفاصيل." };

    if (has(q, OUT_OF_SCOPE)) {
      return { text: "التوصيل والدفع والمواعيد مش عندي في بيانات المنتج، فمش هخمّن. كلمنا على واتساب وهنرد عليك بالظبط.", ask: true };
    }
    if (!p) return { text: "مش عارف أقصد أنهي منتج. اكتب اسم المنتج أو افتح صفحته وأنا أجاوب من بياناتها.", ask: true };

    var sizes = (p.sizes || []), colors = (p.colors || []);
    var sizeList = sizes.join(" / "), colorList = colors.join("، ");

    /* المقاس */
    if (has(q, ["مقاس", "مقاسات", "سايز", "size"]) || SIZE_TOKEN.test(q)) {
      var m = q.match(SIZE_TOKEN);
      var asked = m ? m[2].toUpperCase() : "";
      if (!sizes.length) return { text: "المقاسات مش مكتوبة عندنا للمنتج ده. ابعتلنا على واتساب ونجهزهولك.", ask: true };
      if (!asked) return { text: "المقاسات المتاحة: " + sizeList + "." };
      var ok = sizes.some(function (s) { return norm(s) === norm(asked); });
      return { text: ok ? ("أيوه، مقاس " + asked + " موجود. المتاح: " + sizeList + ".") : ("مقاس " + asked + " مش موجود. المتاح: " + sizeList + ".") };
    }

    /* اللون */
    var colourAsked = null;
    for (var i = 0; i < COLOUR_WORDS.length; i++) if (q.indexOf(COLOUR_WORDS[i]) > -1) { colourAsked = COLOUR_WORDS[i]; break; }
    if (has(q, ["لون", "الوان", "اللون"]) || colourAsked) {
      if (!colors.length) return { text: "الألوان مش مكتوبة عندنا للمنتج ده. كلمنا على واتساب ونتأكدلك.", ask: true };
      if (!colourAsked) return { text: "الألوان المتاحة: " + colorList + "." };
      var okc = colors.filter(function (c) { return norm(c).indexOf(colourAsked) > -1; })[0];
      return { text: okc ? ("أيوه، " + okc + " موجود. الألوان المتاحة: " + colorList + ".")
                        : ("مفيش " + colourAsked + " في المنتج ده. الألوان المتاحة: " + colorList + ".") };
    }

    /* السعر */
    if (has(q, ["بكام", "سعر", "السعر", "بكم", "ثمن", "كام"])) {
      if (p.price) return { text: "سعره " + money(p.price) + "." };
      return { text: "السعر على واتساب، مش بنكتبه على الموقع. كلمنا ونقولك.", ask: true };
    }

    /* المتاح */
    if (has(q, ["متوفر", "موجود", "متاح", "خلص", "ناقص"])) {
      return p.in_stock === false
        ? { text: "المنتج ده خلص دلوقتي. كلمنا على واتساب ونجيبهولك.", ask: true }
        : { text: "أيوه متوفر في المحل. الطلب على واتساب." };
    }

    /* التفاصيل */
    if (has(q, ["وصف", "تفصيل", "خام", "شعار", "مكون", "نوع", "شكل"])) {
      var d = String(p.desc || "").split(/\n+/).map(function (s) { return s.replace(/^[•·*\-]\s*/, "").trim(); }).filter(Boolean);
      if (!d.length) return { text: "مفيش تفاصيل مكتوبة للمنتج ده. كلمنا على واتساب.", ask: true };
      return { text: d.slice(0, 2).join(" — "), ask: false, more: d.length > 2 };
    }

    return { text: "السؤال ده مش عندي إجابته في بيانات المنتج، ومش هخمّن. كلمنا على واتساب.", ask: true };
  }

  /* ---------- الواجهة ---------- */
  function build() {
    if (document.getElementById("chat-fab")) return;
    var page = document.body.getAttribute("data-page");
    if (page !== "shop" && page !== "product") return;

    var fab = document.createElement("button");
    fab.id = "chat-fab";
    fab.className = "chat-fab";
    fab.type = "button";
    fab.setAttribute("aria-label", "مساعد المتجر");
    fab.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4V5a2 2 0 0 1 2-2z"/><circle cx="8.5" cy="10" r="1.1" fill="#0a0a0c"/><circle cx="12" cy="10" r="1.1" fill="#0a0a0c"/><circle cx="15.5" cy="10" r="1.1" fill="#0a0a0c"/></svg>';

    var panel = document.createElement("div");
    panel.id = "chat-panel";
    panel.className = "chat-panel";
    panel.hidden = true;
    panel.innerHTML =
      '<div class="chat-head"><b>مساعد ريجستا</b><button class="chat-x" id="chat-close" type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="chat-log" id="chat-log" aria-live="polite"></div>' +
      '<div class="chat-quick" id="chat-quick"></div>' +
      '<form class="chat-form" id="chat-form"><input id="chat-input" placeholder="اكتب سؤالك…" autocomplete="off"><button type="submit" aria-label="إرسال">إرسال</button></form>';

    document.body.appendChild(panel);
    document.body.appendChild(fab);

    var log = panel.querySelector("#chat-log");
    var quick = panel.querySelector("#chat-quick");
    var input = panel.querySelector("#chat-input");
    var form = panel.querySelector("#chat-form");

    function bubble(text, who, ask, product) {
      var d = document.createElement("div");
      d.className = "chat-bubble " + who;
      d.textContent = text;
      if (ask) {
        var a = document.createElement("a");
        a.className = "chat-wa";
        a.target = "_blank";
        a.rel = "noopener";
        a.href = waLink("استفسار عن: " + ((product && product.name) || "منتج") + "\n\n" + location.href);
        a.textContent = "كمّل على واتساب";
        d.appendChild(document.createElement("br"));
        d.appendChild(a);
      }
      log.appendChild(d);
      log.scrollTop = log.scrollHeight;
    }

    function reply(raw) {
      var p = pageProduct();
      if (!p && raw) p = findProduct(raw);
      var r = answerFor(p, raw);
      bubble(r.text, "bot", r.ask, p);
      if (r.more) bubble("باقي التفاصيل مكتوبة في صفحة المنتج.", "bot", false, p);
    }

    function open() {
      panel.hidden = false;
      fab.classList.add("is-open");
      renderChips();
      if (!log.childNodes.length) {
        var p = pageProduct();
        bubble(p ? ("أهلاً. اسألني عن " + p.name + ": المقاس، اللون، السعر أو التفاصيل.")
                 : "أهلاً. اكتب اسم المنتج واسألني عن المقاس أو اللون أو السعر.", "bot", false, p);
      }
      setTimeout(function () { try { input.focus(); } catch (e) {} }, 60);
    }
    function close() { panel.hidden = true; fab.classList.remove("is-open"); }

    fab.addEventListener("click", function () { panel.hidden ? open() : close(); });
    panel.querySelector("#chat-close").addEventListener("click", close);

    function renderChips() {
      var chips = pageProduct()
        ? ["المقاسات؟", "الألوان؟", "السعر؟", "التفاصيل؟"]
        : ["المقاسات؟", "الألوان؟", "السعر؟"];
      quick.innerHTML = chips.map(function (c) { return '<button type="button" class="chat-chip">' + esc(c) + "</button>"; }).join("");
    }
    quick.addEventListener("click", function (e) {
      var b = e.target.closest(".chat-chip"); if (!b) return;
      bubble(b.textContent, "me", false, null);
      reply(b.textContent);
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = input.value.trim();
      if (!v) return;
      input.value = "";
      bubble(v, "me", false, null);
      reply(v);
    });
  }

  window.RegistaChat = { answer: answerFor, find: findProduct };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
