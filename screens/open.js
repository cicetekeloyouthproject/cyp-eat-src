/* ===== beta 1.70 (Mauro, 28/12: "togli richiesta link quando si entra con account cicetekelo"): a device with no link opens CYP EAT with
   the work account. Google says who the person is, the database checks it (eatOpen in core.js) and gives the link of the staff; then the
   three accesses and the PIN, as before. Once on each device. Who has no cicetekelo.org account still uses the link, closed under the button.
   As CYP EDU 1.94: the address of the database and the client ID of Google are not secret, the key is. ===== */
var EAT_OPEN_AT = { url: 'https://script.google.com/macros/s/AKfycbwpaMt0G-szo0vEMvxhGgsKsNJL3kJE7C902beScRFtDHWpqyP4pbeyMUu8ywdl3OmF/exec', client: EAT_CLIENT };
/* Google shows its button only on the address of the app; the tests give their own database (window.EAT_TEST_OPEN) */
function openGoogle() { return window.EAT_TEST_OPEN || (location.origin + '/' === EAT_HOME ? EAT_OPEN_AT : null); }
SCREENS.nolink = function () {
  if (!openGoogle()) return projectLogo() + title('Open the link you received') + linkForm();
  var w = deviceWord();
  setTimeout(gsiMount, 0);
  return projectLogo() + title('Open CYP EAT') +
    '<p>Sign in with your cicetekelo.org account. You do it only once on this ' + w + '. Then CYP EAT asks for the PIN.</p>' +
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
    if (r && r.ok && r.key) { S.gBusy = false; S.gMsg = ''; return linkIn({ url: at.url, key: r.key }); }
    var e = r && r.error;
    if (e === 'google') return end('Google did not confirm the account. Try again.');
    if (e === 'not_work') return end((r.email || 'This account') + ' is not a cicetekelo.org account. Choose your cicetekelo.org account, or use the link.', true);
    end('CYP EAT cannot check the account now. Try again later, or use the link.', true);
  }).catch(function () { end('There is no answer from the database. Check the internet, then try again.'); });
}
