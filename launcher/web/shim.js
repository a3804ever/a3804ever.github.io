// Intermountain Launcher, WEB APP edition.
// This file does in the browser what main.js + account.js + preload.js do in the desktop app, and gives
// launcher.js the same `window.launcher` it gets there. Games are "installed" into the browser's offline
// storage (Cache Storage) and played inside the app window. Server: the same Apps Script as the desktop app.
(() => {
  const CFG = window.IML_WEB;   // written by build-web.js: { version, server, bugEmail, catalog, manifest, official }
  const catalog = CFG.catalog, manifest = CFG.manifest;
  const GAMES_CACHE = 'iml-games-v1';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = id => document.getElementById(id);
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.error(e); } },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const unhex = h => new Uint8Array((h.match(/../g) || []).map(x => parseInt(x, 16)));
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const playUrl = (id, f = 'index.html') => new URL(`play/${id}/${f}`, location.href).href;

  // ---------- saved state (same shape as the desktop library.json) ----------
  let state = Object.assign({ installed: {}, playtime: {}, lastPlayed: {}, unlocked: {}, mods: {}, owned: {}, community: {} }, ls.get('iml.state', {}));
  const saveState = () => ls.set('iml.state', state);
  let running = null;            // { id, started, frame, sandboxed, review }
  const busy = {};
  const listeners = { library: [], progress: [], chat: [] };
  const COMMUNITY_RE = /^c[a-f0-9]{10}$/;
  const COMMUNITY_THEME = { bg: '#101a33', accent: '#8fb8ff', icon: '#24345e' };

  // ---------- server ----------
  async function postJSON(obj, keepalive) {
    const r = await fetch(CFG.server, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(obj), redirect: 'follow', keepalive: !!keepalive });
    return r.json();
  }
  // ================= accounts (port of account.js) =================
  let account = ls.get('iml.account', null); if (!account || !account.token) account = null;
  let cloud = ls.get('iml.cloud', {}) || {};
  let offline = false, reviewCount = 0;
  const timers = {};
  const saveFiles = () => { if (account) ls.set('iml.account', account); else ls.del('iml.account'); ls.set('iml.cloud', cloud); };
  const mine = () => (account ? (cloud[account.email] = cloud[account.email] || {}) : {});
  async function call(action, body = {}, keepalive) {
    if (!CFG.server) return { ok: false, error: 'Accounts are not set up yet.' };
    try {
      const r = await postJSON({ app: 'intermountain-launcher', action, ...body }, keepalive);
      offline = false;
      if (r && r.signedOut && account) signOutLocal();
      return r || { ok: false, error: 'No answer from the server.' };
    } catch (e) { offline = true; return { ok: false, offline: true, error: "Can't reach the Intermountain server. Check your internet." }; }
  }
  async function pwHash(email, password) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('intermountain-v1:' + String(email).trim().toLowerCase()), iterations: 200000 }, k, 256);
    return hex(bits);
  }
  async function startSession(r) {
    account = { token: r.token, email: r.email, username: r.username, admin: !!r.admin, tester: !!r.tester };
    const adoptLocal = !state.owner || state.owner === account.email;
    if (!adoptLocal) { state.playtime = {}; state.lastPlayed = {}; state.unlocked = {}; state.owned = {}; }
    state.owner = account.email; state.localSaveOwner = state.localSaveOwner || (adoptLocal ? account.email : '');
    saveState(); saveFiles();
    await pullLauncher();
    for (const key of saveKeys()) await pullSave(key);
    push(); checkAdmin();
    return { ok: true, username: account.username, email: account.email };
  }
  function signOutLocal() {
    account = null; saveFiles();
    state.playtime = {}; state.lastPlayed = {}; state.unlocked = {}; state.owned = {}; saveState();
    reviewCount = 0; push();
  }
  async function pullLauncher() {
    const r = await call('getSave', { token: account.token, game: '_launcher' });
    if (!r.ok) return;
    const c = r.data || {};
    for (const [id, s] of Object.entries(c.playtime || {})) state.playtime[id] = Math.max(state.playtime[id] || 0, Number(s) || 0);
    for (const [id, t] of Object.entries(c.lastPlayed || {})) state.lastPlayed[id] = Math.max(state.lastPlayed[id] || 0, Number(t) || 0);
    // a newer unlock on another computer (e.g. after a new code) replaces an older key here
    for (const [id, u] of Object.entries(c.unlocked || {})) if (/^[a-f0-9]{64}$/.test(u?.key || '') && (!state.unlocked[id] || ((Number(u.at) || 0) > (Number(state.unlocked[id].at) || 0) && u.key !== state.unlocked[id].key))) state.unlocked[id] = u;
    state.owned = state.owned || {};
    for (const [id, t] of Object.entries(c.owned || {})) if (/^[a-z0-9-]{2,40}$/.test(id) && !state.owned[id]) state.owned[id] = Number(t) || Date.now();
    for (const [id, m] of Object.entries(c.community || {})) if (COMMUNITY_RE.test(id) && !state.community?.[id] && m && typeof m.title === 'string') (state.community = state.community || {})[id] = m;
    saveState();
    await pushNow('_launcher');
  }
  function launcherData() {
    const community = {};
    for (const id of Object.keys(state.owned || {})) if (state.community?.[id]) { const { cover, ...m } = state.community[id]; community[id] = m; }
    return { playtime: state.playtime, lastPlayed: state.lastPlayed, unlocked: state.unlocked, owned: state.owned || {}, community };
  }
  const saveKeys = () => [...new Set(catalog.filter(g => g.save).map(g => g.save.key))];
  async function pullSave(key) {
    const r = await call('getSave', { token: account.token, game: key });
    if (!r.ok) return;
    const m = mine(); if (m[key]?.dirty) return;
    m[key] = { data: r.data || {}, exists: !!r.exists }; saveFiles();
  }
  function loadFor(g) {
    if (!account || !g.save) return { prefix: g.save?.prefix || '', data: null, adopt: true };
    const s = mine()[g.save.key];
    if (s && s.exists) return { prefix: g.save.prefix, data: s.data, adopt: false };
    const adopt = !state.localSaveOwner || state.localSaveOwner === account.email;
    return { prefix: g.save.prefix, data: adopt ? null : {}, adopt };
  }
  function putFromGame(g, data) {
    if (!account || !g.save) return;
    const clean = {}; for (const [k, v] of Object.entries(data || {})) if (k.startsWith(g.save.prefix) && typeof v === 'string' && v.length < 20000) clean[k] = v;
    mine()[g.save.key] = { data: clean, exists: true, dirty: true };
    if (state.localSaveOwner !== account.email) { state.localSaveOwner = account.email; saveState(); }
    saveFiles(); schedule(g.save.key);
  }
  function schedule(key, ms = 3000) { clearTimeout(timers[key]); timers[key] = setTimeout(() => pushNow(key), ms); }
  async function pushNow(key, keepalive) {
    if (!account) return;
    clearTimeout(timers[key]);
    const data = key === '_launcher' ? launcherData() : mine()[key]?.data;
    if (!data) return;
    const r = await call('putSave', { token: account.token, game: key, data }, keepalive);
    if (key !== '_launcher' && r.ok && mine()[key]) { mine()[key].dirty = false; saveFiles(); }
    if (!r.ok && r.offline) schedule(key, 60000);
  }
  function flush(keepalive) {
    if (!account) return Promise.resolve();
    const keys = ['_launcher', ...Object.entries(mine()).filter(([, v]) => v.dirty).map(([k]) => k)];
    return Promise.race([Promise.all(keys.map(k => pushNow(k, keepalive))), sleep(5000)]);
  }
  const changed = () => schedule('_launcher', 2000);
  const acctPub = () => ({ signedIn: !!account, username: account?.username || '', email: account?.email || '', admin: !!account?.admin, reviewCount, offline, configured: !!CFG.server });
  async function authed(action, body = {}) {
    if (!account) return { ok: false, error: 'Sign in first.' };
    const r = await call(action, { ...body, token: account.token });
    if (r.signedOut) push();
    return r;
  }
  async function checkAdmin() { if (!account) return; const r = await call('me', { token: account.token }); if (r.ok) { account.admin = !!r.admin; account.tester = !!r.tester; reviewCount = Number(r.reviewCount) || 0; saveFiles(); push(); } }
  async function refresh() {
    if (!account) return;
    const r = await call('me', { token: account.token });
    if (r.ok) {
      if ((r.username && r.username !== account.username) || !!r.admin !== !!account.admin) { account.username = r.username || account.username; account.admin = !!r.admin; saveFiles(); }
      reviewCount = Number(r.reviewCount) || 0; await pullLauncher(); for (const k of saveKeys()) await pullSave(k);
    }
    push();
  }
  setInterval(() => { if (account && offline) refresh(); }, 120000);

  // ================= library (port of main.js) =================
  function communityItem(id) {
    const m = COMMUNITY_RE.test(id) && state.community[id]; if (!m) return null;
    return { id, title: m.title, genre: m.genre || 'Game', players: 'Single player', tagline: m.tagline || '', about: m.about || '', controls: m.controls || '',
      dev: m.dev, cover: m.cover || '', release: m.release || '', version: String(m.version || 1), size: Number(m.size) || 0, theme: COMMUNITY_THEME, community: true };
  }
  const gameById = id => catalog.find(x => x.id === id) || communityItem(id);
  const visible = g => g.locked ? !!state.unlocked[g.id] : !!state.owned[g.id];
  function releaseTime(g) { const y = /^(\d{4})$/.exec(g.release || ''); if (y) return new Date(+y[1] + 1, 0, 1).getTime(); const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(g.release || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : 0; }
  const releaseYear = g => { const y = /^(\d{4})$/.exec(g.release || ''); return y ? +y[1] : 0; };
  const released = g => Date.now() >= releaseTime(g);
  let storeCache = { apps: [], loaded: false, error: null };
  const storeMine = new Set();
  const isAdmin = () => !!account?.admin;
  // admins and testers can get official games before they come out
  const canGet = g => released(g) || isAdmin() || (!g.community && !!account?.tester) || (g.community && storeMine.has(g.id));

  function snapshot() {
    const acct = acctPub();
    const lib = [...catalog.filter(visible), ...Object.keys(state.owned).map(communityItem).filter(g => g && visible(g))].map(g => ({
      id: g.id, title: g.title, genre: g.genre, players: g.players, tagline: g.tagline, about: g.about, controls: g.controls,
      art: g.art, cover: g.cover || '', dev: g.dev || '', community: !!g.community, theme: g.theme, badge: g.badge || null, mods: g.mods || null, comingSoon: !!g.comingSoon,
      available: g.community ? true : !g.comingSoon && !!manifest[g.id],
      version: g.community ? g.version : manifest[g.id]?.version || null,
      size: g.community ? g.size : manifest[g.id]?.size || 0,
      installed: state.installed[g.id] || null,
      playtime: state.playtime[g.id] || 0,
      lastPlayed: state.lastPlayed[g.id] || 0,
      busy: busy[g.id] || null,
    }));
    if (acct.signedIn && acct.admin) lib.push({ id: 'app-approver', tool: true, title: 'App Approver', badge: 'ADMIN', tagline: 'Review games devs sent to the Store.', theme: { bg: '#1d1430', accent: '#ffb347', icon: '#3a2400' }, reviewCount: acct.reviewCount, available: true });
    const storeItems = [
      ...catalog.filter(g => !g.locked && !g.comingSoon && manifest[g.id]).map(g => ({ id: g.id, title: g.title, dev: 'Intermountain Games', genre: g.genre, players: g.players, tagline: g.tagline, about: g.about, controls: g.controls,
        art: g.art, theme: g.theme, release: g.release || '', banner: g.banner || null, size: manifest[g.id].size, official: true })),
      ...storeCache.apps.map(a => ({ id: a.id, title: a.title, dev: a.dev, genre: a.genre || 'Game', players: 'Single player', tagline: a.tagline, about: a.about, controls: a.controls,
        cover: a.cover, theme: COMMUNITY_THEME, release: a.release || '', size: a.size, version: String(a.version), updated: a.updated })),
    ].map(x => ({ ...x, inLibrary: !!state.owned[x.id], installed: !!state.installed[x.id], released: released(x), releaseAt: releaseTime(x), releaseYear: releaseYear(x), canGet: canGet({ ...x, community: !x.official }) }));
    return {
      games: lib,
      store: { items: storeItems, loaded: storeCache.loaded, error: storeCache.error },
      running: running?.id || null,
      appVersion: CFG.version,
      update: updater.public(),
      account: acctPub(),
      dev: catalog.some(g => g.dev && state.unlocked[g.id]),
      admin: !!acct.admin,
    };
  }
  function push() { const s = snapshot(); for (const f of listeners.library) f(s); }
  const progress = (id, pct, label) => { for (const f of listeners.progress) f({ id, pct, label }); };

  // ---------- secret codes (sealed games), same files + keys as the desktop app ----------
  const sealedCache = {};
  async function readSealed(g) { return sealedCache[g.id] = sealedCache[g.id] || fetch(g.sealed, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('missing'); return r.json(); }); }
  async function aesOpen(keyBytes, o) {
    const k = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
    const data = b64(o.data), tag = b64(o.tag), both = new Uint8Array(data.length + tag.length); both.set(data); both.set(tag, data.length);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(o.iv) }, k, both));   // throws if the key is wrong
  }
  async function derive(code, salt) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(salt), iterations: 400000 }, k, 256));
  }
  const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 64);
  async function redeem(code) {
    const c = normCode(code);
    for (const k in sealedCache) delete sealedCache[k];   // always check against the newest locked files
    await sleep(900);
    if (c.length < 4) return { ok: false };
    const unlocked = [];
    for (const g of catalog.filter(x => x.sealed)) {
      let s; try { s = await readSealed(g); } catch { continue; }
      let key = null;
      if (s.wraps) { for (const w of s.wraps) { try { key = await aesOpen(await derive(c, w.salt), w); break; } catch {} } }
      else key = await derive(c, s.salt);
      if (!key) continue;
      try { await aesOpen(key, s); } catch { continue; }
      const already = !!state.unlocked[g.id] && state.unlocked[g.id].key === hex(key);
      state.unlocked[g.id] = { key: hex(key), at: Date.now() };
      unlocked.push({ id: g.id, title: g.title, already });
    }
    if (!unlocked.length) return { ok: false };
    saveState(); push(); changed();
    for (const u of unlocked) if (state.installed[u.id]?.version !== manifest[u.id]?.version) install(u.id);
    return { ok: true, id: unlocked[0].id, title: unlocked.map(u => u.title).join(' and '), already: unlocked.every(u => u.already), items: unlocked };
  }

  // ---------- install / update / uninstall (into Cache Storage) ----------
  // the little script official games get at the top, so they can talk to the Launcher (mods, bug reports, multiplayer, Quit)
  const BRIDGE = `<script src="../../web/game-bridge.js"></script>`;
  const withBridge = html => /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + BRIDGE) : BRIDGE + html;
  async function download(url, onBytes) {
    const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`Download failed (${r.status}).`);
    if (!r.body || !r.body.getReader) { const b = new Uint8Array(await r.arrayBuffer()); onBytes(b.length); return b; }
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }
  const htmlResp = s => new Response(s, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  async function install(id) {
    const g = gameById(id);
    if (g?.community) return installCommunity(g);
    if (!g || !visible(g) || g.comingSoon || !manifest[id] || busy[id] || running?.id === id) return;
    busy[id] = 'installing'; push();
    try {
      progress(id, 0, 'Preparing…'); await sleep(200);
      const total = manifest[id].size || 1; let done = 0;
      const tick = n => { done += n; progress(id, Math.min(0.99, done / total), `Installing… ${(done / 1048576).toFixed(1)} of ${(total / 1048576).toFixed(1)} MB`); };
      let html;
      if (g.sealed) {
        const u = state.unlocked[g.id]; if (!u) throw new Error('This game is locked.');
        const s = await readSealed(g); tick(b64(s.data).length);
        try { html = new TextDecoder().decode(await aesOpen(unhex(u.key), s)); }
        catch { throw new Error(`This update needs your code again. Press "Redeem code" at the top and type it in, and ${g.title} will update.`); }
      } else html = new TextDecoder().decode(await download(`games/${id}/index.html`, tick));
      const three = await download('three.min.js', tick);
      const cache = await caches.open(GAMES_CACHE);
      await cache.put(playUrl(id, 'three.min.js'), new Response(three, { headers: { 'Content-Type': 'text/javascript' } }));
      await cache.put(playUrl(id), htmlResp(withBridge(html)));
      state.installed[id] = { version: manifest[id].version, at: Date.now() };
      saveState();
      progress(id, 1, 'Ready to play');
      askPersist();
    } catch (e) { alert(`${g.title} could not be installed.\n\n${e.message}`); }
    finally { delete busy[id]; push(); }
  }
  async function installCommunity(g) {
    const id = g.id;
    if (!visible(g) || busy[id] || running?.id === id) return;
    busy[id] = 'installing'; push();
    try {
      progress(id, 0.05, 'Downloading from the Store…');
      const r = await authed('appFile', { id });
      if (!r.ok) throw new Error(r.error || 'Could not download it.');
      const html = String(r.html || '');
      progress(id, 0.9, 'Installing…');
      const cache = await caches.open(GAMES_CACHE);
      await cache.put(playUrl(id, 'game.html'), htmlResp(html));
      state.installed[id] = { version: String(r.version || 1), at: Date.now() };
      if (state.community[id]) { state.community[id].version = r.version; state.community[id].size = new Blob([html]).size; }
      saveState();
      progress(id, 1, 'Ready to play');
    } catch (e) { alert(`${g.title} could not be installed.\n\n${e.message}`); }
    finally { delete busy[id]; push(); }
  }
  async function uninstall(id) {
    const g = gameById(id);
    if (!g || !state.installed[id] || busy[id] || running?.id === id) return;
    if (!confirm(`Uninstall ${g.title}?\n\nYour play time and saves stay. You can install it again any time.`)) return;
    busy[id] = 'uninstalling'; push();
    try {
      const cache = await caches.open(GAMES_CACHE);
      for (const req of await cache.keys()) if (req.url.startsWith(new URL(`play/${id}/`, location.href).href)) await cache.delete(req);
      delete state.installed[id]; saveState();
    } finally { delete busy[id]; push(); }
  }
  // games still installed after the browser cleared its storage? fix the library to match
  async function checkInstalled() {
    try {
      const cache = await caches.open(GAMES_CACHE); let fixed = false;
      for (const id of Object.keys(state.installed)) {
        const f = COMMUNITY_RE.test(id) ? 'game.html' : 'index.html';
        if (!(await cache.match(playUrl(id, f)))) { delete state.installed[id]; fixed = true; }
      }
      if (fixed) { saveState(); push(); }
    } catch {}
  }
  let persistAsked = false;
  function askPersist() { if (persistAsked) return; persistAsked = true; try { navigator.storage?.persist?.(); } catch {} }

  // ---------- mods (kept in this app's storage instead of a folder) ----------
  const modStore = () => ls.get('iml.mods', {}) || {};
  function listMods(key) {
    return (modStore()[key] || []).map(m => ({ id: m.id, name: m.name, version: m.version || '', author: m.author || '', description: m.description || '', enabled: state.mods[`${key}/${m.id}`] !== false, error: m.code ? null : "Can't find mod.js", code: m.code }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  function addMod(key, meta, code) {
    const all = modStore(), list = all[key] = all[key] || [];
    const base = String(meta.id || meta.name || 'mod').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'mod';
    let id = base, n = 2; while (list.some(m => m.id === id)) id = `${base}-${n++}`;
    list.push({ id, name: String(meta.name || id).slice(0, 60), version: String(meta.version || '').slice(0, 20), author: String(meta.author || '').slice(0, 40), description: String(meta.description || '').slice(0, 200), code: String(code).slice(0, 500000) });
    ls.set('iml.mods', all);
  }
  function removeMod(key, id) { const all = modStore(); all[key] = (all[key] || []).filter(m => m.id !== id); ls.set('iml.mods', all); delete state.mods[`${key}/${id}`]; saveState(); }
  async function addExampleMod(key) { const [meta, code] = await Promise.all([fetch('mods-example/rush-hour/mod.json').then(r => r.json()), fetch('mods-example/rush-hour/mod.js').then(r => r.text())]); addMod(key, { ...meta, id: 'rush-hour' }, code); }
  function pickFiles(accept, multiple) {
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multiple; i.style.display = 'none';
      i.addEventListener('change', () => { res([...i.files]); i.remove(); }); i.addEventListener('cancel', () => { res([]); i.remove(); });
      document.body.appendChild(i); i.click();
    });
  }
  async function pickMod(key) {
    const files = await pickFiles('.json,.js', true); if (!files.length) return;
    const json = files.find(f => /\.json$/i.test(f.name)), js = files.filter(f => /\.js$/i.test(f.name));
    let meta = {};
    if (json) { try { meta = JSON.parse(await json.text()); } catch { alert("That mod.json is broken. Check it and try again."); return; } }
    const main = js.find(f => f.name === (meta.main || 'mod.js')) || js[0];
    if (!main) { alert('Pick the mod.js file (and its mod.json) together. Hold Shift or Ctrl/Cmd to pick both.'); return; }
    addMod(key, { name: meta.name || main.name.replace(/\.js$/i, ''), ...meta }, await main.text());
  }
  let guideText = null;
  async function showGuide() {
    guideText = guideText || await fetch('mods-example/MODDING.md').then(r => r.text()).catch(() => 'Could not load the guide.');
    const m = document.createElement('div'); m.className = 'modal'; m.style.zIndex = 80;
    m.innerHTML = `<div class="box" style="width:min(760px,94vw);max-height:86vh;display:flex;flex-direction:column"><h3>How to make mods</h3><pre style="flex:1;overflow:auto;white-space:pre-wrap;font:12.5px/1.5 var(--mono);background:#0b1020;border:1px solid var(--line);border-radius:8px;padding:14px;user-select:text;margin:8px 0 0"></pre><div class="row"><button type="button" class="ok">Close</button></div></div>`;
    m.querySelector('pre').textContent = guideText;
    const close = () => m.remove(); m.querySelector('.ok').onclick = close; m.addEventListener('click', e => { if (e.target === m) close(); });
    document.body.appendChild(m);
  }
  function injectMods(win, g) {
    if (!g.mods) return [];
    const loaded = [];
    for (const m of listMods(g.mods)) {
      if (!m.enabled || m.error) continue;
      const wrapped = `(function(){ const MOD=${JSON.stringify({ name: m.name, version: m.version })}; const REDEYE=window.REDEYE;
        if(!REDEYE){ console.warn('[mod] game has no mod support'); return; }
        try { ${m.code}
        } catch (e) { console.error('[mod ' + MOD.name + ']', e); } })();`;
      try { const s = win.document.createElement('script'); s.textContent = wrapped; win.document.head.appendChild(s); s.remove(); loaded.push(m.name); }
      catch (e) { console.error(`mod ${m.name} failed:`, e.message); }
    }
    return loaded;
  }

  // ---------- playing (inside the app window) ----------
  const layer = document.createElement('div'); layer.id = 'gameLayer'; layer.hidden = true;
  layer.innerHTML = `<div class="gbar"><b id="gTitle"></b><span class="gsp"></span><button id="gFull" title="Full screen">⛶ Full screen</button><button id="gQuit">✕ Quit to Launcher</button></div><div class="gframe" id="gFrameBox"></div>`;
  document.body.appendChild(layer);
  layer.querySelector('#gQuit').onclick = () => stop();
  // In full screen, Chrome and Edge let a page keep the Esc key: a quick press goes to the game (pause),
  // and holding Esc leaves full screen. (Safari doesn't support this, so Esc still leaves full screen there.)
  layer.querySelector('#gFull').onclick = () => {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    layer.requestFullscreen?.({ navigationUI: 'hide' }).then(() => navigator.keyboard?.lock?.(['Escape']).catch(() => {})).catch(() => {});
    setTimeout(() => layer.querySelector('iframe')?.focus(), 150);
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { try { navigator.keyboard?.unlock?.(); } catch {} } else setTimeout(() => layer.querySelector('iframe')?.focus(), 150); });
  const recentErrors = [];
  let saveTimer = null;
  function openFrame(src, title, { sandboxed } = {}) {
    const box = layer.querySelector('#gFrameBox'); box.innerHTML = '';
    const f = document.createElement('iframe');
    f.allow = 'fullscreen; autoplay; gamepad';
    // Store games are walled off by the service worker (web/sw.js adds a CSP "sandbox" rule to the page).
    // A sandbox attribute here would make the browser skip the service worker, and the game wouldn't load.
    f.src = src; box.appendChild(f);
    layer.querySelector('#gTitle').textContent = title;
    layer.hidden = false; document.body.classList.add('playing');
    setTimeout(() => f.focus(), 100);
    return f;
  }
  function trackPlay(id) {
    state.playtime[id] = (state.playtime[id] || 0) + Math.round((Date.now() - running.started) / 1000);
    state.lastPlayed[id] = Date.now(); saveState();
  }
  async function swReady() { try { await Promise.race([navigator.serviceWorker.ready, sleep(8000)]); } catch {} return !!navigator.serviceWorker?.controller || !!(await navigator.serviceWorker?.getRegistration?.())?.active; }
  async function play(id) {
    const g = gameById(id);
    if (!g || !visible(g) || !state.installed[id] || busy[id] || !account) return;
    if (running) return;
    if (!(await swReady())) { alert("The Launcher is still getting ready. Try again in a few seconds."); return; }
    if (g.community) return playSandboxed(g, { track: true });
    // put the player's cloud save into this app's storage, then keep sending changes back
    const info = loadFor(g);
    const keys = () => Object.keys(localStorage).filter(k => info.prefix && k.startsWith(info.prefix));
    try { if (info.data) { for (const k of keys()) if (!(k in info.data)) localStorage.removeItem(k); for (const [k, v] of Object.entries(info.data)) localStorage.setItem(k, v); } } catch {}
    let last = info.adopt ? '' : JSON.stringify(info.data || {});
    const send = () => { try { const o = {}; for (const k of keys().sort()) o[k] = localStorage.getItem(k); const j = JSON.stringify(o); if (j !== last) { last = j; putFromGame(g, o); } } catch {} };
    const f = openFrame(playUrl(id) + '?v=' + encodeURIComponent(state.installed[id].version), g.title);
    running = { id, started: Date.now(), frame: f, mods: [], send };
    f.addEventListener('load', () => {
      if (!running || running.frame !== f) return;
      const w = f.contentWindow;
      try { w.addEventListener('error', e => { recentErrors.push(`${e.message} (line ${e.lineno})`); if (recentErrors.length > 10) recentErrors.shift(); }); } catch {}
      running.mods = injectMods(w, g);
      try { w.REDEYE && w.REDEYE.emit('modsloaded', running.mods); } catch {}
    });
    saveTimer = setInterval(send, 4000);
    if (info.adopt) setTimeout(send, 1500);
    state.lastPlayed[id] = Date.now(); saveState();
    push();
  }
  // Store games from other devs: walled off (no internet, no Launcher powers, can't see your account),
  // with their own saves kept by the Launcher.
  async function playSandboxed(g, { track = false, review = false, html = null } = {}) {
    if (running) return;
    const id = review ? 'review' : g.id;
    if (html == null) { const r = await (await caches.open(GAMES_CACHE)).match(playUrl(g.id, 'game.html')); if (!r) { alert('Install it again, please.'); return; } html = await r.text(); }
    const saveKey = 'iml.csave.' + id, data = review ? {} : (ls.get(saveKey, {}) || {});
    const boot = `<script>(function(){var d=${JSON.stringify(data).replace(/</g, '\\u003c')},t=0;function post(){clearTimeout(t);t=setTimeout(function(){parent.postMessage({imlSave:d},'*')},400)}
var s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[String(k)]=String(v);post()},removeItem:function(k){delete d[String(k)];post()},clear:function(){d={};post()},key:function(i){return Object.keys(d)[i]||null}};
Object.defineProperty(s,'length',{get:function(){return Object.keys(d).length}});
try{Object.defineProperty(window,'localStorage',{configurable:true,get:function(){return s}})}catch(e){}
window.close=function(){parent.postMessage({imlQuit:1},'*')};})();<\/script>`;
    const cache = await caches.open(GAMES_CACHE);
    await cache.put(playUrl(id), htmlResp('<!doctype html>' + boot + html.replace(/^\s*<!doctype[^>]*>/i, '')));
    const f = openFrame(playUrl(id) + '?t=' + Date.now(), (review ? 'REVIEW · ' : '') + g.title + (g.dev ? ' by ' + g.dev : ''), { sandboxed: true });
    running = { id: review ? 'app-approver' : g.id, started: Date.now(), frame: f, sandboxed: true, review, track, saveKey: review ? null : saveKey };
    if (track) { state.lastPlayed[g.id] = Date.now(); saveState(); }
    push();
  }
  addEventListener('message', e => {
    if (!running || !running.frame || e.source !== running.frame.contentWindow) return;
    const m = e.data || {};
    if (m.imlQuit) stop();
    if (m.imlSave && running.saveKey && typeof m.imlSave === 'object') { const j = JSON.stringify(m.imlSave); if (j.length < 2e6) try { localStorage.setItem(running.saveKey, j); } catch {} }
  });
  function stop() {
    if (!running) return;
    const r = running;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    clearInterval(saveTimer); if (r.send) r.send();
    if (!r.review && (r.track || !r.sandboxed)) { trackPlay(r.id); changed(); }
    if (!r.sandboxed) for (const [k, v] of Object.entries(mine())) if (v.dirty) pushNow(k);
    layer.hidden = true; layer.querySelector('#gFrameBox').innerHTML = ''; document.body.classList.remove('playing');
    if (r.review) caches.open(GAMES_CACHE).then(c => c.delete(playUrl('review'))).catch(() => {});
    running = null; push(); updater.maybeApply();
  }
  addEventListener('keydown', e => { if (running && e.key === 'Escape' && document.activeElement === document.body) { /* games handle Esc themselves */ } });

  // ---------- the Store ----------
  async function refreshStore() {
    const r = await call('storeList', {});
    if (r.ok) {
      storeCache = { apps: (r.apps || []).filter(a => COMMUNITY_RE.test(a.id)), loaded: true, error: null };
      for (const a of storeCache.apps) if (state.owned[a.id]) state.community[a.id] = { ...(state.community[a.id] || {}), ...a };
      saveState();
    } else storeCache = { ...storeCache, loaded: true, error: r.error || "Can't reach the Store." };
    push(); return { ok: !!r.ok };
  }
  async function getFromStore(id) {
    id = String(id);
    const official = catalog.find(g => g.id === id && !g.locked && !g.comingSoon);
    const comm = !official && storeCache.apps.find(a => a.id === id);
    if (!official && !comm) return { ok: false, error: 'Not on the Store.' };
    const g = official || { ...comm, community: true };
    if (!canGet(g)) return { ok: false, error: "It isn't out yet." };
    if (comm) state.community[id] = { ...comm };
    state.owned[id] = state.owned[id] || Date.now(); saveState(); changed(); push();
    if (!state.installed[id]) install(id);
    return { ok: true };
  }
  function removeFromLibrary(id) { id = String(id); if (!state.owned[id] || state.installed[id] || running?.id === id) return; delete state.owned[id]; saveState(); changed(); push(); }

  // ---------- devs: pick files in the browser ----------
  let picked = null;
  const isDev = () => catalog.some(g => g.dev && state.unlocked[g.id]) || isAdmin();
  async function loadImage(file) {
    const url = URL.createObjectURL(file);
    try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  function jpeg(img, sx, sy, sw, sh, w, h, q) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, w, h); return c.toDataURL('image/jpeg', q / 100); }
  const dev = {
    apps: async () => { const r = await authed('myApps'); if (r.ok) { storeMine.clear(); for (const a of r.apps) storeMine.add(a.id); } return r; },
    pickFile: async () => {
      const [f] = await pickFiles('.html,.htm,text/html'); if (!f) return null;
      if (f.size > 8 * 1024 * 1024) return { error: 'That file is too big (8 MB max). Games must be one .html file.' };
      const html = await f.text();
      if (!/<(html|body|script|canvas)/i.test(html)) return { error: "That doesn't look like a game file (.html)." };
      picked = { name: f.name, html };
      const t = /<title>([^<]{1,60})<\/title>/i.exec(html);
      return { name: f.name, size: f.size, title: t ? t[1].trim() : '' };
    },
    pickCover: async () => {
      const [f] = await pickFiles('image/png,image/jpeg,image/webp'); if (!f) return null;
      let img; try { img = await loadImage(f); } catch { return { error: "Couldn't open that picture." }; }
      const w = img.naturalWidth, h = img.naturalHeight, want = 16 / 9;
      const cw = w / h > want ? Math.round(h * want) : w, ch = w / h > want ? h : Math.round(w / want);
      for (const [width, q] of [[640, 80], [560, 70], [480, 60], [400, 55], [320, 50]]) {
        const url = jpeg(img, Math.round((w - cw) / 2), Math.round((h - ch) / 2), cw, ch, width, Math.round(width / want), q);
        if (url.length < 44000) return { cover: url };
      }
      return { error: 'That picture is too detailed. Try a simpler one.' };
    },
    pickDiscord: async () => {
      const [f] = await pickFiles('image/png,image/jpeg,image/webp'); if (!f) return null;
      let img; try { img = await loadImage(f); } catch { return { error: "Couldn't open that picture." }; }
      const w = img.naturalWidth, h = img.naturalHeight, side = Math.min(w, h);
      for (const [size, q] of [[512, 85], [512, 70], [384, 70], [256, 70]]) {
        const url = jpeg(img, Math.round((w - side) / 2), Math.round((h - side) / 2), side, side, size, size, q);
        if (url.length < 300000) return { image: url };
      }
      return { error: 'That picture is too big. Try a simpler one.' };
    },
    submit: async (f = {}) => {
      if (!isDev()) return { ok: false, error: 'You need a Developer profile to put games on the Store.' };
      if (!picked) return { ok: false, error: f.id ? 'Pick the new version of your game file.' : 'Pick your game file first.' };
      const body = { id: f.id || '', title: f.title, tagline: f.tagline, about: f.about, genre: f.genre, controls: f.controls, release: f.release, cover: f.cover, changes: f.changes, html: picked.html,
        discordImage: f.discordImage || '', discordSub: f.discordSub, discordBody: f.discordBody };
      const r = await authed('submitApp', body);
      if (r.ok) picked = null;
      return r;
    },
    publish: id => authed('publishApp', { id: String(id) }),
  };
  const approver = {
    list: async () => { const r = await authed('approverList'); checkAdmin(); return r; },
    decide: async (id, decision, note) => { const r = await authed('approverDecide', { id: String(id), decision: String(decision), note: String(note || '').slice(0, 500) }); checkAdmin(); return r; },
    test: async (id, next) => {
      if (!isAdmin()) return { ok: false, error: 'Admins only.' };
      if (running) return { ok: false, error: 'Close the game that is running first.' };
      const r = await authed('approverFile', { id: String(id), next: !!next });
      if (!r.ok) return r;
      const list = await authed('approverList'); const a = list.ok ? list.apps.find(x => x.id === id) : null;
      await playSandboxed({ id: String(id), title: a ? a.title : 'App', dev: a ? a.dev : '' }, { review: true, html: String(r.html || '') });
      return { ok: true };
    },
  };

  // ---------- bug reports ----------
  const platformName = () => { const u = navigator.userAgent; return /CrOS/.test(u) ? 'Chromebook' : /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /Linux/.test(u) ? 'Linux' : 'Unknown'; };
  const browserName = () => { const u = navigator.userAgent; return /Edg\//.test(u) ? 'Edge' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : /Firefox\//.test(u) ? 'Firefox' : 'Browser'; };
  async function bugReport(r = {}) {
    const to = String(CFG.bugEmail || '').trim();
    const clip = (v, n) => String(v ?? '').replace(/\r/g, '').slice(0, n);
    const game = gameById(String(r.game || '')) || null;
    const lines = [
      clip(r.what, 1200) || '(no description)', '',
      r.steps ? 'How to make it happen:\n' + clip(r.steps, 800) + '\n' : '',
      '---- details (added automatically) ----',
      `Game: ${game ? game.title : 'Launcher'}${game && manifest[game.id] ? ' v' + manifest[game.id].version : ''}`,
      r.where ? `Where: ${clip(r.where, 200)}` : '',
      `Launcher: WEB APP v${CFG.version} (${CFG.build}) · ${platformName()} · ${browserName()} · ${innerWidth}x${innerHeight}`,
      `Installed: ${Object.entries(state.installed).map(([id, v]) => `${id} ${v.version}`).join(', ') || 'nothing'}`,
      game?.mods ? `Mods on: ${listMods(game.mods).filter(m => m.enabled && !m.error).map(m => m.name).join(', ') || 'none'}` : '',
      r.extra ? clip(r.extra, 400) : '',
      recentErrors.length ? 'Recent errors:\n' + recentErrors.slice(-4).map(e => '  ' + clip(e, 160)).join('\n') : '',
    ].filter(x => x !== '');
    const body = lines.join('\n').slice(0, 1800);
    const subject = `[Bug] ${game ? game.title : 'Intermountain Launcher'}: ${clip(r.title || r.what || 'Bug report', 60).split('\n')[0]}`;
    try { const res = await postJSON({ app: 'intermountain-launcher', subject, body }); return { to, subject, body, sent: !!res.ok, error: res.ok ? null : (res.error || 'Could not send') }; }
    catch (e) { return { to, subject, body, sent: false, error: 'no internet' }; }
  }

  // ---------- app updates (a new version of the web app) ----------
  const updater = {
    status: null, version: null, reg: null,
    public() { return this.status ? { status: this.status, version: this.version } : {}; },
    async watch() {
      if (!('serviceWorker' in navigator)) return;
      const reg = this.reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return;
      const onWaiting = async () => {
        if (!reg.waiting || !navigator.serviceWorker.controller) return;
        try { this.version = (await fetch('version.json', { cache: 'no-store' }).then(r => r.json())).version; } catch { this.version = CFG.version; }
        this.status = 'ready'; push();
      };
      if (reg.waiting) onWaiting();
      reg.addEventListener('updatefound', () => { const w = reg.installing; if (!w) return; this.status = 'downloading'; this.version = '…'; push(); w.addEventListener('statechange', () => { if (w.state === 'installed') onWaiting(); if (w.state === 'redundant') { this.status = null; push(); } }); });
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading || !this.wantReload) return; reloading = true; location.reload(); });
      setInterval(() => { if (!running) reg.update().catch(() => {}); }, 30 * 60000);
    },
    check() { this.reg?.update().catch(() => {}); },
    async installNow() {
      if (running) return;
      if (this.reg?.waiting) { this.status = 'restarting'; push(); await flush(); this.wantReload = true; this.reg.waiting.postMessage('skipWaiting'); setTimeout(() => location.reload(), 4000); }
    },
    maybeApply() {},
  };

  // ---------- notifications + badge ----------
  function notify(n = {}) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    try {
      const note = new Notification(String(n.title || 'Intermountain').slice(0, 80), { body: String(n.body || '').slice(0, 200), silent: !!n.silent, icon: 'art/icon.png', tag: 'iml-' + (n.open || 'x') });
      note.onclick = () => { window.focus(); note.close(); for (const f of listeners.chat) f(typeof n.open === 'string' ? n.open : null); };
      return true;
    } catch { return false; }
  }
  // the browser only lets us ask after a click, so ask when the player first opens Friends
  document.addEventListener('click', e => {
    if (!e.target.closest('#friendsBtn, [data-pref="notify"]')) return;
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  }, true);
  function badge(count) { const n = Math.max(0, Math.min(99, Number(count) || 0)); try { n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.(); } catch {} }

  // ---------- what the game window can ask for (web/game-bridge.js) ----------
  const MP_ACTIONS = ['mpCreate', 'mpOffer', 'mpPending', 'mpAnswer', 'mpGetAnswer', 'mpClose', 'dailySubmit', 'dailyBoard', 'me'];
  const fromGame = w => running && !running.sandboxed && running.frame && w === running.frame.contentWindow;
  window.IML_HOST = {
    mods(w) {
      if (!fromGame(w)) return null; const key = gameById(running.id)?.mods; if (!key) return null;
      return {
        list: async () => ({ mods: listMods(key).map(({ code, ...m }) => m), loaded: running.mods || [] }),
        toggle: async (modId, on) => { state.mods[`${key}/${String(modId)}`] = !!on; saveState(); },
        open: async () => { await pickMod(key); },
        example: async () => { await addExampleMod(key); },
        guide: async () => { showGuide(); },
        restart: async () => { running.frame.contentWindow.location.reload(); },
      };
    },
    bug(w, r) { return fromGame(w) ? bugReport({ ...r, game: running.id }) : Promise.resolve(null); },
    mp(w, action, body = {}) {
      if (!fromGame(w)) return Promise.resolve({ ok: false, error: 'Not available.' });
      if (!MP_ACTIONS.includes(action)) return Promise.resolve({ ok: false, error: 'unknown' });
      const clean = {}; for (const k of ['code', 'id', 'offer', 'answer', 'date', 'time', 'players', 'twist']) if (body[k] != null) clean[k] = String(body[k]).slice(0, 20000);
      return authed(action, { ...clean, game: running.id });
    },
    quit(w) { if (fromGame(w)) stop(); },
  };

  // ---------- the window.launcher that launcher.js uses ----------
  const CHAT = ['friends', 'friendRequest', 'friendRespond', 'friendRemove', 'block', 'unblock', 'send', 'messages', 'report'];
  const clean = s => String(s || '').trim();
  window.launcher = {
    web: true,
    platform: 'web',
    get: async () => snapshot(),
    install: id => install(String(id)),
    uninstall: id => uninstall(String(id)),
    play: id => play(String(id)),
    stop: () => stop(),
    reveal: () => {},
    redeem: code => redeem(code),
    mods: {
      list: async id => { const k = gameById(String(id))?.mods; return k ? listMods(k).map(({ code, ...m }) => m) : []; },
      toggle: async (id, modId, on) => { const k = gameById(String(id))?.mods; if (!k) return; state.mods[`${k}/${String(modId)}`] = !!on; saveState(); },
      open: async id => { const k = gameById(String(id))?.mods; if (k) await pickMod(k); },
      example: async id => { const k = gameById(String(id))?.mods; if (k) await addExampleMod(k); },
      guide: async () => showGuide(),
      remove: async (id, modId) => { const k = gameById(String(id))?.mods; if (k) removeMod(k, String(modId)); },
    },
    account: {
      get: async () => acctPub(),
      signup: async f => {
        const email = clean(f.email);
        if (String(f.password || '').length < 8) return { ok: false, error: 'Passwords need at least 8 characters.' };
        const r = await call('signup', { email, username: clean(f.username), pw: await pwHash(email, f.password), ageOk: f.ageOk === true });
        return r.ok && r.token ? startSession(r) : r;
      },
      verify: async f => { const r = await call('verify', { email: clean(f.email), code: clean(f.code) }); return r.ok ? startSession(r) : r; },
      resend: f => call('resend', { email: clean(f.email) }),
      login: async f => { const email = clean(f.email), r = await call('login', { email, pw: await pwHash(email, f.password) }); return r.ok && r.token ? startSession(r) : r; },
      forgot: f => call('forgot', { email: clean(f.email) }),
      reset: async f => {
        const email = clean(f.email);
        if (String(f.password || '').length < 8) return { ok: false, error: 'Passwords need at least 8 characters.' };
        const r = await call('reset', { email, code: clean(f.code), pw: await pwHash(email, f.password) });
        return r.ok ? startSession(r) : r;
      },
      logout: async () => {
        if (running) return { ok: false, error: 'Close the game first.' };
        await flush(); const t = account?.token; signOutLocal(); if (t) call('logout', { token: t }); return { ok: true };
      },
    },
    store: { refresh: () => refreshStore(), get: id => getFromStore(id), remove: async id => removeFromLibrary(id) },
    dev,
    approver,
    notify: async n => notify(n),
    badge: async n => badge(n),
    onOpenChat: fn => listeners.chat.push(fn),
    chat: async (action, body = {}) => {
      if (!CHAT.includes(action)) return { ok: false, error: 'unknown' };
      if (!account) return { ok: false, error: 'Sign in first.' };
      const r = await call(action, { ...body, token: account.token });
      if (r.signedOut) push();
      return r;
    },
    reportBug: r => bugReport(r),
    checkUpdate: async () => updater.check(),
    updateNow: async () => updater.installNow(),
    onLibrary: fn => listeners.library.push(fn),
    onProgress: fn => listeners.progress.push(fn),
  };

  // ---------- start ----------
  addEventListener('pagehide', () => { if (running) { if (running.send) running.send(); if (!running.review && (running.track || !running.sandboxed)) { trackPlay(running.id); running.started = Date.now(); } } flush(true); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
  // the first time: give players what they already own on their account (done by pullLauncher), then refresh
  refresh().then(() => { if (account) refreshStore(); });
  checkInstalled();
  updater.watch();
})();
