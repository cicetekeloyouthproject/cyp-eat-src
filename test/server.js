/* test server: serves the site and a fake shared database with the real rules */
const http = require('http'), fs = require('fs'), path = require('path');
const C = require('../site/core.js');
const SITE = path.join(__dirname, '../site'), PORT = Number(process.argv[2] || 8765);
let readerDelay = 0, movedTo = '', busy = false, hits = 0;  /* beta 1.64: a database that moved, a database being filled */
let mem = null, down = false, slow = 0, nowOverride = null, readerKey = '', readerMode = 'ok', inbox = {};
let finDb = null;  /* beta 1.72: the database of CYP FIN, for the requests of the Canteen */
const store = { fin: (today) => finDb ? C.eatFinSum(finDb, today) : null, key: () => 'testkey', partKey: (m) => m + '.testkey', now: () => nowOverride || new Date().toISOString(), load: () => mem && JSON.parse(JSON.stringify(mem)), save: (d) => { mem = JSON.parse(JSON.stringify(d)); },
  /* a fake photo reader: answers as if the photo were note 28301, 12 bags of mealie meal for Holy Family */
  backupInfo: () => ({ on: true, last: '2026-11-19T00:01:00Z' }),
  /* beta 1.70: a fake Google. The token is fake:<address>:<client>, with the domain of the address when it is a work account */
  googleCheck: (t) => { const x = String(t).split(':'); return x[0] === 'fake' ? { email: x[1], aud: x[2] || C.EAT_CLIENT, exp: Date.now() / 1000 + 3600 + (nowOverride ? (Date.parse(nowOverride) - Date.now()) / 1000 : 0), hd: /@cicetekelo\.org$/.test(x[1]) ? 'cicetekelo.org' : '', verified: true } : null; },
  readerOn: () => !!readerKey, setReaderKey: (v) => { readerKey = v; },
  /* a fake reader of the comment of the day: what a reader would find in "18 kg of pork in 84 pieces; 56 planned for sapa but 54 portions" */
  readText: (text) => ({ ok: true, json: { facts: [{ field: 'food', item: 'prk', value: 18, quote: '18 kg of pork' }, { field: 'dinner', value: 54, quote: '54 portions' }, { field: 'food', item: 'zzz', value: 3 }, { field: 'cooked', value: 'x' }], summary: 'The dinner had 2 portions less than planned.' } }),
  /* a fake reader of the plan of the week: the paper of Minsundu, 23-29 November */
  readPlan: (img, db) => ({ ok: true, photo: 'photo_plan_minsundu_1', plan: C.eatPlanRead(db, { readable: true, kitchen: 'Minsundu', week_start: '2026-11-16', days: [
    { day: 'Monday', food: 'Eggs', lunch: 120, dinner: 40, items: [{ item: 'egg', quantity: 7 }] },
    { day: 'Tuesday', food: 'Chicken', lunch: 120, dinner: 40, other_places: [{ place: 'Ukubalula', people: 1 }], items: [{ item: 'chk', quantity: 23 }] },
    { day: 'Thursday', food: 'Fish', lunch: 100, dinner: 60, other_places: [{ place: 'Ukubalula', people: 10 }] }] }) }),
  read: (img, db, twice) => {
    /* beta 1.71: two readings that do not agree (the app asks for them with twice): eggs 5 or 2, the note beside with no red number */
    if (readerMode === 'doubt') { const n = (q, x) => Object.assign({ clear: true, no: '29761', date: '', centre: 'MIN', q, recv: 'Renard', remark: '' }, x), side = { clear: false, no: '', date: '', centre: 'MIN', q: { egg: 7 } };
      return { ok: true, photo: 'photo_doubt_29761', reads: twice ? C.eatReadMerge([n({ egg: 5, chk: 4 }), side], [n({ egg: 2, chk: 4, prk: 30 }, { no: '29761' })]) : [n({ egg: 5, chk: 4 })] }; }
    /* one of the two readers was busy: the note was read once */
    if (readerMode === 'once') return { ok: true, photo: 'photo_once_29764', reads: [Object.assign({ clear: true, no: '29764', date: '', centre: 'MIN', q: { egg: 5 }, recv: '', remark: '' }, twice ? { once: true } : {})] };
    if (readerMode === 'doubtno') return { ok: true, photo: 'photo_doubt_29762', reads: C.eatReadMerge([{ clear: true, no: '29762', date: '', centre: 'LUI', q: { egg: 2 } }], [{ clear: true, no: '29752', date: '', centre: 'LUI', q: { egg: 3 } }]) };
    if (readerMode === 'two') return { ok: true, photo: 'photo_two_notes_12345', reads: [
      { clear: true, no: '28302', date: '', centre: 'LUI', q: { egg: 10 }, recv: 'Renard', remark: '' },
      { clear: true, no: '28303', date: '', centre: 'MCU', q: { prk: 15 }, recv: 'Kabaso', remark: '' },
      { clear: false, no: '', date: '', centre: '', q: {} }] };
    if (readerMode === 'part') { const ch = db.centres.find(c => c.name === 'Chinika House'); return { ok: true, photo: 'photo_part_chinika_1', reads: [
      { clear: true, no: '28599', date: '', centre: 'NKW', q: { chk: 26 }, parts: [{ to: ch ? ch.id : '', name: 'Chinika House', q: { chk: 2 } }], recv: 'Renard', remark: '' }] }; }
    if (readerMode === 'unclear') return { ok: true, photo: 'photo_unclear_123', read: { clear: false, no: '', date: '', centre: '', q: {} } };
    const hf = db.centres.find(c => c.name === 'Holy Family');
    return { ok: true, photo: 'photo_28301_abcdef', read: { clear: true, no: '28301', date: '', centre: hf ? hf.id : '', placeText: 'Holy Family', q: { mm: 12 }, recv: 'Joseph', remark: '' } };
  } };
/* beta 1.15: the photos to check, kept here in memory as the Google side keeps them in a folder */
let giftN = 0;
store.photoSave = (img, kind) => ({ ok: true, photo: 'giftphoto' + String(++giftN).padStart(4, '0') });
store.inbox = {
  put: (id, img, at) => { const k = 'inboxphoto_' + id; if (inbox[k]) return { ok: true, photo: k, again: true }; inbox[k] = { img, at, done: false, puts: 0 }; inbox[k].puts++; return { ok: true, photo: k }; },
  list: () => Object.keys(inbox).filter(k => !inbox[k].done).map(k => ({ photo: k, at: inbox[k].at })).sort((x, y) => x.at < y.at ? -1 : 1),
  read: (k, db, part, twice) => {
    const x = inbox[k]; if (!x || x.done) return { ok: false, error: 'nofile' }; let why = '';
    if (part === 'image') { x.imageN = (x.imageN || 0) + 1; return { ok: true, photo: k, image: x.img, at: x.at, reads: x.reads || [], read: !!x.reads }; }
    if (!x.reads) { const r = readerKey ? store.read(x.img, db, twice) : { ok: false, error: 'no_reader' }; if (r.ok) { x.reads = r.reads || [r.read]; x.readN = (x.readN || 0) + 1; } else why = r.error; }
    return part === 'reads' ? { ok: true, photo: k, at: x.at, reads: x.reads || [], why, read: !!x.reads } : { ok: true, photo: k, image: x.img, at: x.at, reads: x.reads || [], why };
  },
  done: (k, discard) => { if (!inbox[k] || inbox[k].done) return { ok: true, gone: true }; inbox[k].done = true; inbox[k].discarded = !!discard; return { ok: true }; }
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.css': 'text/css', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  if (req.url.startsWith('/db')) {
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }); return res.end(); }
    let body = ''; req.on('data', (c) => body += c); req.on('end', () => {
      if (down) { req.socket.destroy(); return; }
      hits++;
      const rq = JSON.parse(body), out = movedTo && (rq.key === 'testkey' || rq.key === 'delivery.testkey' || rq.key === 'entry.testkey' || rq.action === 'open') ? { ok: false, error: 'moved', url: movedTo } : busy ? { ok: false, error: 'busy' } : C.eatHandle(rq, store), wait = Math.max(slow, rq.action === 'read' && rq.kind !== 'plan' ? readerDelay : 0);
      setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(out)); }, wait);
    }); return;
  }
  if (req.url === '/__reset') { finDb = null; movedTo = ''; busy = false; hits = 0; mem = null; slow = 0; readerKey = ''; readerMode = 'ok'; inbox = {}; res.end('ok'); return; }
  if (req.url === '/__inbox') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(Object.keys(inbox).map(k => ({ photo: k, at: inbox[k].at, done: inbox[k].done, discarded: !!inbox[k].discarded, bytes: inbox[k].img.length, readN: inbox[k].readN || 0 })))); return; }
  if (req.url.startsWith('/__reader')) { const u = new URL(req.url, 'http://x'); readerMode = u.searchParams.get('mode') || 'ok'; readerDelay = Number(u.searchParams.get('delay')) || 0; res.end('ok'); return; }
  if (req.url.indexOf('/__now?') === 0) { nowOverride = decodeURIComponent(req.url.slice(7)) || null; res.end('ok'); return; }
  if (req.url.startsWith('/__move')) { movedTo = new URL(req.url, 'http://x').searchParams.get('to') || ''; res.end('ok'); return; }
  if (req.url.startsWith('/__busy')) { busy = new URL(req.url, 'http://x').searchParams.get('on') === '1'; res.end('ok'); return; }
  if (req.url === '/__hits') { res.end(String(hits)); return; }
  if (req.url === '/__down') { down = true; res.end('ok'); return; }
  if (req.url.startsWith('/__slow')) { slow = Number(new URL(req.url, 'http://x').searchParams.get('ms')) || 0; res.end('ok'); return; }   // beta 1.26: a slow Google script
  if (req.url === '/__up') { down = false; res.end('ok'); return; }
  if (req.url === '/__load' && req.method === 'POST') { let b = ''; req.on('data', (c) => b += c); req.on('end', () => { mem = JSON.parse(b); res.end('ok'); }); return; }
  if (req.url === '/__fin' && req.method === 'POST') { let b = ''; req.on('data', (c) => b += c); req.on('end', () => { finDb = JSON.parse(b); res.end('ok'); }); return; }
  if (req.url === '/__dump') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(mem)); return; }
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(SITE, p);
  if (!f.startsWith(SITE) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('test server on', PORT));
