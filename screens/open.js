/* ===== a device with no link (beta 1.70, Mauro 28/12: "togli richiesta link quando si entra con account cicetekelo"; beta 1.71, Mauro 28/12:
   "non voglio che si entri con Google in enter data o in deliveries. In overview si"). The three accesses are there at once:
   Enter data asks its PIN; Deliveries opens with a tap, or with its PIN once on this phone (as the Overview chose); Overview asks the work
   account once on this device, then its PIN. The database checks the PIN or the account and gives the key (eatOpen, eatOpenPin in core.js).
   Who has the link of the staff still uses it. The address of the database and the client ID of Google are not secret, the key is. ===== */
var EAT_OPEN_AT = { url: 'https://script.google.com/macros/s/AKfycbwpaMt0G-szo0vEMvxhGgsKsNJL3kJE7C902beScRFtDHWpqyP4pbeyMUu8ywdl3OmF/exec', client: EAT_CLIENT };
/* Google shows its button only on the address of the app; the tests give their own database (window.EAT_TEST_OPEN) */
function openGoogle() { return window.EAT_TEST_OPEN || (location.origin + '/' === EAT_HOME ? EAT_OPEN_AT : null); }
/* true when this access has to be opened here: no key yet, or a key that does not open it */
function openHere(m) { return !!openGoogle() && (!S.cfg || keyRank(S.cfg) < { delivery: 0, entry: 1, admin: 2 }[m]); }
S.openSalt = {};
/* one question to the database: with no PIN it answers with the salt of the PIN, or opens at once when the access has none */
function openAsk(m, cred) {
  var q = { action: 'open', mode: m }; if (cred) q.cred = cred;
  return post(q, 40000, { url: openGoogle().url }).then(function (r) { S.online = true; if (r && r.error === 'ask') S.openSalt[m] = r.salt; return r; });
}
function openIn(m, cred, r) {
  useLink({ url: openGoogle().url, key: r.key }); if (r.hello && r.hello.ok) helloKeep(r.hello);
  S.f = {}; S.msg = ''; S.notice = ''; S.openSalt = {}; readLink(); enterAs(m, cred);
}
function openWhy(r) {
  var e = r && r.error;
  if (e === 'locked') { var n = Math.max(1, Math.ceil((Date.parse(r.until) - Date.now()) / 60000)); return 'Too many wrong PINs. Wait ' + plural(n, 'minute', 'minutes') + ', then try again.'; }
  if (e === 'pin') return 'Wrong PIN. Try again.';
  if (e === 'no_pin') return 'The office has not set this PIN yet.';
  return 'CYP EAT cannot open now. Try again later.';
}
var OPEN_NO_NET = 'There is no internet, and the first time on this phone needs it.';
function openNoAnswer() { return navigator.onLine === false ? OPEN_NO_NET.replace('phone', deviceWord()) : 'There is no answer from the database. Check the internet, then try again.'; }
function openMode(m) {
  if (m === 'admin') { S.scr = 'nolink'; return render(); }
  if (m === 'entry') { S.scr = 'pin'; render(); if (!S.openSalt[m]) openAsk(m)['catch'](function () {}); return; }
  if (S.opening) return;
  S.opening = true; render();
  openAsk(m).then(function (r) {
    S.opening = false; if (S.sess || S.scr !== 'signin') return render();
    if (r && r.ok && r.key) return openIn(m, 'open', r);
    if (r && r.error === 'ask') S.scr = 'pin'; else { S.notice = openWhy(r); errSignal(); }
    render();
  })['catch'](function () { S.opening = false; S.notice = openNoAnswer(); errSignal(); render(); });
}
/* the four numbers are written: checked by the database */
function openPin(m) {
  var pin = S.pin; S.busy = true; S.msg = ''; render();
  var stop = function (msg) { S.busy = false; S.pin = ''; S.msg = msg; errSignal(); render(); };
  (S.openSalt[m] ? Promise.resolve(null) : openAsk(m)).then(function (r) {
    if (r && r.ok && r.key) { S.busy = false; return openIn(m, 'open', r); }   /* the PIN was taken away in the meantime */
    if (r && r.error !== 'ask') return stop(openWhy(r));
    var cred = credOf(S.openSalt[m], pin);
    return openAsk(m, cred).then(function (r2) {
      if (S.sess || S.scr !== 'pin' || S.pinMode !== m) { S.busy = false; return; }   /* Back while it was checking */
      if (r2 && r2.ok && r2.key) { S.busy = false; return openIn(m, cred, r2); }
      if (r2 && r2.error === 'pin') { S.openSalt[m] = ''; openAsk(m)['catch'](function () {}); }   /* the PIN may have changed: its salt again */
      stop(openWhy(r2));
    });
  })['catch'](function () { stop(openNoAnswer()); });
}
SCREENS.nolink = function () {
  if (!openGoogle()) return projectLogo() + title('Open the link you received') + linkForm();
  var w = deviceWord();
  setTimeout(gsiMount, 0);
  return backBtn('signin', 'Back') + title('Overview') +
    '<p>Sign in with your cicetekelo.org account. You do it only once on this ' + w + '. Then CYP EAT asks for the overview PIN.</p>' +
    (navigator.onLine === false ? banner('warn', 'No internet. Connect this ' + w + ' to sign in.') : '') +
    (S.gMsg ? banner('danger', esc(S.gMsg), 'alert') : '') +
    (S.gBusy ? '<p class="gsibtn" role="status">' + ic('sync') + 'Checking the account…</p>' : '<div class="gsibtn" id="gsibtn"></div>') +
    fold('haslink', 'I have the CYP EAT link', '', '<div class="lkform">' + linkForm() + '</div>', true) +
    '<p class="small muted center">CYP EAT ' + EAT_VERSION + '</p>';
};
function gsiLoad() {
  if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
  if (!gsiLoad.p) gsiLoad.p = new Promise(function (ok, no) {
    var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = ok; s.onerror = function () { gsiLoad.p = null; no(new Error('gsi')); }; document.head.appendChild(s);
  });
  return gsiLoad.p;
}
/* the button is drawn by Google in the page of now: a page drawn again asks for it again */
function gsiMount() {
  var el = document.getElementById('gsibtn'), at = openGoogle(); if (!el || !at || el.getAttribute('data-on')) return;
  el.setAttribute('data-on', '1');
  gsiLoad().then(function () {
    /* hd: Google offers the accounts of cicetekelo.org only, not the Gmail of the phone (CYP EDU 1.94.1) */
    google.accounts.id.initialize({ client_id: at.client, callback: openGot, ux_mode: 'popup', auto_select: false, hd: EAT_WORK });
    google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'en', width: Math.max(200, Math.min(320, el.clientWidth || 320)) });
  }).catch(function () { el.innerHTML = banner('warn', 'Google did not open. Check the internet, then try again.', 'status', btn('Try again', 'data-a="gsiRetry"')); });
}
A.gsiRetry = function () { S.gMsg = ''; render(); };
function openGot(resp) {
  var at = openGoogle(); if (S.gBusy || !at) return;
  S.gBusy = true; S.gMsg = ''; render();
  var end = function (m, link) { S.gBusy = false; S.gMsg = m; if (link) { S.fo = S.fo || {}; S.fo.haslink = true; } render(); };
  post({ action: 'open', idToken: resp && resp.credential }, 40000, { url: at.url }).then(function (r) {
    if (r && r.ok && r.key) { S.gBusy = false; S.gMsg = ''; S.pinMode = 'admin'; S.pin = ''; return linkIn({ url: at.url, key: r.key }, 'pin'); }
    var e = r && r.error;
    if (e === 'google') return end('Google did not confirm the account. Try again.');
    if (e === 'not_work') return end((r.email || 'This account') + ' is not a cicetekelo.org account. Choose your cicetekelo.org account, or use the link.', true);
    end('CYP EAT cannot check the account now. Try again later, or use the link.', true);
  }).catch(function () { end('There is no answer from the database. Check the internet, then try again.'); });
}
