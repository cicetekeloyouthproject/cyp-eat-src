# beta 1.71 (comment of Mauro, 28/12: "if its already saved, press again ... dovrebbe apparire subito come pop up"): the window of a note already saved.
# Build first: python3 screens/assemble.py && python3 build/build.py; then python3 test/twin_ui.py (phone and computer at the same time) or python3 test/twin_ui.py phone | computer
import base64, hashlib, json, os, re, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); DEVICES = ['phone', 'computer']
if len(sys.argv) < 2: sys.exit(max([p.wait() for p in [subprocess.Popen([sys.executable, os.path.abspath(__file__), d]) for d in DEVICES]]))
DEV = sys.argv[1]; PORT = 8793 + DEVICES.index(DEV); B = 'http://localhost:%d' % PORT; PH = DEV == 'phone'
CHROME = next(c for c in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(c))
JPG = '/tmp/eat_twin_%s.jpg' % DEV
from PIL import Image
Image.new('RGB', (800, 600), (240, 240, 230)).save(JPG, quality=80)
srv = subprocess.Popen(['node', os.path.join(HERE, 'server.js'), str(PORT)], stdout=subprocess.DEVNULL); time.sleep(1.2)
def get(u): return urllib.request.urlopen(B + u).read().decode()
code = base64.urlsafe_b64encode((B + '/db|testkey').encode()).decode().rstrip('='); checks = 0; errors = []
def ok(c, m=''):
    global checks
    assert c, DEV + ': ' + str(m); checks += 1
def T(): return re.sub(r'\s+', ' ', p.inner_text('#app'))
def M(): return re.sub(r'\s+', ' ', p.inner_text('#modal'))
def b(name, w=250): p.get_by_role('button', name=name, exact=True).first.click(); p.wait_for_timeout(w)
def note(no): L = [e for e in json.loads(get('/__dump'))['entries'] if e['type'] == 'note' and not e.get('del') and e['data'].get('no') == no]; return L[0] if L else None
def signin(mode, pin):
    if p.locator('.hdme summary').count(): p.locator('.hdme summary').click(); p.wait_for_timeout(120); p.locator('[data-a="switchAsk"]').click(); p.wait_for_timeout(250)
    p.locator('[data-a="mode"][data-m="%s"]' % mode).click(); p.wait_for_timeout(120)
    for d in pin: p.locator('.keys button[data-k="%s"]' % d).click()
    p.locator('.keys button[data-k="ok"]').click(); p.wait_for_timeout(900)
def byhand(no, centre='', q=None, date=''):
    p.evaluate("S.noteNo = ''; S.notePre = null; go('note')"); p.wait_for_timeout(150); p.fill('#nno', no)
    if date: p.evaluate("d => { S.f.date = d }", date)
    if centre: p.evaluate("c => { S.f.centre = c }", centre)
    for k, v in (q or {}).items(): p.evaluate("([k, v]) => { S.f.q[k] = String(v) }", [k, v])
def shut(): p.locator('#modal [data-a="modalClose"]').click(); p.wait_for_timeout(150)
def fits(m):
    ok(p.evaluate('document.documentElement.scrollWidth <= Math.min(innerWidth, screen.width)'), m + ': fits the screen')
    ok(p.evaluate("[...document.querySelectorAll('#modal .cyp-btn')].every(b => { const r = b.getBoundingClientRect(); return r.height >= 40 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && b.scrollWidth <= b.clientWidth + 1 })"), m + ': every button is whole and in sight')
def shot(n): p.screenshot(path='/tmp/eat_twin_%s_%s.png' % (DEV, n))
try:
    get('/__reset'); get('/__now?2026-12-28T10:00:00Z')
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        ctx = br.new_context(viewport={'width': 360, 'height': 740} if PH else {'width': 1280, 'height': 860}, is_mobile=PH, has_touch=PH, reduced_motion='reduce')
        off = int((1798452000 - time.time()) * 1000)   # Mon 28/12/2026 10:00 UTC
        ctx.add_init_script("(() => { const D = Date, off = %d; class FD extends D { constructor(...a) { if (a.length === 0) super(D.now() + off); else super(...a); } static now() { return D.now() + off; } } window.Date = FD; })()" % off)
        p = ctx.new_page(); p.set_default_timeout(6000); p.on('pageerror', lambda e: errors.append(str(e)))
        p.goto(B + '/?db=' + code); p.wait_for_timeout(700)
        for i, v in (('p1', '1234'), ('p2', '1234'), ('p3', '9876'), ('p4', '9876')): p.fill('#' + i, v)
        p.locator('[data-a="setupSave"]').click(); p.wait_for_timeout(700)
        d = json.loads(get('/__dump')); d['settings']['delivery'] = {'salt': 'tw', 'cred': hashlib.sha256(b'tw:5555').hexdigest()}; urllib.request.urlopen(urllib.request.Request(B + '/__load', data=json.dumps(d).encode(), method='POST')).read(); signin('admin', '9876')
        # the office saves two notes by hand: no window for a new number
        byhand('29754', 'LUI', {'chk': 4}, '2026-12-24'); p.locator('main h1').click(); p.wait_for_timeout(200); ok(p.locator('#modal .cyp-sheet').count() == 0, 'a new number opens nothing')
        b('Save the note', 700); ok('Note 29754 saved.' in T(), T()[:300]); byhand('29755', 'MIN', {'egg': 2}, '2026-12-25'); b('Save the note', 700)
        # 1. a number already saved, nothing else on the page: the window as soon as the box is left
        byhand('29754'); p.locator('main h1').click(); p.wait_for_timeout(250); m = M()
        ok('Note 29754 is already saved' in m and 'Luigi, Thu 24 Dec' in m and 'Chicken 4 chickens' in m and 'On this page' not in m, m); ok('Open the saved note' in m and 'Correct the number' in m and 'Replace' not in m and 'Keep' not in m, m); fits('number only'); shot('1_number')
        b('Open the saved note'); ok('Delivery note 29754' in T() and p.input_value('#nno') == '29754' and p.input_value('#q_chk') == '4', T()[:300]); b('Save the note', 700); ok('Note 29754 saved.' in T(), 'the note open for a correction is saved with no window')
        # 2. correct the number: the box is ready, and the right number saves with no question
        byhand('29755', 'LUI', {'chk': 5}, '2026-12-26'); b('Save the note'); m = M(); ok('Note 29755 is already saved' in m and 'Minsundu' in m and 'Eggs 2 trays' in m and 'Luigi, Sat 26 Dec' in m and 'Chicken 5 chickens' in m and 'Different centre, date and food.' in m, m)
        ok('Keep the saved note' in m and 'Correct the number' in m and 'Replace the saved note' in m and 'Press Save again' not in m + T(), m); fits('two notes'); shot('2_different')
        b('Correct the number'); ok(p.locator('#modal .cyp-sheet').count() == 0 and p.evaluate("document.activeElement.id") == 'nno', 'the number is ready to be written'); p.keyboard.type('29758'); ok(p.input_value('#nno') == '29758', 'the old number is replaced: ' + p.input_value('#nno'))
        b('Save the note', 700); ok('Note 29758 saved.' in T() and note('29758')['data']['q'] == {'chk': 5} and note('29755')['data']['q'] == {'egg': 2}, T()[:200])
        # 3. the same note again: keep it, nothing changes
        r = json.loads(get('/__dump'))['rev']; byhand('29754', 'LUI', {'chk': 4}, '2026-12-24'); b('Save the note'); m = M(); ok('Same centre, date and food.' in m and 'Different' not in m, m); shot('3_same')
        b('Keep the saved note', 700); ok('Note 29754 was already saved and did not change.' in T() and 'No. 29754' in T(), T()[:400]); ok(json.loads(get('/__dump'))['rev'] == r, 'nothing is written')
        # 4. Close saves nothing, Save asks again, Replace saves once
        byhand('29755', 'MIN', {'egg': 3}, '2026-12-25'); b('Save the note'); shut(); ok(note('29755')['data']['q'] == {'egg': 2}, 'Close saves nothing'); b('Save the note'); ok('Different food.' in M(), M()); b('Replace the saved note', 700)
        ok('Note 29755 saved.' in T() and note('29755')['data']['q'] == {'egg': 3} and p.locator('#modal .cyp-sheet').count() == 0, T()[:200])
        # 5. a note open for a correction takes the number of another note: no Keep
        p.evaluate("S.noteNo = '29758'; go('note')"); p.wait_for_timeout(150); p.fill('#nno', '29755'); p.locator('main h1').click(); p.wait_for_timeout(250); m = M(); ok('Note 29755 is already saved' in m and 'Keep the saved note' not in m and 'Correct the number' in m and 'Replace the saved note' in m, m); shut()
        # 6. a removed note is not a saved note
        p.evaluate("S.noteNo = '29758'; go('note')"); p.wait_for_timeout(150); b('Remove this note'); b('Yes, remove it', 700); byhand('29758', 'LUI', {'chk': 6}, '2026-12-26'); b('Save the note', 700); ok('Note 29758 saved.' in T() and not note('29758')['data'].get('off') and note('29758')['data']['q'] == {'chk': 6}, T()[:200])
        # 7. a photo: the note is read, and the window opens by itself
        byhand('28301', 'LUI', {'mm': 9}, '2026-12-20'); b('Save the note', 700); get('/__reader?mode=ok'); p.evaluate("post({ action: 'reader_key', mode: S.sess.mode, cred: S.sess.cred, value: 'k' })"); p.wait_for_timeout(300); signin('delivery', '5555')
        def photo(w=1500): p.evaluate("S.dv = { step: 'start' }; go('deliver')"); p.wait_for_timeout(120); p.set_input_files('#cam', JPG); p.wait_for_timeout(w)
        photo(); m = M(); ok('Note 28301 is already saved' in m and 'Luigi, Sun 20 Dec' in m and 'Mealie meal 9 bags' in m and 'On this photo' in m and 'No centre, no date' in m and 'Different food.' in m and p.locator('#modal img.twinimg').count() == 1 and 'Mealie meal 12 bags' in m, m); fits('photo'); shot('4_photo')
        # replace before Save: the page stays to be checked, the button says what it does, no second question
        b('Replace the saved note'); ok(p.locator('#modal .cyp-sheet').count() == 0 and p.input_value('#q_mm') == '12' and note('28301')['data']['q'] == {'mm': 9}, 'the person still checks the page'); ok(p.get_by_role('button', name='Save and replace note 28301').count() == 1, 'the button says it'); shot('5_replace')
        b('Save and replace note 28301'); ok('Choose who the note is for.' in T() and note('28301')['data']['q'] == {'mm': 9}, 'the page is still checked'); p.evaluate("S.f.centre = 'LUI'; S.f.date = '2026-12-20'; render()")
        b('Save and replace note 28301', 900); ok(note('28301')['data']['q'] == {'mm': 12} and p.locator('#modal .cyp-sheet').count() == 0, 'saved once')
        # keep: the page before, nothing written
        r = json.loads(get('/__dump'))['rev']; photo(); b('Keep the saved note', 800); ok('Note 28301 was already saved and did not change.' in T() and json.loads(get('/__dump'))['rev'] == r, T()[:300])
        # 8. the number written while the photo is being read: the window takes in what the photo says, and so does the page under it
        get('/__reader?mode=ok&delay=2000'); photo(500); ok('Reading the photo' in T(), T()[:200]); p.fill('#nno', '29754'); p.locator('main h1').click(); p.wait_for_timeout(250); m = M(); ok('Note 29754 is already saved' in m and 'Keep the saved note' in m and '12 bags' not in m, m)
        p.wait_for_timeout(2300); ok('Mealie meal 12 bags' in M(), M()); shut(); ok(p.input_value('#q_mm') == '12' and p.input_value('#nno') == '29754', 'the page has the reading'); get('/__reader?mode=ok')
        # 9. two notes in one photo, the first already saved: keep it, the second opens
        byhand('28302', 'LUI', {'egg': 10}, '2026-12-28'); b('Save the note', 700); get('/__reader?mode=two'); photo(); ok('Note 28302 is already saved' in M() and 'Same centre and food.' in M(), M()); b('Keep the saved note', 500); t = T(); ok('Note 28302 was already saved and did not change. Now the next note of the photo.' in t and p.input_value('#nno') == '28303' and p.locator('#modal .cyp-sheet').count() == 0, t[:300]); b('Save the note', 800); ok(note('28303')['data']['q'] == {'prk': 15}, 'the second is saved')
        photo(); b('Keep the saved note', 500); ok('Note 28303 is already saved' in M(), 'both saved: the second window follows'); b('Keep the saved note', 800); ok('Note 28303 was already saved and did not change.' in T(), T()[:200])
        # 10. the Deliveries access, English and Bemba, and the photos to check
        get('/__reader?mode=ok'); photo(); m = M(); ok('Note 28301 is already saved' in m and 'Same food.' in m, m); shut(); p.evaluate("S.f.centre = 'LUI'; render()"); p.locator('[data-a="lang"][data-v="bem"]').click(); p.wait_for_timeout(200); b('Sungeni delivery note'); m = M()
        ok('Note 28301 yalisungwa kale' in m and 'Shileni note iyasungwa kale' in m and 'Lungikeni inambala' in m and 'Pyanikeni note iyasungwa kale' in m, m); fits('Icibemba'); shot('6_bemba'); b('Shileni note iyasungwa kale', 800); ok('Note 28301 was already saved and did not change.' in T() and 'Saved: delivery note' not in T(), T()[:300])
        p.evaluate("S.lang = 'en'; KV.set('lang', 'en'); go('snap')"); p.wait_for_timeout(300)
        byhand('28301', 'LUI', {'mm': 1}, '2026-12-28'); b('Save the note'); ok('Keep the saved note' in M(), M()); b('Keep the saved note', 600); ok('Note 28301 was already saved and did not change.' in T() and p.locator('label.snap-btn').count() == 1, T()[:300])
        p.set_input_files('#cam', JPG); p.wait_for_timeout(1200); p.evaluate("go('deliver')"); p.wait_for_timeout(1200); ok('1 photo to check' in T(), T()[:400]); b('Check the next photo', 1600); m = M(); ok('Note 28301 is already saved' in m and 'Keep: this photo leaves the list and stays on Drive.' in m, m); fits('photo to check'); shot('7_to_check')
        b('Keep the saved note', 1500); ib = json.loads(get('/__inbox')); ok(len(ib) == 1 and ib[0]['done'] and ib[0]['discarded'] and note('28301')['data']['q'] == {'mm': 12}, ib); ok('to check' not in T() and 'Note 28301 was already saved and did not change.' in T(), T()[:300])
        # 11. the two readings do not agree (note 29755 of 25/12: 02 read as 5): the box stays empty and the two numbers are buttons
        def doubts(): return p.locator('main [data-a="rdPick"]').count() / 2
        get('/__reader?mode=doubt'); photo(); t = T()
        ok(p.input_value('#nno') == '29761' and p.input_value('#q_egg') == '' and p.input_value('#q_chk') == '4' and p.input_value('#q_prk') == '', t[:300])
        ok('Not clear: 2 or 5 trays. Look at the paper.' in t and 'Not clear: 30 kg, or not on the note. Look at the paper.' in t and doubts() == 2, t); ok('Not clear: eggs and pork. Write the quantity below.' in t, t[:600]); ok('The note beside, with no red number in sight, is left out.' in t, t[:600])
        ok(p.evaluate('document.documentElement.scrollWidth <= Math.min(innerWidth, screen.width)'), 'doubt: fits the screen'); ok(p.evaluate("[...document.querySelectorAll('[data-a=rdPick]')].every(b => b.getBoundingClientRect().height >= 40 && b.scrollWidth <= b.clientWidth + 1)"), 'the two buttons are whole')
        p.locator('[data-a="rdPick"]').first.scroll_into_view_if_needed(); shot('8_doubt')
        b('Sungeni delivery note' if p.evaluate("S.lang") == 'bem' else 'Save the note'); ok('Write the quantity of eggs and pork. The photo is not clear.' in T() and not note('29761'), T()[:300])
        b('2 trays'); ok(p.input_value('#q_egg') == '2' and doubts() == 1, 'one tap writes it'); b('Save the note'); ok('Write the quantity of pork. The photo is not clear.' in T() and not note('29761'), T()[:300])
        b('Not on the note'); ok(doubts() == 0, T()[:300]); b('Save the note', 800); ok(note('29761') and note('29761')['data']['q'] == {'egg': 2, 'chk': 4} and note('29761')['data']['read']['q'] == {'egg': 5, 'chk': 4}, note('29761'))
        # by hand in the box, and the box emptied again
        get('/__reader?mode=doubt'); photo(); m = M(); ok('Note 29761 is already saved' in m and 'Eggs 2 or 5 trays' in m and 'Pork 30 kg, or not on the note' in m and 'food' not in m.split('Keep')[0].split('or not on the note')[1], m); fits('doubt in the window'); shot('9_doubt_window')
        b('Replace the saved note'); ok(note('29761')['data']['q'] == {'egg': 2, 'chk': 4}, 'nothing is saved yet'); p.fill('#q_egg', '3'); p.fill('#q_prk', '0'); p.locator('main h1').click(); p.wait_for_timeout(200); b('Save and replace note 29761', 800); ok(note('29761')['data']['q'] == {'egg': 3, 'chk': 4}, note('29761'))
        # what was written before the reading came is not asked again
        get('/__reader?mode=doubt&delay=1500'); photo(300); p.fill('#q_egg', '6'); p.wait_for_timeout(2200); shut(); ok(p.input_value('#q_egg') == '6' and doubts() == 0 and p.input_value('#q_chk') == '', T()[:400])
        # only one of the two readers answered: the page says it, the quantity is there and the note can be saved
        get('/__reader?mode=once'); photo(); t = T(); ok('This photo was read only once, so look twice at each quantity.' in t and p.input_value('#q_egg') == '5' and doubts() == 0, t[:500]); ok(p.evaluate('document.documentElement.scrollWidth <= Math.min(innerWidth, screen.width)'), 'once: fits the screen'); shot('9b_once')
        get('/__reader?mode=doubt'); photo(); shut(); ok('read only once' not in T(), T()[:400])
        # the red number read two ways, and a photo to check on Drive
        get('/__reader?mode=doubtno'); photo(); t = T(); ok('Red number not clear: 29762 or 29752. Check it with the photo.' in t and 'Not clear: 2 or 3 trays' in t, t[:500]); p.fill('#nno', '29763'); p.locator('main h1').click(); p.wait_for_timeout(250); b('3 trays'); ok('Red number not clear' not in T(), T()[:400]); p.evaluate("S.f.date = '2026-12-28'"); b('Save the note', 800); ok(note('29763')['data']['q'] == {'egg': 3}, note('29763'))
        get('/__reader?mode=doubt'); p.evaluate("go('snap')"); p.wait_for_timeout(300); p.set_input_files('#cam', JPG); p.wait_for_timeout(1200); p.evaluate("go('deliver')"); p.wait_for_timeout(1000); b('Check the next photo', 1600); shut(); ok('Look at the photo.' in T() and doubts() == 2, T()[:500]); shot('10_doubt_to_check')
        ok(not errors, errors)
        br.close(); print(DEV + ': ' + str(checks) + ' checks passed')
finally: srv.kill()
