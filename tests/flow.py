# Playwright helpers for checking flows by hand: python3 tests/flow.py <script.py>
import sys, json
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8765/'
def run(fn, lang='ru', set_lang=True, w=390, h=844, mock_ai=None, storage=None, scheme='dark', tz='Asia/Jerusalem'):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, locale=lang, is_mobile=True, has_touch=True, color_scheme=scheme, timezone_id=tz)
        pg = ctx.new_page()
        logs = []
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: logs.append(f'pageerror: {e}'))
        if mock_ai: mock_ai(pg)
        pg.goto(BASE)
        pg.evaluate("""([l, s]) => { localStorage.clear(); localStorage.setItem('wt:data', JSON.stringify({games:{},decks:{},settings:l ? {lang:l} : {}})); if (s) for (const [k,v] of Object.entries(s)) localStorage.setItem(k, v); }""", [lang if set_lang else None, storage])
        pg.goto(BASE); pg.wait_for_timeout(700)
        try:
            fn(pg)
        finally:
            print('\n'.join(logs) or 'no console errors')
            b.close()

def answer_all(pg, n=40, multi=True):
    for i in range(n):
        opts = pg.locator('button.opt')
        if opts.count() == 0: break
        opts.nth(i % opts.count()).click()
        if multi and opts.count() > 3: opts.nth((i + 2) % opts.count()).click()
        pg.locator('div.bar button').last.click(); pg.wait_for_timeout(300)
    if pg.locator('.wish-step').count(): pg.locator('div.bar button').last.click(); pg.wait_for_timeout(300)  # the optional last step

def shot(pg, name, full=False):
    pg.wait_for_timeout(250)
    pg.screenshot(path=f'/tmp/shots/{name}.png', full_page=full)
