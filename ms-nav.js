/* Подключается на index.html одной строкой. Добавляет в существующую шапку кнопки «Меню» и «Войти/Кабинет». Остальное на странице не трогает. */
(function () {
  try { var tw = window.Telegram && Telegram.WebApp, sp = tw && tw.initDataUnsafe && tw.initDataUnsafe.start_param, pm = sp && /^prem_(10|31)$/.exec(sp); if (pm && location.pathname.indexOf("premium.html") < 0) { location.replace("premium.html?buy=" + pm[1]); return; } } catch (e) {}
  var CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
  function load(src, cb) { var s = document.createElement("script"); s.src = src; s.onload = cb; s.onerror = function () { console.warn("ms-nav: не загрузился " + src); }; document.head.appendChild(s); }
  var link = document.createElement("link"); link.rel = "stylesheet"; link.href = "ms.css?v=editorial-drawer-20261213-1"; document.head.appendChild(link);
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
      acc.className = "theme-button ms-account-unified" + (mq.matches ? " ms-acc-compact" : "");
      acc.style.setProperty("text-decoration","none","important");
      acc.style.setProperty("overflow","hidden","important");
      acc.style.setProperty("box-sizing","border-box","important");
      acc.style.setProperty("display","inline-flex","important");
      acc.style.setProperty("align-items","center","important");
      acc.style.setProperty("justify-content","center","important");
      acc.style.setProperty("white-space","nowrap","important");
      acc.style.setProperty("width",mq.matches?"42px":"auto","important");
      acc.style.setProperty("height","42px","important");
      acc.style.setProperty("min-width",mq.matches?"42px":"46px","important");
      acc.style.setProperty("max-width",mq.matches?"42px":"180px","important");
      acc.style.setProperty("flex",mq.matches?"0 0 42px":"0 1 auto","important");
      acc.style.setProperty("padding",mq.matches?"0":"0 14px","important");
      acc.style.setProperty("font-size",mq.matches?"0":"14px","important");
      acc.style.setProperty("line-height",mq.matches?"0":"normal","important");
      if (label) label.style.setProperty("display",mq.matches?"none":"inline","important");
      var icon = acc.querySelector(".ms-acc-icon");
      if (icon) { icon.style.setProperty("display",mq.matches?"block":"none","important"); icon.style.setProperty("width","20px","important"); icon.style.setProperty("height","20px","important"); }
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
  function boot() { load(CDN, function () { load("ms.js?v=editorial-drawer-20261213-1", start); }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
