# beta 1.72 (Mauro, 2/1/2027: "voglio integrazione e coordinamento tra fin e eat, auto updates"): the requests of CYP FIN in Delivery notes of the office and in To decide.
# Build first: python3 screens/assemble.py && python3 build/build.py; then python3 test/fin_ui.py (phone and computer at the same time) or python3 test/fin_ui.py phone | computer
import base64, hashlib, json, os, re, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); DEVICES = ['phone', 'computer']
if len(sys.argv) < 2: sys.exit(max([p.wait() for p in [subprocess.Popen([sys.executable, os.path.abspath(__file__), d]) for d in DEVICES]]))
DEV = sys.argv[1]; PORT = 8797 + DEVICES.index(DEV); B = 'http://localhost:%d' % PORT; PH = DEV == 'phone'
CHROME = next(c for c in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(c))
srv = subprocess.Popen(['node', os.path.join(HERE, 'server.js'), str(PORT)], stdout=subprocess.DEVNULL); time.sleep(1.2)
def get(u): return urllib.request.urlopen(B + u).read().decode()
def put(u, d): urllib.request.urlopen(urllib.request.Request(B + u, data=json.dumps(d).encode(), method='POST')).read()
code = base64.urlsafe_b64encode((B + '/db|testkey').encode()).decode().rstrip('='); checks = 0; errors = []
def ok(c, m=''):
    global checks
    assert c, DEV + ': ' + str(m); checks += 1
def T(): return re.sub(r'\s+', ' ', p.inner_text('#app'))
def F(): return re.sub(r'\s+', ' ', p.inner_text('[data-fold="fin"]'))
def signin(mode, pin):
    if p.locator('.hdme summary').count(): p.locator('.hdme summary').click(); p.wait_for_timeout(120); p.locator('[data-a="switchAsk"]').click(); p.wait_for_timeout(250)
    p.locator('[data-a="mode"][data-m="%s"]' % mode).click(); p.wait_for_timeout(120)
    for d in pin: p.locator('.keys button[data-k="%s"]' % d).click()
    p.locator('.keys button[data-k="ok"]').click(); p.wait_for_timeout(900)
def shot(n): p.screenshot(path='/tmp/eat_fin_%s_%s.png' % (DEV, n))
def fits(m): p.locator('[data-fold=fin]').scroll_into_view_if_needed(); shot('fit'); ok(p.evaluate("document.documentElement.scrollWidth <= Math.min(innerWidth, screen.width) && [...document.querySelectorAll('[data-fold=fin] .cyp-scroll')].every(x => x.scrollWidth <= x.clientWidth + 1)"), m + ': fits the screen')
def again(w=900): p.evaluate("S.finAt = 0; sync(); finLoad(true)"); p.wait_for_timeout(w)
def item(k, q, price): return {'what': k, 'qty': q, 'price': price, 'amount': q * price, 'eat': k}
def req(no, st, items, **x): return dict({'id': no, 'no': no, 'status': st, 'byName': 'Nobody Here', 'items': items}, **x)
try:
    get('/__reset'); get('/__now?2027-01-02T08:00:00Z')
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = br.new_context(viewport={'width': 360, 'height': 740} if PH else {'width': 1280, 'height': 860}, is_mobile=PH, has_touch=PH, reduced_motion='reduce', device_scale_factor=2)
        off = int((1798876800 - time.time()) * 1000)   # Sat 2/1/2027 08:00 UTC
        ctx.add_init_script("(() => { const D = Date, off = %d; class FD extends D { constructor(...a) { if (a.length === 0) super(D.now() + off); else super(...a); } static now() { return D.now() + off; } } window.Date = FD; })()" % off)
        p = ctx.new_page(); p.set_default_timeout(6000); p.on('pageerror', lambda e: errors.append(str(e)))
        p.goto(B + '/?db=' + code); p.wait_for_timeout(700)
        for i, v in (('p1', '1234'), ('p2', '1234'), ('p3', '9876'), ('p4', '9876')): p.fill('#' + i, v)
        p.locator('[data-a="setupSave"]').click(); p.wait_for_timeout(700)
        d = json.loads(get('/__dump')); d['settings']['delivery'] = {'salt': 'tw', 'cred': hashlib.sha256(b'tw:5555').hexdigest()}; n = [0]
        def note(no, c, date, q, **x):
            n[0] += 1; d['rev'] += 1
            d['entries'].append({'id': 'n%d' % n[0], 'type': 'note', 'centre': c, 'date': date, 'meal': '', 'key': 'note|' + no, 'rev': d['rev'], 'at': date + 'T10:00:00Z', 'saved': date + 'T10:00:00Z', 'data': dict({'no': no, 'q': q}, **x)})
        for a in (('29741', 'LUI', '2026-12-09', {'prk': 120, 'egg': 50, 'mm': 20}), ('29742', 'MIN', '2026-12-16', {'prk': 114, 'egg': 58, 'chk': 73}), ('29743', 'NKW', '2026-12-28', {'mm': 20}), ('29744', 'LUI', '2027-01-02', {'egg': 9})): note(*a)
        put('/__load', d); p.reload(); p.wait_for_timeout(1200)
        if p.locator('[data-a="mode"]').count(): signin('admin', '9876')
        # CYP FIN cannot be read: no part, no error
        again(); ok(p.evaluate('S.fin') is None and 'CYP FIN' not in T(), T()[:300]); p.evaluate("go('deliveries')"); p.wait_for_timeout(300); ok('Requests in CYP FIN' not in T() and 'Delivery notes' in T(), T()[:300])
        # CYP FIN has no request from the notes yet
        put('/__fin', {'requests': []}); again(); t = T(); ok('Requests in CYP FIN none yet' in t, t[:600]); p.locator('.ovfold__b[data-k="fin"]').click(); p.wait_for_timeout(200); f = F()
        ok('January 2027' in f and 'December 2026' in f and f.index('January') < f.index('December'), f); ok('Eggs trays 9 -' in f and 'Pork kg 234 -' in f and f.count('Not requested yet.') == 1, f); fits('no request'); shot('1_none')
        # the request is sent: it shows by itself, with its state; then the money
        R = [req('R0127-004', 'Waiting', [item('2026-12|prk', 234, 70), item('2026-12|egg', 108, 70), item('2026-12|chk', 70, 140)]), req('R0127-005', 'Cancelled', [item('2026-12|mm', 40, 350)])]
        put('/__fin', {'requests': R}); again(); f = F(); ok('Pork kg 234 234 R0127-004 K 33,740 Waiting for the Director' in f and 'Chicken 73 70 3 left' in f and 'Mealie meal bags 40 -' in f and 'Not requested' not in f and 'R0127-005' not in f, f)
        fits('a request'); R[0].update(status='Paid', paidAt='2027-01-02T09:00:00Z'); R.append(req('R0127-009', 'Review', [item('2026-12|chk', 3, 140), item('2026-12|mm', 40, 350)])); put('/__fin', {'requests': R}); again(); f = F()
        ok('R0127-004 K 33,740 Paid 02/01' in f and 'R0127-009 K 14,420 Waiting for the review' in f and 'Chicken 73 73' in f and 'left' not in f and 'too many' not in f, f); fits('two requests'); shot('2_paid')
        p.evaluate("go('home')"); p.wait_for_timeout(300); ok('CYP FIN' not in T(), 'fewer or equal: no card in To decide')
        # the office corrects a note after the request: more asked for than the notes say, in To decide and in the part
        p.evaluate("S.noteNo = '29742'; go('note')"); p.wait_for_timeout(200); p.fill('#q_prk', '104'); p.get_by_role('button', name='Save the note', exact=True).first.click(); p.wait_for_timeout(900)
        p.evaluate("go('home')"); p.wait_for_timeout(500); t = T(); ok('December 2026, pork: 234 kg requested in CYP FIN (R0127-004), 224 kg on the delivery notes.' in t and 'Check the delivery notes of the month, then the request.' in t, t[:900]); shot('3_todo')
        p.locator('[data-a="finOpen"]').click(); p.wait_for_timeout(300); f = F(); ok('Pork kg 224 234 10 too many' in f and 'To check' in f, f); fits('too many'); shot('4_over')
        ok(p.evaluate("(() => { const r = document.querySelector('[data-fold=fin]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })()"), 'the card opens the part')
        p.go_back(); p.wait_for_timeout(300); ok('To decide' in T() or 'Good' in T(), T()[:200])
        # no internet: what was read stays on the device
        get('/__down'); p.reload(); p.wait_for_timeout(1200); ok('234 kg requested in CYP FIN' in T(), T()[:600]); get('/__up')
        # who counts and who takes the pictures never see it, and the device never asks for it
        signin('entry', '1234'); ok('CYP FIN' not in T(), T()[:200]); r = p.evaluate("post({ action: 'fin', mode: S.sess.mode, cred: S.sess.cred })"); ok(r.get('error') == 'rights', r); p.evaluate("S.sess.centre = 'LUI'; S.week = '2026-12-28'; go('deliveries')"); p.wait_for_timeout(300); ok('CYP FIN' not in T(), T()[:400])
        signin('delivery', '5555'); ok('CYP FIN' not in T(), T()[:200]); r = p.evaluate("post({ action: 'fin', mode: S.sess.mode, cred: S.sess.cred })"); ok(r.get('error') == 'rights', r)
        ok(not errors, errors)
        br.close(); print(DEV + ': ' + str(checks) + ' checks passed')
finally: srv.kill()
