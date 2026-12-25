# beta 1.68 (Mauro, 25/12: "some say that the app disappears from the device"): the icon put on the old address opens the new address inside its own
# window, where the browser says standalone and never offers the installation. The app must know that window and offer the new icon, and must not
# take the icon away before. Two addresses: localhost plays maurobif-blip.github.io, 127.0.0.1 plays eat.cicetekelo.org.
# Build first: python3 screens/assemble.py && python3 build/build.py; then python3 test/icon_ui.py (the three devices at the same time) or
# python3 test/icon_ui.py android | iphone | computer
import base64, json, os, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
DEVICES = ['android', 'iphone', 'computer']
if len(sys.argv) < 2: sys.exit(max([p.wait() for p in [subprocess.Popen([sys.executable, os.path.abspath(__file__), d]) for d in DEVICES]]))
PORT = 8773 + 2 * DEVICES.index(sys.argv[1])
OLD, NEW = 'http://localhost:%d' % PORT, 'http://127.0.0.1:%d/' % (PORT + 1)
CHROME = next(c for c in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(c))
srv = [subprocess.Popen(['node', os.path.join(HERE, 'server.js'), port], stdout=subprocess.DEVNULL) for port in (str(PORT), str(PORT + 1))]
time.sleep(1.2)
def get(u): return urllib.request.urlopen(u).read().decode()
ANDROID = 'Mozilla/5.0 (Linux; Android 13; Infinix X6525) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
PHONE, WIDE = {'width': 360, 'height': 740}, {'width': 1280, 'height': 860}
# the window of an installed app: display-mode standalone on every address it opens
STANDALONE = "(() => { const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q); })();"
PINS = {'entry': '1234', 'delivery': '5555', 'admin': '9876'}
TITLE, KEEP = 'Put the new icon on this', 'The old icon still works. Keep it until the new one is on this'
checks = 0
def ok(c, m=''):
    global checks
    assert c, m; checks += 1
def signin(p, mode):
    p.locator('[data-a="mode"][data-m="%s"]' % mode).click(); p.wait_for_timeout(150)
    for d in PINS[mode]: p.locator('.keys button[data-k="%s"]' % d).click()
    p.locator('.keys button[data-k="ok"]').click(); p.wait_for_timeout(2600)
def modal(p): return p.inner_text('#modal')
def page_text(p): return p.inner_text('#app')
def fits(p, m): ok(p.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), m + ': fits the screen')
errors = []
try:
    get(OLD + '/__reset')
    code = base64.urlsafe_b64encode((OLD + '/db|testkey').encode()).decode().rstrip('=')
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        def ctx(ua, vp, app):
            c = br.new_context(user_agent=ua, viewport=vp, is_mobile=vp is PHONE, has_touch=vp is PHONE, reduced_motion='reduce')
            c.add_init_script("window.EAT_BRIDGE_TEST = '%s';" % NEW + (STANDALONE if app else '')); return c
        def tab(c, name):
            p = c.new_page(); p.on('pageerror', lambda e: errors.append(name + ': ' + str(e))); return p
        def by_old(c, name):
            p = tab(c, name); p.goto(OLD + '/?db=' + code); p.wait_for_url(NEW + '**'); p.wait_for_timeout(1300); return p
        # the database with its three PINs
        c = ctx(PC, WIDE, False); p = tab(c, 'setup'); p.goto(NEW + '?db=' + code); p.wait_for_timeout(1200)
        for k, v in (('p1', '1234'), ('p2', '1234'), ('p3', '9876'), ('p4', '9876')): p.fill('#' + k, v)
        p.get_by_role('button', name='Save the PINs', exact=True).click(); p.wait_for_timeout(900)
        signin(p, 'admin'); p.evaluate("go('settings')"); p.wait_for_timeout(300)
        p.evaluate("S.setSec = 'pins'; render()"); p.wait_for_timeout(150); p.locator('[data-a="pinChange"][data-w="delivery"]').click(); p.wait_for_timeout(200)
        for i in p.locator('#modal input').all(): i.fill('5555')
        p.locator('#modal .cyp-btn--primary').click(); p.wait_for_timeout(1500)
        ok(bool(json.loads(get(OLD + '/__dump'))['settings'].get('delivery')), 'the deliveries PIN is on the database')
        c.close()
        for ua, vp, name in ((ANDROID, PHONE, 'android'), (IPHONE, PHONE, 'iphone'), (PC, WIDE, 'computer')):
            if name != sys.argv[1]: continue
            dev = 'computer' if name == 'computer' else 'phone'
            for mode in ('entry', 'delivery', 'admin'):
                m = name + ', ' + mode
                c = ctx(ua, vp, True); p = by_old(c, m); t = page_text(p)
                ok('Sign in' in t and TITLE + ' ' + dev in t and KEEP + ' ' + dev in t, m + ': the sign in page offers the new icon ' + t[:600])
                ok('?db=' in p.url, m + ': the address keeps the link'); fits(p, m + ', sign in')
                if mode == 'entry': p.screenshot(path='/tmp/eat_icon_signin_%s.png' % name, full_page=True)
                signin(p, mode); t = modal(p)
                ok(TITLE + ' ' + dev in t and KEEP + ' ' + dev in t and 'already on this' not in t, m + ': after the sign in the window offers it ' + t[:400])
                ok({'android': 'Tap the three dots at the top, then Install and create shortcut', 'iphone': 'In Safari: tap Share', 'computer': 'Open eat.cicetekelo.org in Chrome or Edge. There, click the install icon'}[name] in t, m + ': how ' + t[:500])
                fits(p, m + ', window')
                if mode == 'entry': p.screenshot(path='/tmp/eat_icon_window_%s.png' % name)
                p.locator('#modal [data-a="installNo"]').last.click(); p.wait_for_timeout(200); ok(modal(p) == '', m + ': Not now closes it')
                # opened again from the old icon: not asked twice, and a page of the browser still decides for itself
                p.close(); p = by_old(c, m); p.wait_for_timeout(1500); ok(modal(p) == '' and TITLE not in page_text(p), m + ': not asked twice')
                p.evaluate("A.installOpen()"); p.wait_for_timeout(150); t = modal(p); ok(TITLE in t and 'already on this' not in t, m + ': the button still says how ' + t[:300])
                ok(p.evaluate("KV.get('installNo', false)") is False, m + ': the answer is only about the old icon')
                # opened again after the new icon is there: nothing is offered
                p.evaluate("closeModal(); KV.set('installed', true); render()"); p.wait_for_timeout(100); ok(TITLE not in page_text(p), m + ': with the new icon nothing is offered')
                p.reload(); p.wait_for_timeout(1200); ok(p.evaluate('oldIcon()') is True, m + ': the window is still known after a reload')
                p.evaluate("setTimeout(() => location.reload(), 0)"); p.wait_for_timeout(1300); ok(p.evaluate('oldIcon()') is True and '?db=' in p.url, m + ': and when the app reloads itself')
                c.close()
            # the new icon: the same storage, a window that does not come from the old address
            c = ctx(ua, vp, True); p = tab(c, name + ', new icon'); p.goto(NEW + '?db=' + code); p.wait_for_timeout(1300)
            ok(p.evaluate('isStandalone() && isInstalled() && !oldIcon()') and 'on this ' + dev not in page_text(p) and '?db=' not in p.url, name + ': from the new icon nothing is offered')
            signin(p, 'entry'); ok(modal(p) == '', name + ': from the new icon no window'); c.close()
            # a page of the browser that comes from the old address: as before
            c = ctx(ua, vp, False); p = by_old(c, name + ', browser'); t = page_text(p)
            ok(p.evaluate('oldIcon()') is False and 'Put CYP EAT on this ' + dev in t and TITLE not in t and '?db=' in p.url, name + ': in the browser as before ' + t[:300]); c.close()
            # "Already done" given in the browser was about the old icon: the old icon offers the new one all the same
            c = ctx(ua, vp, True); p = by_old(c, name + ', done before'); p.evaluate("KV.set('installNo', true); render()"); p.wait_for_timeout(100); ok(TITLE in page_text(p), name + ': offered after Already done in the browser'); c.close()
        br.close()
    ok(not errors, errors)
    print('icon, %s: %d checks passed' % (sys.argv[1], checks))
finally:
    for s in srv: s.kill()
