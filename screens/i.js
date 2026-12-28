SCREENS.before = function () {
  var db = view(), f = S.f, more = db.items.filter(function (it) { return f.rows.indexOf(it.id) < 0; });
  return backLink() + title('Quantities for today') + dayTitle() + skipNote('before') + (f.fromDraft ? banner('', 'You started this page earlier on this ' + devWord() + '. Finish it and tap Save.') : '') + helpFold('<p>Write the food taken out of the store and the fridge for the meals of today, in kg, bags or trays. For a half or a quarter, tap ½ or ¼.</p>' + (WIDE.matches ? '' : '<p>' + COOKED_HELP + '</p>')) +
    (othersOf(db, S.sess.centre, S.date).length ? banner('', 'Write all the food taken out today, also the food cooked here for ' + othersWords(db, S.sess.centre, S.date) + '.') : '') +
    cookedCard(db) +
    card(f.rows.length ? foodRowsHtml(f, false) : '<p class="muted">No food on the menu.</p>') +
    (more.length ? card(h3('Add another food') + '<div class="wrap">' + more.map(function (it) { return btn('+ ' + esc(it.name), 'data-a="addRow" data-id="' + it.id + '"'); }).join('') + '</div>') : '') +
    btn(peopleOpen() ? 'Save and count the portions' : 'Save', 'data-a="saveBefore"', 'primary block') +
    /* beta 1.58 (Mauro, Luigi 10/12: "an option to save and continue writing the information later"): what is written stays on this phone */
    btn('Finish later', 'data-a="beforeLater"', 'block') + small('Keeps what you wrote on this ' + devWord() + '. Come back to this page to finish and tap Save.') + skipBtn('before');
};
SCREENS.after = function () {
  var db = view(), c = S.sess.centre, b = eatGet(db, 'dbefore', c, S.date, '');
  if (!b) return backLink() + title('Leftovers') + dayTitle() + skipNote('after') + '<p>First save the quantities for today.</p>' + btn('Quantities for today', 'data-a="go" data-to="before"', 'primary block') + skipBtn('after');
  var din = dinnerPlanned(db, c, S.date);
  /* beta 1.7 (Daniela, 26/11): no quantities of food here, only the portions remained. The weekly count of the cold room stays in Weekly */
  return backLink() + title('Leftovers') + dayTitle() + skipNote('after') +
    /* beta 1.44 (Mauro, 3/12: "the leftovers page: many words, little clarity"): the number to write, then the day in four numbers
       (cooked, eaten, left, not accounted), the comment; the rest closed under its title */
    card(qRow('pr', 'Portions left at the end of the day', 'portions', S.f.q.pr, undefined, 1) + small(din != null ? 'After dinner (sapa): cooked and not served.' : 'After the last meal: cooked and not served.')) +
    '<div id="din">' + dayNumbers() + '</div>' + '<div data-keep>' + keepHint(db, c, S.date) + '</div>' +
    /* beta 1.39 (Giovanni, Nkwazi 2/12; Mauro: a space for comments): the comment of the day */
    dayNoteCard() + byFoodCard(db, b) +
    /* beta 1.34 (Michelle, Luigi 1/12): the portions given to eat today are not wasted */
    fold('gv', 'Portions given away', eatNum(S.f.q.gv) > 0 ? plural(Math.round(eatNum(S.f.q.gv)), 'portion', 'portions') : '', card(qRow('gv', 'Of these, given away today', 'portions', S.f.q.gv, undefined, 1) +
      small('Portions given to the children or the night guard, for example, count as eaten.')), true) +
    fold('food', 'Food a portion', '', '<div class="cyp-card" id="bal">' + balanceHtml() + '</div>', true) +
    btn('Save', 'data-a="saveAfter"', 'primary block') + skipBtn('after');
};
/* beta 1.32 (Mauro, 2/12: "a comment section in the leftovers, so they comment anything unusual at the end of the day, for example
   Nkwazi didn't have enough to feed 144 people and had no leftovers"): one comment for the day of the centre, saved with the leftovers */
/* beta 1.56 (handover of Maria Chiara, 14/12: "aiutare Gertrude a tenere porzioni per il venerdi"; Mauro: "perfetto"): one or two days before
   a day of the week that is a quarter above the other days (two counts at least), a reminder to keep the portions left */
var KEEP = { k: '', v: '' };
function keepHint(db, c, d) {
  var key = c + '|' + d + '|' + db.entries.length; if (KEEP.k === key) return KEEP.v;
  var list = eatUsualDays(db, c, eatAddDays(d, 1)), out = '';
  for (var i = 1; i <= 2 && !out; i++) {
    var day = eatAddDays(d, i), us = eatUsual(list, day), hol = !!eatHoliday(day), w = eatWeekday(day);
    var rest = list.filter(function (x) { return x.hol === hol && x.wd !== w; }).slice(-20).map(function (x) { return x.n; });
    if (!us || !us.wd || us.days < 2 || rest.length < 3) continue;
    var m = rest.reduce(function (s, x) { return s + x; }, 0) / rest.length;
    if (us.n >= 1.25 * m) out = banner('', '<b>' + WDFULL[w] + ' is a full day here</b>: about ' + nf(us.n) + ' portions, about ' + nf(m) + ' on the other days. Keep the portions left for ' + WDFULL[w] + '.');
  }
  KEEP = { k: key, v: out }; return out;
}
var WDFULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function dayNoteCard() {
  return card(field('Something unusual today, and why', 'dn', '<textarea id="dn" class="cyp-input" data-f="dn" maxlength="600" rows="3" placeholder="For example: not counted, the staff told me; the food was not enough for everyone…">' + esc(S.f.dn || '') + '</textarea>') +
    small('The office reads it with the numbers of the day.') +
    /* beta 1.56 (Mauro, 14/12: "variante leggera", no new button): who writes the Daily ticks it for the head cook; Mulenga decides */
    choice('', [{ l: 'The kitchen asks for a change', on: !!S.f.ask, at: 'data-a="dnAsk"' }], { many: true, aria: 'The kitchen asks for a change' }) +
    (S.f.ask ? small('Write what the kitchen asks, such as more or less of a food or another day, so the office sees it and Mulenga decides.') : ''));
}
function dayNoteAsk(db, c, d) { var n = eatGet(db, 'dnote', c, d, ''); return !!(n && n.data && n.data.t && n.data.ask); }
function dayNoteText(db, c, d) { var n = eatGet(db, 'dnote', c, d, ''); return n && n.data && n.data.t ? n.data.t : ''; }
/* saved only when it changed; an empty box takes a comment out */
function saveDayNote() {
  if (!S.f || S.f.dn == null) return;
  var t = String(S.f.dn).replace(/\s+/g, ' ').trim(), had = eatGet(view(), 'dnote', S.sess.centre, S.date, '');
  var ask = !!S.f.ask && !!t, same = t === dayNoteText(view(), S.sess.centre, S.date);
  if ((same && ask === dayNoteAsk(view(), S.sess.centre, S.date)) || (!t && !had)) return;
  /* the same words and the same request keep "answered"; new words ask again */
  var dn = { t: t }; if (ask) { dn.ask = true; if (same && had && had.data.ans) dn.ans = true; }
  saveEntry('dnote', '', dn);
}
/* beta 1.12 (Letizia, 26/11: "the person encoding has to have the option to encode each meal quantity in portions: ex: 10 nshima, 6 fish, 30 pork"):
   the portions remained of each food, when the foods did not remain the same. A food left empty follows the portions remained */
function foodWord(it) { return it.id === 'mm' ? 'Nshima' : it.name; }
/* the portions remained of each food, in words: nshima 10, fish 6, vegetables 3 */
function remFText(db, u, c, d) {
  if (!u.remF) return '';
  var dm = eatDayMenu(db, c || (S.sess ? S.sess.centre : ''), d || S.date), oth = (dm.meals.Lunch && dm.meals.Lunch.other) || (dm.meals.Dinner && dm.meals.Dinner.other) || 'other';
  return db.items.filter(function (it) { return u.remF[it.id] != null; }).map(function (it) { return esc(foodWord(it).toLowerCase()) + ' ' + u.remF[it.id]; })
    .concat(u.remF[EAT_OTHER] != null ? [esc(oth.toLowerCase()) + ' ' + u.remF[EAT_OTHER]] : []).join(', ');
}
/* beta 1.14 (Mauro, 27/11: at Luigi the quantities were "Not counted" and the option was not there): the foods of the menu of the day
   (nshima, proteins, Other) and the foods written in the quantities. The portions remained are counted even without the quantities */
function leftFoods(db, b) {
  var ids = [], dm = eatDayMenu(db, S.sess.centre, S.date), oth = '';
  function add(id) { var it = eatItem(db, id); if (it && it.stock !== false && ids.indexOf(id) < 0) ids.push(id); }
  ['Breakfast', 'Lunch', 'Dinner'].forEach(function (m) { var x = dm.meals[m]; if (!x || m === 'Breakfast') return; if (x.mm) add('mm'); (x.relish || []).forEach(add); if (x.other && !oth) oth = x.other; });
  for (var k in (b.data.q || {})) if (k !== 'pcs' && b.data.q[k] != null && !(b.data.nc && b.data.nc[k])) add(k);
  var its = db.items.filter(function (it) { return ids.indexOf(it.id) >= 0; });
  if (oth) its.push({ id: EAT_OTHER, name: oth.replace(/^./, function (ch) { return ch.toUpperCase(); }) });
  return its;
}
function byFoodCard(db, b) {
  var its = leftFoods(db, b); if (its.length < 2) return '';
  return card(choice('', [{ l: 'The foods left were not the same, so write each food', on: !!S.f.byFood, at: 'data-a="byFood"' }], { many: true, aria: 'Portions remained of each food' }) +
    (S.f.byFood ? its.map(function (it) { return qRow('pf_' + it.id, foodWord(it), 'portions', S.f.q['pf_' + it.id], undefined, 1).replace('placeholder="0"', 'placeholder="' + (eatNum(S.f.q.pr) == null ? 0 : Math.round(eatNum(S.f.q.pr))) + '"'); }).join('') +
      small('Example: 10 nshima, 6 fish, 30 pork. An empty food (grey) takes the portions remained above.') : ''));
}
/* the portions remained of each food as they would be saved, or null */
function afterPrf() {
  var db = view(), b = eatGet(db, 'dbefore', S.sess.centre, S.date, ''), out = {}, any = false; if (!S.f.byFood || !b) return null;
  leftFoods(db, b).forEach(function (it) { var v = eatNum(S.f.q['pf_' + it.id]); if (v != null && v >= 0) { out[it.id] = Math.round(v); any = true; } });
  return any ? out : null;
}
/* the portions remained when only the foods are written: the nshima, or the food with the most */
function afterPr() {
  var pr = eatNum(S.f.q.pr), prf = afterPrf(); if (pr != null || !prf) return pr;
  if (prf.mm != null) return prf.mm; var mx = 0; for (var k in prf) if (prf[k] > mx) mx = prf[k]; return mx;
}
/* Minsundu: the dinner of the menu of the week, or null where there is no dinner from the plan */
function dinnerPlanned(db, c, d) {
  if (fixedMeals().indexOf('Dinner') < 0 || eatDinLeft(db, c)) return null;
  var pf = planOrFixed(db, c, d, 'Dinner'); return pf[0] == null ? null : pf[0];
}
/* Daniela, 26/11: "for Minsundu please spotlight with a nice visual the portions counted for the dinner" */
/* the balance of the day while the portions are written: the day as it would be saved */
function afterUse() {
  var db = view(), c = S.sess.centre, pr = afterPr(), prf = afterPrf();
  if (pr == null) return eatDayUse(db, c, S.date);
  var fake = { type: 'dafter', centre: c, date: S.date, meal: '', key: eatKey('dafter', c, S.date, ''), data: { pr: Math.max(0, Math.round(pr)), q: {}, nc: {}, u: {}, when: 'end' } };
  if (prf) fake.data.prf = prf; var gv0 = eatNum(S.f.q.gv); if (gv0 > 0) fake.data.gv = Math.round(gv0);
  return eatDayUse({ rev: db.rev, settings: db.settings, names: db.names, centres: db.centres, items: db.items, entries: db.entries.concat([fake]) }, c, S.date);
}
/* the eaten portions in short words: "lunch 104 + 56 dinner (sapa)" */
function eatenWords(db, c, u) {
  var w = ateWords(db, c, S.date, u).replace(/ in the menu of the week| written on the day/g, ''), cm = countMeals();
  return cm.length === 1 ? w.replace(/^(\d+) counted/, cm[0].toLowerCase() + ' $1') : w;
}
/* beta 1.44: the day in four numbers, the same words everywhere */
function dayNumbers() {
  var db = view(), c = S.sess.centre, u = afterUse(), ua = eatUnacc(u), row = function (l, v, sub, cls) { return '<div class="daynum__r' + (cls ? ' ' + cls : '') + '"><span class="daynum__l">' + l + (sub ? '<span class="daynum__s">' + sub + '</span>' : '') + '</span><span class="daynum__v num">' + v + '</span></div>'; };
  return card(h3('The day in numbers') + '<div class="daynum">' +
    row('Cooked', u.cookedP != null ? u.cookedP : '–', u.cookedP != null ? '' : 'Write it in Quantities') +
    row('Eaten', u.base != null ? u.base : '–', u.base ? eatenWords(db, c, u) : '') +
    row('Left', u.remained != null ? u.leftPortions : '–', u.remained == null ? 'Write it above' : '') +
    row('Not accounted', ua == null ? '–' : ua, ua == null ? '' : (ua === 0 ? tag('ok', 'All accounted for') : (ua > 0 ? tag('warn', plural(ua, 'portion is', 'portions are') + ' missing') : tag('warn', 'One of these numbers is wrong'))), 'daynum__r--tot') +
    '</div>', 'data-daynum');
}
function balanceHtml() {
  var db = view(), c = S.sess.centre, b = eatGet(db, 'dbefore', c, S.date, ''); if (!b) return '';
  var u = afterUse();
  if (u.remained == null) return small('Write the portions left to see the food a portion and the food left.');
  var rows = [];
  db.items.forEach(function (it) {
    if (u.used[it.id] === undefined) return;
    var own = u.base && eatBaseOf(u, it.id) !== u.base ? eatBaseOf(u, it.id) : 0;
    var a = u.used[it.id] != null && u.portions ? (b.data.q[it.id] != null ? (own ? u.used[it.id] / own : (u.used[it.id] + (u.left[it.id] || 0)) / u.portions) : null) : null;
    var pt = it.id === 'chk' && u.pieces != null && u.portions ? fmt(own ? u.pieces / own : (u.pieces + (u.leftPieces || 0)) / u.portions) + ' pieces' : perTxt(it, a).replace(' a portion', '');
    if (own) pt += ' (' + own + ' portions with ' + esc(it.name.toLowerCase()) + ')';
    var lw = u.left[it.id] == null ? 'Not counted' : (it.id === 'chk' && u.leftPieces != null ? fmt(u.leftPieces) + ' pieces' : fmt(u.left[it.id]) + ' ' + esc(it.use));
    rows.push([esc(it.name), u.used[it.id] == null ? 'Not counted' : pt, lw]);
  });
  return table([['Food'], ['A portion'], ['Left', 1]], rows) + (u.portions ? '' : small('Count the portions served today to see the food a portion.'));
}
function pb0(f, b, au, back) { if (f.nc.pcs) return null; return au === 'portion' ? back : eatNum(f.q.pcs); }

/* beta 1.9 (Mauro, 26/11): the portions cooked today, when the quantities are not known (fish without a scale) and as a check against the
   menu of the week: all its meals (dinner too) and the places cooked for here (Ukubalula). More or fewer than the plan: the cook writes why */
function planPortions(db, c, d) {
  var pd = eatPlanDay(db, c, d); if (!pd) return null;
  var tot = 0, w = [], k; for (k in (pd.p || {})) if (pd.p[k]) { tot += pd.p[k]; w.push(pd.p[k] + ' ' + (k === 'Dinner' ? 'dinner (sapa)' : k.toLowerCase())); }
  for (k in (pd.o || {})) if (pd.o[k]) { tot += pd.o[k]; w.push(pd.o[k] + ' for ' + shown(k)); }
  return tot ? { tot: tot, words: w.join(' + ') } : null;
}
/* beta 1.10 (Daniela, 26/11: "today we eat pork, but there are pieces of chicken for who does not eat pork"): the portions that had each food.
   Only with two foods or more on the day; a food left empty was eaten by all the portions */
function ppCard(db) {
  var ids = S.f.rows.filter(function (id) { var it = eatItem(db, id); return it && it.relish; });
  if (ids.length < 2) return '';
  return card(h3('Different foods for some people') + '<p class="small muted">Some had one food and some another (pork, and chicken for who does not eat pork). Write the portions of each food. Leave empty a food that every portion had.</p>' +
    ids.map(function (id) { return qRow('pp_' + id, 'Portions with ' + eatItem(db, id).name.toLowerCase(), 'portions', S.f.q['pp_' + id], undefined, 1); }).join(''));
}
var COOKED_HELP = 'Count every portion cooked today, for every meal, the supper, the kitchen staff and the food cooked for others. When the cook does not know the exact number, write the number the cook expects and tick An estimate.';
/* beta 1.58 (Giovanni, Minsundu 11 and 14/12: "Chris doesn't know how many portions to cook", "doesn't have a precise number of people
   expected at lunch", "140: an estimated number"): the portions usually eaten on this day of the week, a button to take that number,
   and a tick for a number that is an estimate (shown as such to the office) */
var USUAL = { k: '', v: null };
function usualHere(db, c, d) {
  var key = c + '|' + d + '|' + db.entries.length; if (USUAL.k !== key) USUAL = { k: key, v: eatUsual(eatUsualDays(db, c, d), d) };
  return USUAL.v;
}
function usualLine(db) {
  var us = usualHere(db, S.sess.centre, S.date); if (!us) return '';
  var n = Math.round(us.n), wd = WDFULL[eatWeekday(S.date)], when = us.wd ? 'on ' + wd + 's' : 'a day';
  var last = us.days === 1 ? (us.wd ? 'last ' + wd : 'the last day counted') : 'the last ' + us.days + ' ' + (us.wd ? wd + 's' : 'days counted');
  return '<div class="usual"><p class="small">Usually eaten here ' + when + (eatHoliday(S.date) ? ' in the holidays' : '') + ': <b>about ' + n + ' portions</b> (' + last + ', every meal).</p>' +
    (eatNum(S.f.q.pc) === n ? '' : btn('Cook for ' + n, 'data-a="pcUse" data-n="' + n + '"', 'small')) + '</div>';
}
function cookedCard(db) {
  return card(h3('Portions cooked today') + (WIDE.matches ? '<p class="small muted">' + COOKED_HELP + '</p>' : '') +
    '<div id="pcu">' + usualLine(db) + '</div>' + qRow('pc', 'Portions cooked', 'portions', S.f.q.pc, undefined, 1) +
    choice('', [{ l: 'An estimate', on: !!S.f.pce, at: 'data-a="pcEst"' }], { many: true, aria: 'The number of portions cooked is an estimate' }) +
    '<div id="pcm">' + cookedMatch(db) + '</div>');
}
/* beta 1.61 (comment of Giovanni, 17/12, Minsundu: "Small pieces"; Mauro 20/12: 350 portions cut from 39 kg of pork; eggs "tra 1 uovo e 1 uovo e
   mezzo"): with the portions cooked and the protein taken out written, the protein a portion against the reference (pork 180 g, a chicken in 8
   pieces, 1 egg), before the kitchen cuts it. Beta 1.63 (Mauro 20/12: "subito visibile a chi encoda, non sopra, bensi sotto al numero dei
   polli"): a coloured line right under the last of pork, chicken and eggs (`mck`), no longer under the portions cooked */
function meatCheck(db) {
  var n = eatNum(S.f.q.pc), refP = 0, parts = [], one = null;
  ['prk', 'chk', 'egg'].forEach(function (id) {
    var it = eatItem(db, id), q = eatNum(S.f.q[id]), u = (S.f.u || {})[id]; if (!it || !(q > 0) || u === 'portion' || u === 'alt') return;
    var c = eatConv(it, q, u || 'unit'), size = eatRefSize(db, id, S.date); if (c.unit == null || !(size > 0)) return;
    refP += c.unit / size; one = parts.length ? null : { id: id, it: it, unit: c.unit, size: size };
    parts.push(id === 'egg' ? nf(c.unit * it.per) + ' eggs' : (it.unit === 'kg' ? fmt(c.unit) + ' kg of ' + it.name.toLowerCase() : qtyUnit(c.unit, it.unit)));
  });
  if (!parts.length) return '';
  if (!(n > 0)) return '<p class="small muted">Write the portions cooked today, at the top of the page, to check the size of a portion.</p>';
  var r = refP / n, enough = Math.floor(refP), what = parts.join(' and ') + ' for ' + plural(n, 'portion', 'portions'), per;
  if (one && one.id === 'prk') per = ': ' + Math.round(one.unit * 1000 / n) + ' g a portion. The reference is ' + Math.round(one.size * 1000) + ' g';
  else if (one && one.id === 'egg') per = ': ' + fmt(Math.round(one.unit * one.it.per / n * 10) / 10) + ' eggs a portion. The reference is 1 to 1.5 eggs';
  else if (one && one.id === 'chk') per = ': ' + fmt(Math.round(one.unit / one.size / n * 10) / 10) + ' pieces a portion. The reference is 1 piece, a chicken in ' + Math.round(1 / one.size);
  else per = ': enough for ' + nf(enough) + ' portions at the reference';
  if (r >= 0.9) return banner('ok', '<b>Protein: enough.</b> ' + esc(what + per) + '.');
  return banner(r <= 0.7 ? 'danger' : 'warn', '<b>Small portions.</b> ' + esc(what + per) + '. This is enough for about ' + nf(enough) + ' portions. Tell the cooks the size of a portion, or cook fewer portions.', 'alert');
}
function cookedMatch(db) {
  var pp = planPortions(db, S.sess.centre, S.date), n = eatNum(S.f.q.pc), mc = '';
  if (!pp) return small('No menu of the week for today.') + mc;
  var line = 'Menu of the week: ' + plural(pp.tot, 'portion', 'portions') + ' (' + esc(pp.words) + ').';
  if (n == null) return small(line);
  var d = Math.round(n) - pp.tot;
  if (!d) return small(line) + '<p>' + tag('ok', 'Matches the menu of the week') + '</p>' + mc;
  return small(line) + '<p>' + tag('warn', Math.abs(d) + (d > 0 ? ' more' : ' fewer') + ' than the menu of the week') + '</p>' + mc +
    field(d > 0 ? 'Reason for more portions than the menu of the week' : 'Reason for fewer portions than the menu of the week', 'pcw', '<input id="pcw" class="cyp-input" type="text" maxlength="300" data-f="pcw" value="' + esc(S.f.pcw || '') + '">');
}
/* ---------- delivery notes: one person copies the Self Reliance notes once a week ---------- */
function noteItems(db, q) { var p = []; db.items.forEach(function (it) { if (q[it.id] != null) p.push(it.name + ' ' + fmt(q[it.id]) + ' ' + it.unit); }); return p.join(' · '); }
function gapsText(gaps) { return gaps.map(function (g) { return g.from === g.to ? g.from : g.from + ' to ' + g.to; }).join(', '); }
