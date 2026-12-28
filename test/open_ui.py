# beta 1.71 (Mauro, 28/12: "non voglio che si entri con Google in enter data o in deliveries. In overview si"): a device with no link. Enter data opens
# with its PIN, Deliveries with its PIN once or with no PIN, the Overview with the work account (beta 1.70) and then its PIN.
# A fake Google draws the button and gives the token (test/server.js, googleCheck). Build first: python3 screens/assemble.py && python3 build/build.py;
# then python3 test/open_ui.py (the three devices at the same time) or python3 test/open_ui.py android | iphone | computer
import base64, hashlib, json, os, re, subprocess, sys, time, urllib.request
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
    ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => { S.instAsked = true; });")   # the window that offers the icon has its own test (icon_ui.py)
    ctx.route('https://accounts.google.com/**', lambda r: r.fulfill(content_type='text/javascript', body=GSI) if state['google'] else r.abort())
    p = ctx.new_page(); p.set_default_timeout(6000); p.on('pageerror', lambda e: errors.append(str(e))); return ctx, p
def fits(p, m): ok(p.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), m + ': fits the screen')
def tok(p, email, client=''): p.evaluate("t => { window.TOKEN = t }", 'fake:' + email + ':' + client)
state = {'google': True}; num = [0]
def call(o): return json.loads(urllib.request.urlopen(urllib.request.Request(B + '/db', data=json.dumps(o).encode())).read())
def cred(salt, p): return hashlib.sha256((salt + ':' + p).encode()).hexdigest()
def salt(m): return call({'key': 'testkey', 'action': 'hello'})['settings'][m]['salt']
def adm(ops=[]): return call({'key': 'testkey', 'action': 'sync', 'mode': 'admin', 'cred': cred(salt('admin'), '9876'), 'since': 0, 'ops': ops})
def op(o): num[0] += 1; r = adm([dict(o, id='t%d' % num[0])]); ok(r['ok'] and r['results'][0]['ok'], str(r.get('results')))
def setpin(v): op({'kind': 'pin_set', 'which': 'delivery', 'salt': 'd5', 'cred': cred('d5', v)})
def notes(): return [e for e in adm()['entries'] if e['type'] == 'note']
def link(k): return base64.urlsafe_b64encode((B + '/db|' + k).encode()).decode().rstrip('=')
def key(p): return p.evaluate("S.cfg && S.cfg.key")
def nokey(p): return p.evaluate("!S.cfg && !S.sess && Object.keys(localStorage).every(k => !/testkey/.test(localStorage.getItem(k)))")
def mode(p, m): p.locator('[data-a="mode"][data-m="%s"]' % m).click(); p.wait_for_timeout(200)
def pin(p, v):
    for d in v: p.locator('.keys button[data-k="%s"]' % d).click()
    p.locator('.keys button[data-k="ok"]').click()
def shut(p): p.evaluate("S.modal && closeModal()"); p.wait_for_timeout(60)
def out(p): p.evaluate("A.switchAsk()"); p.wait_for_timeout(120)
def note(p, no, wait=700): p.evaluate("n => queue({ kind: 'entry', e: { type: 'note', centre: 'MIN', date: todayStr(), meal: '', data: { no: n, q: { egg: 2 } }, by: '', byName: 'Deliveries', at: nowIso() } })", no); p.wait_for_timeout(wait or 100)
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
        op({'kind': 'name_add', 'name': 'Beatrice', 'role': 'Educator'}); setpin('0101')
        # a new device: the three accesses, no link, no Google
        ctx, p = new(br); p.goto(B + '/'); p.wait_for_timeout(300); t = T(p); ok('Enter data' in t and 'Deliveries' in t and 'Overview' in t and 'link' not in t.lower() and 'Google' not in t, t); fits(p, 'first page'); p.screenshot(path='/tmp/eat_open_%s_1.png' % DEV)
        ok(not p.evaluate("!!window.google") and p.locator('.gsibtn').count() == 0, 'Google is not even loaded')
        # Enter data: the PIN at once; wrong, Back while it checks, right
        mode(p, 'entry'); ok('Data entry PIN' in T(p) and p.locator('.keys').is_visible(), T(p)); pin(p, '9999'); p.wait_for_timeout(500); ok('Wrong PIN. Try again.' in T(p) and nokey(p), T(p))
        get('/__slow?ms=700'); pin(p, '1234'); p.wait_for_timeout(100); ok('Checking' in T(p), T(p)); p.locator('main .bk').click(); p.wait_for_timeout(1900); get('/__slow?ms=0'); ok('Enter data' in T(p) and nokey(p), 'Back while it checks: nobody enters')
        mode(p, 'entry'); pin(p, '1234'); p.wait_for_timeout(900); shut(p); t = T(p); ok('Choose your name' in t and 'Beatrice' in t, t); ok(key(p) == 'entry.testkey' and 'db=' in p.url, 'the key of Enter data: ' + str(key(p))); p.screenshot(path='/tmp/eat_open_%s_2.png' % DEV)
        p.locator('[data-a="pickName"]').click(); p.wait_for_timeout(150); p.locator('[data-a="pickCentre"]').first.click(); p.wait_for_timeout(500); shut(p); p.evaluate("saveEntry('people','Lunch',{k:33,p:null,groups:{},done:true})"); p.wait_for_timeout(900); ok(p.evaluate('S.queue.length') == 0 and p.evaluate("view().entries.some(e => e.type === 'people')"), 'a count is sent')
        p.goto(B + '/'); p.wait_for_timeout(500); shut(p); ok('Data entry PIN' not in T(p) and p.evaluate("S.sess.mode") == 'entry', 'opened again: still in')
        # from there: Deliveries with its PIN, once; the Overview asks the account
        out(p); mode(p, 'delivery'); ok('Deliveries PIN' in T(p), T(p)); pin(p, '0101'); p.wait_for_timeout(600); shut(p); ok(p.locator('.snap-btn').count() == 1 and key(p) == 'entry.testkey', T(p))
        out(p); mode(p, 'delivery'); p.wait_for_timeout(200); shut(p); ok(p.locator('.snap-btn').count() == 1, 'the second time Deliveries opens with a tap')
        out(p); mode(p, 'admin'); p.locator('#fakeg').wait_for(); t = T(p); ok('Sign in with your cicetekelo.org account. You do it only once on this ' + W + '. Then CYP EAT asks for the overview PIN.' in t, t); ctx.close()
        # Deliveries on a new phone: its PIN once, then one tap, also with no internet; it sees only the delivery notes
        ctx, p = new(br); p.goto(B + '/'); p.wait_for_timeout(300); get('/__slow?ms=500'); p.locator('[data-a="mode"][data-m="delivery"]').click(); p.wait_for_timeout(100); t = T(p); ok('Opening' in t and p.locator('[data-a="mode"][data-m="entry"]').is_disabled(), t); p.wait_for_timeout(800); get('/__slow?ms=0'); ok('Deliveries PIN' in T(p), T(p))
        pin(p, '0101'); p.wait_for_timeout(700); shut(p); ok(p.locator('.snap-btn').count() == 1 and key(p) == 'delivery.testkey', T(p)); fits(p, 'deliveries'); p.screenshot(path='/tmp/eat_open_%s_3.png' % DEV)
        ok(p.evaluate("view().names.length === 0 && view().entries.every(e => e.type === 'note')"), 'no names, no counts'); note(p, '29801'); ok(any(e['data'].get('no') == '29801' for e in notes()), 'a note is saved')
        out(p); ctx.set_offline(True); mode(p, 'delivery'); p.wait_for_timeout(200); shut(p); ok(p.locator('.snap-btn').count() == 1, 'opens with no internet'); note(p, '29802', 0); ok(p.evaluate('S.queue.length') == 1, 'the note waits'); ctx.set_offline(False); p.wait_for_timeout(300); p.evaluate('sync()'); p.wait_for_timeout(600); ok(p.evaluate('S.queue.length') == 0 and any(e['data'].get('no') == '29802' for e in notes()), 'and goes when internet is back')
        # the PIN of Deliveries changes: the phone asks the new one, and the new one is right at once
        setpin('0202'); p.evaluate('sync()'); p.wait_for_timeout(700); t = T(p); ok('Enter data' in t and 'PIN has changed' in t, t); mode(p, 'delivery'); ok('Deliveries PIN' in T(p), 'the old PIN is not used again'); pin(p, '0202'); p.wait_for_timeout(700); shut(p); ok(p.locator('.snap-btn').count() == 1, T(p))
        # a note waiting on this phone, then Enter data and the Overview on the same phone: nothing is lost
        out(p); ctx.set_offline(True); mode(p, 'delivery'); p.wait_for_timeout(200); shut(p); note(p, '29803', 0); out(p); ctx.set_offline(False)
        mode(p, 'entry'); pin(p, '1234'); p.wait_for_timeout(1500); shut(p); ok(key(p) == 'entry.testkey' and 'Choose your name' in T(p), T(p)); p.evaluate('sendOthers()'); p.wait_for_timeout(700); ok(p.evaluate('S.queue.length') == 0 and any(e['data'].get('no') == '29803' for e in notes()), 'the note of Deliveries was sent with its own key')
        p.goto(B + '/?db=' + link('delivery.testkey')); p.wait_for_timeout(500); shut(p); ok(key(p) == 'entry.testkey' and p.evaluate("S.sess && S.sess.mode") == 'entry', 'the old icon of Deliveries does not take the key back'); ctx.close()
        # No PIN for Deliveries: a switch of the office
        ctx, p = new(br, False); p.goto(B + '/?db=' + code); p.wait_for_timeout(500); mode(p, 'admin'); pin(p, '9876'); p.wait_for_timeout(1500); shut(p); p.evaluate("go('settings')"); p.locator('[data-a="setSec"][data-s="pins"]').click(); p.wait_for_timeout(200); t = T(p)
        ok('How Deliveries opens' in t and 'With no PIN, anyone who opens eat.cicetekelo.org can see, save, change and remove the delivery notes.' in t and 'Open eat.cicetekelo.org. No link is needed.' in t and 'Overview asks a cicetekelo.org account once, then its PIN.' in t, t); fits(p, 'settings'); p.screenshot(path='/tmp/eat_open_%s_4.png' % DEV, full_page=True)
        ok(p.locator('[data-a="delOpenSet"][data-v=""]').is_checked(), 'the PIN once is the choice of now'); p.locator('label:has([data-a="delOpenSet"][data-v="1"])').click(); p.wait_for_timeout(900); ok('Deliveries opens with no PIN.' in T(p) and p.locator('[data-a="delOpenSet"][data-v="1"]').is_checked() and p.evaluate('S.queue.length') == 0, T(p))
        c2, q = new(br); q.goto(B + '/'); q.wait_for_timeout(300); mode(q, 'delivery'); q.wait_for_timeout(700); shut(q); ok(q.locator('.snap-btn').count() == 1 and key(q) == 'delivery.testkey', T(q)); note(q, '29804'); ok(any(e['data'].get('no') == '29804' for e in notes()), 'one tap on a new phone, a note is saved')
        q.goto(B + '/'); q.wait_for_timeout(500); shut(q); ok(q.locator('.snap-btn').count() == 1, 'opened again'); out(q); c2.set_offline(True); mode(q, 'delivery'); q.wait_for_timeout(150); shut(q); ok(q.locator('.snap-btn').count() == 1, 'also with no internet'); note(q, '29805', 0); c2.set_offline(False)
        # the PIN comes back: the phone asks it, the note that waited goes with it
        p.locator('label:has([data-a="delOpenSet"][data-v=""])').click(); p.wait_for_timeout(900); ok('Deliveries asks its PIN once on each phone.' in T(p), T(p)); q.evaluate('sync()'); q.wait_for_timeout(700); ok('PIN has changed' in T(q), T(q)); mode(q, 'delivery'); ok('Deliveries PIN' in T(q), T(q)); pin(q, '0202'); q.wait_for_timeout(1500); shut(q); ok(q.locator('.snap-btn').count() == 1 and q.evaluate('S.queue.length') == 0 and any(e['data'].get('no') == '29805' for e in notes()), T(q)); c2.close()
        # an app of before (1.70, with the link): its Deliveries PIN still opens, with or without the PIN on the office
        for o in (True, False): op({'kind': 'pin_open', 'on': o}); ok(call({'key': 'testkey', 'action': 'login', 'mode': 'delivery', 'cred': cred('d5', '0202')})['ok'], 'the app of before')
        # a phone with the link: nothing new to do; the PIN of Deliveries once, then a tap
        p.evaluate("signOut('')"); p.wait_for_timeout(100); mode(p, 'delivery'); ok('Deliveries PIN' in T(p), T(p)); pin(p, '0202'); p.wait_for_timeout(600); shut(p); out(p); mode(p, 'delivery'); p.wait_for_timeout(200); shut(p); ok(p.locator('.snap-btn').count() == 1 and key(p) == 'testkey', 'one tap'); ctx.close()
        # five wrong PINs on a new device: it waits, a phone in use does not
        ctx, p = new(br); p.goto(B + '/'); p.wait_for_timeout(200); mode(p, 'entry')
        for i in range(5): pin(p, '555' + str(i)); p.wait_for_timeout(450)
        ok('Too many wrong PINs. Wait 1 minute, then try again.' in T(p), T(p)); fits(p, 'locked'); pin(p, '1234'); p.wait_for_timeout(500); ok('Too many wrong PINs' in T(p) and nokey(p), 'the right PIN waits too'); ok(call({'key': 'testkey', 'action': 'login', 'mode': 'entry', 'cred': cred(salt('entry'), '1234')})['ok'], 'a phone in use is not locked'); ctx.close()
        # no internet, no answer
        ctx, p = new(br); p.goto(B + '/'); p.wait_for_timeout(300); ctx.set_offline(True); mode(p, 'delivery'); p.wait_for_timeout(300); ok('There is no internet, and the first time on this ' + W + ' needs it.' in T(p), T(p)); mode(p, 'entry'); pin(p, '1234'); p.wait_for_timeout(300); ok('There is no internet, and the first time on this ' + W + ' needs it.' in T(p), T(p)); ctx.set_offline(False)
        get('/__down'); pin(p, '1234'); p.wait_for_timeout(400); ok('There is no answer from the database. Check the internet, then try again.' in T(p), T(p)); get('/__up'); ctx.close(); call({'key': 'testkey', 'action': 'login', 'mode': 'entry', 'cred': cred(salt('entry'), '1234')})
        # the Overview on a new device: Google, then its PIN
        ctx, p = new(br); p.goto(B + '/'); p.wait_for_timeout(200); mode(p, 'admin'); p.locator('#fakeg').wait_for(); t = T(p); ok('Overview' in t and p.locator('#lk').count() == 0, t); fits(p, 'overview'); p.screenshot(path='/tmp/eat_open_%s_5.png' % DEV)
        p.locator('main .bk').click(); p.wait_for_timeout(150); ok('Enter data' in T(p), 'Back'); mode(p, 'admin'); p.locator('#fakeg').wait_for()
        g = p.evaluate('[GSI.client_id, GSI.hd, GSI.ux_mode, GSI.auto_select, GSI_O.width, GSI_O.locale]'); ok(g[:4] == [CLIENT, 'cicetekelo.org', 'popup', False] and 200 <= g[4] <= 320 and g[5] == 'en', str(g)); ok(p.locator('#fakeg').bounding_box()['y'] < 640, 'the button is in sight')
        tok(p, 'someone@gmail.com'); p.click('#fakeg'); p.wait_for_timeout(500); t = T(p); ok('someone@gmail.com is not a cicetekelo.org account. Choose your cicetekelo.org account, or use the link.' in t and p.locator('#lk').is_visible(), t); ok(p.locator('#fakeg').count() == 1, 'the button is there again'); fits(p, 'refused')
        tok(p, 'lewis@cicetekelo.org', 'another-app'); p.click('#fakeg'); p.wait_for_timeout(500); t = T(p); ok('Google did not confirm the account. Try again.' in t and 'someone@gmail.com' not in t and nokey(p), t)
        get('/__slow?ms=1200'); tok(p, 'lewis@cicetekelo.org'); get('/__down'); p.click('#fakeg'); p.wait_for_timeout(500); t = T(p); ok('There is no answer from the database. Check the internet, then try again.' in t, t); get('/__up')
        p.click('#fakeg'); p.wait_for_timeout(300); t = T(p); ok('Checking the account' in t and p.locator('#fakeg').count() == 0, t); p.wait_for_timeout(1100); t = T(p); ok('Overview PIN' in t, t); pin(p, '9876'); p.wait_for_timeout(3600); get('/__slow?ms=0'); shut(p); ok('General' in T(p) and key(p) == 'testkey', 'a PIN written before the settings arrive waits for them: ' + T(p)[:200])
        p.goto(B + '/'); p.wait_for_timeout(700); shut(p); ok('General' in T(p), 'opened again: no Google'); out(p); mode(p, 'admin'); ok('Overview PIN' in T(p), 'then only the PIN'); pin(p, '0000'); p.wait_for_timeout(500); ok('Wrong PIN' in T(p), 'checked'); ctx.close()
        # the link by hand still works, also a wrong one
        ctx, p = new(br); p.goto(B + '/'); p.wait_for_timeout(200); mode(p, 'admin'); p.locator('#fakeg').wait_for(); p.locator('.ovfold__b[data-k="haslink"]').click(); p.wait_for_timeout(150); p.fill('#lk', 'https://example.org'); p.locator('[data-a="linkOpen"]').click(); p.wait_for_timeout(200)
        ok('This is not the CYP EAT link' in T(p) and p.locator('#lk').is_visible() and p.locator('#fakeg').count() == 1, T(p)); p.fill('#lk', B + '/?db=' + code); p.locator('[data-a="linkOpen"]').click(); p.wait_for_timeout(500); ok('Enter data' in T(p) and key(p) == 'testkey', 'the link opens the app'); ctx.close()
        # Google blocked, then back; no internet
        state['google'] = False; ctx, p = new(br); p.goto(B + '/'); p.wait_for_timeout(200); mode(p, 'admin'); p.wait_for_timeout(500); t = T(p); ok('Google did not open. Check the internet, then try again.' in t, t); fits(p, 'Google blocked')
        state['google'] = True; p.locator('[data-a="gsiRetry"]').click(); p.locator('#fakeg').wait_for(); ok('Google did not open' not in T(p), 'Try again draws the button')
        ctx.set_offline(True); p.evaluate('render()'); p.wait_for_timeout(200); ok('No internet. Connect this ' + W + ' to sign in.' in T(p), T(p)); ctx.set_offline(False); ctx.close()
        # the database moved to another address: the phone follows it
        subprocess_url = B + '/db'; ctx, p = new(br); ctx.add_init_script('window.EAT_TEST_MOVE = true;'); p.goto(B + '/'); p.wait_for_timeout(200); mode(p, 'admin'); p.locator('#fakeg').wait_for(); tok(p, 'lewis@cicetekelo.org'); get('/__move?to=' + B + '/db2')
        p.evaluate("(() => { const f = window.fetch; window.fetch = (u, o) => { if (/db2$/.test(u)) return Promise.resolve(new Response(JSON.stringify(JSON.parse(o.body).action === 'open' ? { ok: true, key: 'testkey' } : { ok: false, error: 'busy' }))); return f(u, o); }; })()")
        p.click('#fakeg'); p.wait_for_timeout(700); ok('Overview PIN' in T(p) and p.evaluate("Object.values(KV.get('moved', {}))[0]") == B + '/db2', T(p)[:200]); get('/__move?to='); ctx.close(); br.close()
    ok(not errors, str(errors)); print('open, %s: %d checks passed' % (DEV, checks))
finally: srv.kill()
