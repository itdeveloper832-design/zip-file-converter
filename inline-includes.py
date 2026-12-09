#!/usr/bin/env python3
"""Inline the shared header/footer into every page (CLS fix).

Why: header.html/footer.html used to be fetched by includes.js after load,
so the page first rendered with an empty header slot and then everything
shifted down when the header arrived (CLS ~0.74). Inlining the markup at
build time removes the shift entirely.

Source of truth stays header.html / footer.html — edit those, then run:
    python3 inline-includes.py
The script is re-runnable: it replaces the previously inlined header/footer
blocks with fresh copies, sets the active nav link per page, and applies the
other one-time page fixes (no Google Fonts link, no font preload — the font
is embedded in styles.css as a data URI since 2026-12-09, so a preload of
the separate file would fetch a file nothing uses; no static jszip script
tag — JSZip now loads on demand from app.js / create-zip.js). It never
touches the redirect stubs (*.html at repo root).
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent

PAGES = [
    ("index.html", "home"),
    ("create-zip/index.html", "create-zip"),
    ("guides/index.html", "guides"),
    ("how-to-unzip-files-online/index.html", "guides"),
    ("how-to-unzip-files-on-windows/index.html", "guides"),
    ("how-to-unzip-files-on-mac/index.html", "guides"),
    ("how-to-open-zip-files-on-android/index.html", "guides"),
    ("how-to-open-zip-files-on-iphone/index.html", "guides"),
    ("how-to-create-a-zip-file/index.html", "guides"),
    ("how-to-unzip-files-on-linux/index.html", "guides"),
    ("how-to-unzip-files-on-chromebook/index.html", "guides"),
    ("what-is-a-zip-file/index.html", "guides"),
    ("about/index.html", "about"),
    ("contact/index.html", "contact"),
    ("privacy-policy/index.html", None),
    ("terms/index.html", None),
]

HEADER = (ROOT / "header.html").read_text()
FOOTER = (ROOT / "footer.html").read_text()
FONT_PRELOAD = ('<link rel="preload" as="font" type="font/woff2" crossorigin '
                'href="/fonts/plus-jakarta-sans-latin.woff2">')  # legacy, removed


def with_active_nav(header_html, nav):
    # Strip any previously set active class, then set it on this page's link.
    out = header_html.replace(' class="active"', '')
    if nav:
        out = out.replace(f'data-nav="{nav}"', f'data-nav="{nav}" class="active"', 1)
    return out


def inline_block(html, empty_slot, block_re, fresh):
    if empty_slot in html:
        return html.replace(empty_slot, fresh, 1), True
    m = block_re.search(html)
    if m:
        return html[:m.start()] + fresh + html[m.end():], True
    return html, False


def main():
    for rel, nav in PAGES:
        path = ROOT / rel
        html = path.read_text()
        header = with_active_nav(HEADER, nav)

        html, ok_h = inline_block(
            html, '<div id="site-header"></div>',
            re.compile(r'<header class="site-header">.*?</header>', re.S), header)
        html, ok_f = inline_block(
            html, '<div id="site-footer"></div>',
            re.compile(r'<footer class="site-footer">.*?</footer>', re.S), FOOTER)
        assert ok_h and ok_f, f"{rel}: header/footer slot not found"

        # Drop the JS include loader (header/footer are inlined now).
        html = re.sub(r'\s*<script src="/includes\.js" defer></script>\n?', '\n', html, count=1)
        # Drop the static JSZip script tag (loaded on demand now).
        html = re.sub(r'\s*<script src="/jszip\.min\.js"></script>\n?', '\n', html, count=1)
        # Drop Google Fonts (font is embedded in styles.css now).
        html = re.sub(r'\s*<link rel="preconnect" href="https://fonts\.googleapis\.com">\n?', '\n', html, count=1)
        html = re.sub(r'\s*<link rel="preconnect" href="https://fonts\.gstatic\.com" crossorigin>\n?', '\n', html, count=1)
        html = re.sub(r'\s*<link href="https://fonts\.googleapis\.com/css2[^"]*" rel="stylesheet">\n?', '\n', html, count=1)
        # Drop the old font preload: the font now rides inside styles.css, so
        # preloading the separate file would fetch a file nothing uses.
        html = re.sub(r'\s*<link rel="preload" as="font" type="font/woff2"[^>]*>\n?', '\n', html, count=1)
        # ARIA fix: a <section> cannot carry role="button" — use a <div>.
        # Guarded so re-runs never touch the already converted markup.
        if '<section class="dropzone"' in html:
            html = html.replace('<section class="dropzone"', '<div class="dropzone"', 1)
            html = re.sub(r'(<div class="dropzone"[^>]*>.*?<input[^>]*>)\s*</section>',
                          r'\1\n    </div>', html, count=1, flags=re.S)

        # Safety checks before writing.
        assert 'includes.js' not in html, f"{rel}: includes.js reference remains"
        assert 'fonts.googleapis.com' not in html, f"{rel}: Google Fonts link remains"
        assert 'fonts.gstatic.com' not in html, f"{rel}: fonts.gstatic.com remains"
        assert '<script src="/jszip.min.js">' not in html, f"{rel}: jszip script tag remains"
        assert html.count('<header class="site-header">') == 1, f"{rel}: header count wrong"
        assert html.count('<footer class="site-footer">') == 1, f"{rel}: footer count wrong"
        assert FONT_PRELOAD not in html, f"{rel}: stale font preload remains"
        path.write_text(html)
        print(f"OK {rel}")


if __name__ == "__main__":
    main()
