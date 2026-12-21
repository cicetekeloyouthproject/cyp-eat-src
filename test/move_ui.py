# beta 1.64 (Mauro, 21/12): the database moves to another Google account. The phone keeps its link and its changes, waits while the
# new database is filled ("busy"), then sends everything to the new address. Two test servers: the old one (8771) and the new one (8772).
# Build first: python3 screens/assemble.py && python3 build/build.py; then python3 test/move_ui.py
import base64, json, subprocess, time, urllib.request, os
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
OLD, NEW = 'http://localhost:8771', 'http://localhost:8772'
srv = [subprocess.Popen(['node', os.path.join(HERE, 'server.js'), port], stdout=subprocess.DEVNULL) for port in ('8771', '8772')]
time.sleep(1.2)
def get(u): return urllib.request.urlopen(u).read().decode()
def load(u, d): urllib.request.urlopen(urllib.request.Request(u + '/__load', data=json.dumps(d).encode(), method='POST')).read()
checks = 0
def ok(c, m=''):
    global checks
    assert c, m; checks += 1
try:
    get(OLD + '/__reset'); get(NEW + '/__reset')
    code = base64.urlsafe_b64encode((OLD + '/db|testkey').encode()).decode().rstrip('=')
    errors = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for vp, name in (({'width': 390, 'height': 844}, 'phone'), ({'width': 1280, 'height': 860}, 'computer')):
            get(OLD + '/__reset'); get(NEW + '/__reset')
            ctx = br.new_context(viewport=vp, reduced_motion='reduce')
            ctx.add_init_script("window.EAT_TEST_MOVE = true; window.SYNC_MS = 8000;")
            p = ctx.new_page(); p.on('pageerror', lambda e: errors.append(str(e)))
            p.goto(OLD + '/?db=' + code); p.wait_for_timeout(1200)
            p.fill('#p1', '1234'); p.fill('#p2', '1234'); p.fill('#p3', '9876'); p.fill('#p4', '9876')
            p.get_by_role('button', name='Save the PINs', exact=True).click(); p.wait_for_timeout(800)
            p.locator('[data-a="mode"][data-m="admin"]').click(); p.wait_for_timeout(150)
            for d in '9876': p.locator('.keys button[data-k="%s"]' % d).click()
            p.locator('.keys button[data-k="ok"]').click(); p.wait_for_timeout(900)
            ok(p.inner_text('main h1') == 'General', name + ': signed in on the old database')
            p.evaluate("queue({ kind: 'comment', c: { text: 'before the move', screen: 'probe', byName: 'Test' } })"); p.wait_for_timeout(1500)
            ok(any(c['text'] == 'before the move' for c in json.loads(get(OLD + '/__dump'))['comments']), name + ': saved on the old database')
            # the move: the new database is a copy, it answers busy until it is filled; the old one sends the phones there
            load(NEW, json.loads(get(OLD + '/__dump'))); get(NEW + '/__busy?on=1'); get(OLD + '/__move?to=' + NEW + '/db')
            p.evaluate("queue({ kind: 'comment', c: { text: 'during the move', screen: 'probe', byName: 'Test' } })"); p.wait_for_timeout(1800)
            mv = p.evaluate("KV.get('moved', {})")
            ok(mv.get(OLD + '/db') == NEW + '/db', name + ': the phone keeps the new address ' + json.dumps(mv))
            ok(p.evaluate("S.queue.length") == 1 and p.evaluate("S.syncErr") == '', name + ': the change waits, no error said')
            ok(p.evaluate("S.cfg.url") == OLD + '/db' and p.evaluate("S.sess && S.sess.mode") == 'admin', name + ': same link, same session')
            ok(not any(c['text'] == 'during the move' for c in json.loads(get(OLD + '/__dump'))['comments']), name + ': nothing written on the old database')
            p.screenshot(path='/tmp/eat_move_busy_%s.png' % name)
            # the new database is filled: the change goes there, and every next request too
            get(NEW + '/__busy?on=0'); old_hits = int(get(OLD + '/__hits'))
            p.evaluate("sync()"); p.wait_for_timeout(1800)
            ok(any(c['text'] == 'during the move' for c in json.loads(get(NEW + '/__dump'))['comments']), name + ': the waiting change reached the new database')
            ok(p.evaluate("S.queue.length") == 0, name + ': nothing left to send')
            p.evaluate("queue({ kind: 'comment', c: { text: 'after the move', screen: 'probe', byName: 'Test' } })"); p.wait_for_timeout(1500)
            ok(any(c['text'] == 'after the move' for c in json.loads(get(NEW + '/__dump'))['comments']), name + ': a new change goes to the new database')
            ok(int(get(OLD + '/__hits')) == old_hits, name + ': the old database is not asked any more')
            # opened again from the home screen (the old link): it still goes to the new database
            p.goto(OLD + '/?db=' + code); p.wait_for_timeout(1500)
            ok(p.inner_text('main h1') == 'General', name + ': opened again, still signed in')
            p.evaluate("queue({ kind: 'comment', c: { text: 'reopened', screen: 'probe', byName: 'Test' } })"); p.wait_for_timeout(1500)
            ok(any(c['text'] == 'reopened' for c in json.loads(get(NEW + '/__dump'))['comments']) and int(get(OLD + '/__hits')) == old_hits, name + ': after reopening, the new database')
            p.screenshot(path='/tmp/eat_move_after_%s.png' % name)
            # an address that is not a Google script is never followed
            ok(p.evaluate("moveOk('https://evil.example.com/exec')") is False and p.evaluate("MOVE_OK.test('https://script.google.com/macros/s/AKfyc_x-1/exec')") is True, name + ': only script.google.com')
            ctx.close()
        br.close()
    ok(not errors, 'page errors: ' + str(errors[:3]))
    print('move ui tests 1.64: all passed (%d checks)' % checks)
finally:
    for s in srv: s.kill()
