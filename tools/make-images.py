# Renders app icons and the link-preview image from SVG/HTML. Run from the repo root:
#   python3 tools/make-images.py "Wish & Tell" "Questions to understand each other and yourself"
import sys, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
import html
name = html.escape(sys.argv[1] if len(sys.argv) > 1 else 'Wish & Tell')
tag = html.escape(sys.argv[2] if len(sys.argv) > 2 else 'Questions to understand each other and yourself')
svg = (root / 'assets/icons/icon.svg').read_text()
square = svg.replace('rx="112"', 'rx="0"')  # full-bleed for platforms that round the corners themselves
# Maskable icons get cropped to a circle: shrink the art into the safe zone.
maskable = square.replace('<g id="fig">', '<g id="fig" transform="translate(51 51) scale(.8)">')
fonts = (root / 'styles/app.css').read_text().split('/* fonts:end */')[0]

def html(body, w, h):
    return f"""<!doctype html><html><head><style>{fonts.replace('url(../assets/', 'url(../assets/')}
    html,body{{margin:0;width:{w}px;height:{h}px;overflow:hidden;background:#24131C}}</style></head><body>{body}</body></html>"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
    def render(content, w, h, out, transparent=False):
        pg = b.new_page(viewport={'width': w, 'height': h})
        tmp = root / 'tools' / '_render.html'
        tmp.write_text(html(content, w, h))
        pg.goto(tmp.as_uri()); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(300)
        tmp.unlink()
        pg.screenshot(path=str(root / out), omit_background=transparent)
        pg.close()
    for size, out, art, transp in [(192, 'assets/icons/icon-192.png', svg, True), (512, 'assets/icons/icon-512.png', svg, True), (180, 'assets/icons/apple-touch-icon.png', square, False), (512, 'assets/icons/maskable-512.png', maskable, False)]:
        render(f'<div style="width:{size}px;height:{size}px">{art.replace("<svg ", f"<svg width=\"{size}\" height=\"{size}\" ", 1)}</div>', size, size, out, transp)
    langs = ['English', 'Español', '中文', 'हिन्दी', 'العربية', '+12']
    pills = ''.join(f'<span style="font:500 24px/1 \'Golos Text\',sans-serif;padding:11px 16px;border-radius:999px;box-shadow:inset 0 0 0 2px rgba(251,243,230,.35)">{x}</span>' for x in langs)
    stamp = svg.split('<g id="fig">')[1].rsplit('</g></svg>', 1)[0]
    og = f"""<div style="position:relative;width:1200px;height:630px;background:#24131C;color:#FBF3E6">
      <div style="position:absolute;left:84px;top:0;bottom:0;width:700px;display:flex;flex-direction:column;justify-content:center">
        <div style="font:600 104px/1 Literata,serif;letter-spacing:-2px">Wish <span style="color:#F7B538;font:700 1.2em/0 Caveat,cursive;margin-right:.14em">&amp;</span> Tell</div>
        <div style="font:400 34px/1.3 'Golos Text',sans-serif;margin-top:24px;max-width:560px">{tag}</div>
        <div style="margin-top:40px;display:flex;flex-wrap:wrap;gap:10px;max-width:700px">{pills}</div>
      </div>
      <svg style="position:absolute;right:40px;top:65px" width="500" height="500" viewBox="0 0 512 512">{stamp}</svg></div>"""
    render(og, 1200, 630, 'assets/og.png')
    b.close()
print('done')
