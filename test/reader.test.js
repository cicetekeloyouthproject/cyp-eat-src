// beta 1.23 (review 1/12/2026): the rules of the photo reader on the Google side, run in node with the built Code.gs and fake Google
// services. Run after build/build.py: node test/reader.test.js
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const code = fs.readFileSync(path.join(__dirname, '..', 'site', 'Code.gs'), 'utf8');
const props = { geminiKey: 'TESTKEY' }, calls = [];
let answers = [];
const g = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null) }) },
  UrlFetchApp: { fetch: (url, o) => { calls.push({ url, body: JSON.parse(o.payload) }); const a = answers.shift(); return { getResponseCode: () => a.code, getContentText: () => a.text }; } },
  Utilities: { formatDate: (d) => d.toISOString().slice(0, 10), DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, computeDigest: (a, x) => Array.from(require('crypto').createHash(a).update(x, 'utf8').digest()).map((b) => (b > 127 ? b - 256 : b)) }, DriveApp: {}, SpreadsheetApp: {}, LockService: {}, ScriptApp: {}, CacheService: {}, Logger: { log: () => {} }, ContentService: {}
};
vm.createContext(g); vm.runInContext(code, g);
const db = g.eatNewDb();
const note = (no, q, at) => ({ type: 'note', centre: 'LUI', date: at.slice(0, 10), meal: '', key: 'note|' + no, data: { no: String(no), q }, at });

// 1. the quantity as written: a leading zero is taken as written, other digits keep the reader's quantity in the unit of the app
assert.deepEqual(JSON.parse(JSON.stringify(g.readItems_([{ written: '06', item: 'egg', quantity: 36 }, { written: '03 ', item: 'mm', quantity: 63 }], db))), { egg: 6, mm: 3 });
assert.deepEqual(JSON.parse(JSON.stringify(g.readItems_([{ written: '30', item: 'egg', quantity: 1 }], db))), { egg: 1 });   // "30 EGGS": one tray
assert.deepEqual(JSON.parse(JSON.stringify(g.readItems_([{ written: '180', item: 'egg', quantity: 6 }, { item: 'chk', quantity: 2 }], db))), { egg: 6, chk: 2 });

// 1b. beta 1.47: the prompt gives the day the photo was taken, and says a note is never dated after it
assert.ok(/The photo was taken on 2026-12-02: a note is dated that day or earlier, never after/.test(g.readerPrompt_(db, '2026-12-02T10:00:00Z')));

// 1c. beta 1.47: the photos read wrong before go to the reader with their right answer, before the photo to read
{
  const d2 = g.eatNewDb(); g.DriveApp.getFileById = (id) => ({ getBlob: () => ({ getBytes: () => [1, 2, 3] }) }); g.Utilities.base64Encode = () => 'AAA';
  d2.entries.push({ type: 'note', centre: 'MIN', date: '2026-12-02', meal: '', key: 'note|29721', at: '2026-12-02T10:00:00Z', data: { no: '29721', q: { egg: 7 }, photo: 'PHOTOabcdefghij', read: { no: '29721', date: '2026-12-08', centre: 'MIN', q: { egg: 7 } } } });
  const ex = g.readerExamples_(d2, '', '');
  assert.equal(ex.length, 3); assert.ok(/"note_number":"29721","date":"2026-12-02"/.test(ex[0].text), ex[0].text); assert.equal(ex[1].inline_data.data, 'AAA');
  assert.equal(g.readerExamples_(d2, '29721', '').length, 0);   // the reader test does not get the note it is tested on
}

// 2. the booklets: the last number and the food of each, from the notes saved before the time, without the note itself
db.entries = [note(28314, { mm: 10 }, '2026-11-20T08:00:00Z'), note(28316, { mm: 2 }, '2026-11-26T08:00:00Z'), note(28317, { mm: 3 }, '2026-11-27T08:00:00Z'),
  note(29710, { chk: 32 }, '2026-11-27T09:00:00Z'), note(29711, { egg: 20, chk: 4 }, '2026-11-27T10:00:00Z')];
assert.deepEqual(Array.from(g.booklets_(db, '2026-11-27T12:00:00Z', '28317')), ['29711 (Chicken, Eggs)', '28316 (Mealie meal)']);
assert.deepEqual(Array.from(g.booklets_(db, '2026-11-26T12:00:00Z', '')), ['28316 (Mealie meal)']);

// 3. a one-food booklet corrects another food read on its notes, and says so; a mixed booklet or a new number does not
let n = g.bookletFood_({ no: '28318', q: { prk: 3 }, remark: '' }, db, '', '');
assert.deepEqual(JSON.parse(JSON.stringify(n.q)), { mm: 3 }); assert.ok(/Read as Pork; this booklet carries only Mealie meal/.test(n.remark), n.remark);
n = g.bookletFood_({ no: '29712', q: { prk: 3 }, remark: '' }, db, '', ''); assert.deepEqual(JSON.parse(JSON.stringify(n.q)), { prk: 3 });   // fewer than 3 notes, mixed
n = g.bookletFood_({ no: '40001', q: { prk: 3 }, remark: '' }, db, '', ''); assert.deepEqual(JSON.parse(JSON.stringify(n.q)), { prk: 3 });

// 4. one call to Gemini: a busy model is skipped, the answer is the JSON of the text parts (thoughts left out)
const ok = (obj) => ({ code: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '```json\n' + JSON.stringify(obj) + '\n```' }] } }] }) });
answers = [{ code: 503, text: 'high demand' }, ok({ a: 1 })];
let r = g.gemini_('read', 'QUJD', { models: ['m1', 'm2'] });
assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.model, 'm2'); assert.deepEqual(JSON.parse(JSON.stringify(r.json)), { a: 1 });
assert.ok(/models\/m1:generateContent/.test(calls[0].url) && /models\/m2:generateContent/.test(calls[1].url));
assert.equal(calls[1].body.generationConfig.mediaResolution, undefined);
answers = [{ code: 503, text: 'busy' }, { code: 503, text: 'busy' }];
assert.equal(g.gemini_('read', 'QUJD', { models: ['m1', 'm2'] }).error, 'reader_busy');
answers = [{ code: 403, text: 'API key not valid' }];
assert.equal(g.gemini_('read', 'QUJD', { models: ['m1', 'm2'] }).error, 'reader_key');
answers = [{ code: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'no json here' }] } }] }) }];
assert.equal(g.gemini_('read', 'QUJD', { models: ['m1'] }).detail, 'not json');

// 5. the script property geminiModel is tried first by the reader of the notes too
props.geminiModel = 'gemini-x'; assert.deepEqual(Array.from(g.readCfg_().models), ['gemini-x', 'gemini-flash-lite-latest', 'gemini-flash-latest']);
delete props.geminiModel; assert.deepEqual(Array.from(g.readCfg_().models), ['gemini-flash-lite-latest', 'gemini-flash-latest']);

// 6. a reading of a note through readCall_: the prompt carries the booklets, the food of a one-food booklet is corrected
calls.length = 0;
answers = [ok({ notes: [{ note_number: '28318', place: 'Luigi', date: '2026-11-30', items: [{ written: '03', item: 'prk', quantity: 63 }] }] })];
r = g.readCall_('QUJD', db, g.READ_FAST, '', '');
assert.ok(r.ok, JSON.stringify(r)); assert.deepEqual(JSON.parse(JSON.stringify(r.notes[0].q)), { mm: 3 });
assert.ok(calls[0].body.contents[0].parts[0].text.indexOf('28317 (Mealie meal)') >= 0);
// 7. beta 1.26: a sign in does not wait for the lock, unless it has to write; the other writes still take it
{
  let locks = 0, saves = 0, mustSave = false;
  g.LockService = { getScriptLock: () => ({ waitLock: () => { locks++; }, releaseLock: () => {} }) };
  g.store_ = () => ({ key: () => 'K', load: () => ({}), save: () => { saves++; } });
  g.reply_ = (x) => x;
  g.eatHandle = (req, st) => { if (mustSave) st.save({}, null); return { ok: true, action: req.action }; };
  const post = (action) => g.doPost({ postData: { contents: JSON.stringify({ action, key: 'K' }) } });
  assert.deepEqual(JSON.parse(JSON.stringify(post('login'))), { ok: true, action: 'login' }); assert.equal(locks, 0); assert.equal(saves, 0);
  mustSave = true; assert.ok(post('login').ok); assert.equal(locks, 1); assert.equal(saves, 1);   // run again with the lock, saved once
  mustSave = false; post('entry'); assert.equal(locks, 2);
  assert.throws(() => g.readOnly_({ save: () => {} }).save(), /needs_lock/);
}
// 1d. beta 1.49: a Claude key reads first; Claude busy: Gemini reads
{
  props.claudeKey = 'sk-ant-TEST';
  answers.length = 0, answers.push({ code: 200, text: JSON.stringify({ content: [{ type: 'text', text: '```json\n{"a": 1}\n```' }] }) });
  const n0 = calls.length, r = g.gemini_('read', 'IMG', g.readCfg_(), [{ text: 'example' }, { inline_data: { mime_type: 'image/jpeg', data: 'EX' } }]);
  assert.ok(r.ok && r.json.a === 1 && r.model === 'claude-haiku-5-5', JSON.stringify(r));
  const c = calls[n0]; assert.equal(c.url, 'https://api.anthropic.com/v1/messages');
  assert.deepEqual(c.body.messages[0].content.map(b => b.type), ['text', 'text', 'image', 'image']); assert.equal(c.body.messages[0].content[3].source.data, 'IMG');
  answers.push({ code: 529, text: 'overloaded' }); answers.push({ code: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"b": 2}' }] } }] }) });
  const r2 = g.gemini_('read', 'IMG', g.readCfg_()); assert.ok(r2.ok && r2.json.b === 2 && /gemini/.test(r2.model), JSON.stringify(r2));
  answers.push({ code: 401, text: 'bad key' }); assert.equal(g.gemini_('read', 'IMG', g.readCfg_()).error, 'reader_key');
  delete props.claudeKey;
}

// 8. beta 1.70: the work account in the place of the link. Google is asked about the token; the call has no key and does not wait for the lock
{
  const g2 = Object.assign({}, g, { CacheService: {}, Logger: { log: () => {} } }), p2 = { key: 'THEKEY' }, asked = []; let answer = null;
  g2.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k in p2 ? p2[k] : null) }) };
  g2.UrlFetchApp = { fetch: (url) => { asked.push(url); return { getResponseCode: () => answer.code, getContentText: () => JSON.stringify(answer.json || {}) }; } };
  g2.LockService = { getScriptLock: () => { throw new Error('no lock for this'); } };
  vm.createContext(g2); vm.runInContext(code, g2); g2.reply_ = (x) => x;
  const post = (o) => JSON.parse(JSON.stringify(g2.doPost({ postData: { contents: JSON.stringify(o) } }))), exp = String(Math.floor(Date.now() / 1000) + 600), T = 'aa.bb.cc';
  const good = { email: 'Lewis@cicetekelo.org', aud: g2.EAT_CLIENT, exp, hd: 'cicetekelo.org', email_verified: 'true' }, tok = (x) => { answer = { code: 200, json: Object.assign({}, good, x) }; return post({ action: 'open', idToken: T }); };
  assert.deepEqual(tok({}), { ok: true, key: 'THEKEY' }); assert.equal(asked[0], 'https://oauth2.googleapis.com/tokeninfo?id_token=aa.bb.cc');
  assert.equal(tok({ aud: 'another.apps.googleusercontent.com' }).error, 'google'); assert.equal(tok({ exp: '1000' }).error, 'google'); assert.equal(tok({ email_verified: 'false' }).error, 'google');
  assert.deepEqual(tok({ email: 'someone@gmail.com', hd: '' }), { ok: false, error: 'not_work', email: 'someone@gmail.com' });
  assert.equal(tok({ hd: '' }).error, 'not_work'); assert.equal(tok({ email: 'a@cicetekelo.org.evil.com', hd: 'cicetekelo.org' }).error, 'not_work');
  answer = { code: 400 }; assert.equal(post({ action: 'open', idToken: T }).error, 'google');
  const n = asked.length; ['', 'x', 'a.b', 'a.b.c&x=1', 'a.' + 'b'.repeat(5000) + '.c'].forEach((x) => assert.equal(post({ action: 'open', idToken: x }).error, 'google')); assert.equal(asked.length, n);   // not a token: Google is not asked
  assert.equal(post({ action: 'open' }).error, 'google'); assert.equal(post({ action: 'hello' }).error, 'key'); assert.equal(post({ action: 'open', key: 'wrong', idToken: T }).error, 'key');
  p2.movedTo = 'https://script.google.com/macros/s/NEW/exec'; assert.deepEqual(post({ action: 'open', idToken: T }), { ok: false, error: 'moved', url: p2.movedTo }); assert.equal(post({ action: 'hello' }).error, 'key'); delete p2.movedTo;
  p2.busy = '1'; assert.equal(post({ action: 'open', idToken: T }).error, 'busy'); delete p2.busy; delete p2.key; assert.equal(tok({}).error, 'open_off');
}

// 8b. beta 1.71: Enter data and Deliveries with no link (the PIN checked here, no lock unless something is written), and the key of Deliveries
{
  const g2 = Object.assign({}, g, { Logger: { log: () => {} } }), p2 = { key: 'THEKEY' }; let locks = 0, saved = null;
  g2.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k in p2 ? p2[k] : null) }) };
  g2.LockService = { getScriptLock: () => { locks++; return { waitLock: () => {}, releaseLock: () => {} }; } };
  vm.createContext(g2); vm.runInContext(code, g2); g2.reply_ = (x) => x;
  const db = g2.eatNewDb(); db.settings.entry = { salt: 's1', cred: 'c1' }; db.settings.admin = { salt: 's2', cred: 'c2' }; db.settings.delivery = { salt: 's3', cred: 'c3' };
  const st0 = vm.runInContext('store_', g2), dk = 'delivery.' + require('crypto').createHash('sha256').update('delivery:THEKEY').digest('hex');
  g2.db1 = db; vm.runInContext('store_ = (function (f) { return function () { var s = f(); s.load = function () { return db1; }; s.save = function (d) { saved1++; }; return s; }; })(store_); var saved1 = 0;', g2);
  const post = (o) => JSON.parse(JSON.stringify(g2.doPost({ postData: { contents: JSON.stringify(o) } })));
  assert.ok(st0); assert.deepEqual(post({ action: 'open', mode: 'entry' }), { ok: false, error: 'ask', salt: 's1' }); assert.equal(locks, 0);
  const e = post({ action: 'open', mode: 'entry', cred: 'c1' }); assert.equal(e.key, 'entry.' + require('crypto').createHash('sha256').update('entry:THEKEY').digest('hex')); assert.equal(e.hello.ok, true); assert.equal(locks, 0);
  const d = post({ action: 'open', mode: 'delivery', cred: 'c3' }); assert.equal(d.key, dk); assert.equal(locks, 0);
  assert.equal(post({ action: 'open', mode: 'entry', cred: 'bad' }).error, 'pin'); assert.equal(locks, 1); assert.equal(vm.runInContext('saved1', g2), 1);
  assert.equal(post({ action: 'hello', key: dk }).ok, true); assert.equal(post({ action: 'sync', key: dk, mode: 'admin', cred: 'c2', ops: [] }).error, 'pin');   // the key of Deliveries is never the Overview
  p2.movedTo = 'https://script.google.com/macros/s/NEW/exec'; assert.equal(post({ action: 'hello', key: dk }).error, 'moved'); assert.equal(post({ action: 'hello', key: e.key }).error, 'moved'); assert.equal(post({ action: 'hello', key: 'entry.x' }).error, 'key'); assert.equal(post({ action: 'open', mode: 'delivery' }).error, 'moved'); assert.equal(post({ action: 'hello', key: 'x' }).error, 'key');
}

// 9. beta 1.71: the photo read twice at the same time, only for the app that asks for it; the second busy, both busy, a Claude key
{
  const nt = (q) => ok({ notes: [{ readable: true, note_number: '29755', date: '2026-12-25', place: 'Minsundu', items: [{ written: q, item: 'egg', quantity: Number(q) }] }] }); let all = [], sent = [];
  g.UrlFetchApp.fetchAll = (rq) => { sent = rq; return rq.map((_, i) => ({ getResponseCode: () => all[i].code, getContentText: () => all[i].text })); };
  const busy = (c) => ({ code: c || 503, text: 'busy' }), two = () => JSON.parse(JSON.stringify(g.readTwo_('QUJD', db)));
  all = [nt('5'), nt('02'), nt('5')]; calls.length = 0; answers = []; let t = JSON.parse(JSON.stringify(g.readTwo_('QUJD', db, '', '', '2026-12-28T12:00:00Z')));
  assert.ok(t.ok && t.twice && !t.notes[0].once, JSON.stringify(t)); assert.deepEqual(t.notes[0].doubt, { egg: [5, 2] }); assert.deepEqual(t.notes[0].q, {}); assert.equal(calls.length, 0);
  const body = (i) => JSON.parse(sent[i].payload).contents[0].parts[0].text; assert.equal(sent.length, 3); assert.ok(sent.every((x) => x.method === 'post' && x.muteHttpExceptions && x.headers['x-goog-api-key'] === 'TESTKEY' && !/TESTKEY/.test(x.url + x.payload)));
  assert.ok(!/looks like an R/.test(body(0)) && /looks like an R or a Z/.test(body(1)) && /looks like an R or a Z/.test(body(2))); assert.notEqual(sent[1].url, sent[2].url);
  all = [nt('5'), busy(), nt('02')]; t = two(); assert.ok(t.ok && t.twice && !t.notes[0].once); assert.deepEqual(t.notes[0].doubt, { egg: [5, 2] });   // the other model of Gemini answers
  all = [nt('5'), busy(), busy(429)]; t = two(); assert.ok(t.ok && !t.twice && t.notes[0].once && t.notes[0].q.egg === 5 && !t.notes[0].doubt);
  all = [busy(), nt('02'), nt('02')]; t = two(); assert.ok(t.ok && t.twice && t.notes[0].q.egg === 2 && !t.notes[0].once);
  all = [busy(), busy(429), nt('02')]; t = two(); assert.ok(t.ok && !t.twice && t.notes[0].once && t.notes[0].q.egg === 2);
  all = [busy(), busy(429), busy()]; answers = [busy(), nt('4')]; t = two(); assert.ok(t.ok && t.notes[0].once && t.notes[0].q.egg === 4 && calls.length === 2);   // the second model, as before
  answers = [busy(), busy()]; assert.equal(g.readTwo_('QUJD', db).error, 'reader_busy');
  g.UrlFetchApp.fetchAll = () => { throw new Error('address not available'); }; answers = [nt('3')]; t = two(); assert.ok(t.ok && t.notes[0].once && t.notes[0].q.egg === 3);
  /* the real script has the two keys: Claude reads as before, Gemini beside it; each one alone when the other does not answer */
  const cl = (q) => ({ code: 200, text: JSON.stringify({ content: [{ type: 'text', text: '```json\n' + JSON.stringify({ notes: [{ readable: true, note_number: '29755', date: '2026-12-25', place: 'Minsundu', items: [{ written: q, item: 'egg', quantity: Number(q) }] }] }) + '\n```' }] }) });
  props.claudeKey = 'sk-ant-TEST'; g.UrlFetchApp.fetchAll = (rq) => { sent = rq; return rq.map((_, i) => ({ getResponseCode: () => all[i].code, getContentText: () => all[i].text })); };
  all = [cl('5'), nt('02'), nt('02')]; calls.length = 0; t = two(); assert.ok(t.ok && t.twice && calls.length === 0); assert.deepEqual(t.notes[0].doubt, { egg: [5, 2] }); assert.equal(t.model, 'claude-haiku-5-5 + gemini-3.5-flash-lite');
  assert.equal(sent.length, 3); assert.ok(/api\.anthropic\.com/.test(sent[0].url) && sent[0].headers['x-api-key'] === 'sk-ant-TEST' && !/looks like an R/.test(sent[0].payload));
  assert.ok(sent.slice(1).every((x) => /generativelanguage/.test(x.url) && x.headers['x-goog-api-key'] === 'TESTKEY' && !JSON.stringify(x).includes('sk-ant') && /looks like an R/.test(x.payload)));
  all = [cl('5'), busy(429), nt('02')]; t = two(); assert.ok(t.twice && t.notes[0].doubt.egg[1] === 2 && t.model === 'claude-haiku-5-5 + gemini-flash-lite-latest');
  all = [cl('2'), nt('02'), busy()]; t = two(); assert.ok(t.twice && t.notes[0].q.egg === 2 && !t.notes[0].doubt && !t.notes[0].once);
  all = [busy(429), busy(), nt('02')]; t = two(); assert.ok(t.ok && !t.twice && t.notes[0].once && t.notes[0].q.egg === 2 && t.model === 'gemini-flash-lite-latest');
  all = [cl('5'), busy(), busy()]; t = two(); assert.ok(t.ok && !t.twice && t.notes[0].once && t.notes[0].q.egg === 5 && t.model === 'claude-haiku-5-5');
  all = [{ code: 200, text: '{"content":[{"type":"text","text":"I cannot read it"}]}' }, nt('02'), busy()]; assert.equal(two().notes[0].q.egg, 2);
  const gk = props.geminiKey; delete props.geminiKey; answers = [cl('4')]; sent = []; t = two(); assert.ok(t.ok && t.notes[0].once && t.notes[0].q.egg === 4 && sent.length === 0); props.geminiKey = gk; delete props.claudeKey;   // the key of Claude alone: one reading
  /* an app before 1.71 (no twice) gets one reading, with no doubt */
  let n2 = 0; g.UrlFetchApp.fetchAll = (rq) => { n2++; return rq.map((_, i) => ({ getResponseCode: () => 200, getContentText: () => nt(i ? '02' : '5').text })); };
  g.Utilities.newBlob = () => ({}); g.Utilities.base64Decode = () => []; g.photoFolder_ = () => ({ createFile: () => ({ getId: () => 'PHOTO1' }) });
  answers = [nt('5')]; t = g.readNote_('QUJD', db, '', '', false); assert.ok(t.ok && t.reads[0].q.egg === 5 && !t.reads[0].doubt && n2 === 0);
  t = g.readNote_('QUJD', db, '', '', true); assert.ok(t.ok && t.reads[0].doubt.egg[1] === 2 && n2 === 1);
}

// 10. beta 1.72: the database of CYP FIN, found by its name, read again only when it has changed, never written
{
  const files = { a: { text: '', at: 1, dir: 'CYP FIN' }, b: { text: '', at: 2, dir: 'CYP FIN' } }, cache = {}, P = {}; let reads = 0;
  const fin = (q) => JSON.stringify({ requests: [{ no: 'R1', status: 'Waiting', byName: 'A Name', items: [{ qty: q, amount: q * 70, eat: '2026-12|prk' }] }] }); files.a.text = fin(1); files.b.text = fin(20);
  const iter = (l) => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; }, file = (id) => { if (!files[id]) throw new Error('no file'); return { getId: () => id, isTrashed: () => !!files[id].bin, getLastUpdated: () => new Date(files[id].at), getBlob: () => ({ getDataAsString: () => { reads++; return files[id].text; } }), setContent: () => { throw new Error('a save'); } }; };
  g.DriveApp = { getFileById: file, getFoldersByName: (n) => iter([{ getFilesByName: (f) => iter(f === 'cyp-fin-database.json' ? Object.keys(files).filter((k) => files[k].dir === n).map(file) : []) }]) };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k in P ? P[k] : null), setProperty: (k, v) => { P[k] = v; } }) };
  g.CacheService = { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => { assert.ok(v.length < 100000); cache[k] = v; } }) }; g.console = { error: () => {} };
  const q = () => { const r = g.fin_('2027-01-02'); return r && r.length ? r[0].q : r && r.length === 0 ? 0 : r; };
  assert.equal(q(), 20); assert.equal(P.finId, 'b'); q(); assert.equal(reads, 1); files.b.text = fin(25); files.b.at = 3; assert.equal(q(), 25); assert.equal(reads, 2); assert.ok(Object.values(cache).join('').indexOf('Name') < 0);
  files.b.bin = true; assert.equal(q(), 1); assert.equal(P.finId, 'a'); files.a.text = '{broken'; files.a.at = 9; assert.equal(q(), null); files.a.bin = true; assert.equal(q(), null);
}
console.log('reader tests 1.72: all passed');
