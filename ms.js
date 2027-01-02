/* Молдавская прослушка — ядро: Supabase-клиент, сессия, Premium, избранное, меню. Требует supabase-js (UMD) до подключения. */
(function () {
  "use strict";

  // Предзагрузка оболочки сайта для быстрых повторных переходов в Telegram WebView.
  try {
    if ("serviceWorker" in navigator && location.protocol === "https:") {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(function () {});
    }
  } catch (_) {}

  const SB_URL = "https://zfjkwdmfhbyohdmqogvp.supabase.co";
  const SB_KEY = "sb_publishable_tMdL5NeAF9g2ikjt_LFNSg_wzvDm37e"; // публичный ключ, для браузера
  const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const BASE = new URL("./", location.href).href;
  const st = { user: null, session: null, premiumUntil: null, favs: new Set() };

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = d => {
    if (!d) return "";
    const value = String(d);
    const extended = value.match(/^(\\d{5,6})-(\\d{2})-(\\d{2})/);
    if (extended) {
      const months = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
      const month = Number(extended[2]);
      const day = Number(extended[3]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return day + " " + months[month - 1] + " " + extended[1] + " г.";
      }
      return value;
    }
    const date = new Date(d);
    return Number.isFinite(date.getTime())
      ? date.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })
      : value;
  };
  const isPremium = () => {
    const value = st.premiumUntil;
    if (!value) return false;

    // PostgreSQL can return dates with years far beyond JavaScript Date's
    // supported range (for example, year 252030). Such a future year is
    // still a valid active Premium expiration, even if Date cannot parse it.
    const match = String(value).match(/^(\d{4,6})-(\d{2})-(\d{2})/);
    if (match) {
      const year = Number(match[1]);
      const currentYear = new Date().getFullYear();
      if (year > currentYear) return true;
      if (year < currentYear) return false;
    }

    const expiration = new Date(value);
    return Number.isFinite(expiration.getTime()) && expiration > new Date();
  };
  const ICON_BM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';

  async function refresh() {
    const { data: { session } } = await sb.auth.getSession();
    st.session = session; st.user = session ? session.user : null; st.premiumUntil = null; st.favs = new Set();
    if (st.user) {
      const [s, f] = await Promise.all([
        sb.from("subscriptions").select("premium_until").eq("user_id", st.user.id).maybeSingle(),
        sb.from("favorites").select("article_id").eq("user_id", st.user.id),
      ]);
      st.premiumUntil = s.data ? s.data.premium_until : null;
      st.favs = new Set((f.data || []).map(r => r.article_id));
    }
    return st;
  }

  let catPromise = null;
  const categories = () => catPromise || (catPromise = sb.from("categories").select("id,slug,name,description,link_url").order("sort_order").order("name").then(r => r.data || []));

  function toast(msg) {
    let t = document.querySelector(".ms-toast");
    if (!t) { t = document.createElement("div"); t.className = "ms-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2400);
  }

  function safeNext() {
    const n = new URLSearchParams(location.search).get("next") || "";
    return /^[a-z0-9_\-]+\.html(\?[a-z0-9_\-=&%.]*)?(#[a-z0-9_\-]*)?$/i.test(n) ? n : "";
  }
  const loginUrl = () => "login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search);

  function bookmarkBtn(id) {
    const on = st.favs.has(id);
    return `<button type="button" class="ms-bm${on ? " on" : ""}" data-fav="${esc(id)}" aria-pressed="${on}" aria-label="${on ? "Убрать из избранного" : "Добавить в избранное"}">${ICON_BM}</button>`;
  }

  function cardHTML(a) {
    const cat = a.categories || {};
    const cover = a.cover_url ? `<img class="ms-cover" loading="lazy" src="${esc(a.cover_url)}" alt="${esc(a.cover_alt || "")}">` : '<div class="ms-cover" role="img" aria-label=""></div>';
    return `<article class="ms-card" data-slug="${esc(a.slug)}" data-cat="${esc(cat.slug || "")}">${bookmarkBtn(a.id)}${cover}<div class="ms-card-b">
      <div><span class="ms-tag">${esc(cat.name || "")}</span></div>
      <h3><a href="${a.source_url && !/^index\.html#p-/.test(a.source_url) ? esc(a.source_url) : "article.html?a=" + encodeURIComponent(a.slug)}">${esc(a.title)}</a></h3>
      ${a.subtitle ? `<p>${esc(a.subtitle)}</p>` : ""}
      <div class="ms-meta"><span>${esc(fmtDate(a.published_at))}</span>
      <span class="ms-tag${a.access === "premium" ? " prem" : ""}">${a.access === "premium" ? "★ Premium" : "Бесплатно"}</span></div></div></article>`;
  }

  async function toggleFav(btn) {
    if (!st.user) { location.href = loginUrl(); return; }
    const id = btn.dataset.fav, was = st.favs.has(id);
    btn.disabled = true;
    const q = was ? sb.from("favorites").delete().eq("article_id", id).eq("user_id", st.user.id)
                  : sb.from("favorites").insert({ article_id: id, user_id: st.user.id });
    const { error } = await q;
    btn.disabled = false;
    if (error) { toast("Не удалось сохранить. Попробуйте ещё раз."); return; }
    if (was) st.favs.delete(id); else st.favs.add(id);
    document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach(b => {
      b.classList.toggle("on", !was); b.setAttribute("aria-pressed", String(!was));
      b.setAttribute("aria-label", was ? "Добавить в избранное" : "Убрать из избранного");
    });
    toast(was ? "Убрано из избранного" : "Добавлено в избранное");
    document.dispatchEvent(new CustomEvent("ms:fav", { detail: { id, on: !was } }));
  }
  document.addEventListener("click", e => { const b = e.target.closest("[data-fav]"); if (b) { e.preventDefault(); toggleFav(b); } });

  /* ---- Меню-гамбургер ---- */
  let drawerBuilt = false;
  async function buildDrawer() {
    if (drawerBuilt) return; drawerBuilt = true;
    const cats = await categories();
    const wrap = document.createElement("div");
    const isEn = () => (window.MSLanguage && window.MSLanguage.language) ? window.MSLanguage.language === "en" : document.documentElement.lang === "en";
    const darkNow = () => document.body.classList.contains("dark");
    const sortNow = () => {
      const main = document.getElementById("sortOrder");
      const mobile = document.getElementById("mobileSortOrder");
      return (main && main.value) || (mobile && mobile.value) || "newest";
    };
    const navLink = (href, label) => '<a href="' + esc(href) + '">' + esc(label) + '</a>';
    const categoryLinks = cats.filter(c => !/подборки\s+для\s+вас/i.test(String(c.name || "")) && !/^(picks|подборки-для-вас)$/i.test(String(c.slug || "").trim())).map(c => navLink(c.link_url ? (BASE + c.link_url) : (BASE + "category.html?c=" + encodeURIComponent(c.slug)), c.name)).join("");
    wrap.innerHTML = `<div class="ms-drawer-bg" data-ms-close></div>
      <nav class="ms-drawer" aria-label="Навигация" aria-hidden="true">
        <section class="ms-drawer-settings" aria-label="Настройки">
          <div class="ms-drawer-heading"><span>Настройки</span></div>
          <label class="ms-drawer-setting"><span>Тема</span><select id="msDrawerTheme"><option value="light">Светлая</option><option value="dark">Тёмная</option></select></label>
          <label class="ms-drawer-setting"><span>Язык</span><select id="msDrawerLanguage"><option value="ru">Русский</option><option value="en">English</option></select></label>
          <label class="ms-drawer-setting"><span>Сортировка</span><select id="msDrawerSort"><option value="newest">Новые</option><option value="oldest">Старые</option><option value="best">Лучшие</option><option value="worst">Худшие</option></select></label>
          <label class="ms-drawer-setting"><span>Размер текста</span><select id="msDrawerTextSize"><option value="normal">Обычный</option><option value="small">Маленький</option><option value="large">Большой</option></select></label>
        </section>
        <section class="ms-drawer-navigation">
          <div class="ms-drawer-heading"><span>Разделы</span><button class="ms-ibtn" data-ms-close aria-label="Закрыть меню">✕</button></div>
          <div class="ms-drawer-links">
            <h4>Основное</h4>
            ${navLink(BASE + "index.html", "Главная")}
            ${navLink(BASE + "about.html", "О нас")}
            <h4>Публикации</h4>
            ${navLink(BASE + "picks.html", "Подборки для вас")}
            ${categoryLinks}
            ${navLink(BASE + "category.html", "Все публикации")}
            <h4>Инструменты</h4>
            ${navLink(BASE + "slovar.html", "Словарь терминов")}
            ${navLink(BASE + "favorites.html", "Избранное")}
            ${navLink(BASE + "premium.html", "Premium")}
            ${navLink(BASE + "account.html", "Личный кабинет")}
          </div>
        </section>
      </nav>`;
    document.body.append(...wrap.children);
    document.querySelectorAll("[data-ms-close]").forEach(n => n.addEventListener("click", closeDrawer));
    const theme = document.getElementById("msDrawerTheme");
    const language = document.getElementById("msDrawerLanguage");
    const sort = document.getElementById("msDrawerSort");
    const size = document.getElementById("msDrawerTextSize");
    const themeButton = () => document.getElementById("themeToggle") || document.getElementById("mobileThemeToggle") || document.getElementById("ms-theme");
    const languageButton = () => document.getElementById("languageToggle") || document.getElementById("mobileLanguageToggle");
    function syncSettings() {
      if (theme) theme.value = darkNow() ? "dark" : "light";
      if (language) language.value = isEn() ? "en" : "ru";
      if (sort) sort.value = sortNow();
      if (size) {
        let v = "normal"; try { v = localStorage.getItem("ms-text-size") || "normal"; } catch(e) {}
        size.value = ["small","normal","large"].includes(v) ? v : "normal";
      }
    }
    theme.addEventListener("change", () => {
      if ((theme.value === "dark") !== darkNow()) {
        const t = themeButton(); if (t) t.click();
        else { document.body.classList.toggle("dark", theme.value === "dark"); try { localStorage.setItem("ms-theme", theme.value); } catch(e) {} }
      }
      syncSettings();
    });
    language.addEventListener("change", () => {
      if ((language.value === "en") !== isEn()) { if (window.MSLanguage && window.MSLanguage.setLanguage) window.MSLanguage.setLanguage(language.value); else { const t = languageButton(); if (t) t.click(); } }
      setTimeout(syncSettings, 80);
    });
    sort.addEventListener("change", () => {
      const main = document.getElementById("sortOrder"), mobile = document.getElementById("mobileSortOrder");
      [main,mobile].forEach(el => { if (el) { if (![...el.options].some(o => o.value === sort.value)) { const op = document.createElement("option"); op.value = sort.value; op.textContent = sort.options[sort.selectedIndex].textContent; el.appendChild(op); } el.value = sort.value; el.dispatchEvent(new Event("change",{bubbles:true})); } });
      try { localStorage.setItem("postSortOrder", sort.value); } catch(e) {}
    });
    size.addEventListener("change", () => {
      document.documentElement.dataset.msTextSize = size.value;
      try { localStorage.setItem("ms-text-size", size.value); } catch(e) {}
    });
    const mainSort = document.getElementById("sortOrder"), mobileSort = document.getElementById("mobileSortOrder");
    [mainSort,mobileSort].forEach(el => { if (el) el.addEventListener("change", syncSettings); });
    syncSettings();
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
  }
  async function openDrawer() { await buildDrawer(); document.body.classList.add("ms-open"); const d = document.querySelector(".ms-drawer"); d.setAttribute("aria-hidden", "false"); }
  function closeDrawer() { document.body.classList.remove("ms-open"); const d = document.querySelector(".ms-drawer"); if (d) d.setAttribute("aria-hidden", "true"); const m = document.getElementById("ms-menu"); if (m) m.setAttribute("aria-expanded", "false"); }

  function applyTheme(dark) { document.body.classList.toggle("dark", dark); const t = document.getElementById("ms-theme"); if (t) t.textContent = dark ? "☀️" : "🌙"; }
  function initTheme() {
    let dark; try { dark = localStorage.getItem("ms-theme"); } catch (e) {}
    applyTheme(dark ? dark === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
  }

  function accountLabel() { return st.user ? "Кабинет" : "Войти"; }
  function header() {
    document.body.classList.add("ms-page");
    initTheme();
    const el = document.getElementById("ms-header"); if (!el) return;
    el.className = "ms-top";
    el.innerHTML = `<div class="ms-top-in"><button class="ms-ibtn" id="ms-menu" aria-label="Открыть меню" aria-expanded="false">☰</button>
      <a class="ms-brand" href="index.html"><img class="ms-logo ms-logo-l" src="logo-light.png" alt=""><img class="ms-logo ms-logo-d" src="logo-dark.png" alt=""><span>Молдавская <span>прослушка</span></span></a>
      <form class="ms-search" action="category.html" role="search"><input name="q" type="search" placeholder="Поиск" aria-label="Поиск"></form>
      <button class="ms-ibtn" id="ms-theme" aria-label="Переключить тему">🌙</button>
      <a class="ms-btn" id="ms-acc" href="${st.user ? "account.html" : "login.html"}" aria-label="${st.user ? "Личный кабинет" : "Войти"}" title="${st.user ? "Личный кабинет" : "Войти"}"><span class="ms-acc-label">${accountLabel()}</span><svg class="ms-acc-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"></circle><path d="M4.8 20c.7-3.6 3.2-5.5 7.2-5.5s6.5 1.9 7.2 5.5"></path></svg></a></div>`;
    document.getElementById("ms-menu").addEventListener("click", e => { e.currentTarget.setAttribute("aria-expanded", "true"); openDrawer(); });
    document.getElementById("ms-theme").addEventListener("click", () => {
      const d = !document.body.classList.contains("dark"); applyTheme(d); try { localStorage.setItem("ms-theme", d ? "dark" : "light"); } catch (e) {}
    });
    applyTheme(document.body.classList.contains("dark"));
  }

  async function fetchArticle(slug) {
    const token = st.session ? st.session.access_token : SB_KEY;
    const r = await fetch(`${SB_URL}/functions/v1/get-article?slug=${encodeURIComponent(slug)}`, { headers: { apikey: SB_KEY, Authorization: "Bearer " + token } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.ok) { const e = new Error(data.error || "Ошибка " + r.status); e.status = r.status; throw e; }
    return data;
  }
  async function activatePromo(code) {
    const r = await fetch(`${SB_URL}/functions/v1/activate-promo`, { method: "POST", headers: { apikey: SB_KEY, Authorization: "Bearer " + st.session.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.ok) throw new Error(data.error || "Ошибка " + r.status);
    return data;
  }

  function trackAnon() {
    try {
      const last = Number(localStorage.getItem("ms-anon") || 0);
      if (Date.now() - last < 20 * 60 * 1000) return;
      localStorage.setItem("ms-anon", String(Date.now()));
      let ref = ""; try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) {}
      fetch(`${SB_URL}/functions/v1/track-visit`, { method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ page: location.pathname.split("/").pop() || "index.html", ref }), keepalive: true }).catch(() => {});
    } catch (e) {}
  }
  async function track(kind) {
    try {
      if (!st.session) return;
      await fetch(`${SB_URL}/functions/v1/track-login`, { method: "POST", headers: { apikey: SB_KEY, Authorization: "Bearer " + st.session.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ kind }) });
    } catch (e) { /* статистика не должна ломать сайт */ }
  }
  function trackVisit() {
    try {
      const last = Number(localStorage.getItem("ms-visit") || 0);
      if (st.user && Date.now() - last > 20 * 60 * 1000) { localStorage.setItem("ms-visit", String(Date.now())); track("visit"); }
    } catch (e) {}
  }

  sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT" || ev === "TOKEN_REFRESHED") setTimeout(async () => { await refresh(); const a = document.getElementById("ms-acc"); if (a) { const label = a.querySelector(".ms-acc-label"); if (label) label.textContent = accountLabel(); a.setAttribute("aria-label", st.user ? "Личный кабинет" : "Войти"); a.title = st.user ? "Личный кабинет" : "Войти"; a.href = st.user ? "account.html" : "login.html"; } }, 0); });


  /* ---- Подбор публикаций ----
     Прозрачная логика: балл = интерес к теме (избранное ×3, прочитанное ×1.5 с затуханием 30 дней, максимум 8)
     + свежесть (половина балла каждые 30 дней) + небольшой бонус за материал, который читатель может открыть.
     Исключаются избранное, прочитанное и скрытое («Не интересно»). Не больше 3 материалов из одной темы. */
  const LSG = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const LSS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  function noteRead(slug, cat) {
    if (!slug) return;
    const r = LSG("ms-reads", []).filter(x => x.s !== slug);
    r.unshift({ s: slug, c: cat || "", t: Date.now() });
    LSS("ms-reads", r.slice(0, 100));
  }
  function hideRec(slug) { const h = LSG("ms-hide", []); if (!h.includes(slug)) { h.push(slug); LSS("ms-hide", h.slice(-200)); } }
  function rankRecs(arts, o) {
    const now = o.now || Date.now(), reads = o.reads || [], hide = new Set(o.hide || []), favs = o.favs || new Set();
    const readSlugs = new Set(reads.map(r => r.s)), w = {};
    arts.forEach(a => { if (favs.has(a.id)) { const c = a.categories && a.categories.slug; if (c) w[c] = (w[c] || 0) + 3; } });
    reads.forEach(r => { if (r.c) w[r.c] = (w[r.c] || 0) + 1.5 * Math.pow(0.5, (now - r.t) / 864e5 / 30); });
    const signals = Object.keys(w).length > 0;
    const list = arts
      .filter(a => !favs.has(a.id) && !readSlugs.has(a.slug) && !hide.has(a.slug) && (!a.published_at || new Date(a.published_at).getTime() <= now))
      .map(a => {
        const c = a.categories && a.categories.slug, aff = Math.min(w[c] || 0, 8);
        const age = a.published_at ? Math.max(0, (now - new Date(a.published_at).getTime()) / 864e5) : 365;
        const score = aff + 2 * Math.pow(0.5, age / 30) + (a.access === "free" || o.premium ? 0.4 : 0);
        return { a, score, why: aff > 0 ? "Вам интересна тема «" + ((a.categories && a.categories.name) || "") + "»" : "Новое на сайте" };
      })
      .sort((x, y) => y.score - x.score || String(y.a.published_at).localeCompare(String(x.a.published_at)));
    const per = {}, out = [];
    for (const it of list) {
      const c = (it.a.categories && it.a.categories.slug) || "";
      if ((per[c] || 0) >= 3) continue;
      per[c] = (per[c] || 0) + 1; out.push(it);
      if (out.length >= (o.n || 6)) break;
    }
    return { items: out, personal: signals };
  }
  async function renderRecs(el, n) {
    if (!el) return;
    const { data } = await sb.from("articles").select("id,slug,title,subtitle,cover_url,cover_alt,access,source_url,published_at,categories(slug,name)").eq("status", "published").order("published_at", { ascending: false }).limit(80);
    const r = rankRecs(data || [], { reads: LSG("ms-reads", []), hide: LSG("ms-hide", []), favs: st.favs, premium: isPremium(), n: n || 6 });
    if (!r.items.length) { el.innerHTML = ""; return; }
    el.innerHTML = `<h2 class="ms-rec-h">${r.personal ? "Подобрано для вас" : "Новое на сайте"}</h2>
      <div class="ms-grid">${r.items.map(i => `<div class="ms-rec">${cardHTML(i.a)}<div class="ms-why"><span>${esc(i.why)}</span><button type="button" data-hide="${esc(i.a.slug)}">Не интересно</button></div></div>`).join("")}</div>
      ${(LSG("ms-hide", []).length || LSG("ms-reads", []).length) ? '<p class="ms-why"><button type="button" data-reset-recs>Сбросить подбор</button></p>' : ""}`;
  }
  document.addEventListener("click", e => {
    const h = e.target.closest("[data-hide]");
    if (h) { e.preventDefault(); hideRec(h.dataset.hide); const box = h.closest(".ms-rec"); const host = box && box.closest("[id]"); if (box) box.remove(); toast("Скрыто. Подбор это учтёт."); return; }
    if (e.target.closest("[data-reset-recs]")) { LSS("ms-hide", []); LSS("ms-reads", []); const host = document.getElementById("rec"); renderRecs(host); toast("Подбор сброшен"); return; }
    const a = e.target.closest(".ms-card a"); if (a) { const c = a.closest(".ms-card"); noteRead(c.dataset.slug, c.dataset.cat); }
  });


  /* ---- Интерактивные диаграммы в тексте поста ----
     Разметка: <div class="ms-chart" data-type="pie|donut" data-title="…" data-labels="А|Б|В" data-values="2|10|8" data-colors="#…|#…|#…">запасной текст</div> */
  function initCharts(root) {
    (root || document).querySelectorAll(".ms-chart:not([data-ready])").forEach(function (el) {
      const L = (el.dataset.labels || "").split("|"), V = (el.dataset.values || "").split("|").map(Number), T = V.reduce(function (a, b) { return a + b; }, 0);
      if (!T || L.length !== V.length || V.some(isNaN)) return;
      el.dataset.ready = "1";
      const NS = "http://www.w3.org/2000/svg", P = (el.dataset.colors || "#fa541c|#7c5cff|#14b8a6|#f5b301|#e83e8c").split("|");
      const donut = el.dataset.type === "donut", R = 90, r = donut ? 52 : 0, cx = 100, cy = 100;
      const pt = function (rad, a) { return (cx + rad * Math.cos(a)).toFixed(2) + " " + (cy + rad * Math.sin(a)).toFixed(2); };
      const pc = function (v) { return (Math.round(v / T * 1000) / 10).toString().replace(".", ","); };
      const word = function (n) { const m = n % 100, k = n % 10; return m > 10 && m < 15 ? "голосов" : k === 1 ? "голос" : k > 1 && k < 5 ? "голоса" : "голосов"; };
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 200 200"); svg.setAttribute("class", "ms-chart-svg"); svg.setAttribute("role", "group"); svg.setAttribute("aria-label", el.dataset.title || "Диаграмма");
      const fig = document.createElement("figure");
      if (el.dataset.title) { const cap = document.createElement("figcaption"); cap.textContent = el.dataset.title; fig.appendChild(cap); }
      const legend = document.createElement("div"); legend.className = "ms-legend";
      const detail = document.createElement("div"); detail.className = "ms-detail"; detail.setAttribute("aria-live", "polite"); detail.textContent = "Нажмите на сегмент или подпись";
      const slices = [], btns = []; let sel = -1, a = -Math.PI / 2;
      const select = function (i) {
        sel = sel === i ? -1 : i;
        slices.forEach(function (s, k) { s.p.classList.toggle("on", k === sel); s.p.setAttribute("transform", k === sel ? "translate(" + (Math.cos(s.m) * 7).toFixed(2) + " " + (Math.sin(s.m) * 7).toFixed(2) + ")" : ""); });
        btns.forEach(function (b, k) { b.setAttribute("aria-pressed", k === sel ? "true" : "false"); });
        el.classList.toggle("has-sel", sel > -1);
        detail.innerHTML = sel > -1 ? "<b></b>" : "";
        if (sel > -1) { detail.firstChild.textContent = L[sel]; detail.appendChild(document.createTextNode(": " + V[sel] + " " + word(V[sel]) + " из " + T + " (" + pc(V[sel]) + "%)")); } else detail.textContent = "Нажмите на сегмент или подпись";
      };
      V.forEach(function (v, i) {
        const da = v / T * 2 * Math.PI, b = a + da, big = da > Math.PI ? 1 : 0, col = P[i % P.length];
        if (v > 0) {
          let d;
          if (v === T) d = "M" + pt(R, a) + " A" + R + " " + R + " 0 1 1 " + pt(R, a + Math.PI) + " A" + R + " " + R + " 0 1 1 " + pt(R, a) + (r ? " M" + pt(r, a) + " A" + r + " " + r + " 0 1 0 " + pt(r, a + Math.PI) + " A" + r + " " + r + " 0 1 0 " + pt(r, a) : "") + " Z";
          else d = "M" + pt(R, a) + " A" + R + " " + R + " 0 " + big + " 1 " + pt(R, b) + " L" + (r ? pt(r, b) + " A" + r + " " + r + " 0 " + big + " 0 " + pt(r, a) : cx + " " + cy) + " Z";
          const p = document.createElementNS(NS, "path");
          p.setAttribute("d", d); p.setAttribute("fill", col); p.setAttribute("fill-rule", "evenodd"); p.setAttribute("class", "ms-slice");
          p.setAttribute("tabindex", "0"); p.setAttribute("role", "button"); p.setAttribute("aria-label", L[i] + ": " + V[i] + " (" + pc(v) + "%)");
          p.addEventListener("click", function () { select(i); });
          p.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(i); } });
          svg.appendChild(p); slices[i] = { p: p, m: a + da / 2 };
        } else slices[i] = { p: document.createElementNS(NS, "path"), m: 0 };
        const bt = document.createElement("button"); bt.type = "button"; bt.className = "ms-leg"; bt.setAttribute("aria-pressed", "false");
        const dot = document.createElement("i"); dot.style.background = col; bt.appendChild(dot);
        bt.appendChild(document.createTextNode(L[i] + " — " + V[i] + " (" + pc(v) + "%)"));
        bt.addEventListener("click", function () { select(i); }); legend.appendChild(bt); btns[i] = bt;
        a = b;
      });
      fig.appendChild(svg); fig.appendChild(legend); fig.appendChild(detail);
      el.textContent = ""; el.appendChild(fig);
    });
  }
  (function () { let q = 0; const run = function () { q = 0; try { initCharts(document); } catch (e) { console.error(e); } };
    new MutationObserver(function () { if (!q) q = requestAnimationFrame(run); }).observe(document.documentElement, { childList: true, subtree: true });
    if (document.readyState !== "loading") run(); else document.addEventListener("DOMContentLoaded", run); })();

  window.MS = { sb, st, BASE, esc, fmtDate, isPremium, refresh, categories, toast, safeNext, loginUrl, cardHTML, bookmarkBtn, header, openDrawer, closeDrawer, fetchArticle, activatePromo, ICON_BM, noteRead, rankRecs, renderRecs, initCharts,
    ready: refresh().then(s => { trackVisit(); if (!s.user) trackAnon(); return s; }), track };
})();
