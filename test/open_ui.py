# beta 1.70 (Mauro, 28/12: "togli richiesta link quando si entra con account cicetekelo"): a device with no link opens CYP EAT with the work account.
# A fake Google draws the button and gives the token (test/server.js, googleCheck). Build first: python3 screens/assemble.py && python3 build/build.py;
# then python3 test/open_ui.py (the three devices at the same time) or python3 test/open_ui.py android | iphone | computer
import base64, json, os, re, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); DEVICES = ['android', 'iphone', 'computer']
if len(sys.argv) < 2: sys.exit(max([p.wait() for p in [subprocess.Popen([sys.executable, os.path.abspath(__file__), d]) for d in DEVICES]]))
DEV = sys.argv[1]; PORT = 8783 + DEVICES.index(DEV); B = 'http://127.0.0.1:%d' % PORT; W = 'computer' if DEV == 'computer' else 'phone'
CHROME = next(c for c in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(c))
srv = subprocess.Popen(['node', os.path.join(HERE, 'server.js'), str(PORT)], stdout=subprocess.DEVNULL); time.sleep(1.2)
def get(u): return urllib.request.urlopen(B + u).read().decode()
UA = {'android': 'Mozilla/5.0 (Linux; Android 13; Infinix X6525) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      'iphone': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      'computer': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'}[DEV]
CLIENT = '166150307011-am73tt7tuchl77ncu0dhl92jom7v6lm9.apps.googleusercontent.com'
GSI = """window.google = { accounts: { id: { initialize(o) { window.GSI = o; window.GSI_N = (window.GSI_N || 0) + 1; }, renderButton(el, o) { window.GSI_O = o; const b = document.createElement('button'); b.type = 'button'; b.id = 'fakeg'; b.textContent = 'Sign in with Google'; b.style.cssText = 'height:40px;width:' + o.width + 'px;border-radius:20px'; b.onclick = () => GSI.callback({ credential: window.TOKEN }); el.appendChild(b); } } } };"""
TEST_OPEN = "window.EAT_TEST_OPEN = { url: '%s/db', client: '%s' };" % (B, CLIENT)
code = base64.urlsafe_b64encode((B + '/db|testkey').encode()).decode().rstrip('='); checks = 0; errors = []
def ok(c, m=''):
    global checks
    assert c, DEV + ': ' + m; checks += 1
def T(p): return re.sub(r'\s+', ' ', p.inner_text('#app'))
def new(br, test=True, net=True):
    ctx = br.new_context(user_agent=UA, viewport={'width': 360, 'height': 740} if W == 'phone' else {'width': 1280, 'height': 860}, is_mobile=W == 'phone', has_touch=W == 'phone', reduced_motion='reduce')
    if test: ctx.add_init_script(TEST_OPEN)
    ctx.route('https://accounts.google.com/**', lambda r: r.fulfill(content_type='text/javascript', body=GSI) if state['google'] else r.abort())
    p = ctx.new_page(); p.set_default_timeout(6000); p.on('pageerror', lambda e: errors.append(str(e))); return ctx, p
def fits(p, m): ok(p.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), m + ': fits the screen')
def tok(p, email, client=''): p.evaluate("t => { window.TOKEN = t }", 'fake:' + email + ':' + client)
state = {'google': True}
try:
    get('/__reset')
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        # the two PINs, on a device with the link
        ctx, p = new(br, False); p.goto(B + '/?db=' + code); p.wait_for_timeout(500)
        for i, v in (('p1', '1234'), ('p2', '1234'), ('p3', '9876'), ('p4', '9876')): p.fill('#' + i, v)
        p.locator('[data-a="setupSave"]').click(); p.wait_for_timeout(600); ok('Enter data' in T(p), 'the PINs are set'); ctx.close()
        # an address that is not the one of the app: Google shows no button there, the link stays
        ctx, p = new(br, False); p.goto(B + '/'); p.wait_for_timeout(300); t = T(p); ok('Open the link you received' in t and 'cicetekelo.org account' not in t and p.locator('#lk').is_visible(), t); ctx.close()
        # a new device
        ctx, p = new(br); p.goto(B + '/'); p.locator('#fakeg').wait_for(); t = T(p)
        ok('Open CYP EAT' in t and 'Sign in with your cicetekelo.org account. You do it only once on this ' + W + '. Then CYP EAT asks for the PIN.' in t, t)
        ok('Open the link you received' not in t and p.locator('#lk').count() == 0, 'the link is not asked'); fits(p, 'first page'); p.screenshot(path='/tmp/eat_open_%s_1.png' % DEV)
        g = p.evaluate('[GSI.client_id, GSI.hd, GSI.ux_mode, GSI.auto_select, GSI_O.width, GSI_O.locale]'); ok(g[:4] == [CLIENT, 'cicetekelo.org', 'popup', False] and 200 <= g[4] <= 320 and g[5] == 'en', str(g))
        ok(p.locator('#fakeg').bounding_box()['y'] < 640, 'the button is in sight')
        # a Gmail, a token of another app: refused with a reason, and the link opens under it
        tok(p, 'someone@gmail.com'); p.click('#fakeg'); p.wait_for_timeout(500); t = T(p); ok('someone@gmail.com is not a cicetekelo.org account. Choose your cicetekelo.org account, or use the link.' in t and p.locator('#lk').is_visible(), t)
        ok(p.locator('#fakeg').count() == 1, 'the button is there again'); fits(p, 'refused'); p.screenshot(path='/tmp/eat_open_%s_2.png' % DEV, full_page=True)
        tok(p, 'lewis@cicetekelo.org', 'another-app'); p.click('#fakeg'); p.wait_for_timeout(500); t = T(p); ok('Google did not confirm the account. Try again.' in t and 'someone@gmail.com' not in t, t)
        ok(p.evaluate("Object.keys(localStorage).every(k => !/testkey/.test(localStorage.getItem(k)))"), 'a refused account leaves no key')
        # the database is slow, then does not answer
        get('/__slow?ms=1200'); tok(p, 'lewis@cicetekelo.org'); get('/__down'); p.click('#fakeg'); p.wait_for_timeout(500); t = T(p); ok('There is no answer from the database. Check the internet, then try again.' in t, t); get('/__up')
        p.click('#fakeg'); p.wait_for_timeout(300); t = T(p); ok('Checking the account' in t and p.locator('#fakeg').count() == 0, t); p.wait_for_timeout(2600); get('/__slow?ms=0')
        # in: the three accesses, the PIN, the pages; the address keeps the link as before
        t = T(p); ok('Enter data' in t and 'Deliveries' in t and 'Overview' in t and 'Open CYP EAT' not in t, t); ok('db=' + code in p.url, 'the address keeps the link')
        for d in '0000': p.locator('.keys button[data-k="%s"]' % d).click() if p.locator('.keys').count() else (p.locator('[data-a="mode"][data-m="admin"]').click(), p.wait_for_timeout(150), p.locator('.keys button[data-k="%s"]' % d).click())
        p.locator('.keys button[data-k="ok"]').click(); p.wait_for_timeout(500); ok('Wrong PIN' in T(p), 'the PIN is still asked and checked')
        for d in '9876': p.locator('.keys button[data-k="%s"]' % d).click()
        p.locator('.keys button[data-k="ok"]').click(); p.wait_for_timeout(1800); p.evaluate("S.modal && closeModal()"); ok('General' in T(p), T(p)[:200])
        p.evaluate("go('settings')"); p.locator('[data-a="setSec"][data-s="pins"]').click(); p.wait_for_timeout(200); t = T(p); ok('Who has a cicetekelo.org account needs no link: they open eat.cicetekelo.org and sign in with Google, then write the PIN. Send the link only to the others.' in t, t); fits(p, 'settings')
        p.goto(B + '/'); p.wait_for_timeout(700); t = T(p); ok('Open CYP EAT' not in t and 'Open the link' not in t and 'General' in t, 'opened again: no Google, no link'); ctx.close()
        # the link by hand still works, also a wrong one
        ctx, p = new(br); p.goto(B + '/'); p.locator('#fakeg').wait_for(); p.locator('.ovfold__b[data-k="haslink"]').click(); p.wait_for_timeout(150); p.fill('#lk', 'https://example.org'); p.locator('[data-a="linkOpen"]').click(); p.wait_for_timeout(200)
        ok('This is not the CYP EAT link' in T(p) and p.locator('#lk').is_visible() and p.locator('#fakeg').count() == 1, T(p)); p.fill('#lk', B + '/?db=' + code); p.locator('[data-a="linkOpen"]').click(); p.wait_for_timeout(500); ok('Enter data' in T(p), 'the link opens the app'); ctx.close()
        # Google blocked, then back; no internet
        state['google'] = False; ctx, p = new(br); p.goto(B + '/'); p.wait_for_timeout(500); t = T(p); ok('Google did not open. Check the internet, then try again.' in t, t); fits(p, 'Google blocked'); p.screenshot(path='/tmp/eat_open_%s_3.png' % DEV)
        state['google'] = True; p.locator('[data-a="gsiRetry"]').click(); p.locator('#fakeg').wait_for(); ok('Google did not open' not in T(p), 'Try again draws the button')
        ctx.set_offline(True); p.evaluate('render()'); p.wait_for_timeout(200); ok('No internet. Connect this ' + W + ' to sign in.' in T(p), T(p)); ctx.set_offline(False); ctx.close()
        # the database moved to another address: the phone follows it
        subprocess_url = B + '/db'; ctx, p = new(br); ctx.add_init_script('window.EAT_TEST_MOVE = true;'); p.goto(B + '/'); p.locator('#fakeg').wait_for(); tok(p, 'lewis@cicetekelo.org'); get('/__move?to=' + B + '/db2')
        p.evaluate("(() => { const f = window.fetch; window.fetch = (u, o) => { if (/db2$/.test(u)) return Promise.resolve(new Response(JSON.stringify(JSON.parse(o.body).action === 'open' ? { ok: true, key: 'testkey' } : { ok: false, error: 'busy' }))); return f(u, o); }; })()")
        p.click('#fakeg'); p.wait_for_timeout(700); ok('Enter data' in T(p) and p.evaluate("Object.values(KV.get('moved', {}))[0]") == B + '/db2', T(p)[:200]); get('/__move?to='); ctx.close(); br.close()
    ok(not errors, str(errors)); print('open, %s: %d checks passed' % (DEV, checks))
finally: srv.kill()
