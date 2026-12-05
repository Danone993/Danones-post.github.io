#!/usr/bin/env python3
"""Generate crawlable static HTML snapshots for published free articles."""
import datetime as dt
import html
import json
import os
import re
import shutil
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "articles"
SITE = "https://danone993.github.io/Danones-post.github.io/"
API = "https://zfjkwdmfhbyohdmqogvp.supabase.co/rest/v1"
KEY = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_tMdL5NeAF9g2ikjt_LFNSg_wzvDm37e")

def fetch_articles():
    query = urllib.parse.urlencode({
        "select": "slug,title,subtitle,seo_title,seo_description,cover_url,cover_alt,published_at,updated_at,access,status,categories(name,slug),article_bodies(body_html)",
        "status": "eq.published",
        "order": "published_at.desc",
        "limit": "1000",
    })
    request = urllib.request.Request(
        API + "/articles?" + query,
        headers={"apikey": KEY, "Authorization": "Bearer " + KEY, "Accept": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = json.loads(response.read().decode("utf-8"))
    return [item for item in payload if re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", item.get("slug", ""))]

def plain_text(markup):
    value = re.sub(r"(?is)<(script|style)\b.*?</\1\s*>", " ", markup or "")
    value = re.sub(r"(?s)<[^>]+>", " ", value)
    return re.sub(r"\s+", " ", html.unescape(value)).strip()

def esc(value):
    return html.escape(str(value or ""), quote=True)

def date_value(value):
    if not value:
        return ""
    try:
        return dt.datetime.fromisoformat(value.replace("Z", "+00:00")).date().isoformat()
    except Exception:
        return ""

def render_article(item):
    slug = item["slug"]
    title = item.get("seo_title") or item.get("title") or "Публикация"
    subtitle = item.get("subtitle") or ""
    body_rows = item.get("article_bodies") or {}
    if isinstance(body_rows, list):
        body = body_rows[0].get("body_html") if body_rows else ""
    elif isinstance(body_rows, dict):
        body = body_rows.get("body_html") or ""
    else:
        body = ""
    if not body and item.get("access") != "premium":
        return None
    if not body:
        body = '<div class="ms-panel"><span class="ms-tag prem">★ Premium</span><h2>Полный текст доступен Premium-читателям</h2><p>На этой странице размещены открытые сведения о публикации. Полный материал доступен после оформления Premium.</p><a class="ms-btn primary" href="../../premium.html">Открыть Premium</a></div>'
    description = item.get("seo_description") or subtitle or plain_text(body)[:180]
    category_rows = item.get("categories") or []
    category = category_rows[0] if isinstance(category_rows, list) and category_rows else (category_rows if isinstance(category_rows, dict) else {})
    canonical = SITE + "articles/" + urllib.parse.quote(slug) + "/"
    interactive = SITE + "article.html?a=" + urllib.parse.quote(slug)
    published = item.get("published_at") or ""
    image = item.get("cover_url") or ""
    structured = {
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": item.get("title") or title,
        "description": description,
        "datePublished": published,
        "dateModified": item.get("updated_at") or published,
        "mainEntityOfPage": canonical,
        "author": {"@type": "Organization", "name": "Молдавская прослушка"},
        "publisher": {"@type": "Organization", "name": "Молдавская прослушка"},
    }
    if image:
        structured["image"] = [image]
    json_ld = json.dumps(structured, ensure_ascii=False).replace("<", "\\u003c")
    cover = ('<img class="ms-cover" style="max-width:960px;margin:0 auto 28px;border-radius:22px;aspect-ratio:16/9" src="' +
             esc(image) + '" alt="' + esc(item.get("cover_alt") or "") + '">' ) if image else ""
    return f"""<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)} — Молдавская прослушка</title>
<meta name="description" content="{esc(description)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{esc(canonical)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Молдавская прослушка">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(canonical)}">
{('<meta property="og:image" content="' + esc(image) + '">') if image else ""}
<link rel="stylesheet" href="../../ms.css">
<link rel="icon" type="image/png" href="../../favicon.png">
<script type="application/ld+json">{json_ld}</script>
</head>
<body class="ms-page">
<header class="ms-top"><div class="ms-top-in">
<a class="ms-brand" href="../../index.html"><img class="ms-logo ms-logo-l" src="../../logo-light.png" alt=""><img class="ms-logo ms-logo-d" src="../../logo-dark.png" alt=""><span>Молдавская <span>прослушка</span></span></a>
<nav aria-label="Навигация"><a href="../../index.html">Главная</a> · <a href="../../category.html">Все публикации</a></nav>
</div></header>
<main class="ms-wrap" style="max-width:1000px;margin:32px auto;padding:0 16px">
<article>
<div style="max-width:720px;margin:0 auto 22px">
<div class="ms-row" style="margin-bottom:10px"><span class="ms-tag">{esc(category.get("name", ""))}</span><span style="color:var(--ms-muted);font-size:13px">{esc(published[:10])}</span></div>
<h1 class="ms-h1">{esc(item.get("title") or title)}</h1>
{('<p class="ms-lead" style="margin:0">' + esc(subtitle) + '</p>') if subtitle else ""}
</div>
{cover}
<div class="ms-prose" id="body">{body}</div>
<div class="ms-panel" style="max-width:720px;margin:32px auto 0">
<p>Хотите оценить публикацию или оставить комментарий?</p>
<a class="ms-btn primary" href="{esc(interactive)}">Открыть интерактивную версию</a>
</div>
</article>
</main>
<footer style="max-width:720px;margin:36px auto;padding:0 16px;color:var(--ms-muted);font-size:13px">
<a href="../../index.html">Молдавская прослушка</a> · Научно-популярные публикации
</footer>
<script src="../../ms-language.js?v=1"></script>
</body></html>
"""

def main():
    items = fetch_articles()
    OUT.mkdir(exist_ok=True)
    wanted = set()
    links = []
    sitemap = [
        ("", "weekly", "1.0"),
        ("category.html", "weekly", "0.8"),
        ("slovar.html", "monthly", "0.7"),
        ("quiz.html", "monthly", "0.7"),
        ("personality.html", "monthly", "0.6"),
        ("picks.html", "weekly", "0.6"),
        ("premium.html", "monthly", "0.4"),
        ("legal.html", "yearly", "0.2"),
        ("articles/", "weekly", "0.8"),
    ]
    for item in items:
        slug = item["slug"]
        page = render_article(item)
        if not page:
            continue
        wanted.add(slug)
        folder = OUT / slug
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(page, encoding="utf-8")
        url = SITE + "articles/" + urllib.parse.quote(slug) + "/"
        description = item.get("seo_description") or item.get("subtitle") or ""
        links.append((item.get("title") or slug, description, url))
        lastmod = date_value(item.get("updated_at") or item.get("published_at"))
        sitemap.append(("articles/" + slug + "/", "yearly", "0.7", lastmod))
    # Remove obsolete generated article folders, without touching other site files.
    for child in OUT.iterdir():
        if child.is_dir() and child.name not in wanted:
            shutil.rmtree(child)
    archive_rows = "\n".join(
        '<li><a href="../article.html?a=' + esc(urllib.parse.unquote(url.rstrip("/").rsplit("/", 1)[-1])) + '">' + esc(title) + '</a>' +
        ('<p>' + esc(description) + '</p>' if description else '') + '</li>'
        for title, description, url in links
    )
    archive = """<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Все публикации — Молдавская прослушка</title><meta name="description" content="Архив всех опубликованных научно-популярных материалов Молдавской прослушки.">
<meta name="robots" content="index,follow"><link rel="canonical" href="https://danone993.github.io/Danones-post.github.io/articles/">
<link rel="stylesheet" href="../ms.css"></head><body class="ms-page"><header class="ms-top"><div class="ms-top-in"><a class="ms-brand" href="../index.html">Молдавская прослушка</a></div></header>
<main class="ms-wrap" style="max-width:900px;margin:32px auto;padding:0 16px"><h1 class="ms-h1">Все публикации</h1><p class="ms-lead">Архив опубликованных материалов.</p><ol>""" + archive_rows + """</ol></main></body></html>"""
    (OUT / "index.html").write_text(archive, encoding="utf-8")
    llms = ["# Молдавская прослушка", "", "> Научно-популярные публикации простым языком.", "", "Основные страницы:", "- Главная: " + SITE, "- Все публикации: " + SITE + "articles/", ""]
    for title, description, url in links:
        llms.extend(["## " + title, url, description, ""])
    (ROOT / "llms.txt").write_text("\n".join(llms), encoding="utf-8")
    today = dt.date.today().isoformat()
    xml = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for entry in sitemap:
        path, freq, priority = entry[:3]
        lastmod = entry[3] if len(entry) > 3 else today
        loc = SITE + path
        xml.append("  <url><loc>" + esc(loc) + "</loc><lastmod>" + esc(lastmod or today) +
                   "</lastmod><changefreq>" + freq + "</changefreq><priority>" + priority + "</priority></url>")
    xml.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(xml) + "\n", encoding="utf-8")
    print("Generated", len(links), "static article pages")

if __name__ == "__main__":
    main()
