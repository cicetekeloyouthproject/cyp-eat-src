/* ---------- the store room of dry food and cleaning (beta 1.62; Mauro, 20/12: "una schermata super easy che fa il track di quello
   che dovrebbe esserci nell'inventario e quello che bisognerebbe ordinare") ----------
   One page of the Overview access, opened from General. It reads: what to order now. Then every item: to have, counted, to order.
   "Count the store room" writes the count of today; "Change the list" writes the names and the quantity to have each month. */
function paRows() { var e = eatPantry(view(), todayStr()); return e ? e.data.rows : eatPantryStart(); }
function paInit(step) {
  S.pa = { step: step || 'view' };
  S.f.par = paRows().map(function (r) { return { g: r.g || '', n: r.n, u: r.u || '', usual: r.usual == null ? '' : String(r.usual), have: step === 'count' ? '' : (r.have == null ? '' : String(r.have)) }; });
}
function paNum(x) { var v = eatNum(x); return v == null || v < 0 ? null : v; }
/* the unit of one: boxes > box, cans > can; a unit the office wrote stays as written when it has no plural s */
function paOne(u) { return /(x|ch|sh|ss)es$/.test(u) ? u.slice(0, -2) : (/[^s]s$/.test(u) ? u.slice(0, -1) : u); }
function paQty(n, u) { return n == null ? '–' : fmt(n) + (u ? ' ' + esc(n === 1 ? paOne(u) : u) : ''); }
function paNeedTag(r) { return r.need == null ? tag('', 'Not counted') : (r.need > 0 ? tag('warn', 'Order ' + paQty(r.need, r.u)) : tag('ok', 'Enough')); }
/* the line on General: the state of the store room in a few words */
function paLine(db) {
  var e = eatPantry(db, todayStr()); if (!e) return 'not counted yet';
  var st = eatPantryState(e.data.rows);
  return (st.order ? plural(st.order, 'item', 'items') + ' to order' : 'nothing to order') + ' · counted ' + dayName(e.date);
}
function paTable(st) {
  var groups = [], by = {};
  st.rows.forEach(function (r) { var g = r.g || 'Other'; if (!by[g]) { by[g] = []; groups.push(g); } by[g].push(r); });
  return groups.map(function (g) {
    return h3(esc(g)) + '<div class="patab" role="table" aria-label="' + esc(g) + '"><div class="patab__r patab__h" role="row"><span role="columnheader">Item</span><span role="columnheader">Counted, of to have</span><span role="columnheader">To order</span></div>' +
      by[g].map(function (r) { return '<div class="patab__r" role="row"><span role="rowheader">' + esc(r.n) + '</span><span role="cell" class="num">' + (r.have == null ? '–' : fmt(r.have)) + ' of ' + paQty(r.usual, r.u) + '</span><span role="cell">' + paNeedTag(r) + '</span></div>'; }).join('') + '</div>';
  }).join('');
}
function paLive(i) {
  var r = S.f.par[i], el = document.getElementById('paneed' + i); if (!el) return;
  var n = eatPantryNeed({ usual: paNum(r.usual), have: paNum(r.have) });
  el.innerHTML = 'To have: ' + paQty(paNum(r.usual), r.u) + ' · ' + (n == null ? 'write the count' : (n > 0 ? '<b>order ' + paQty(n, r.u) + '</b>' : 'enough'));
}
SCREENS.pantry = function () {
  var db = view(), v = S.pa || { step: 'view' }, e = eatPantry(db, todayStr()), t = todayStr();
  if (!S.f.par) paInit(v.step);
  var head = backBtn('home', 'General') + title('Store room') + '<p class="muted">Dry food and cleaning, kept at Minsundu and given to the other centres.</p>';
  if (v.step === 'count') {
    return head + h2('Count of ' + dayName(t)) + '<p>Write what is in the store room now, in the unit of each item. Leave empty what you did not count.</p>' +
      S.f.par.map(function (r, i) {
        return field(esc(r.n) + (r.u ? ' (' + esc(r.u) + ')' : ''), 'pah' + i, '<input id="pah' + i + '" class="cyp-input num" type="text" inputmode="decimal" value="' + esc(r.have) + '" data-pa="' + i + '" data-k="have">', '<span id="paneed' + i + '">To have: ' + paQty(paNum(r.usual), r.u) + ' · write the count</span>');
      }).join('') +
      btn('Save the count', 'data-a="paSave"', 'primary block', 'check') + btn('Cancel', 'data-a="paView"', 'block');
  }
  if (v.step === 'list') {
    return head + h2('The list') + '<p>The name, the unit and the quantity to have at the start of each month. To take an item out, empty its name.</p>' +
      S.f.par.map(function (r, i) {
        return card('<div class="cyp-field"><label for="pan' + i + '">Item ' + (i + 1) + ': name</label><input id="pan' + i + '" class="cyp-input" type="text" value="' + esc(r.n) + '" data-pa="' + i + '" data-k="n"></div>' +
          '<div class="two">' + field('Unit', 'pau' + i, '<input id="pau' + i + '" class="cyp-input" type="text" value="' + esc(r.u) + '" data-pa="' + i + '" data-k="u" placeholder="boxes">') +
          field('To have each month', 'pas' + i, '<input id="pas' + i + '" class="cyp-input num" type="text" inputmode="decimal" value="' + esc(r.usual) + '" data-pa="' + i + '" data-k="usual">') + '</div>' +
          selectField('Group', 'pag' + i, [['Food', 'Food'], ['Cleaning', 'Cleaning'], ['Hygiene', 'Hygiene'], ['Other', 'Other']], r.g || 'Other', 'paGroup'));
      }).join('') +
      btn('+ Add an item', 'data-a="paAdd"', 'block') + btn('Save the list', 'data-a="paSave"', 'primary block', 'check') + btn('Cancel', 'data-a="paView"', 'block');
  }
  var st = eatPantryState(e ? e.data.rows : eatPantryStart()), buy = st.rows.filter(function (r) { return r.need > 0; });
  var top = !e ? banner('', 'The store room is not counted yet. The list below is the order of October 2026 from Sumaria. Count the store room to see what to order.')
    : (buy.length ? banner('warn', '<b>' + plural(buy.length, 'item', 'items') + ' to order.</b> Counted ' + dayName(e.date) + ' by ' + esc(e.byName || 'the office') + '.')
      : banner('ok', '<b>Nothing to order.</b> Counted ' + dayName(e.date) + ' by ' + esc(e.byName || 'the office') + '.'));
  var list = buy.length ? card(h3('To order') + '<ul class="palist">' + buy.map(function (r) { return '<li><b>' + paQty(r.need, r.u) + '</b> ' + esc(r.n) + '</li>'; }).join('') + '</ul>' +
    (st.open ? '<p class="small muted">' + plural(st.open, 'item is', 'items are') + ' not counted, so not in this order.</p>' : '')) : '';
  var old = e && eatAddDays(e.date, 35) < t ? banner('', 'The last count is more than a month old. Count again before the next order.') : '';
  return head + (v.saved ? banner('ok', 'Saved. Thank you.') : '') + top + old + list +
    btn('Count the store room', 'data-a="paCount"', 'primary block', 'check') +
    h2('Every item') + paTable(st) +
    '<p class="small muted">To order = to have each month − counted. The centres take their part from this store room, so count it before the monthly order.</p>' +
    btn('Change the list', 'data-a="paList"', 'block', 'pen');
};
A.paCount = function () { S.f = {}; paInit('count'); window.scrollTo(0, 0); render(); };
A.paList = function () { S.f = {}; paInit('list'); window.scrollTo(0, 0); render(); };
A.paView = function () { S.f = {}; paInit('view'); window.scrollTo(0, 0); render(); };
A.paAdd = function () { S.f.par.push({ g: 'Other', n: '', u: '', usual: '', have: '' }); render(); var el = document.getElementById('pan' + (S.f.par.length - 1)); if (el) el.focus(); };
A.paGroup = function (el) { var i = Number(el.id.slice(3)); if (S.f.par[i]) S.f.par[i].g = el.value; };
A.paSave = function () {
  var step = S.pa.step, bad = '', rows = [];
  S.f.par.forEach(function (r) {
    var n = eatText(r.n, 60); if (!n) return;
    if (String(r.usual).trim() && paNum(r.usual) == null) bad = n + ': the quantity to have is not a number.';
    if (String(r.have).trim() && paNum(r.have) == null) bad = n + ': the count is not a number.';
    rows.push({ g: r.g, n: n, u: eatText(r.u, 24), usual: paNum(r.usual), have: paNum(r.have) });
  });
  if (bad) { S.notice = bad; return render(); }
  if (!rows.length) { S.notice = 'The list is empty.'; return render(); }
  if (step === 'count' && !rows.some(function (r) { return r.have != null; })) { S.notice = 'Write at least one count.'; return render(); }
  /* the list changes the last count where it stands; a count is a new one, on today */
  var last = eatPantry(view(), todayStr()), date = step === 'list' && last ? last.date : todayStr();
  queue({ kind: 'entry', e: { type: 'pantry', centre: EAT_PANTRY_CENTRE, date: date, meal: '', data: { rows: rows, shop: 'Sumaria', remark: '' }, by: S.sess.nid || '', byName: myName() || 'Overview', at: nowIso() } });
  S.f = {}; paInit('view'); S.pa.saved = true; S.notice = ''; okSignal(); window.scrollTo(0, 0); render();
};
A.paOpen = function () { S.f = {}; paInit('view'); go('pantry'); };
