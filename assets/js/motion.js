/* حركة خفيفة: ظهور الكروت مع النزول + لوجو الهيرو + سحب وزوم صور المنتج.
   transform/opacity بس، وبتتوقف بالكامل لو الجهاز طالب حركة أقل. */
(function () {
  "use strict";
  var reduce = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  if (reduce) return;

  var html = document.documentElement;
  html.classList.add("motion");

  /* ---------- ظهور الكروت والأقسام ---------- */
  var io = null;
  if ("IntersectionObserver" in window) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 });
  }

  var seen = typeof WeakSet === "function" ? new WeakSet() : null;
  function scan() {
    var nodes = document.querySelectorAll(".card, .cat");
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.classList.contains("in")) continue;
      if (seen) { if (seen.has(n)) continue; seen.add(n); }
      if (io) io.observe(n); else n.classList.add("in");
    }
  }
  scan();
  document.addEventListener("DOMContentLoaded", scan);
  window.addEventListener("load", scan);
  /* الكروت بتترسم بعد ما المنتجات توصل من الملف، فبنراجع كل شوية في أول ٦ ثواني */
  var ticks = 0;
  var timer = setInterval(function () { scan(); if (++ticks > 24) clearInterval(timer); }, 250);
  if ("MutationObserver" in window) {
    try {
      new MutationObserver(function () { scan(); }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }

  /* ---------- لوجو الهيرو: مرة واحدة مع فتح الصفحة ---------- */
  function heroMark() {
    var hero = document.querySelector(".hero");
    if (!hero || hero.querySelector(".hero-mark")) return;
    var d = document.createElement("div");
    d.className = "hero-mark";
    d.setAttribute("aria-hidden", "true");
    d.innerHTML = '<img src="assets/img/icon-192-v2.png" alt="" width="84" height="84" loading="eager" decoding="async">';
    hero.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 3200);
  }
  /* لو الإنترو شغال، اللوجو يستنى لما يقفل عشان ميبقاش إنترو تاني */
  function heroMarkWhenFree(tries) {
    tries = tries || 0;
    if (html.classList.contains("intro-on") && tries < 40) { setTimeout(function () { heroMarkWhenFree(tries + 1); }, 200); return; }
    heroMark();
  }
  if (document.readyState === "complete") heroMarkWhenFree();
  else window.addEventListener("load", function () { heroMarkWhenFree(); });

  /* ---------- صفحة المنتج: سحب بين الصور + زوم خفيف ---------- */
  function gallery() {
    var box = document.querySelector(".gallery-main");
    if (!box || box.getAttribute("data-motion") === "1") return;
    box.setAttribute("data-motion", "1");
    var thumbs = document.querySelectorAll("#pd-thumbs button");
    var img = box.querySelector("img");
    if (!img) return;

    /* نقاط صغيرة تحت الصورة تعرف العميل إن فيه صور تانية */
    function liveThumbs() { return document.querySelectorAll("#pd-thumbs button"); }
    function buildHint() {
      var list = liveThumbs();
      if (list.length < 2) return;
      var hint = box.querySelector(".swipe-hint");
      if (!hint) { hint = document.createElement("div"); hint.className = "swipe-hint"; box.appendChild(hint); }
      if (hint.children.length === list.length) return;
      hint.innerHTML = "";
      for (var i = 0; i < list.length; i++) {
        var b = document.createElement("i");
        if (i === 0) b.className = "on";
        hint.appendChild(b);
      }
    }
    function syncHint() {
      buildHint();
      var hint = box.querySelector(".swipe-hint");
      if (!hint) return;
      var list = liveThumbs();
      var dots = hint.querySelectorAll("i");
      for (var k = 0; k < dots.length; k++) {
        dots[k].className = list[k] && list[k].classList.contains("active") ? "on" : "";
      }
    }
    function go(dir) {
      var count = liveThumbs().length;
      if (count < 2) return;
      var thumbs = liveThumbs();
      var cur = 0;
      for (var i = 0; i < count; i++) if (thumbs[i].classList.contains("active")) cur = i;
      var next = (cur + dir + count) % count;
      thumbs[next].click();
      syncHint();
    }

    /* سحب بالإصبع */
    var x0 = 0, y0 = 0, moved = false, locked = false;
    box.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; moved = false; locked = false;
    }, { passive: true });
    box.addEventListener("touchmove", function (e) {
      if (e.touches.length !== 1) return;
      var dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
      if (!locked && Math.abs(dx) > 12) locked = Math.abs(dx) > Math.abs(dy);
      if (locked) moved = true;
    }, { passive: true });
    box.addEventListener("touchend", function (e) {
      if (!moved || !locked) return;
      var dx = (e.changedTouches[0].clientX - x0);
      if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
    }, { passive: true });

    /* لمسة واحدة = زوم خفيف، ولمسة تانية ترجّع */
    var t0 = 0, tx = 0, ty = 0;
    box.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      t0 = Date.now(); tx = e.touches[0].clientX; ty = e.touches[0].clientY;
    }, { passive: true });
    box.addEventListener("touchend", function (e) {
      if (Date.now() - t0 > 260) return;
      var dx = Math.abs(e.changedTouches[0].clientX - tx), dy = Math.abs(e.changedTouches[0].clientY - ty);
      if (dx > 10 || dy > 10) return;
      box.classList.toggle("zoomed");
    }, { passive: true });

    /* على الديسكتوب: دوسة بالماوس */
    box.addEventListener("click", function (e) {
      if (e.target.closest("a,button")) return;
      if (window.matchMedia("(hover:hover)").matches) box.classList.toggle("zoomed");
    });

    document.addEventListener("click", function (e) {
      if (e.target.closest("#pd-thumbs")) setTimeout(syncHint, 30);
    });
    var n = 0;
    var t2 = setInterval(function () { syncHint(); if (++n > 20) clearInterval(t2); }, 250);
  }

  if (document.readyState === "complete") gallery();
  else window.addEventListener("load", gallery);
  setTimeout(gallery, 1200);
})();
