/* صور المنتجات: ظهور ناعم بعد التحميل، الصورة التانية بالهوفر أو بالضغط المطوّل،
   وبارالاكس خفيف على صورة صفحة المنتج. */
(function () {
  "use strict";

  /* ---------- ١) البلور يختفي لما الصورة الحقيقية توصل ---------- */
  /* بنسجّل الصور في WeakSet بدل ما نحط attribute، لأن صف الرئيسية بيتنسخ
     والنسخة الجديدة بترث أي attribute — وده كان بيسيب البلور فوق الصورة. */
  var wired = typeof WeakSet === "function" ? new WeakSet() : null;
  function fade() {
    var imgs = document.querySelectorAll(".card-frame.on, #pd-main");
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i];
      if (wired) { if (wired.has(im)) continue; wired.add(im); }
      var box = im.closest(".card-media, .gallery-main");
      if (!box || box.classList.contains("img-ready")) continue;
      if (!box.querySelector(".img-blur")) continue;
      (function (b, el) {
        var done = function () { b.classList.add("img-ready"); };
        if (el.complete && el.naturalWidth) { done(); return; }
        el.addEventListener("load", done, { once: true });
        el.addEventListener("error", done, { once: true });
      })(box, im);
    }
    /* شبكة أمان: أي صورة خلصت تحميل ومعاها بلور لسه ظاهر، نشيله */
    var boxes = document.querySelectorAll(".card-media, .gallery-main");
    for (var j = 0; j < boxes.length; j++) {
      var bx = boxes[j];
      if (bx.classList.contains("img-ready")) continue;
      var sharp = bx.querySelector(".card-frame.on, #pd-main");
      if (sharp && sharp.complete && sharp.naturalWidth) bx.classList.add("img-ready");
    }
  }

  /* ---------- ٢) الصورة التانية: ضغط مطوّل على الموبايل ---------- */
  function peek() {
    var list = document.querySelectorAll(".card-media");
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.getAttribute("data-peek") === "1") continue;
      m.setAttribute("data-peek", "1");
      if (!m.querySelector(".card-alt")) continue;
      (function (box) {
        var t = null, held = false, x0 = 0, y0 = 0;
        function stop() { clearTimeout(t); box.classList.remove("peek"); }
        box.addEventListener("touchstart", function (e) {
          if (e.touches.length !== 1) return;
          held = false; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
          clearTimeout(t);
          t = setTimeout(function () { held = true; box.classList.add("peek"); }, 280);
        }, { passive: true });
        box.addEventListener("touchmove", function (e) {
          if (e.touches.length !== 1) return;
          if (Math.abs(e.touches[0].clientX - x0) > 10 || Math.abs(e.touches[0].clientY - y0) > 10) stop();
        }, { passive: true });
        box.addEventListener("touchend", stop, { passive: true });
        box.addEventListener("touchcancel", stop, { passive: true });
        /* لو ضغط مطوّل، منروحش لصفحة المنتج بالغلط */
        box.addEventListener("click", function (e) {
          if (!held) return;
          held = false;
          e.preventDefault();
          e.stopPropagation();
        }, true);
      })(m);
    }
  }

  /* ---------- ٣) بارالاكس خفيف على صورة صفحة المنتج ---------- */
  function parallax() {
    if (off()) return;
    var box = document.querySelector(".gallery-main");
    if (!box || box.getAttribute("data-par") === "1") return;
    var img = box.querySelector("#pd-main") || box.querySelector("img:not(.img-blur)");
    if (!img) return;
    box.setAttribute("data-par", "1");
    var wrap = document.createElement("div");
    wrap.className = "gpar";
    box.insertBefore(wrap, img);
    wrap.appendChild(img);
    var blur = box.querySelector(".pd-blur");
    if (blur) wrap.appendChild(blur);

    var ticking = false;
    function frame() {
      ticking = false;
      if (box.classList.contains("zoomed")) { wrap.style.setProperty("--py", "0px"); return; }
      var r = box.getBoundingClientRect();
      var vh = window.innerHeight || 800;
      if (r.bottom < -80 || r.top > vh + 80) return;
      var mid = r.top + r.height / 2 - vh / 2;
      var py = -mid * 0.045;
      if (py > 10) py = 10; else if (py < -10) py = -10;
      wrap.style.setProperty("--py", py.toFixed(1) + "px");
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    frame();
  }

  /* ---------- ٣ب) هوفر بالماوس: الصورة التانية تظهر والشريط يختفي ---------- */
  function hoverFx() {
    var list = document.querySelectorAll(".card-media");
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.getAttribute("data-hover") === "1") continue;
      m.setAttribute("data-hover", "1");
      (function (box) {
        var card = box.closest(".card");
        box.addEventListener("pointerenter", function (e) {
          if (e.pointerType && e.pointerType !== "mouse") return;
          box.classList.add("hover");
          if (card) card.classList.add("hover");
        });
        box.addEventListener("pointerleave", function (e) {
          if (e.pointerType && e.pointerType !== "mouse") return;
          box.classList.remove("hover");
          if (card) card.classList.remove("hover");
        });
      })(m);
    }
  }

  /* ---------- ٤) شريط الكارت بيتحرك بس وهو ظاهر على الشاشة ---------- */
  var bandIO = null;
  if ("IntersectionObserver" in window) {
    bandIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { en.target.classList.toggle("in-view", en.isIntersecting); });
    }, { rootMargin: "120px 0px" });
  }
  function bands() {
    var list = document.querySelectorAll(".card-media");
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b.getAttribute("data-band") === "1") continue;
      b.setAttribute("data-band", "1");
      if (bandIO) bandIO.observe(b); else b.classList.add("in-view");
      (function (box) {
        box.addEventListener("touchstart", function () { box.classList.add("touch"); }, { passive: true });
        box.addEventListener("touchend", function () { setTimeout(function () { box.classList.remove("touch"); }, 1200); }, { passive: true });
      })(b);
    }
  }


  /* ---------- ٦) صف المنتجات في الرئيسية: بيمشي لوحده، ويقف تحت الإصبع ---------- */
  function off() { return document.documentElement.classList.contains("motion-off"); }
  function row() {
    var host = document.getElementById("home-featured");
    if (!host || host.getAttribute("data-row") === "1") return;
    if (!host.querySelector(".card")) return;
    host.setAttribute("data-row", "1");
    host.classList.add("row");
    host.innerHTML = host.innerHTML + host.innerHTML;
    var rtl = true;
    try { rtl = getComputedStyle(host).direction === "rtl"; } catch (e) {}
    var paused = 0, dragging = false, sx = 0, sl = 0, inView = true;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) { inView = en[0].isIntersecting; }, { rootMargin: "80px 0px" }).observe(host);
    }
    host.addEventListener("touchstart", function () { paused = Date.now() + 2600; }, { passive: true });
    host.addEventListener("touchmove", function () { paused = Date.now() + 2600; }, { passive: true });
    host.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse") return;
      dragging = true; sx = e.clientX; sl = host.scrollLeft;
    });
    window.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      host.scrollLeft = sl - (e.clientX - sx);
    });
    window.addEventListener("pointerup", function () { dragging = false; paused = Date.now() + 1800; });
    /* خطوة كل ٥ ثواني: يوقف على المنتج عشان يتقري، وبعدها يتحرك للي بعده */
    function step() {
      if (document.hidden || !inView || dragging || off() || Date.now() < paused) return;
      var card = host.querySelector(".card");
      var w = (card ? card.getBoundingClientRect().width : 200) + 14;
      var half = host.scrollWidth / 2;
      if (rtl && host.scrollLeft <= -half + 2) host.scrollLeft += half;
      if (!rtl && host.scrollLeft >= half - 2) host.scrollLeft -= half;
      var target = host.scrollLeft + (rtl ? -w : w);
      try { host.scrollTo({ left: target, behavior: "smooth" }); }
      catch (e) { host.scrollLeft = target; }
    }
    setInterval(step, 3000);
    setTimeout(step, 1500);
  }

  /* ---------- ٧) زرار إيقاف الحركة ---------- */
  function motionToggle() {
    var foot = document.querySelector("footer");
    if (!foot || document.getElementById("motion-toggle")) return;
    var b = document.createElement("button");
    b.id = "motion-toggle";
    b.type = "button";
    b.className = "motion-toggle" + (off() ? " is-off" : "");
    b.innerHTML = "<i></i><span>" + (off() ? "تشغيل الحركة" : "إيقاف الحركة") + "</span>";
    b.addEventListener("click", function () {
      var isOff = document.documentElement.classList.toggle("motion-off");
      try { localStorage.setItem("regista_motion", isOff ? "off" : "on"); } catch (e) {}
      b.className = "motion-toggle" + (isOff ? " is-off" : "");
      b.querySelector("span").textContent = isOff ? "تشغيل الحركة" : "إيقاف الحركة";
    });
    foot.appendChild(b);
  }

  /* ---------- ٨) ضبط الشريط: مفيش حبة تتقطع على حافة الكارت ---------- */
  function fitBands() {
    var list = document.querySelectorAll(".card-band");
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (b.getAttribute("data-fit") === "1") continue;
      if (!b.clientWidth) continue;
      b.setAttribute("data-fit", "1");
      var tags = [].slice.call(b.querySelectorAll(".band-tag"));
      if (!tags.length) continue;
      var inner = b.clientWidth - 16;
      var lh = tags[0].offsetHeight || 18;
      /* حبة أعرض من الكارت لوحدها: تتشال */
      for (var k = 0; k < tags.length; k++) if (tags[k].offsetWidth > inner) tags[k].style.display = "none";
      /* سطرين بالكتير: أي حبة بتنزل لسطر تالت تتشال */
      var base = null;
      for (var m = 0; m < tags.length; m++) {
        var t = tags[m];
        if (t.style.display === "none") continue;
        if (base === null) base = t.offsetTop;
        else if (t.offsetTop - base > lh * 1.4) t.style.display = "none";
      }
    }
  }
  function refitBands() {
    var list = document.querySelectorAll(".card-band");
    for (var i = 0; i < list.length; i++) {
      list[i].removeAttribute("data-fit");
      var tags = list[i].querySelectorAll(".band-tag");
      for (var j = 0; j < tags.length; j++) tags[j].style.display = "";
    }
    fitBands();
  }
  window.addEventListener("resize", refitBands, { passive: true });

  function run() { fade(); peek(); parallax(); hoverFx(); bands(); fitBands(); row(); motionToggle(); }
  run();
  document.addEventListener("DOMContentLoaded", run);
  window.addEventListener("load", run);
  var n = 0, t = setInterval(function () { run(); if (++n > 24) clearInterval(t); }, 250);
  if ("MutationObserver" in window) {
    try { new MutationObserver(run).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  }
})();
