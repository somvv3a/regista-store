/* تكبير صورة المنتج: دوس على الصورة تفتحها مكبرة، وبعدها اعصر بإصبعين أو
   دوس مرتين أو لف بعجلة الماوس، واسحب بصباعك تتحرك جوه الصورة. */
(function () {
  "use strict";
  var box = document.querySelector(".gallery-main");
  if (!box) return;

  var ov = null, stage = null, pic = null, tip = null;
  var scale = 1, tx = 0, ty = 0;
  var MAX = 5;
  var pts = new Map();
  var startDist = 0, startScale = 1, startMid = null, startTx = 0, startTy = 0;
  var lastTapAt = 0, lastTapX = 0, lastTapY = 0;
  var downAt = 0, downX = 0, downY = 0, movedFar = false;

  function src() {
    var im = box.querySelector("#pd-main");
    if (!im) return "";
    return im.currentSrc || im.getAttribute("src") || "";
  }

  function build() {
    ov = document.createElement("div");
    ov.className = "pd-zoom";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "صورة المنتج مكبرة");
    ov.innerHTML =
      '<button class="pd-zoom-x" type="button" aria-label="اقفل الصورة">✕</button>' +
      '<div class="pd-zoom-stage"><img alt=""></div>' +
      '<div class="pd-zoom-tip">اعصر بإصبعين للتكبير · دوس مرتين تكبّر · اسحب تتحرك</div>';
    document.body.appendChild(ov);
    stage = ov.querySelector(".pd-zoom-stage");
    pic = ov.querySelector("img");
    tip = ov.querySelector(".pd-zoom-tip");

    ov.querySelector(".pd-zoom-x").addEventListener("click", close);
    ov.addEventListener("click", function (e) {
      if (e.target === ov || e.target === stage) close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && ov.classList.contains("on")) close();
    });
    ov.addEventListener("wheel", function (e) {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0018));
    }, { passive: false });

    ov.addEventListener("pointerdown", onDown);
    ov.addEventListener("pointermove", onMove);
    ov.addEventListener("pointerup", onUp);
    ov.addEventListener("pointercancel", onUp);
  }

  function apply() {
    pic.style.transform = "translate3d(" + tx + "px," + ty + "px,0) scale(" + scale + ")";
    pic.style.cursor = scale > 1 ? "grab" : "zoom-in";
    if (tip) tip.classList.toggle("off", scale > 1);
  }

  function clamp() {
    var r = stage.getBoundingClientRect();
    var mx = Math.max(0, (r.width * (scale - 1)) / 2);
    var my = Math.max(0, (r.height * (scale - 1)) / 2);
    tx = Math.min(mx, Math.max(-mx, tx));
    ty = Math.min(my, Math.max(-my, ty));
  }

  function zoomAt(cx, cy, factor) {
    var next = Math.min(MAX, Math.max(1, scale * factor));
    if (next === scale) return;
    var r = stage.getBoundingClientRect();
    var ox = cx - (r.left + r.width / 2);
    var oy = cy - (r.top + r.height / 2);
    var k = next / scale;
    tx = ox - (ox - tx) * k;
    ty = oy - (oy - ty) * k;
    scale = next;
    if (scale === 1) { tx = 0; ty = 0; }
    clamp();
    apply();
  }

  function onDown(e) {
    ov.setPointerCapture && ov.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (stage) stage.classList.add("drag");
    if (pts.size === 1) {
      downAt = Date.now(); downX = e.clientX; downY = e.clientY; movedFar = false;
      startTx = tx; startTy = ty;
    } else if (pts.size === 2) {
      var a = Array.from(pts.values());
      startDist = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1;
      startScale = scale;
      startMid = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
    }
  }

  function onMove(e) {
    if (!pts.has(e.pointerId)) return;
    var prev = pts.get(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      var a = Array.from(pts.values());
      var d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1;
      var next = Math.min(MAX, Math.max(1, startScale * (d / startDist)));
      if (next !== scale) { scale = next; if (scale === 1) { tx = 0; ty = 0; } clamp(); apply(); }
      return;
    }
    if (scale > 1) {
      tx = startTx + (e.clientX - downX);
      ty = startTy + (e.clientY - downY);
      clamp();
      apply();
      if (Math.abs(e.clientX - downX) > 8 || Math.abs(e.clientY - downY) > 8) movedFar = true;
    }
  }

  function onUp(e) {
    pts.delete(e.pointerId);
    if (!pts.size && stage) stage.classList.remove("drag");
    if (pts.size === 1) {
      var a = Array.from(pts.values())[0];
      downX = a.x; downY = a.y; startTx = tx; startTy = ty;
    }
    if (pts.size) return;
    var quick = Date.now() - downAt < 280 && !movedFar;
    if (quick) {
      var now = Date.now();
      if (now - lastTapAt < 320 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 30) {
        if (scale > 1.05) { scale = 1; tx = 0; ty = 0; } else { zoomAt(e.clientX, e.clientY, 2.6); }
        apply();
        lastTapAt = 0;
      } else {
        lastTapAt = now; lastTapX = e.clientX; lastTapY = e.clientY;
      }
    }
  }

  function open() {
    var s = src();
    if (!s) return;
    if (!ov) build();
    pic.src = s;
    pic.alt = (box.querySelector("#pd-main") || {}).alt || "";
    scale = 1; tx = 0; ty = 0;
    apply();
    ov.classList.add("on");
    document.documentElement.classList.add("pd-zoom-open");
  }

  function close() {
    if (!ov) return;
    ov.classList.remove("on");
    document.documentElement.classList.remove("pd-zoom-open");
    scale = 1; tx = 0; ty = 0;
    apply();
  }

  box.addEventListener("click", function (e) {
    if (e.target.closest("a,button")) return;
    open();
  });

  /* ماوس: مؤشر يدل إن فيه تكبير */
  box.style.cursor = "zoom-in";
})();
