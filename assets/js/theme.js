/* تبديل الوضع الفاتح/الداكن — الاختيار محفوظ، وأول زيارة بتتبع إعداد الجهاز. */
(function () {
  "use strict";
  var KEY = "regista_theme";
  var html = document.documentElement;

  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function systemDark() {
    try { return window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) { return false; }
  }
  function apply(mode, save) {
    if (mode === "dark") html.setAttribute("data-theme", "dark");
    else html.removeAttribute("data-theme");
    if (save) { try { localStorage.setItem(KEY, mode); } catch (e) {} }
    var pressed = mode === "dark" ? "true" : "false";
    var btns = document.querySelectorAll(".theme-toggle");
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute("aria-pressed", pressed);
      btns[i].setAttribute("aria-label", mode === "dark" ? "الوضع الفاتح" : "الوضع الداكن");
      btns[i].setAttribute("title", mode === "dark" ? "الوضع الفاتح" : "الوضع الداكن");
    }
  }
  function current() { return html.getAttribute("data-theme") === "dark" ? "dark" : "light"; }

  /* أول زيارة: إعداد الجهاز */
  if (!stored()) apply(systemDark() ? "dark" : "light", false);
  else apply(stored(), false);

  function wire() {
    var btns = document.querySelectorAll(".theme-toggle");
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute("data-wired") === "1") continue;
      btns[i].setAttribute("data-wired", "1");
      btns[i].addEventListener("click", function () {
        apply(current() === "dark" ? "light" : "dark", true);
      });
    }
    apply(current(), false);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
  window.addEventListener("pageshow", wire);

  /* لو المستخدم لسه ما اختارش بنفسه، نتبع تغيير إعداد الجهاز */
  try {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function (e) {
      if (!stored()) apply(e.matches ? "dark" : "light", false);
    });
  } catch (e) {}
})();
