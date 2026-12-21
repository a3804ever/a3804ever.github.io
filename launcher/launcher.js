// Library page for the Intermountain Launcher.
const $ = id => document.getElementById(id);
let lib = { games: [], running: null };
let selected = null;
let menuOpen = false;
const prog = {}; // id -> {pct,label}
const WEB = !!window.launcher.web;   // the web app edition (web/shim.js)

try { selected = localStorage.getItem('sel'); } catch {}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = t => t.replace(/&/g, ' ').split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2);
const ICON = {
  play: '<svg viewBox="0 0 16 16"><path d="M4 2l10 6-10 6z" fill="currentColor"/></svg>',
  down: '<svg viewBox="0 0 16 16"><path d="M8 1v9M4 6l4 4 4-4M2 14h12" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  stop: '<svg viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="10" rx="1" fill="currentColor"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.4-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.7a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.4L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.4 2.5-1a7.4 7.4 0 0 0 1.7 1l.3 2.7h4l.4-2.7a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>',
};
// decorative hero scenes for games without key art
const SCENE = {
  'sky-hop': '<svg class="art" viewBox="0 0 800 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><circle cx="660" cy="80" r="40" fill="#fff3b0"/><ellipse cx="160" cy="70" rx="70" ry="18" fill="#ffffff80"/><ellipse cx="430" cy="120" rx="55" ry="14" fill="#ffffff60"/><ellipse cx="600" cy="360" rx="230" ry="80" fill="#3fbf7a"/><ellipse cx="240" cy="370" rx="170" ry="64" fill="#46c985"/><ellipse cx="600" cy="300" rx="70" ry="22" fill="#f4dca0"/></svg>',
  'heart-hallways': '<svg class="art" viewBox="0 0 800 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M640 260 C520 180 520 90 585 90 C615 90 632 110 640 130 C648 110 665 90 695 90 C760 90 760 180 640 260Z" fill="#ffffff40"/><circle cx="120" cy="80" r="6" fill="#ffffff70"/><circle cx="220" cy="140" r="4" fill="#ffffff60"/><circle cx="420" cy="60" r="5" fill="#ffffff60"/></svg>',
  'siren-city': '<svg class="art" viewBox="0 0 800 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="#070b1c"><rect x="40" y="170" width="70" height="170"/><rect x="120" y="120" width="90" height="220"/><rect x="220" y="200" width="60" height="140"/><rect x="520" y="140" width="80" height="200"/><rect x="610" y="90" width="70" height="250"/><rect x="690" y="190" width="80" height="150"/></g></svg>',
};

function fmtTime(s) {
  if (!s) return 'None yet';
  if (s < 60) return 'Under a minute';
  if (s < 3600) return `${Math.round(s / 60)} min`;
  return `${(s / 3600).toFixed(1)} hours`;
}
function fmtAgo(t) {
  if (!t) return 'Never';
  const d = Date.now() - t;
  if (d < 60e3) return 'Just now';
  if (d < 3600e3) return `${Math.round(d / 60e3)} min ago`;
  const day = new Date(t), today = new Date();
  if (day.toDateString() === today.toDateString()) return 'Today';
  if (d < 2 * 864e5) return 'Yesterday';
  return day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
const fmtSize = b => b ? `${(b / 1048576).toFixed(1)} MB` : '—';

function status(g) {
  if (g.tool) return 'tool';
  if (lib.running === g.id) return 'running';
  if (g.busy) return g.busy;
  if (!g.available) return 'soon';
  if (!g.installed) return 'notinstalled';
  if (g.installed.version !== g.version) return 'update';
  return 'ready';
}

function renderList() {
  const q = $('q').value.trim().toLowerCase();
  const games = lib.games.filter(g => !q || g.title.toLowerCase().includes(q));
  $('count').textContent = `Games (${lib.games.filter(g => !g.tool).length})`;
  if (!lib.games.length) { $('list').innerHTML = '<div class="group" style="text-transform:none;letter-spacing:0;line-height:1.5">Your library is empty. Get games from the <b>Store</b>.</div>'; return; }
  $('list').innerHTML = games.map(g => {
    const s = status(g);
    const label = g.tool ? (g.reviewCount ? String(g.reviewCount) : '') : { running: 'Running', installing: 'Installing', uninstalling: 'Removing', update: 'Update', soon: 'Soon', notinstalled: '', ready: '' }[s];
    const cls = s === 'running' ? 'run' : s === 'update' ? 'upd' : '';
    const ic = g.art ? `<img src="art/${esc(g.art)}" alt="">` : g.cover ? `<img src="${esc(g.cover)}" alt="">` : g.tool ? '✓' : esc(initials(g.title));
    const off = !(g.installed) && !g.tool ? ' off' : '';
    return `<button class="item${off}${g.id === selected ? ' sel' : ''}" data-id="${esc(g.id)}"><span class="ic" style="background:${esc(g.theme.icon)}">${ic}</span><span class="nm">${esc(g.title)}</span>${g.badge && !label ? `<span class="badge">${esc(g.badge)}</span>` : ''}<span class="st ${cls}">${label}</span></button>`;
  }).join('') || '<div class="group" style="text-transform:none;letter-spacing:0">No games match.</div>';
}

function actionButton(g, s) {
  switch (s) {
    case 'running': return `<button class="big stop" data-act="stop">${ICON.stop}Stop</button>`;
    case 'ready': return `<button class="big play" data-act="play" ${lib.running ? 'disabled title="Close the game that is running first"' : ''}>${ICON.play}Play</button>`;
    case 'update': return `<button class="big update" data-act="install">${ICON.down}Update</button>`;
    case 'notinstalled': return `<button class="big install" data-act="install">${ICON.down}Install</button>`;
    case 'installing': return `<button class="big" disabled>Installing…</button>`;
    case 'uninstalling': return `<button class="big" disabled>Removing…</button>`;
    default: return `<button class="big" disabled>Coming soon</button>`;
  }
}

function renderPage() {
  const g = lib.games.find(x => x.id === selected) || lib.games[0];
  if (!g) { $('page').innerHTML = `<div class="emptylib"><div class="in"><svg viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="14" width="52" height="40" rx="8" fill="none" stroke="#ffb347" stroke-width="3"/><path d="M6 24h52M22 14l4-8h12l4 8" fill="none" stroke="#ffb347" stroke-width="3"/></svg><h1>Your library is empty</h1><p>Games you get from the Store show up here. Pick one, press Get, and it installs by itself.</p><button class="cta" data-act="to-store">Go to the Store</button></div></div>`; return; }
  selected = g.id;
  if (g.tool) { renderApprover(); return; }
  const s = status(g);
  const p = prog[g.id];
  const art = g.art ? `<img class="art" src="art/${esc(g.art)}" alt="" style="object-position:50% 38%;opacity:.8">` : g.cover ? `<img class="art" src="${esc(g.cover)}" alt="" style="opacity:.75">` : (SCENE[g.id] || '');
  const keys = g.controls ? g.controls.split('·').map(k => `<span>${esc(k.trim())}</span>`).join('') : '';
  const middle = s === 'installing' && p
    ? `<div class="prog"><div class="lbl">${esc(p.label)}</div><div class="track"><div class="fill" style="width:${(p.pct * 100).toFixed(1)}%"></div></div></div>`
    : s === 'soon' ? `<span class="soon">Coming to the Launcher</span>`
    : `<div class="stats">
         <div class="stat"><div class="k">Play time</div><div class="v">${fmtTime(g.playtime)}</div></div>
         <div class="stat"><div class="k">Last played</div><div class="v">${fmtAgo(g.lastPlayed)}</div></div>
         <div class="stat"><div class="k">${g.installed ? 'Installed' : 'Size'}</div><div class="v">${g.installed ? fmtSize(g.size) : fmtSize(g.size)}</div></div>
       </div>`;
  const canRemove = !g.installed && !g.badge && s !== 'running' && !g.busy;
  const gear = g.installed && s !== 'running' && !g.busy ? `<div class="gear"><button data-act="menu" aria-label="Game options">${ICON.gear}</button>${menuOpen ? `<div class="menu">${WEB ? '' : '<button data-act="reveal">Show in Finder</button>'}<button class="danger" data-act="uninstall">Uninstall</button></div>` : ''}</div>`
    : canRemove ? `<div class="gear"><button data-act="menu" aria-label="Game options">${ICON.gear}</button>${menuOpen ? `<div class="menu"><button class="danger" data-act="remove">Remove from library</button></div>` : ''}</div>` : '';
  $('page').innerHTML = `
    <section class="hero" style="background:${esc(g.theme.bg)}">${art}
      <div class="ttl"><h1 style="color:${esc(g.theme.accent)}">${esc(g.title)}${g.badge ? ` <span class="badge" style="font-size:14px;padding:4px 8px">${esc(g.badge)}</span>` : ''}</h1><p>${esc(g.tagline)}</p></div>
    </section>
    <div class="bar">${actionButton(g, s)}${middle}${gear}</div>
    <div class="content">
      <div class="stack">
        <div class="card"><h2>About this game</h2><p>${esc(g.about)}</p></div>
        ${keys ? `<div class="card"><h2>Controls</h2><div class="keys">${keys}</div></div>` : ''}
        ${g.mods ? `<div class="card"><h2>Mods</h2><div class="mods" id="modList">${modsHtml(g)}</div>
          <div class="modbtns"><button data-act="mods-open">${WEB ? 'Add mod files…' : 'Open mods folder'}</button><button data-act="mods-example">Add example mod</button><button data-act="mods-guide">How to make mods</button></div>
          <div class="modnote">Mods are bits of code that change the game. Only use mods from people you trust. Changes apply the next time you press Play.</div></div>` : ''}
      </div>
      <div class="stack">
        <div class="card"><h2>Details</h2><dl>
          <dt>Genre</dt><dd>${esc(g.genre)}</dd>
          <dt>Players</dt><dd>${esc(g.players)}</dd>
          <dt>Developer</dt><dd>${esc(g.dev || 'Intermountain Games')}</dd>
          ${g.version ? `<dt>Version</dt><dd>${esc(g.version)}</dd>` : ''}
          ${g.size ? `<dt>Size</dt><dd>${fmtSize(g.size)}</dd>` : ''}
          ${g.installed ? `<dt>Installed</dt><dd>${new Date(g.installed.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</dd>` : ''}
        </dl></div>
        ${s === 'update' ? `<div class="card"><h2>Update ready</h2><p>A newer version of ${esc(g.title)} is in the Launcher. Press Update to get it. Your saves stay.</p></div>` : ''}
      </div>
    </div>`;
}

let mods = {};
function modsHtml(g) {
  const list = mods[g.id];
  if (!list) return '<div class="modnote">Loading…</div>';
  if (!list.length) return '<div class="modnote">No mods yet. Press "Add example mod" to try one.</div>';
  return list.map(m => `<div class="mod"><b>${esc(m.name)}${m.version ? ` <small style="font-weight:400">v${esc(m.version)}</small>` : ''}</b>
    <button class="switch${m.enabled && !m.error ? ' on' : ''}" data-act="mod-toggle" data-mod="${esc(m.id)}" aria-pressed="${m.enabled}" aria-label="Turn ${esc(m.name)} ${m.enabled ? 'off' : 'on'}" ${m.error ? 'disabled' : ''}></button>
    <small class="${m.error ? 'err' : ''}">${esc(m.error || m.description || (m.author ? 'by ' + m.author : ''))}</small>${WEB ? `<button class="rm" data-act="mod-remove" data-mod="${esc(m.id)}">Remove</button>` : ''}</div>`).join('');
}
async function loadMods(id) {
  const g = lib.games.find(x => x.id === id); if (!g?.mods) return;
  mods[id] = await window.launcher.mods.list(id);
  const el = document.getElementById('modList'); if (el && selected === id) el.innerHTML = modsHtml(g);
}
function renderTop() {
  $('ver').textContent = lib.appVersion ? 'v' + lib.appVersion : '';
  const u = lib.update || {}, el = $('upd');
  const label = { checking: 'Checking for updates…', downloading: `Updating to v${u.version}`, ready: `v${u.version} ready · installs when you close · or click to update now`, restarting: 'Restarting to update…', error: u.version ? `Update v${u.version} needs you` : 'Update failed' }[u.status];
  el.hidden = !label; el.className = 'upd' + (u.status === 'error' ? '' : ' go'); el.title = u.error || '';
  if (label) el.innerHTML = esc(label) + (u.status === 'downloading' ? `<span class="mini"><i style="width:${Math.round((u.pct || 0) * 100)}%"></i></span>` : '');
}
function render() {
  renderAccount(); chatSignedIn(!!(lib.account && lib.account.signedIn));
  if (!lib.games.some(g => g.id === selected)) selected = lib.games[0]?.id || null;
  const r = lib.games.find(g => g.id === lib.running);
  $('np').hidden = !r; if (r) $('npName').textContent = r.title;
  renderTop(); renderList();
  if (tab === 'store') renderStore(); else if (!(selected === 'app-approver' && $('apprRoot'))) renderPage(); else apprBadge();
  if (selected && !mods[selected]) loadMods(selected);
}

$('list').addEventListener('click', e => {
  const b = e.target.closest('.item'); if (!b) return;
  selected = b.dataset.id; menuOpen = false;
  try { localStorage.setItem('sel', selected); } catch {}
  render(); $('page').scrollTop = 0;
});
$('q').addEventListener('input', renderList);
$('page').addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) { if (menuOpen) { menuOpen = false; renderPage(); } return; }
  const act = b.dataset.act;
  if (act === 'menu') { menuOpen = !menuOpen; renderPage(); return; }
  if (act === 'to-store') { setTab('store'); return; }
  if (act === 'remove') { menuOpen = false; window.launcher.store.remove(selected); return; }
  if (b.closest('#apprRoot')) return;
  menuOpen = false;
  if (act === 'install') { prog[selected] = { pct: 0, label: 'Preparing…' }; window.launcher.install(selected); }
  else if (act === 'play') window.launcher.play(selected);
  else if (act === 'stop') window.launcher.stop();
  else if (act === 'uninstall') window.launcher.uninstall(selected);
  else if (act === 'reveal') window.launcher.reveal(selected);
  else if (act === 'mod-toggle') { const on = !b.classList.contains('on'); window.launcher.mods.toggle(selected, b.dataset.mod, on).then(() => loadMods(selected)); return; }
  else if (act === 'mods-open') { Promise.resolve(window.launcher.mods.open(selected)).then(() => loadMods(selected)); return; }
  else if (act === 'mod-remove') { if (confirm('Remove this mod?')) window.launcher.mods.remove(selected, b.dataset.mod).then(() => loadMods(selected)); return; }
  else if (act === 'mods-example') { window.launcher.mods.example(selected).then(() => loadMods(selected)); return; }
  else if (act === 'mods-guide') { window.launcher.mods.guide(selected); return; }
  renderPage();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen) { menuOpen = false; renderPage(); } });

window.launcher.onLibrary(s => { lib = s; render(); });
window.launcher.onProgress(p => {
  prog[p.id] = p;
  if (p.id === selected) {
    const fill = document.querySelector('.prog .fill'), lbl = document.querySelector('.prog .lbl');
    if (fill && lbl) { fill.style.width = (p.pct * 100).toFixed(1) + '%'; lbl.textContent = p.label; } else renderPage();
  }
});
if (window.launcher.platform === 'win32' || window.launcher.platform === 'linux') document.body.classList.add('win');
$('ver').onclick = () => window.launcher.checkUpdate();
$('upd').addEventListener('click', () => { const st = (lib.update || {}).status; if (st === 'error') window.launcher.checkUpdate(); else if (st === 'ready') window.launcher.updateNow(); });
window.launcher.get().then(s => { lib = s; render(); });
addEventListener('focus', () => { if (selected) loadMods(selected); });

// ---------- redeem code ----------
const modal = $('codeModal'), codeIn = $('codeIn'), codeMsg = $('codeMsg'), codeOk = $('codeOk');
function openCode() { modal.hidden = false; codeIn.value = ''; codeMsg.textContent = ''; codeMsg.className = 'msg'; codeOk.disabled = false; setTimeout(() => codeIn.focus(), 30); }
function closeCode() { modal.hidden = true; }
$('redeemBtn').addEventListener('click', openCode);
$('codeCancel').addEventListener('click', closeCode);
modal.addEventListener('click', e => { if (e.target === modal) closeCode(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeCode(); });
$('codeForm').addEventListener('submit', async e => {
  e.preventDefault();
  const code = codeIn.value.trim(); if (!code) return;
  codeOk.disabled = true; codeMsg.className = 'msg'; codeMsg.textContent = 'Checking…';
  const r = await window.launcher.redeem(code);
  codeOk.disabled = false;
  if (r.ok) {
    codeMsg.className = 'msg good'; codeMsg.textContent = r.already ? `${r.title} ${(r.items || []).length > 1 ? "are" : "is"} already unlocked.` : `Unlocked ${r.title}! Installing now…`;
    selected = r.id; try { localStorage.setItem('sel', selected); } catch {}
    setTimeout(() => { closeCode(); render(); }, 1400);
  } else { codeMsg.className = 'msg bad'; codeMsg.textContent = "That code didn't work. Check it and try again."; codeIn.select(); }
});
setInterval(() => { if (tab === 'library' && selected !== 'app-approver' && !menuOpen && !Object.values(lib.games).some(g => g.busy)) renderPage(); }, 60000); // refresh "x min ago"

// ---------- report a bug ----------
const bugModal = $('bugModal'), bugMsg = $('bugMsg');
let lastReport = null;
function openBug() {
  $('bugGame').innerHTML = lib.games.map(g => `<option value="${esc(g.id)}">${esc(g.title)}</option>`).join('') + '<option value="">The Launcher itself</option>';
  $('bugGame').value = selected || '';
  $('bugWhat').value = ''; $('bugSteps').value = ''; bugMsg.textContent = ''; bugMsg.className = 'msg'; $('bugCopy').hidden = true; lastReport = null;
  $('bugOk').disabled = false; bugModal.hidden = false; setTimeout(() => $('bugWhat').focus(), 30);
}
$('bugBtn').addEventListener('click', openBug);
$('bugCancel').addEventListener('click', () => { bugModal.hidden = true; });
bugModal.addEventListener('click', e => { if (e.target === bugModal) bugModal.hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !bugModal.hidden) bugModal.hidden = true; });
$('bugForm').addEventListener('submit', async e => {
  e.preventDefault();
  const what = $('bugWhat').value.trim(); if (!what) return;
  $('bugOk').disabled = true; bugMsg.className = 'msg'; bugMsg.textContent = 'Sending…';
  lastReport = await window.launcher.reportBug({ game: $('bugGame').value, what, steps: $('bugSteps').value.trim() });
  $('bugOk').disabled = false;
  if (lastReport.sent) { bugMsg.className = 'msg good'; bugMsg.textContent = 'Sent! Thanks for helping make the game better. 🙏'; $('bugCopy').hidden = true; setTimeout(() => { bugModal.hidden = true; }, 1800); return; }
  bugMsg.className = lastReport.mailto ? 'msg good' : 'msg bad';
  bugMsg.textContent = lastReport.mailto ? `Your email app should open now. Press Send! If it didn't open, press "Copy report" and email it to ${lastReport.to}.`
    : `Couldn't send it (${lastReport.error}). Check your internet and try again, or press "Copy report" and email it to ${lastReport.to}.`;
  $('bugCopy').hidden = false;
});
$('bugCopy').addEventListener('click', async () => {
  if (!lastReport) return;
  try { await navigator.clipboard.writeText(`To: ${lastReport.to}\nSubject: ${lastReport.subject}\n\n${lastReport.body}`); $('bugCopy').textContent = 'Copied!'; setTimeout(() => $('bugCopy').textContent = 'Copy report', 1500); }
  catch { bugMsg.textContent = 'Copy failed. Select the text in your email instead.'; }
});

// ---------- account ----------
const auth = $('auth');
let authView = 'fSignin', pendingEmail = '';
function showView(id, msg = '', good = false) {
  for (const f of auth.querySelectorAll('.aview')) f.hidden = f.id !== id;
  authView = id; const m = $(id).querySelector('.amsg'); m.textContent = msg; m.className = 'amsg' + (msg ? (good ? ' good' : ' bad') : '');
  const first = $(id).querySelector('input:not([type=checkbox])'); if (first) setTimeout(() => first.focus(), 30);
}
function renderAccount() {
  const a = lib.account || {};
  const needAuth = a.configured && !a.signedIn;
  if (needAuth && auth.hidden) showView(authView === 'fVerify' || authView === 'fReset' ? authView : 'fSignin');
  auth.hidden = !needAuth;
  $('acct').hidden = !a.signedIn;
  if (a.signedIn) {
    $('acctAv').textContent = (a.username || '?')[0].toUpperCase(); $('acctName').textContent = a.username;
    $('devPill').hidden = !lib.dev; $('devOn').hidden = !lib.dev; $('devOff').hidden = !!lib.dev;
    $('acctMenuName').textContent = a.username; $('acctMenuEmail').textContent = a.email + (a.offline ? ' · offline' : '');
  }
}
auth.addEventListener('click', e => { const v = e.target.closest('[data-view]'); if (v) { e.preventDefault(); showView(v.dataset.view); } });
async function submitWith(form, fn) {
  const btn = form.querySelector('.primary'), m = form.querySelector('.amsg');
  btn.disabled = true; m.className = 'amsg'; m.textContent = 'One moment…';
  try { return await fn(Object.fromEntries(new FormData(form))); }
  catch (e) { m.className = 'amsg bad'; m.textContent = 'Something went wrong. Try again.'; }
  finally { btn.disabled = false; }
}
const say = (form, text, good) => { const m = form.querySelector('.amsg'); m.textContent = text; m.className = 'amsg ' + (good ? 'good' : 'bad'); };
const done = async () => { lib = await window.launcher.get(); render(); };
$('fSignin').addEventListener('submit', e => { e.preventDefault(); submitWith(e.target, async f => {
  const r = await window.launcher.account.login({ email: f.email, password: f.password });
  if (r.ok && r.username) return done();
  if (r.needVerify) { pendingEmail = f.email.trim(); $('vEmail').textContent = pendingEmail; return showView('fVerify', 'Your email isn\'t confirmed yet. We sent you a new code.', true); }
  say(e.target, r.error || 'Could not sign in.');
}); });
$('fSignup').addEventListener('submit', e => { e.preventDefault(); submitWith(e.target, async f => {
  if (f.password !== f.password2) return say(e.target, "The passwords don't match.");
  const r = await window.launcher.account.signup({ email: f.email, username: f.username, password: f.password, ageOk: f.ageOk === 'on' });
  if (r.ok && r.username) return done();   // signed straight in (the server was out of emails today)
  if (r.ok) { pendingEmail = f.email.trim(); $('vEmail').textContent = pendingEmail; return showView('fVerify'); }
  say(e.target, r.error || 'Could not create the account.');
}); });
$('fVerify').addEventListener('submit', e => { e.preventDefault(); submitWith(e.target, async f => {
  const r = await window.launcher.account.verify({ email: pendingEmail, code: f.code });
  if (r.ok && r.username) { e.target.reset(); return done(); }
  say(e.target, r.error || 'That code didn\'t work.');
}); });
$('resend').addEventListener('click', async e => { e.preventDefault(); const r = await window.launcher.account.resend({ email: pendingEmail }); say($('fVerify'), r.ok ? 'We sent a new code.' : r.error, r.ok); });
$('fForgot').addEventListener('submit', e => { e.preventDefault(); submitWith(e.target, async f => {
  const r = await window.launcher.account.forgot({ email: f.email });
  if (r.ok) { pendingEmail = f.email.trim(); $('rEmail').textContent = pendingEmail; return showView('fReset'); }
  say(e.target, r.error || 'Could not send a code.');
}); });
$('fReset').addEventListener('submit', e => { e.preventDefault(); submitWith(e.target, async f => {
  const r = await window.launcher.account.reset({ email: pendingEmail, code: f.code, password: f.password });
  if (r.ok && r.username) { e.target.reset(); return done(); }
  say(e.target, r.error || 'Could not change the password.');
}); });
$('acctBtn').addEventListener('click', e => { e.stopPropagation(); $('acctMenu').hidden = !$('acctMenu').hidden; });
document.addEventListener('click', e => { if (!e.target.closest('#acct')) $('acctMenu').hidden = true; });
$('signOut').addEventListener('click', async () => {
  $('acctMenu').hidden = true;
  const r = await window.launcher.account.logout();
  if (!r.ok) { $('acctMenuEmail').textContent = r.error; $('acctMenu').hidden = false; } else { showView('fSignin', 'You signed out.', true); done(); }
});

// ---------- friends + chat ----------
const drawer = $('drawer'), C = (a, b) => window.launcher.chat(a, b);
let fdata = null, chatWith = null, lastAt = 0, chatTimer = null, listTimer = null, meName = '';
const readKey = () => 'lastRead:' + meName;
const lastRead = () => { try { return JSON.parse(localStorage.getItem(readKey()) || '{}'); } catch { return {}; } };
const markRead = (u, at) => { const r = lastRead(); r[u] = Math.max(r[u] || 0, at || Date.now()); try { localStorage.setItem(readKey(), JSON.stringify(r)); } catch {} };
function dsay(el, t, good) { el.textContent = t || ''; el.className = 'dmsg' + (t ? (good ? ' good' : ' bad') : ''); }
let lastBadge = -1;
// ---------- notifications ----------
const PREF_DEF = { notify: true, sound: true, preview: true };
const prefs = () => { try { return { ...PREF_DEF, ...JSON.parse(localStorage.getItem('notifyPrefs') || '{}') }; } catch { return { ...PREF_DEF }; } };
for (const el of document.querySelectorAll('[data-pref]')) {
  el.checked = prefs()[el.dataset.pref];
  el.addEventListener('change', () => { const p = prefs(); p[el.dataset.pref] = el.checked; try { localStorage.setItem('notifyPrefs', JSON.stringify(p)); } catch {} syncPrefs(); });
}
function syncPrefs() { const p = prefs(); for (const el of document.querySelectorAll('[data-pref]')) { el.checked = p[el.dataset.pref]; if (el.dataset.pref !== 'notify') el.closest('.sw').style.opacity = p.notify ? 1 : .45; } }
syncPrefs();
const reading = u => document.hasFocus() && !drawer.hidden && chatWith === u;
async function notifyNew(prev, now) {
  const p = prefs(); if (!p.notify) return;
  const note = (title, body, open) => window.launcher.notify({ title, body, open, silent: !p.sound });
  // friend requests
  const oldReq = new Set(prev ? prev.incoming : []);
  for (const u of now.incoming) if (!oldReq.has(u) && (prev || !document.hasFocus())) note('New friend request', `${u} wants to be your friend.`, '');
  // messages
  const oldAt = Object.fromEntries((prev ? prev.friends : []).map(f => [f.username, f.lastFromThem]));
  const fresh = now.friends.filter(f => unreadOf(f) && f.lastFromThem > (oldAt[f.username] || 0) && !reading(f.username));
  if (!prev) {   // just opened the launcher: one summary instead of a pile
    if (fresh.length && !document.hasFocus()) note('New messages', fresh.length === 1 ? `${fresh[0].username} sent you a message.` : `${fresh.length} friends sent you messages.`, fresh.length === 1 ? fresh[0].username : '');
    return;
  }
  for (const f of fresh) {
    let body = `${f.username} sent you a message.`;
    if (p.preview) {
      const r = await C('messages', { with: f.username, after: oldAt[f.username] || 0 });
      const last = r.ok ? r.messages.filter(m => !m.mine).pop() : null;
      if (last) body = last.text;
    }
    note(f.username, body, f.username);
  }
}
window.launcher.onOpenChat(u => {
  if (!lib.account || !lib.account.signedIn) return;
  drawer.hidden = false;
  if (u && fdata && fdata.friends.some(f => f.username === u)) openChat(u); else { closeChat(); loadFriends(); }
});
// check more often while a chat is open, less often otherwise
function chatSignedIn(on) {
  $('friendsBtn').hidden = !on;
  if (on && !listTimer) { loadFriends(); listTimer = setInterval(loadFriends, 15000); }
  if (!on) { clearInterval(listTimer); listTimer = null; drawer.hidden = true; closeChat(); fdata = null; if (lastBadge) { lastBadge = 0; window.launcher.badge(0); } }
}
async function loadFriends() {
  const r = await C('friends'); if (!r.ok) { if (!drawer.hidden && chatWith == null) dsay($('dMsg'), r.error); return; }
  const prev = fdata; fdata = r; meName = r.me; renderFriends(); notifyNew(prev, r);
}
function unreadOf(f) { return f.lastFromThem > (lastRead()[f.username] || 0); }
function renderFriends() {
  if (!fdata) return;
  const n = fdata.incoming.length + fdata.friends.filter(unreadOf).length;
  $('friendsBadge').hidden = !n; $('friendsBadge').textContent = n > 9 ? '9+' : n;
  if (n !== lastBadge) { lastBadge = n; window.launcher.badge(n); }
  const av = u => `<span class="av">${esc(u[0].toUpperCase())}</span>`;
  const row = (u, right, cls = '') => `<div class="frow ${cls}" data-u="${esc(u)}">${av(u)}<span class="nm">${esc(u)}</span>${right}</div>`;
  let h = '';
  if (fdata.incoming.length) h += `<div class="fgroup"><h4>Friend requests</h4>${fdata.incoming.map(u => row(u, `<button class="ok" data-a="accept">Accept</button><button data-a="decline">Decline</button>`)).join('')}</div>`;
  h += `<div class="fgroup"><h4>Friends (${fdata.friends.length})</h4>${fdata.friends.length ? fdata.friends.map(f => row(f.username, unreadOf(f) ? '<span class="dot" title="New message"></span>' : '', 'click')).join('') : '<div class="empty">No friends yet. Add someone you know by their username!</div>'}</div>`;
  if (fdata.outgoing.length) h += `<div class="fgroup"><h4>Waiting for them to accept</h4>${fdata.outgoing.map(u => row(u, '<small>Sent</small>')).join('')}</div>`;
  if (fdata.blocked.length) h += `<div class="fgroup"><h4>Blocked</h4>${fdata.blocked.map(u => row(u, '<button data-a="unblock">Unblock</button>')).join('')}</div>`;
  $('fLists').innerHTML = h;
}
$('friendsBtn').addEventListener('click', () => { drawer.hidden = !drawer.hidden; if (!drawer.hidden) { closeChat(); dsay($('dMsg'), ''); loadFriends(); setTimeout(() => $('addName').focus(), 30); } });
$('dClose').addEventListener('click', () => { drawer.hidden = true; closeChat(); });
$('addFriend').addEventListener('submit', async e => {
  e.preventDefault(); const u = $('addName').value.trim(); if (!u) return;
  dsay($('dMsg'), 'Sending…', true); const r = await C('friendRequest', { username: u });
  if (r.ok) { $('addName').value = ''; dsay($('dMsg'), r.accepted ? `You and ${u} are now friends!` : `Friend request sent to ${u}.`, true); loadFriends(); } else dsay($('dMsg'), r.error);
});
$('fLists').addEventListener('click', async e => {
  const rowEl = e.target.closest('.frow'); if (!rowEl) return; const u = rowEl.dataset.u, b = e.target.closest('button[data-a]');
  if (b) {
    const a = b.dataset.a; b.disabled = true;
    const r = a === 'accept' ? await C('friendRespond', { username: u, accept: true }) : a === 'decline' ? await C('friendRespond', { username: u, accept: false }) : await C('unblock', { username: u });
    dsay($('dMsg'), r.ok ? (a === 'accept' ? `You and ${u} are now friends!` : '') : r.error, r.ok); loadFriends(); return;
  }
  if (rowEl.classList.contains('click')) openChat(u);
});
function closeChat() { chatWith = null; clearInterval(chatTimer); $('dChat').hidden = true; $('dList').hidden = false; $('dBack').hidden = true; $('dTitle').textContent = 'Friends'; }
$('dBack').addEventListener('click', () => { closeChat(); loadFriends(); });
async function openChat(u) {
  chatWith = u; lastAt = 0; $('msgs').innerHTML = '<div class="empty">Loading…</div>'; dsay($('cMsg'), '');
  $('dList').hidden = true; $('dChat').hidden = false; $('dBack').hidden = false; $('dTitle').textContent = u; $('cWith').textContent = 'Chat with ' + u;
  await pollChat(true); clearInterval(chatTimer); chatTimer = setInterval(() => pollChat(false), 3500);
  setTimeout(() => $('cText').focus(), 30);
}
const fmt = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function addMsgs(list) {
  const box = $('msgs'), atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  if (!lastAt) box.innerHTML = list.length ? '' : `<div class="empty">Say hi to ${esc(chatWith)}! 👋</div>`;
  else if (list.length && box.querySelector('.empty')) box.innerHTML = '';
  for (const m of list) {
    if (box.querySelector(`[data-id="${CSS.escape(m.id)}"]`)) continue;
    box.insertAdjacentHTML('beforeend', `<div class="m${m.mine ? ' mine' : ''}" data-id="${esc(m.id)}">${esc(m.text)}<time>${fmt(m.at)}</time>${m.mine ? '' : '<button class="rep" data-rep>Report</button>'}</div>`);
    lastAt = Math.max(lastAt, m.at);
  }
  if (list.length && (atBottom || !list.some(x => !x.mine) || list.length === box.children.length)) box.scrollTop = box.scrollHeight;
}
async function pollChat(first) {
  if (!chatWith) return; const u = chatWith;
  const r = await C('messages', { with: u, after: lastAt }); if (u !== chatWith) return;
  if (!r.ok) { dsay($('cMsg'), r.error); if (first) $('msgs').innerHTML = ''; return; }
  addMsgs(r.messages);
  const theirs = r.messages.filter(m => !m.mine).map(m => m.at); if (theirs.length || first) markRead(u, Math.max(Date.now(), ...theirs)); renderFriends();
}
$('compose').addEventListener('submit', async e => {
  e.preventDefault(); const t = $('cText').value.trim(); if (!t || !chatWith) return;
  const btn = e.target.querySelector('button'); btn.disabled = true;
  const r = await C('send', { to: chatWith, text: t }); btn.disabled = false;
  if (r.ok) { $('cText').value = ''; dsay($('cMsg'), ''); addMsgs([{ ...r.message, mine: true }]); $('msgs').scrollTop = $('msgs').scrollHeight; }
  else dsay($('cMsg'), r.error);
  $('cText').focus();
});
function confirmBox(where, text, yes, onYes) {
  document.querySelectorAll('.confirm').forEach(x => x.remove());
  const d = document.createElement('div'); d.className = 'confirm'; d.innerHTML = `<span>${text}</span><div><button data-no>Cancel</button><button class="yes" data-yes>${yes}</button></div>`;
  where.after(d); d.querySelector('[data-no]').onclick = () => d.remove(); d.querySelector('[data-yes]').onclick = async () => { d.remove(); await onYes(); };
}
$('msgs').addEventListener('click', e => {
  const b = e.target.closest('[data-rep]'); if (!b) return; const m = b.closest('.m');
  confirmBox(m, `Report this message from ${esc(chatWith)}? We'll look at it. You can also block them.`, 'Report', async () => {
    const r = await C('report', { id: m.dataset.id }); dsay($('cMsg'), r.ok ? 'Reported. Thank you for keeping chat safe.' : r.error, r.ok);
  });
});
$('cBlock').addEventListener('click', () => confirmBox($('dChat').querySelector('.cmeta'), `Block ${esc(chatWith)}? They won't be able to message you or send friend requests.`, 'Block', async () => {
  const u = chatWith, r = await C('block', { username: u }); if (r.ok) { closeChat(); dsay($('dMsg'), `${u} is blocked.`, true); loadFriends(); } else dsay($('cMsg'), r.error);
}));
$('cRemove').addEventListener('click', () => confirmBox($('dChat').querySelector('.cmeta'), `Remove ${esc(chatWith)} from your friends?`, 'Unfriend', async () => {
  const u = chatWith, r = await C('friendRemove', { username: u }); if (r.ok) { closeChat(); dsay($('dMsg'), `${u} was removed.`, true); loadFriends(); } else dsay($('cMsg'), r.error);
}));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !drawer.hidden && !document.querySelector('.modal:not([hidden])')) { if (chatWith) { closeChat(); loadFriends(); } else drawer.hidden = true; } });

$('devRedeem').addEventListener('click', () => { $('acctMenu').hidden = true; openCode(); });

// ---------- tabs ----------
let tab = 'library';
function setTab(t) {
  tab = t;
  for (const b of document.querySelectorAll('.tabs .tab')) b.classList.toggle('on', b.dataset.tab === t);
  document.body.classList.toggle('storeview', t === 'store');
  $('store').hidden = t !== 'store';
  if (t === 'store') { storeDetail = null; window.launcher.store.refresh(); if (lib.dev || lib.admin) loadMyApps(); renderStore(); $('store').scrollTop = 0; }
  else render();
}
for (const b of document.querySelectorAll('.tabs .tab')) b.addEventListener('click', () => setTab(b.dataset.tab));

// ---------- the Store ----------
let storeDetail = null, myApps = null, storeMsg = {};
const DAY = 864e5;
const fmtDate = t => new Date(t).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
// "2027" for year-only releases, else the full date
const whenText = it => it.releaseYear && !it.released ? String(it.releaseYear) : fmtDate(it.releaseAt);
const soonKey = it => it.releaseYear ? new Date(it.releaseYear, 0, 1).getTime() : it.releaseAt;
function countdownHtml(at) {
  return `<div class="count" data-count="${at}">${countParts(at).map(([n, l]) => `<div><b>${n}</b><span>${l}</span></div>`).join('')}</div>`;
}
function countParts(at) {
  let d = Math.max(0, at - Date.now()); const days = Math.floor(d / DAY); d -= days * DAY;
  const h = Math.floor(d / 36e5); d -= h * 36e5; const m = Math.floor(d / 6e4); const sec = Math.floor((d - m * 6e4) / 1000);
  const p = n => String(n).padStart(2, '0');
  return [[days, days === 1 ? 'day' : 'days'], [p(h), 'hours'], [p(m), 'min'], [p(sec), 'sec']];
}
setInterval(() => {
  for (const el of document.querySelectorAll('[data-count]')) {
    const at = Number(el.dataset.count);
    if (Date.now() >= at) { renderStore(); return; }   // it's out: switch to the release-day banner
    const parts = countParts(at); el.querySelectorAll('b').forEach((b, i) => { b.textContent = parts[i][0]; }); el.querySelectorAll('span').forEach((x, i) => { x.textContent = parts[i][1]; });
  }
}, 1000);
const artOf = it => it.art ? `art/${it.art}` : it.cover || '';
// banner for: coming soon (countdown), release day, or just out (first week)
function bannerState(it) {
  if (!it.releaseAt) return null;
  const now = Date.now();
  if (now < it.releaseAt) return 'soon';
  if (now - it.releaseAt < DAY) return 'today';
  if (now - it.releaseAt < 7 * DAY) return 'new';
  return null;
}
function getButton(it, big) {
  const cls = big ? 'cta' : 'cta';
  if (it.inLibrary) return `<button class="${cls} ghost" data-s="open" data-id="${esc(it.id)}">In your library · Open</button>`;
  if (!it.canGet) return `<button class="${cls}" disabled>${it.releaseYear ? 'Coming ' + esc(whenText(it)) : 'Out ' + esc(fmtDate(it.releaseAt))}</button>`;
  const early = !it.released ? ' early (admin)' : '';
  return `<button class="${cls}" data-s="get" data-id="${esc(it.id)}">Get${early} · Free</button>`;
}
function bannerHtml(it, detail) {
  const st = bannerState(it), acc = it.theme?.accent || '#ffb347', img = artOf(it);
  const kick = st === 'soon' ? `Coming ${whenText(it)}` : st === 'today' ? '★ Release day ★' : st === 'new' ? 'Out now' : (it.banner?.kicker || (it.official ? 'Intermountain Games' : 'From the community'));
  const when = st === 'soon' ? (it.releaseYear ? '' : countdownHtml(it.releaseAt)) : st === 'today' ? `<span class="rday">🎉 Out today!</span>` : st === 'new' ? `<span class="rday" style="animation:none">New release</span>` : '';
  return `<div class="sbanner" style="--bacc:${esc(acc)};background:${esc(it.theme?.bg || '#101a33')}" ${detail ? '' : `data-s="detail" data-id="${esc(it.id)}"`}>
    ${img ? `<img class="bart" src="${esc(img)}" alt="">` : ''}
    <div><div class="kick">${esc(kick)}</div><h2>${esc(it.title)}</h2><p class="line">${esc(it.banner?.line || it.tagline || '')}</p>
    <div class="when">${when}${detail ? '' : getButton(it, true)}</div></div></div>`;
}
function cardHtml(it) {
  const st = bannerState(it), img = artOf(it);
  const rib = st === 'soon' ? (it.releaseYear ? `<span class="ribbon">${it.releaseYear}</span>` : `<span class="ribbon">${esc(new Date(it.releaseAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))} · ${Math.ceil((it.releaseAt - Date.now()) / DAY)}d</span>`)
    : st === 'today' ? '<span class="ribbon out">Out today!</span>' : st === 'new' ? '<span class="ribbon out">New</span>' : '';
  return `<button class="scard" data-s="detail" data-id="${esc(it.id)}"><div class="cov" style="background:${esc(it.theme?.bg || '')}">${img ? `<img src="${esc(img)}" alt="">` : `<span class="ini">${esc(initials(it.title))}</span>`}${rib}</div>
    <div class="meta"><b>${esc(it.title)}</b><small>${esc(it.dev || '')} · ${esc(it.genre || 'Game')}</small><p>${esc(it.tagline || '')}</p>${it.inLibrary ? '<span class="own">✓ IN YOUR LIBRARY</span>' : ''}</div></button>`;
}
function renderStore() {
  if (tab !== 'store') return;
  const st = lib.store || { items: [] }, items = st.items || [];
  const keep = $('store').scrollTop;
  if (storeDetail) {
    const it = items.find(x => x.id === storeDetail);
    if (it) {
      const keys = it.controls ? it.controls.split('·').map(k => `<span>${esc(k.trim())}</span>`).join('') : '';
      $('store').innerHTML = `<div class="swrap sdet"><button class="sback" data-s="back">‹ Store</button>${bannerHtml(it, true)}
        <div class="getrow">${getButton(it, true)}<span class="dmsg" id="getMsg">${esc(storeMsg[it.id] || '')}</span></div>
        <div class="content"><div class="stack"><div class="card"><h2>About this game</h2><p>${esc(it.about || it.tagline || '')}</p></div>
          ${keys ? `<div class="card"><h2>Controls</h2><div class="keys">${keys}</div></div>` : ''}</div>
          <div class="stack"><div class="card"><h2>Details</h2><dl><dt>Developer</dt><dd>${esc(it.dev || '')}</dd><dt>Genre</dt><dd>${esc(it.genre || 'Game')}</dd><dt>Players</dt><dd>${esc(it.players || 'Single player')}</dd>
          ${it.releaseAt ? `<dt>${it.released ? 'Released' : 'Releases'}</dt><dd>${esc(whenText(it))}</dd>` : ''}${it.size ? `<dt>Size</dt><dd>${fmtSize(it.size)}</dd>` : ''}<dt>Price</dt><dd>Free</dd></dl></div>
          ${it.official ? '' : '<div class="card"><h2>Made by the community</h2><p>An Intermountain admin tested this game before it went on the Store. It runs walled off, so it can\'t use the internet or see your files.</p></div>'}</div></div></div>`;
      return;
    }
    storeDetail = null;
  }
  // the big banner: whatever comes out next, else whatever just came out, else the newest game
  const withDates = items.filter(bannerState);
  const hero = withDates.filter(x => bannerState(x) === 'today')[0] || withDates.filter(x => bannerState(x) === 'soon').sort((a, b) => soonKey(a) - soonKey(b))[0] || withDates[0] || items[0];
  const upcoming = items.filter(x => bannerState(x) === 'soon' && x !== hero);
  const others = items.filter(x => x !== hero && !upcoming.includes(x));
  let h = `<div class="swrap">`;
  h += hero ? bannerHtml(hero, false) : `<div class="snote">${st.loaded ? 'Nothing on the Store yet.' : 'Loading the Store…'}</div>`;
  if (upcoming.length) h += `<div class="shead"><h3>Coming soon</h3></div><div class="sgrid">${upcoming.map(cardHtml).join('')}</div>`;
  h += `<div class="shead"><h3>All games</h3><small>${items.length} on the Store</small></div><div class="sgrid">${items.map(cardHtml).join('')}</div>`;
  if (st.error) h += `<div class="snote" style="margin-top:14px">Community games couldn't load: ${esc(st.error)}</div>`;
  h += myAppsHtml() + '</div>';
  $('store').innerHTML = h; $('store').scrollTop = keep;
}
$('store').addEventListener('click', async e => {
  const b = e.target.closest('[data-s]'); if (!b) return;
  const a = b.dataset.s, id = b.dataset.id;
  if (a === 'detail') { storeDetail = id; renderStore(); $('store').scrollTop = 0; }
  else if (a === 'back') { storeDetail = null; renderStore(); }
  else if (a === 'get') {
    e.stopPropagation(); b.disabled = true; b.textContent = 'Getting…';
    const r = await window.launcher.store.get(id);
    if (!r.ok) { storeMsg[id] = r.error; b.disabled = false; renderStore(); return; }
    selected = id; try { localStorage.setItem('sel', id); } catch {}
    setTab('library');
  }
  else if (a === 'open') { e.stopPropagation(); selected = id; try { localStorage.setItem('sel', id); } catch {} setTab('library'); }
  else if (a === 'newapp') openSubmit(null);
  else if (a === 'update') openSubmit((myApps?.apps || []).find(x => x.id === id), true);
  else if (a === 'resend') openSubmit((myApps?.apps || []).find(x => x.id === id), false);
  else if (a === 'publish') {
    b.disabled = true; const r = await window.launcher.dev.publish(id);
    myMsg[id] = r.ok ? ['good', 'It\'s on the Store! 🎉'] : [r.needPay ? '' : 'bad', r.error]; await loadMyApps(); window.launcher.store.refresh();
  }
  else if (a === 'devinfo') { $('acctMenu').hidden = false; }
});

// ---------- My apps (devs) ----------
let myMsg = {};
async function loadMyApps() { const r = await window.launcher.dev.apps(); myApps = r.ok ? r : { apps: [], error: r.error }; renderStore(); }
const STATUS_TXT = { pending: 'Waiting for review', approved: 'Approved', live: 'On the Store', rejected: 'Needs changes', removed: 'Taken down' };
function myAppsHtml() {
  if (!lib.dev && !lib.admin) return `<div class="shead"><h3>Make your own</h3></div><div class="snote">Made a game? Devs can put their games on the Store. Get a <b>Developer profile</b> to start (from your account menu).</div>`;
  const apps = myApps?.apps || [];
  let h = `<div class="shead"><h3>My apps</h3><button class="cta" data-s="newapp" style="padding:8px 14px">+ Put a game on the Store</button></div><div class="myapps">`;
  if (!myApps) h += '<div class="snote">Loading…</div>';
  else if (myApps.error) h += `<div class="snote">${esc(myApps.error)}</div>`;
  else if (!apps.length) h += '<div class="snote">You haven\'t sent any games yet. Make one in INTERMOUNTAIN STUDIO, press Export, then press "Put a game on the Store".</div>';
  for (const a of apps) {
    const m = myMsg[a.id];
    let acts = '';
    if (a.status === 'approved') acts = `<button class="pay" data-s="publish" data-id="${esc(a.id)}">${myApps.admin ? 'Publish · free for admins' : `Publish · ${esc(myApps.price || '$15')}`}</button>`;
    if (a.status === 'rejected' || a.status === 'pending') acts += `<button data-s="resend" data-id="${esc(a.id)}">${a.status === 'rejected' ? 'Fix & send again' : 'Send a newer file'}</button>`;
    if (a.status === 'live') acts += `<button data-s="update" data-id="${esc(a.id)}">Send an update</button>`;
    const sub = a.status === 'pending' ? 'An admin will test it soon. We\'ll email you when it\'s checked.'
      : a.status === 'approved' ? (myApps.admin ? 'Approved! Publish it to put it on the Store.' : `Approved! To put it on the Store, pay ${myApps.price || '$15'}. Paying in the Launcher is coming soon.`)
      : a.status === 'live' ? (a.updatePending ? 'v' + a.version + ' is on the Store. Your update is waiting for review.' : 'v' + a.version + ' is on the Store.' + (a.release && Date.now() < new Date(a.release + 'T00:00').getTime() ? ` Countdown to ${a.release} is showing.` : ''))
      : a.status === 'rejected' ? 'Not approved yet. Read the note, fix it and send it again.' : 'An admin took it off the Store.';
    h += `<div class="arow"><div class="thumb">${a.cover ? `<img src="${esc(a.cover)}" alt="">` : esc(initials(a.title))}</div>
      <div><b>${esc(a.title)}</b><span class="pill ${esc(a.status)}">${esc(STATUS_TXT[a.status] || a.status)}</span>${a.updatePending ? '<span class="pill update">Update in review</span>' : ''}<div class="sub2">${esc(sub)}</div></div>
      <div class="acts">${acts}</div>
      ${a.note ? `<div class="reviewnote"><b>Note from the reviewer:</b> ${esc(a.note)}</div>` : ''}
      ${m ? `<div class="amsg2 ${m[0]}">${esc(m[1])}</div>` : ''}</div>`;
  }
  return h + '</div>';
}

// ---------- submit / update form ----------
const subModal = $('subModal'), subForm = $('subForm');
let subEdit = null, subCover = '', subPicked = null, subDiscord = '', subDiscordUrl = '';
function dscPreview() {
  const f = subForm.elements, img = subDiscord || subDiscordUrl;
  $('dscImg').style.backgroundImage = img ? `url("${img.replace(/"/g, '')}")` : 'url("art/icon.png")';
  $('dscTitle').textContent = f.title.value.trim() || 'Game name';
  $('dscSub').textContent = f.discordSub.value.trim();
  $('dscImg').title = f.discordBody.value.trim() || f.title.value.trim();
}
subForm.addEventListener('input', dscPreview);
$('subDiscordBtn').addEventListener('click', async () => {
  const r = await window.launcher.dev.pickDiscord(); if (!r) return;
  if (r.error) { $('subMsg').className = 'msg bad'; $('subMsg').textContent = r.error; return; }
  subDiscord = r.image; $('subDiscord').textContent = 'New picture picked.'; dscPreview();
});
function openSubmit(app, isUpdate) {
  subEdit = app ? { id: app.id, update: !!isUpdate } : null; subPicked = null; subCover = app?.cover || ''; subDiscord = ''; subDiscordUrl = app?.discord?.image || '';
  subForm.reset();
  if (app) for (const k of ['title', 'tagline', 'genre', 'release', 'about', 'controls']) subForm.elements[k].value = app[k] || '';
  if (app) { subForm.elements.discordSub.value = app.discord?.subheading || ''; subForm.elements.discordBody.value = app.discord?.body || ''; }
  $('subDiscord').textContent = subDiscordUrl ? 'Keeping your Discord picture. Pick another to change it.' : 'Square pictures look best. If you skip it, Discord shows the Intermountain logo.';
  dscPreview();
  $('subTitle').textContent = isUpdate ? `Update ${app.title}` : app ? `Send ${app.title} again` : 'Put a game on the Store';
  $('subChangesL').hidden = !isUpdate;
  $('subFile').textContent = app ? 'Pick the new version of your game file (.html).' : 'One .html file, 8 MB max. In INTERMOUNTAIN STUDIO, press Export to make one.';
  $('subCoverImg').hidden = !subCover; $('subCoverImg').src = subCover || ''; $('subCover').textContent = subCover ? '' : 'Optional. Wide pictures look best.';
  $('subMsg').textContent = ''; $('subMsg').className = 'msg'; $('subOk').disabled = false;
  subModal.hidden = false;
}
$('subCancel').addEventListener('click', () => { subModal.hidden = true; });
$('subFileBtn').addEventListener('click', async () => {
  const r = await window.launcher.dev.pickFile(); if (!r) return;
  if (r.error) { $('subMsg').className = 'msg bad'; $('subMsg').textContent = r.error; return; }
  subPicked = r; $('subFile').textContent = `${r.name} · ${fmtSize(r.size)}`; $('subMsg').textContent = '';
  if (!subForm.elements.title.value && r.title) subForm.elements.title.value = r.title;
});
$('subCoverBtn').addEventListener('click', async () => {
  const r = await window.launcher.dev.pickCover(); if (!r) return;
  if (r.error) { $('subMsg').className = 'msg bad'; $('subMsg').textContent = r.error; return; }
  subCover = r.cover; $('subCoverImg').src = subCover; $('subCoverImg').hidden = false; $('subCover').textContent = '';
});
subForm.addEventListener('submit', async e => {
  e.preventDefault();
  if (!subPicked) { $('subMsg').className = 'msg bad'; $('subMsg').textContent = 'Pick your game file first.'; return; }
  const f = Object.fromEntries(new FormData(subForm));
  $('subOk').disabled = true; $('subMsg').className = 'msg'; $('subMsg').textContent = 'Sending… (big games take a moment)';
  const r = await window.launcher.dev.submit({ ...f, cover: subCover, discordImage: subDiscord, id: subEdit?.id || '' });
  $('subOk').disabled = false;
  if (!r.ok) { $('subMsg').className = 'msg bad'; $('subMsg').textContent = r.error || 'Could not send it.'; return; }
  $('subMsg').className = 'msg good'; $('subMsg').textContent = r.updatePending ? 'Update sent! An admin will check it, and your game stays on the Store meanwhile.' : 'Sent! An admin will test it, and we\'ll email you when it\'s checked.';
  setTimeout(() => { subModal.hidden = true; }, 1800);
  loadMyApps();
});

// ---------- App Approver (admins) ----------
let appr = null, apprTab = 'review', apprOpen = null, apprMsg = {};
function apprBadge() { const g = lib.games.find(x => x.id === 'app-approver'); const el = $('apprCount'); if (el && g) el.textContent = g.reviewCount ? `${g.reviewCount} waiting` : 'All caught up'; }
async function loadApprover() { const r = await window.launcher.approver.list(); appr = r.ok ? r.apps : { error: r.error }; renderApprover(); }
function renderApprover() {
  if (appr === null) { appr = undefined; loadApprover(); }
  const apps = Array.isArray(appr) ? appr : [];
  const groups = {
    review: apps.filter(a => a.status === 'pending' || a.updatePending),
    approved: apps.filter(a => a.status === 'approved'),
    live: apps.filter(a => a.status === 'live'),
    closed: apps.filter(a => a.status === 'rejected' || a.status === 'removed'),
  };
  const names = { review: 'Waiting for review', approved: 'Approved · not paid yet', live: 'On the Store', closed: 'Rejected & taken down' };
  const list = groups[apprTab] || [];
  const g = lib.games.find(x => x.id === 'app-approver') || {};
  let h = `<div id="apprRoot"><section class="hero" style="background:#1d1430;height:220px"><div class="ttl"><h1 style="color:var(--accent)">App Approver <span class="badge" style="font-size:14px;padding:4px 8px">ADMIN</span></h1><p>Test games devs sent to the Store, then approve or reject them. Devs get an email either way.</p></div></section>
    <div class="content" style="display:block"><div style="display:flex;align-items:center;gap:12px"><b id="apprCount" style="color:var(--muted);font-size:13px">${g.reviewCount ? g.reviewCount + ' waiting' : 'All caught up'}</b><span style="flex:1"></span><button class="cta ghost" data-ap="reload" style="padding:7px 12px">Refresh</button></div>
    <div class="apprtabs">${Object.keys(groups).map(k => `<button class="${k === apprTab ? 'on' : ''}" data-ap="tab" data-k="${k}">${names[k]} (${groups[k].length})</button>`).join('')}</div><div class="myapps">`;
  if (appr === undefined) h += '<div class="snote">Loading…</div>';
  else if (appr && appr.error) h += `<div class="snote">${esc(appr.error)}</div>`;
  else if (!list.length) h += `<div class="snote">${apprTab === 'review' ? 'Nothing to review. 🎉' : 'Nothing here.'}</div>`;
  for (const a of list) {
    const isUpd = a.status === 'live' && a.updatePending;
    const open = apprOpen === a.id, m = apprMsg[a.id];
    let acts = `<button data-ap="test" data-id="${esc(a.id)}" ${isUpd ? 'data-next="1"' : ''}>▶ Test play${isUpd ? ' update' : ''}</button>`;
    if (apprTab === 'review') acts += `<button data-ap="open" data-id="${esc(a.id)}">${open ? 'Close' : 'Review…'}</button>`;
    if (apprTab === 'approved') acts += `<button class="no" data-ap="open" data-id="${esc(a.id)}">${open ? 'Close' : 'Reject…'}</button>`;
    if (apprTab === 'live') acts += `<button class="no" data-ap="open" data-id="${esc(a.id)}">${open ? 'Close' : 'Take down…'}</button>`;
    if (a.status === 'removed') acts += `<button data-ap="decide" data-d="restore" data-id="${esc(a.id)}">Put back</button>`;
    if (a.status === 'rejected') acts += `<button data-ap="open" data-id="${esc(a.id)}">${open ? 'Close' : 'Approve anyway…'}</button>`;
    const shown = isUpd && a.next ? a.next : a;   // an update shows the NEW name/text/pictures it wants
    const dsc = shown.discord || {};
    const when = new Date(isUpd ? a.nextAt : (a.updated || a.created)).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    h += `<div class="arow"><div class="thumb">${a.cover ? `<img src="${esc(a.cover)}" alt="">` : esc(initials(a.title))}</div>
      <div><b>${esc(a.title)}</b><span class="pill ${isUpd ? 'update' : esc(a.status)}">${isUpd ? 'Update' : esc(STATUS_TXT[a.status] || a.status)}</span>
      <div class="sub2">by ${esc(a.dev)} (${esc(a.owner)}) · ${fmtSize(isUpd ? a.nextSize : a.size)} · ${esc(when)}${a.reviewedBy ? ' · checked by ' + esc(a.reviewedBy) : ''}${a.paid ? ' · paid: ' + esc(a.paid) : ''}</div></div>
      <div class="acts">${acts}</div>
      ${a.note && !open ? `<div class="reviewnote"><b>Note:</b> ${esc(a.note)}</div>` : ''}
      ${open ? `<div class="apprdet"><div>${isUpd && shown.title !== a.title ? `<p><b>New name:</b> ${esc(shown.title)} (was ${esc(a.title)})</p>` : ''}<p><b>${esc(shown.tagline)}</b></p><p>${esc(shown.about || '(no description)')}</p>${shown.controls ? `<p><b>Controls:</b> ${esc(shown.controls)}</p>` : ''}${shown.genre ? `<p><b>Genre:</b> ${esc(shown.genre)}</p>` : ''}${shown.release ? `<p><b>Release date:</b> ${esc(shown.release)}</p>` : ''}${isUpd && a.nextNote ? `<p><b>What changed:</b> ${esc(a.nextNote)}</p>` : ''}
          ${shown.cover && shown.cover !== a.cover ? `<p><b>New cover:</b><br><img src="${esc(shown.cover)}" alt="" style="width:200px;border-radius:6px;margin-top:4px"></p>` : ''}
          <p style="margin-top:10px"><b>Discord card:</b></p><div class="dsc"><div class="dimg" style="background-image:url('${esc(dsc.image || 'art/icon.png')}')"><i></i></div><div class="dt"><div class="dh">Playing Intermountain</div><b>${esc(dsc.title || shown.title)}</b><span>${esc(dsc.subheading || '')}</span><span style="color:#b5bac1">Hover text: ${esc(dsc.body || dsc.title || shown.title)}</span></div></div>
          <p style="color:var(--muted);font-size:12px">Check: it works, it's family friendly, no scary links or asking for personal info, and the name and picture fit.</p></div>
        <div><textarea id="apprNote" maxlength="500" placeholder="Note to the dev (optional, they'll see it)">${esc(a.note || '')}</textarea>
          <div class="acts" style="margin-top:8px">${apprTab === 'live' && !isUpd ? `<button class="no" data-ap="decide" data-d="remove" data-id="${esc(a.id)}">Take it down</button>`
            : `${apprTab !== 'approved' ? `<button class="go" data-ap="decide" data-d="approve" data-id="${esc(a.id)}">Approve</button>` : ''}<button class="no" data-ap="decide" data-d="reject" data-id="${esc(a.id)}">Reject</button>`}</div></div></div>` : ''}
      ${m ? `<div class="amsg2 ${m[0]}">${esc(m[1])}</div>` : ''}</div>`;
  }
  h += '</div></div></div>';
  $('page').innerHTML = h;
}
$('page').addEventListener('click', async e => {
  const b = e.target.closest('[data-ap]'); if (!b) return;
  const a = b.dataset.ap, id = b.dataset.id;
  if (a === 'tab') { apprTab = b.dataset.k; apprOpen = null; renderApprover(); }
  else if (a === 'reload') { appr = undefined; renderApprover(); loadApprover(); }
  else if (a === 'open') { apprOpen = apprOpen === id ? null : id; renderApprover(); }
  else if (a === 'test') { b.disabled = true; b.textContent = 'Opening…'; const r = await window.launcher.approver.test(id, !!b.dataset.next); if (!r.ok) apprMsg[id] = ['bad', r.error]; renderApprover(); }
  else if (a === 'decide') {
    const d = b.dataset.d, note = ($('apprNote') || {}).value || '';
    b.disabled = true;
    const r = await window.launcher.approver.decide(id, d, note);
    apprMsg[id] = r.ok ? ['good', { approve: 'Approved. We emailed the dev.', reject: 'Rejected. We emailed the dev.', remove: 'Taken down. We emailed the dev.', restore: 'It\'s back on the Store.' }[d]] : ['bad', r.error];
    apprOpen = null; await loadApprover();
  }
});
