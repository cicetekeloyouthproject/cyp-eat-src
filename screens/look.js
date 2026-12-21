/* ================= beta 1.65: the look of CYP EDU 1.65 (Mauro, 21/12: "is this aesthetic also available for cyp fin? and cyp eat?" "yes please")
   One light bar; the account menu on the initials (name, place, version, Change access); "Saved" in sight for a moment after a save,
   Sending, Slow, Not sent and Offline stay; on a computer a small Back arrow left of the logo; the Back of a page is a
   small arrow left of the title; the main menu of a computer in normal case. Written in our sources, no outside service. ================= */
var LOOK = { saved: 0, lastK: '', t: 0, me: false };
/* the word of the bar: k is ok, send, err or off. "Saved" shows about 2.6 s after the last change is sent */
function lookSync(k) {
  if (typeof LOOK === 'undefined' || !LOOK) return '';
  var now = Date.now();
  if (k === 'ok' && (LOOK.lastK === 'send' || LOOK.lastK === 'err')) LOOK.saved = now;
  LOOK.lastK = k;
  var age = now - LOOK.saved, fresh = k === 'ok' && LOOK.saved && age < 2600;
  /* the word leaves by a timer too: under reduced motion nothing fades */
  if (fresh) { clearTimeout(LOOK.t); LOOK.t = setTimeout(function () { var c = document.querySelector('.cyp-appbar__sync'); if (c) c.classList.remove('lk-fresh'); }, 2650 - age); }
  return 'lk-' + k + (fresh ? ' lk-fresh' : '');
}
/* the initials of who is signed in; an access without a name has its icon */
function lookInitials() {
  var n = String((S.sess && S.sess.name) || '').trim(); if (!n || (S.sess && S.sess.mode === 'delivery')) return '';
  var w = n.split(/\s+/).filter(Boolean); return ((w[0] || '').charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : (w[0] || '').charAt(1))).toUpperCase();
}
function lookAccess() { var m = S.sess.mode; return m === 'admin' ? 'Overview' : (m === 'delivery' ? 'Deliveries' : 'Enter data'); }
function lookMe() {
  if (typeof LOOK === 'undefined' || !LOOK) return '';
  var ini = lookInitials(), who = S.sess.mode === 'entry' && S.sess.name ? S.sess.name : lookAccess();
  var where = S.sess.mode === 'entry' && S.sess.centre ? lookAccess() + ' · ' + centreName(S.sess.centre) : (S.sess.mode === 'entry' ? 'Enter data' : 'CYP EAT');
  return '<details class="hdme"' + (LOOK.me ? ' open' : '') + '><summary class="lk-av" aria-label="' + esc(who) + ': account menu" title="' + esc(who) + '">' + (ini ? esc(ini) : ic(S.sess.mode === 'delivery' ? 'truck' : 'user')) + '</summary>' +
    '<div class="hdmein"><b>' + esc(who) + '</b><small>' + esc(where) + '</small><small class="lk-ver">CYP EAT ' + EAT_VERSION + '</small>' +
    '<button class="cyp-btn lk-out" data-a="switchAsk">' + ic('logout') + 'Change access</button></div></details>';
}
/* Back of the browser, on a computer, left of the logo (CYP EDU has Forward too: here the pages keep their own history, S.hist, which
   has no forward, so only Back, the same as the Back of the page) */
function lookHist() { return WIDE.matches && S.sess && backTarget && backTarget() ? '<span class="lk-hist"><button class="lk-arr" data-a="histBack" aria-label="Back" title="Back">' + ic('back') + '</button></span>' : ''; }
/* after each drawing: the Back of the page becomes a small arrow left of the first title or of the place */
function lookAfter(mn) {
  if (!mn) return;
  var bk = mn.querySelector(':scope > .bk, :scope > .pagehead > .bk'); if (!bk || bk.classList.contains('pgback')) return;
  var label = bk.textContent.trim();
  bk.classList.add('pgback'); bk.setAttribute('aria-label', label === 'Back' ? 'Back' : 'Back to ' + label); bk.title = bk.getAttribute('aria-label');
  bk.innerHTML = ic('back') + '<span class="lk-sr">' + esc(label) + '</span>';
  var ph = bk.parentElement.classList.contains('pagehead') ? bk.parentElement : null;
  if (ph) { ph.classList.add('lk-head'); return; }
  /* the title that follows the Back: the first heading or place among the next lines */
  var n = bk.nextElementSibling, k = 0, h = null;
  while (n && k < 3 && !h) { if (n.matches('h1, p.place')) h = n; else if (!n.matches('p.label-caps')) break; n = n.nextElementSibling; k++; }
  var row = document.createElement('div'); row.className = 'pagehead lk-head'; mn.insertBefore(row, bk);
  row.appendChild(bk);
  if (h) { var caps = h.previousElementSibling && h.previousElementSibling !== bk && h.previousElementSibling.matches('p.label-caps') ? h.previousElementSibling : null; var box = document.createElement('div'); box.className = 'lk-title'; if (caps) box.appendChild(caps); box.appendChild(h); row.appendChild(box); }
}
/* the account menu closes on a tap outside, after a choice, and with Escape */
document.addEventListener('click', function (e) {
  var d = document.querySelector('details.hdme[open]'); if (!d) return;
  if (!d.contains(e.target) || e.target.closest('.hdmein .cyp-btn')) { LOOK.me = false; setTimeout(function () { d.removeAttribute('open'); }, 0); }
}, true);
document.addEventListener('toggle', function (e) { if (e.target && e.target.classList && e.target.classList.contains('hdme')) LOOK.me = e.target.open; }, true);
document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; var d = document.querySelector('details.hdme[open]'); if (!d) return; LOOK.me = false; d.removeAttribute('open'); var s = d.querySelector('summary'); if (s) s.focus(); });
/* a box of text grows with what is written */
document.addEventListener('input', function (e) { var t = e.target; if (t && t.tagName === 'TEXTAREA') { t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight + 2, 88) + 'px'; } });
