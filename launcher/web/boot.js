// Starts the Intermountain web app, but ONLY when it's installed as an app.
// In a normal browser tab, players just see how to install it.
(() => {
  const installed = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches
    || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;

  // count this visit (no names or emails: a random visitor id this browser made up, where they came from, the kind of device)
  function countVisit(page, server) {
    try {
      if (location.hostname !== 'a3804ever.github.io' || !server) return;
      const k = 'imVisitor'; let vid = localStorage.getItem(k), first = false;
      if (!/^[a-f0-9]{16}$/.test(vid || '')) { vid = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem(k, vid); first = true; }
      const ua = navigator.userAgent, device = /CrOS/.test(ua) ? 'chromebook' : /iPhone/.test(ua) ? 'iphone' : /iPad/.test(ua) ? 'ipad' : /Android/.test(ua) ? 'android' : /Mac/.test(ua) ? 'mac' : /Win/.test(ua) ? 'windows' : /Linux/.test(ua) ? 'linux' : 'other';
      let ref = ''; try { const h = new URL(document.referrer).hostname; if (h && h !== location.hostname) ref = h; } catch (e) {}
      fetch(server, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ app: 'intermountain-launcher', action: 'hit', page, vid, ref, device, first }), keepalive: true }).catch(() => {});
    } catch (e) {}
  }
  countVisit(installed ? 'app' : 'install', (window.IML_WEB || {}).server);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(e => console.warn('service worker', e));

  if (installed) {
    document.body.classList.add('web');
    const load = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.body.appendChild(s); });
    load('web/shim.js').then(() => load('launcher.js')).catch(() => { document.body.textContent = "Intermountain couldn't start. Check your internet and open it again."; });
    return;
  }

  // ---------- not installed: the install page ----------
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua), cros = /CrOS/.test(ua);
  const edge = /Edg\//.test(ua), firefox = /Firefox\/|FxiOS/.test(ua);
  const chrome = !edge && /Chrome\/|CriOS/.test(ua) && !/OPR\//.test(ua);
  const safari = !chrome && !edge && !firefox && /Safari\//.test(ua);
  const mac = /Macintosh/.test(ua) && !ios, win = /Windows/.test(ua);
  const computer = mac ? 'Dock' : win ? 'Start menu and desktop' : cros ? 'Launcher (app list)' : ios || android ? 'Home Screen' : 'app list';

  let steps;
  if (ios && !safari) steps = ['On iPhone and iPad, open this page in <b>Safari</b>.', 'Tap <b>Share</b> <span class="k">⬆</span>, then <b>Add to Home Screen</b>.', 'Open <b>Intermountain</b> from your Home Screen.'];
  else if (ios) steps = ['Tap <b>Share</b> <span class="k">⬆</span> at the bottom (or top) of Safari.', 'Tap <b>Add to Home Screen</b>, then <b>Add</b>.', 'Open <b>Intermountain</b> from your Home Screen.'];
  else if (firefox) steps = ['Firefox can\'t install apps. 😕', 'Open this page in <b>Chrome</b>, <b>Edge</b> or <b>Safari</b> instead.', 'Then come back here and press <b>Install</b>.'];
  else if (safari && mac) steps = ['In the menu bar, click <b>File</b> → <b>Add to Dock…</b>', 'Click <b>Add</b>.', 'Open <b>Intermountain</b> from your Dock.'];
  else if (safari) steps = ['Open this page in <b>Chrome</b> or <b>Edge</b>.', 'Press <b>Install</b>.', 'Open <b>Intermountain</b> from your ' + computer + '.'];
  else if (android) steps = ['Tap the <b>⋮</b> menu.', 'Tap <b>Install app</b> (or <b>Add to Home screen</b>).', 'Open <b>Intermountain</b> from your Home Screen.'];
  else steps = [`Click <b>Install Intermountain</b> above, or the install icon <span class="k">⊕</span> at the right end of the address bar.`, `Don't see either? Open the <b>⋮</b> menu → <b>${edge ? 'Apps → Install this site as an app' : 'Cast, save and share → Install page as app'}</b>.`, `Open <b>Intermountain</b> from your ${computer}.`];

  document.body.classList.add('gate');
  const g = document.createElement('div'); g.id = 'gate';
  g.innerHTML = `
  <div class="gcard">
    <div class="glogo"><img src="icons/icon-192.png" alt=""><span>INTERMOUNTAIN</span></div>
    <h1>Get the Intermountain app</h1>
    <p class="lead">Intermountain is where you get and play Intermountain games, like <b>RED-EYE</b>. It's a free app you install right from this page. There's nothing to download and no security warnings to click through.</p>
    <div class="gbtns"><button id="gInstall" class="gbig" hidden>Install Intermountain</button><span id="gDone" class="gdone" hidden>✓ Installed! Open <b>Intermountain</b> from your ${computer}.</span></div>
    <div class="gsteps"><h2>${firefox ? 'Using Firefox?' : 'How to install'}</h2><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol></div>
    <p class="gnote">Already installed? Open <b>Intermountain</b> from your ${computer}. The games only play inside the app.</p>
    <p class="gfoot"><a href="../">← Intermountain Games</a></p>
  </div>`;
  document.body.appendChild(g);

  let prompt = null;
  const btn = g.querySelector('#gInstall'), done = g.querySelector('#gDone');
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; btn.hidden = false; });
  btn.addEventListener('click', async () => {
    if (!prompt) return;
    prompt.prompt();
    const r = await prompt.userChoice.catch(() => ({}));
    if (r.outcome === 'accepted') { btn.hidden = true; done.hidden = false; }
    prompt = null;
  });
  addEventListener('appinstalled', () => { btn.hidden = true; done.hidden = false; });
})();
