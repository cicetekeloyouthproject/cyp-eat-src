/* ===== beta 1.72 (Mauro, 2/1/2027: "voglio integrazione e coordinamento tra fin e eat, auto updates"): the requests of CYP FIN =====
   A delivery note is the order of the canteen, and CYP FIN takes the quantities of a request from the notes. Here the office reads how far that
   request is, month by month. A card in To decide only when a request asks for more than the notes: fewer is normal, the rest goes in the next one. */
S.fin = KV.get('fin', null);
function finLoad(force) {
  if (!S.sess || S.sess.mode !== 'admin' || !S.cfg || S.finBusy || (!force && S.finAt && Date.now() - S.finAt < 120000)) return;
  S.finBusy = true;
  post({ action: 'fin', mode: S.sess.mode, cred: S.sess.cred }, 30000).then(function (res) {
    S.finBusy = false; S.finAt = Date.now();
    if (!res || !res.ok || !res.fin) return;   /* an old script, or CYP FIN cannot be read now: what is on this device stays */
    var was = JSON.stringify(S.fin); S.fin = res.fin; KV.set('fin', S.fin);
    if (was !== JSON.stringify(S.fin) && (S.scr === 'home' || S.scr === 'deliveries')) bgRender();
  })['catch'](function () { S.finBusy = false; S.finAt = Date.now(); });
}
/* the words of CYP FIN for the state of a request */
var FINST = { 'Review': ['warn', 'Waiting for the review'], 'Waiting': ['warn', 'Waiting for the Director'], 'To revise': ['warn', 'To revise'], 'Approved': ['ok', 'Approved'], 'Next week': ['warn', 'Moved to next week'], 'Paid': ['ok', 'Paid'] };
function finMonth(ym) { return MONTHS[Number(ym.slice(5)) - 1] + ' ' + ym.slice(0, 4); }
function finK(n) { return 'K ' + String(Math.round(n * 100) / 100).replace(/\B(?=(\d{3})+(?!\d))/, ','); }
function finState(x) { var s = FINST[x.st] || ['', esc(x.st)]; return tag(s[0], s[1] + (x.paid ? ' ' + dmy(x.paid).slice(0, 5) : '')); }
function finCard(db) {
  finLoad();
  if (!S.fin) return '';
  var ms = eatFinCheck(db, S.fin, todayStr()); if (!ms.length) return '';
  var over = ms.some(function (m) { return m.rows.some(function (r) { return r.over; }); });
  return fold('fin', 'Requests in CYP FIN', over ? tag('warn', 'To check') : S.fin.length ? '' : 'none yet',
    ms.map(function (m) {
      var rs = [], by = {};
      m.rows.forEach(function (r) { r.reqs.forEach(function (x) { if (!by[x.no]) rs.push(by[x.no] = { no: x.no, st: x.st, paid: x.paid, amount: 0 }); by[x.no].amount += x.amount; }); });
      rs.sort(function (x, y) { return x.no < y.no ? -1 : 1; });
      return '<div class="finm">' + h3(finMonth(m.ym)) + card(table([['Food'], ['Delivery notes', 1], ['Requested', 1]], m.rows.map(function (r) {
        var it = eatItem(db, r.id), own = it.unit.toLowerCase().indexOf(it.name.toLowerCase().slice(0, 4)) === 0;
        return ['<b>' + esc(it.name) + '</b>' + (own ? '' : ' <span class="small muted">' + esc(it.unit) + '</span>'), fmt(r.q), r.reqs.length ? '<b>' + fmt(r.asked) + '</b>' + (r.over ? tag('danger', fmt(r.over) + ' too many') : r.left ? tag('', fmt(r.left) + ' left') : '') : '-'];
      }), null, { dense: true }) + (rs.length ? '<ul class="finreq">' + rs.map(function (x) { return '<li><b>' + esc(x.no) + '</b><span>' + finK(x.amount) + '</span>' + finState(x) + '</li>'; }).join('') + '</ul>' : m.open ? '' : small('Not requested yet.'))) + '</div>';
    }).join(''), true);
}
function finTodo(db, t) {
  if (!S.fin) return [];
  var out = [];
  eatFinCheck(db, S.fin, t).forEach(function (m) { m.rows.forEach(function (r) {
    if (!r.over) return; var it = eatItem(db, r.id);
    out.push([1, null, tag('warn', 'CYP FIN'), finMonth(m.ym) + ', ' + it.name.toLowerCase() + ': ' + esc(qtyUnit(r.asked, it.unit)) + ' requested in CYP FIN (' + r.reqs.map(function (x) { return esc(x.no); }).join(', ') + '), ' + esc(qtyUnit(r.q, it.unit)) + ' on the delivery notes.', 'Check the delivery notes of the month, then the request.', 'data-a="finOpen"']);
  }); });
  return out;
}
A.finOpen = function () { go('deliveries'); S.fo = { fin: true }; render(); var b = document.querySelector('[data-fold="fin"]'); if (b) b.scrollIntoView({ block: 'start' }); };
