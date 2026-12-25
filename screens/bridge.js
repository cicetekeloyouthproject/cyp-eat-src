/* ===== beta 1.67 (Mauro, 21/12: the apps move to subdomains of cicetekelo.org): CYP EAT lives at https://eat.cicetekelo.org/.
   The browser keeps the link, the changes waiting and the photos by address, so the old address (maurobif-blip.github.io/cyp-eat)
   stays as a bridge: it sends what this phone still has to send, then opens the new address with the link of this phone.
   Nothing is lost: what cannot go now (no internet, a PIN changed) stays here and the bridge tries again at the next opening. ===== */
var EAT_HOME = 'https://eat.cicetekelo.org/', EAT_OLD_HOSTS = ['maurobif-blip.github.io'];
/* the tests take the place of the old address on localhost (window.EAT_BRIDGE_TEST = the new address) */
function isOldHost(h) { return EAT_OLD_HOSTS.indexOf(h) >= 0 || (!!window.EAT_BRIDGE_TEST && h === 'localhost'); }
function onOldHome() { return isOldHost(location.hostname); }
function eatHome() { return window.EAT_BRIDGE_TEST || EAT_HOME; }
function bridgeLeft() {
  var q = qFresh(), stuck = KV.get('qstuck', {});
  return { q: q.length, stuck: q.filter(function (o) { return stuck[(o.qdb || '') + '|' + o.mode + '|' + o.qcred] || !o.qcred || !linkCfg(o.qdb); }).length, photos: OUT.list.length, ends: KV.get('inboxend', []).length };
}
function bridgeEmpty(l) { return !l.q && !l.photos && !l.ends; }
function bridgeGo() {
  var c = S.cfg, to = eatHome() + (c ? '?db=' + linkCode({ url: urlOf(c.url), key: c.key }) : '');
  S.bridgeGone = true; try { location.replace(to); } catch (e) {}
}
function bridgeTick() {
  if (!S.bridge || S.bridgeGone) return;
  var l = bridgeLeft(); if (bridgeEmpty(l)) return bridgeGo();
  var sent = S.sess ? sync() : sendOthers(); if (sent && sent.then) sent.then(function () { setTimeout(function () { if (!S.bridgeGone && bridgeEmpty(bridgeLeft())) bridgeGo(); }, 300); });
  /* a photo of an old version has no PIN of its own: it goes with the access this phone was signed in with */
  var bs = S.sess || S.bridgeSess; if (bs) OUT.list.forEach(function (r) { if (!r.cred && bs.mode !== 'entry') { r.mode = bs.mode; r.cred = bs.cred; } });
  outFlush();
  if (S.inboxEnd && S.inboxEnd.length && !S.sess && S.bridgeSess && S.bridgeSess.mode === 'admin') { S.sess = S.bridgeSess; inboxDoneFlush(); S.sess = null; }
  if (S.scr === 'bridge') bgRender();
}
function bridgeStart() {
  S.bridge = true;
  S.bridgeSess = S.sess; S.sess = null;   /* the old address opens no page of the app: only the bridge */
  if (!S.cfg || bridgeEmpty(bridgeLeft())) return bridgeGo();
  S.scr = 'bridge'; render(); bridgeTick();
  setInterval(bridgeTick, 5000);
  window.addEventListener('online', bridgeTick);
}
SCREENS.bridge = function () {
  var l = bridgeLeft(), parts = [];
  if (l.q) parts.push(plural(l.q, 'change', 'changes'));
  if (l.photos) parts.push(plural(l.photos, 'photo', 'photos'));
  if (l.ends) parts.push(plural(l.ends, 'checked photo', 'checked photos'));
  var host = eatHome().replace(/^https?:\/\//, '').replace(/\/$/, '');
  return projectLogo() + title('CYP EAT has a new address') +
    '<p>The new address is <strong>' + esc(host) + '</strong>. First this ' + devWord() + ' sends what it still has: ' + parts.join(', ') + '. Then the new address opens by itself, with the link of this ' + devWord() + '.</p>' +
    (navigator.onLine ? '<p role="status">' + ic('sync') + 'Sending…</p>' : banner('warn', 'No internet. Keep the app open: it sends when the internet comes back.')) +
    (l.stuck ? banner('warn', plural(l.stuck, 'change was', 'changes were') + ' made with a PIN that has changed since. Sign in here with the new PIN and ' + (l.stuck === 1 ? 'it goes' : 'they go') + '.', 'status', btn('Sign in', 'data-a="bridgeSign"')) : '') +
    fold('bridgego', 'Open the new address now', '', card('<p>What is still to send stays on this ' + devWord() + ' and goes the next time this old address is opened.</p>' + btn('Open ' + esc(host), 'data-a="bridgeNow"', 'block')), true) +
    '<p class="small muted center">CYP EAT ' + EAT_VERSION + '</p>';
};
A.bridgeNow = function () { bridgeGo(); };
A.bridgeSign = function () { S.scr = 'signin'; S.pin = ''; render(); };
