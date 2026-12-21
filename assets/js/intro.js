/* ريجستا ستور — إنترو الافتتاح (الصفحة الرئيسية فقط)
   الحالة بتتحدد في الهيد قبل أول رسم؛ الملف ده بيمشي التوقيت ويشيل الطبقة. */
(function () {
  var html = document.documentElement;
  if (!html.classList.contains('intro-on')) return;

  var el = document.getElementById('intro');
  if (!el) { html.classList.remove('intro-on'); return; }

  var reduced = false;
  try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* الأنيميشن بيخلص عند 2.05 ثانية، والقفل بيتشال بعد الفيد بـ 0.56 ثانية */
  var outAt = reduced ? 700 : 2100;
  var goneAfter = reduced ? 280 : 560;
  var done = false;

  function finish() {
    if (done) return;
    done = true;
    el.classList.add('is-out');
    setTimeout(function () {
      html.classList.remove('intro-on');
      if (el.parentNode) el.parentNode.removeChild(el);
    }, goneAfter);
  }

  var t = setTimeout(finish, outAt);

  function skip() { clearTimeout(t); finish(); }
  ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, skip, { passive: true, once: true });
  });

  /* لو الأنيميشن ما اشتغلتش لأي سبب، الطبقة تتشال برضه */
  setTimeout(function () { if (!done) finish(); }, 3200);
})();
