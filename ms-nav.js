/* Подключается на index.html одной строкой. Добавляет в существующую шапку кнопки «Меню» и «Войти/Кабинет». Остальное на странице не трогает. */
(function () {
  try { var tw = window.Telegram && Telegram.WebApp, sp = tw && tw.initDataUnsafe && tw.initDataUnsafe.start_param, pm = sp && /^prem_(10|31)$/.exec(sp); if (pm && location.pathname.indexOf("premium.html") < 0) { location.replace("premium.html?buy=" + pm[1]); return; } } catch (e) {}
  var CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
  function load(src, cb) { var s = document.createElement("script"); s.src = src; s.onload = cb; s.onerror = function () { console.warn("ms-nav: не загрузился " + src); }; document.head.appendChild(s); }
  var link = document.createElement("link"); link.rel = "stylesheet"; link.href = "ms.css"; document.head.appendChild(link);
  function start() {
    var box = document.querySelector(".header-actions"); if (!box) return;
    var menu = document.createElement("button");
    menu.type = "button"; menu.className = "theme-button"; menu.id = "ms-menu"; menu.setAttribute("aria-label", "Открыть меню разделов"); menu.setAttribute("aria-expanded", "false"); menu.textContent = "☰";
    var acc = document.createElement("a");
    var mq = window.matchMedia("(max-width:900px), (pointer: coarse)");
    acc.innerHTML = '<span class="ms-acc-label">Войти</span><svg class="ms-acc-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"></circle><path d="M4.8 20c.7-3.6 3.2-5.5 7.2-5.5"></path><path d="M12 14.5c4 0 6.5 1.9 7.2 5.5"></path></svg>';
    function paintAcc() {
      var label = acc.querySelector(".ms-acc-label");
      if (label) label.textContent = acc.dataset.t || "Войти";
      acc.setAttribute("aria-label", acc.dataset.t || "Войти");
      acc.title = acc.dataset.t || "Войти";
      acc.classList.toggle("ms-acc-compact", mq.matches);
    }
    function setAcc(t) { acc.dataset.t = t; paintAcc(); }
    if (mq.addEventListener) mq.addEventListener("change", paintAcc);
    acc.className = "theme-button"; acc.id = "ms-acc"; acc.href = "login.html"; setAcc("Войти"); 
    var previous = document.getElementById("ms-acc"); if (previous) previous.remove();
    box.insertBefore(acc, box.firstChild); box.insertBefore(menu, box.firstChild);
    menu.addEventListener("click", function () { menu.setAttribute("aria-expanded", "true"); MS.openDrawer(); });
    MS.ready.then(function (st) { if (st.user) { acc.href = "account.html"; setAcc("Кабинет"); } });
  }
  function boot() { load(CDN, function () { load("ms.js", start); }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
