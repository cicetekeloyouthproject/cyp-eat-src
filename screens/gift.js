/* ===== beta 1.66: donations (Mauro, 21/12: bread and breakfast meal given to a canteen, "per essere accountable"). Written by the office
   and by the Deliveries access (Mauro's choice, 21/12). A donation is a note with no number of the booklet (eatIsGift in core.js):
   the foods of the app count in the food of the canteen; the other things are kept as written. ===== */
function giftOtherRows(f) {
  return (f.other || []).map(function (o, i) {
    return '<div class="giftline" role="group" aria-label="' + L('Thing') + ' ' + (i + 1) + '">' +
      field(L('What'), 'go' + i + 'n', '<input id="go' + i + 'n" class="cyp-input" type="text" autocomplete="off" data-go="' + i + '|name" value="' + esc(o.name || '') + '">') +
      '<div class="two">' + field(L('How many'), 'go' + i + 'q', '<input id="go' + i + 'q" class="cyp-input num" type="text" inputmode="decimal" autocomplete="off" data-go="' + i + '|n" value="' + esc(o.n == null ? '' : String(o.n)) + '">') +
      field(L('Unit'), 'go' + i + 'u', '<input id="go' + i + 'u" class="cyp-input" type="text" autocomplete="off" data-go="' + i + '|unit" value="' + esc(o.unit || '') + '">', L('bags, kg, loaves…')) + '</div>' +
      (f.other.length > 1 ? btn(L('Remove this line'), 'data-a="giftLineOff" data-i="' + i + '"') : '') + '</div>';
  }).join('');
}
SCREENS.gift = function () {
  var db = view(), f = S.f, t = todayStr(), dl = S.sess.mode === 'delivery', pl = places(db), stock = db.items.filter(function (it) { return it.stock; });
  var photo = f.photoBusy ? '<p role="status">' + ic('sync') + L('Sending the photo…') + '</p>'
    : (f.photo ? '<p>' + tag('ok', L('Photo saved')) + ' <a class="cyp-btn" target="_blank" rel="noopener" href="https://drive.google.com/file/d/' + esc(f.photo) + '/view">' + ic('camera') + L('See the photo') + '</a></p>' : '') +
      (f.photoErr ? banner('warn', esc(f.photoErr)) : '');
  return (dl ? backBtn(S.giftFrom === 'deliver' ? 'deliver' : 'snap', L('Back')) : backBtn('deliveries', L('Delivery notes'))) +
    title(f.orig ? L('Donation') : L('New donation')) +
    '<p class="muted">' + L('Food or things given to a canteen, not bought. It stays written, with who gave it and who received it.') + '</p>' +
    card(field(L('Given by'), 'ggv', '<input id="ggv" class="cyp-input" type="text" autocomplete="off" data-f="gift" value="' + esc(f.gift) + '"' + (f.orig ? '' : ' data-focus') + '>', L('A person, a shop, a parish…')) +
      field(L('Day it arrived'), 'gdt', '<input id="gdt" class="cyp-input" type="date" max="' + t + '" data-f="date" value="' + esc(f.date) + '">') +
      (pl.length > 3 ? selectField(L('Given to'), 'gcen', (f.centre ? [] : [['', L('Choose')]]).concat(pl.map(function (c) { return [c.id, shown(c.name)]; })), f.centre, 'giftCentreSel')
        : choice(L('Given to'), pl.map(function (c) { return { l: esc(shown(c.name)), on: c.id === f.centre, at: 'data-a="giftCentre" data-id="' + c.id + '"' }; }), { name: 'gcen' }))) +
    /* on a phone the page stays short: bread first (the donation that comes most), the other foods of the app one tap away */
    card(h3(L('Food the app counts')) + small(L('It goes in the food of the canteen, like a delivery note.')) +
      stock.filter(function (it) { return f.rows.indexOf(it.id) >= 0; }).map(function (it) { return qRow(it.id, foodName(it), it.unit, f.q[it.id], undefined, stepOf(it.unit)); }).join('') +
      (stock.some(function (it) { return f.rows.indexOf(it.id) < 0; }) ? selectField(L('Another food of the app'), 'gadd', [['', L('Choose')]].concat(stock.filter(function (it) { return f.rows.indexOf(it.id) < 0; }).map(function (it) { return [it.id, foodName(it) + ' (' + it.unit + ')']; })), '', 'giftFood') : '')) +
    card(h3(L('Other things')) + small(L('Anything else: breakfast meal, rice, oil, soap. Written as it is.')) + giftOtherRows(f) + btn(L('Add a line'), 'data-a="giftLine"', '', 'plus')) +
    card(h3(L('Photo')) + small(L('Of the food, or of a paper of the donor. Not needed.')) + photo +
      (f.photoBusy ? '' : '<label class="cyp-btn cyp-btn--block cam" for="cam">' + ic('camera') + (f.photo ? L('Take another photo') : L('Take a photo')) + '</label><label class="cyp-btn cyp-btn--block" for="gal">' + ic('gallery') + L('Choose a photo from the gallery') + '</label>')) +
    card(field(L('Remark'), 'grm', '<input id="grm" class="cyp-input" type="text" data-f="remark" value="' + esc(f.remark) + '">', L('12 loaves of sliced bread, for the breakfast…')) +
      field(L('Received by'), 'grc', '<input id="grc" class="cyp-input" type="text" data-f="recv" value="' + esc(f.recv) + '">')) +
    btn(L('Save the donation'), 'data-a="giftSave"' + (f.photoBusy ? ' disabled' : ''), 'primary block') +
    (f.orig ? btn(L('Remove this donation'), 'data-a="giftOff"', 'danger') : '');
};
/* one line of a donation in a list: who gave it, the place, the day, what */
function giftWhat(db, e, centre) {
  var p = [], q = centre ? eatNoteQ(e, centre) : e.data.q || {}, nt = noteItems(db, q); if (nt) p.push(nt);
  if (!centre || e.centre === centre) (e.data.other || []).forEach(function (o) { p.push(o.name + ' ' + fmt(o.n) + (o.unit ? ' ' + o.unit : '')); });
  return p.join(' · ');
}
function giftRow(db, e, centre) {
  return linkRow('gift', L('Donation') + ' · ' + esc(e.data.gift) + ' · ' + dayName(e.date) + (centre ? '' : ' · ' + esc(centreName(e.centre))),
    esc(giftWhat(db, e, centre)) + (e.data.recv ? ' · ' + L('received by') + ' ' + esc(e.data.recv) : '') + (e.data.photo ? ' · ' + L('photo') : '') + (e.data.remark ? ' · ' + esc(e.data.remark) : ''),
    'data-a="giftOpen" data-g="' + esc(e.data.gid) + '"');
}
/* the office: every donation, the last first (in Deliveries) */
function giftsCard(db) {
  var gs = eatGifts(db, '', ''); if (!gs.length) return '';
  return fold('gifts', 'Donations', plural(gs.length, 'donation', 'donations') + ', last on ' + dayName(gs[0].date),
    card(small('Every donation saved, the last first. Its foods of the app are in the food of the canteen; the other things are only written. The Excel has them in the sheet Donations.') +
      list(gs.slice(0, 40).map(function (e) { return giftRow(db, e, ''); }).join('')) + (gs.length > 40 ? small('The Excel has all ' + gs.length + '.') : '')), true);
}
function giftId() { var a = 'abcdefghijklmnopqrstuvwxyz0123456789', t = ''; for (var i = 0; i < 12; i++) t += a.charAt(Math.floor(Math.random() * a.length)); return t; }
function giftInit() {
  var db = view(), g = S.giftG ? eatGift(db, S.giftG) : null;
  S.f = g ? { orig: g.data.gid, gid: g.data.gid, gift: g.data.gift || '', date: g.date, centre: g.centre, q: JSON.parse(JSON.stringify(g.data.q || {})), nc: {},
      other: JSON.parse(JSON.stringify(g.data.other || [])), remark: g.data.remark || '', recv: g.data.recv || '', photo: g.data.photo || '' }
    : { orig: '', gid: giftId(), gift: '', date: todayStr(), centre: '', q: {}, nc: {}, other: [], remark: '', recv: '', photo: '' };
  if (!S.f.other.length) S.f.other.push({ name: '', n: '', unit: '' });
  S.f.rows = ['brd']; for (var k in S.f.q) if (S.f.rows.indexOf(k) < 0) S.f.rows.push(k);
}
A.giftNew = function () { S.giftG = ''; S.giftFrom = S.scr; go('gift'); };
A.giftOpen = function (el) { S.giftG = el.getAttribute('data-g'); S.giftFrom = S.scr; go('gift'); };
A.giftCentre = function (el) { S.f.centre = el.getAttribute('data-id'); S.keepScroll = true; render(); };
A.giftCentreSel = function (el) { S.f.centre = el.value; S.keepScroll = true; render(); };
A.giftFood = function (el) { if (el.value && S.f.rows.indexOf(el.value) < 0) S.f.rows.push(el.value); S.keepScroll = true; render(); var x = document.getElementById('q_' + el.value); if (x) try { x.focus({ preventScroll: true }); } catch (e) {} };
A.giftLine = function () { S.f.other.push({ name: '', n: '', unit: '' }); S.keepScroll = true; render(); var x = document.getElementById('go' + (S.f.other.length - 1) + 'n'); if (x) try { x.focus({ preventScroll: true }); } catch (e) {} };
A.giftLineOff = function (el) { S.f.other.splice(Number(el.getAttribute('data-i')), 1); S.keepScroll = true; render(); };
A.giftPhoto = function (el) {
  var file = el.files && el.files[0]; if (!file) return;
  var f = S.f; f.photoBusy = true; f.photoErr = ''; S.camOpen = 0; S.keepScroll = true; render();
  shrinkPhoto(file, function (url) {
    try { el.value = ''; } catch (e) {}
    function fail(m) { f.photoBusy = false; f.photoErr = m; S.keepScroll = true; render(); }
    if (!url) return fail(L('This photo cannot be opened, so take it again.'));
    if (!navigator.onLine) return fail(L('The photo needs internet. Save the donation without it, or try again with internet.'));
    post({ action: 'gift_photo', mode: S.sess.mode, cred: S.sess.cred, image: url.split(',')[1] }, 120000).then(function (res) {
      if (!res || !res.ok || !res.photo) return fail(L('The photo was not sent. Save the donation without it, or try again.'));
      f.photoBusy = false; f.photo = res.photo; f.photoErr = ''; S.keepScroll = true; render();
    }, function () { fail(L('The photo was not sent. Save the donation without it, or try again.')); });
  });
};
function giftData(f, off) {
  var q = {}; for (var k in f.q) { var n = eatNum(f.q[k]); if (n != null && n > 0) q[k] = n; }
  var other = (f.other || []).map(function (o) { return { name: String(o.name || '').replace(/\s+/g, ' ').trim(), n: eatNum(o.n), unit: String(o.unit || '').replace(/\s+/g, ' ').trim() }; });
  return { gift: String(f.gift || '').replace(/\s+/g, ' ').trim(), gid: f.gid, q: q, other: other.filter(function (o) { return o.name && o.n > 0; }), remark: (f.remark || '').trim(), recv: (f.recv || '').trim(), photo: f.photo || '', off: !!off, half: other.filter(function (o) { return (o.name && !(o.n > 0)) || (!o.name && o.n > 0); }) };
}
A.giftSave = function () {
  var f = S.f, db = view(), dl = S.sess.mode === 'delivery', d = giftData(f);
  function bad(m) { S.notice = m; if (dl) errSignal(); return render(); }
  if (!d.gift) return bad(L('Write who gave it.'));
  if (!eatIsDate(f.date) || f.date > todayStr()) return bad(L('The day cannot be after today.'));
  if (!eatCentre(db, f.centre)) return bad(L('Choose the canteen it was given to.'));
  var notNum = view().items.filter(function (it) { var v = f.q[it.id]; return v != null && String(v).trim() !== '' && eatNum(v) == null; }).map(function (it) { return it.name; });
  if (notNum.length) return bad(L('Write a number for') + ' ' + notNum.join(', ') + '.');
  if (d.half.length) return bad(L('Each other thing needs what it is and how many.'));
  if (!Object.keys(d.q).length && !d.other.length) return bad(L('Write at least one food or one other thing.'));
  delete d.half; queueNote(f.centre, f.date, d);
  if (dl) okSignal();
  var msg = L('Donation saved') + ': ' + d.gift + '.';
  if (dl) { S.dv = { step: 'start' }; go(S.giftFrom === 'deliver' ? 'deliver' : 'snap'); }
  else { S.week = eatMonday(f.date); go('deliveries'); S.fo.gifts = true; }
  S.good = msg; render();
};
A.giftOff = function () {
  openModal(function () {
    return sheet('offt', L('Remove this donation?'), '<p>' + L('It leaves the app and its food leaves the count of the canteen. The office can bring it back from Removed notes.') + '</p>',
      '<div class="two">' + btn(L('Keep it'), 'data-a="modalClose"') + btn(L('Yes, remove it'), 'data-a="giftOffDo"', 'danger') + '</div>'); });
};
A.giftOffDo = function () {
  closeModal();
  var g = eatGift(view(), S.f.orig); if (!g) return;
  var d = JSON.parse(JSON.stringify(g.data)); d.off = true; queueNote(g.centre, g.date, d);
  if (S.sess.mode === 'delivery') { S.dv = { step: 'start' }; go(S.giftFrom === 'deliver' ? 'deliver' : 'snap'); } else go('deliveries');
  S.good = L('Donation removed') + ': ' + g.data.gift + '.'; render();
};
