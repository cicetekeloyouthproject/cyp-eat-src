// beta 1.64 (Mauro, 21/12: the database moves to admin@cicetekelo.org): two scripts, one pretend Google Drive.
// The old script hands over database, photos and keys; the phones are sent to the new address. Run after build/build.py: node test/move.test.js
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const code = fs.readFileSync(path.join(__dirname, '..', 'site', 'Code.gs'), 'utf8');
let checks = 0; const ok = (c, m) => { assert.ok(c, m); checks++; };

// ---- one pretend Drive and Sheets for both accounts ----
let nid = 0; const files = {}, folders = {}, books = {};
const newId = (p) => p + String(++nid).padStart(12, '0');
function folder(name, parent) { const id = newId('FOLD'); folders[id] = { id, name, parent, trashed: false }; return api.folder(id); }
const api = {
  folder(id) {
    const f = folders[id]; if (!f) throw new Error('no folder ' + id);
    const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
    return {
      getId: () => id, getName: () => f.name, isTrashed: () => false,
      getFiles: () => iter(Object.values(files).filter((x) => x.parent === id).map((x) => api.file(x.id))),
      getFilesByName: (n) => iter(Object.values(files).filter((x) => x.parent === id && x.name === n).map((x) => api.file(x.id))),
      getFoldersByName: (n) => iter(Object.values(folders).filter((x) => x.parent === id && x.name === n).map((x) => api.folder(x.id))),
      createFolder: (n) => folder(n, id),
      createFile: (a, b, c) => { const fid = newId('FILE'); if (typeof a === 'string') files[fid] = { id: fid, name: a, text: b, parent: id, desc: '' }; else files[fid] = { id: fid, name: a.name, text: a.data, parent: id, desc: '' }; return api.file(fid); }
    };
  },
  file(id) {
    const f = files[id]; if (!f) throw new Error('no file ' + id);
    return {
      getId: () => id, getName: () => f.name,
      getBlob: () => ({ getDataAsString: () => f.text, getBytes: () => [1] }),
      setContent: (t) => { if (f.ro) throw new Error('read only'); f.text = t; },
      getDescription: () => f.desc, setDescription: (d) => { f.desc = d; },
      getParents: () => { let done = false; return { hasNext: () => !done, next: () => { done = true; return api.folder(f.parent); } }; },
      getDateCreated: () => new Date('2026-12-01T00:00:00Z'),
      makeCopy: (n, into) => { const cid = newId('FILE'); files[cid] = { id: cid, name: n, text: f.text, parent: into.getId(), desc: '' }; return api.file(cid); }
    };
  }
};
function book(name, parent) {
  const fid = newId('BOOK'); files[fid] = { id: fid, name, text: '', parent, desc: '' };
  const sheets = {}; books[fid] = sheets;
  const sheetApi = (n) => {
    const s = sheets[n];
    const range = (r, c, nr, nc) => ({
      setValues: (v) => { v.forEach((row, i) => { s.rows[r - 1 + i] = s.rows[r - 1 + i] || []; row.forEach((x, j) => { s.rows[r - 1 + i][c - 1 + j] = x; }); }); return range(r, c, nr, nc); },
      setNumberFormat: () => range(r, c, nr, nc), setFontWeight: () => range(r, c, nr, nc),
      getValues: () => s.rows.slice(r - 1, r - 1 + nr).map((row) => row.slice(c - 1, c - 1 + nc)),
      setValue: (x) => { s.rows[r - 1] = s.rows[r - 1] || []; s.rows[r - 1][c - 1] = x; }
    });
    return { getRange: range, clear: () => { s.rows = []; }, hideSheet: () => { s.hidden = true; }, setFrozenRows: () => {}, setColumnWidth: () => {},
      getDataRange: () => ({ getValues: () => s.rows.map((x) => x.slice()) }), getLastRow: () => s.rows.length, getName: () => n };
  };
  return {
    getId: () => fid,
    getSheetByName: (n) => (sheets[n] ? sheetApi(n) : null),
    insertSheet: (n) => { sheets[n] = { rows: [] }; return sheetApi(n); },
    deleteSheet: (sh) => { delete sheets[sh.getName()]; }
  };
}
const openBooks = {};

// ---- one script context per account ----
function script(sheetId, oldSheetId, props) {
  let src = code.replace(/^var SHEET_ID = '';/m, "var SHEET_ID = '" + sheetId + "';");
  if (oldSheetId) src = src.replace(/^var OLD_SHEET_ID = '[^']*';/m, "var OLD_SHEET_ID = '" + oldSheetId + "';");
  src = src.replace("var NEW_URL = 'PASTE-THE-NEW-EXEC-URL';", "var NEW_URL = 'https://script.google.com/macros/s/AKfycbNEW_test-123/exec';");
  const logs = [];
  const g = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; } }) },
    DriveApp: { getFileById: (id) => api.file(id), getFolderById: (id) => api.folder(id), getRootFolder: () => { throw new Error('root'); } },
    SpreadsheetApp: { openById: (id) => openBooks[id], getActiveSpreadsheet: () => null },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    ContentService: { createTextOutput: (t) => ({ t, setMimeType() { return JSON.parse(this.t); } }), MimeType: { JSON: 'json' } },
    Utilities: { formatDate: (d) => d.toISOString().slice(0, 16).replace(/[-:T]/g, ''), getUuid: () => 'u' + (++nid) },
    Logger: { log: (x) => logs.push(String(x)) }, ScriptApp: {}, CacheService: {}, UrlFetchApp: {}
  };
  vm.createContext(g); vm.runInContext(src, g); g.logs = logs; return g;
}

// ---- the old account: sheet, database, two photos, one photo to check ----
const oldDir = folder('CYP EAT (old)', null).getId();
const oldBook = book('CYP EAT database', oldDir); openBooks[oldBook.getId()] = oldBook;
const oldProps = { key: 'KEY-OLD', geminiKey: 'GEM', readerCfg: '{"x":1}' };
const O = script(oldBook.getId(), null, oldProps);
const pd = O.photoFolder_(), ib = O.inboxFolder_();
const p1 = pd.createFile('photo-a.jpg', 'A').getId(), p2 = pd.createFile('photo-b.jpg', 'B').getId(), p3 = ib.createFile('photo-c.jpg', 'C').getId();
files[p3].desc = '{"at":"2026-12-20T08:00:00Z"}';
const db0 = O.eatNewDb(); db0.rev = 7;
db0.entries = [{ id: 'e1', type: 'note', centre: 'MIN', date: '2026-12-18', meal: '', key: 'note|1', data: { no: '1', q: { egg: 3 }, photo: p1 }, at: '2026-12-18T08:00:00Z' },
  { id: 'e2', type: 'note', centre: 'LUI', date: '2026-12-19', meal: '', key: 'note|2', data: { no: '2', q: { mm: 2 }, photo: p2 }, at: '2026-12-19T08:00:00Z' }];
oldProps.dbId = api.folder(oldDir).createFile('cyp-eat-database.json', JSON.stringify(db0)).getId();
const post = (G, req) => G.doPost({ postData: { contents: JSON.stringify(req) } });

// 1. before the move the old script answers as always
ok(post(O, { action: 'hello', key: 'KEY-OLD' }).ok, 'old hello before the move');

// 2. the new account: a copy of the sheet in its own folder (the script comes with it, without the properties)
const newDir = folder('CYP EAT', null).getId();
const newBook = book('CYP EAT database', newDir); openBooks[newBook.getId()] = newBook;
const newProps = {};
const N = script(newBook.getId(), oldBook.getId(), newProps);
assert.throws(() => script(newBook.getId(), null, {}).moveStart(), /OLD_SHEET_ID/); checks++;
N.moveStart();
ok(newProps.busy === '1', 'busy during the copy');
ok(N.logs.some((l) => /All the 3 photos are copied/.test(l)), 'the three photos copied: ' + N.logs.join(' | '));
let r = post(N, { action: 'hello', key: 'anything' }); ok(!r.ok && r.error === 'busy', 'new answers busy');
assert.throws(() => N.moveFinish(), /run moveTo in the old script first/); checks++;

// 3. moveTo in the old script: the hidden sheet, then every phone with the key is sent to the new address
O.moveTo();
const mv = books[oldBook.getId()].move; ok(mv && mv.hidden, 'hidden sheet move');
ok(mv.rows.some((x) => x[0] === 'key' && x[1] === 'KEY-OLD') && mv.rows.some((x) => x[0] === 'geminiKey' && x[1] === 'GEM'), 'keys handed over');
r = post(O, { action: 'sync', key: 'KEY-OLD' }); ok(!r.ok && r.error === 'moved' && r.url === 'https://script.google.com/macros/s/AKfycbNEW_test-123/exec', 'moved with the new address');
r = post(O, { action: 'hello', key: 'WRONG' }); ok(!(r.error === 'moved'), 'no address to a phone without the key');

// 4. a photo sent between the first copy and moveTo is copied too
const p4 = pd.createFile('photo-d.jpg', 'D').getId();

// 5. moveFinish in the new script
const c = N.moveFinish();
ok(!newProps.busy && newProps.copyDone, 'copy done, busy gone');
ok(newProps.key === 'KEY-OLD' && newProps.geminiKey === 'GEM' && newProps.readerCfg === '{"x":1}' && !newProps.claudeKey, 'properties handed over');
const db1 = JSON.parse(files[newProps.dbId].text);
ok(db1.rev === 7 && db1.entries.length === 2, 'same database');
ok(db1.entries[0].data.photo !== p1 && files[db1.entries[0].data.photo] && files[db1.entries[0].data.photo].parent === N.photoFolder_().getId(), 'photo IDs of the new folder');
ok(files[db1.entries[0].data.photo].text === 'A' && files[db1.entries[1].data.photo].text === 'B', 'each photo where it was');
ok(c.photos === 3 && c.inbox === 1 && c.reader === true, 'counts: ' + JSON.stringify(c));
const inNew = Object.values(files).find((f) => f.parent === N.inboxFolder_().getId());
ok(inNew && inNew.desc === '{"at":"2026-12-20T08:00:00Z"}', 'the photo to check keeps its time');
ok(Object.values(files).some((f) => f.name === 'photo-d.jpg' && f.parent === N.photoFolder_().getId()), 'the late photo copied');
const co = O.counts(); ok(co.rev === c.rev && co.entries === c.entries && co.photos === 3 && co.inbox === 1, 'counts equal: ' + JSON.stringify(co));
ok(files[oldProps.dbId].text === JSON.stringify(db0), 'the old database untouched');
assert.throws(() => N.moveFinish(), /already copied/); checks++;

// 6. the new script answers the phones; the old one cleans its hidden sheet; moveBack keeps the phones on the old one
r = post(N, { action: 'hello', key: 'KEY-OLD' }); ok(r.ok && r.version, 'new hello');
O.moveClean(); ok(!books[oldBook.getId()].move, 'hidden sheet gone');
O.moveBack(); ok(post(O, { action: 'hello', key: 'KEY-OLD' }).ok && !oldProps.movedTo, 'moveBack');

console.log('move tests 1.64: all passed (' + checks + ' checks)');
