// Put at the top of official games by the web Launcher. Gives the game the same helpers the desktop
// Launcher's game-preload.js gives it (mods, bug reports, playing with friends, Quit).
(() => {
  let host = null; try { host = window.parent !== window && window.parent.IML_HOST; } catch {}
  if (!host) return;
  const mods = host.mods(window);
  if (mods) window.redeyeMods = mods;
  window.redeyeBugs = { report: r => host.bug(window, r) };
  window.intermountainMP = { call: (action, body) => host.mp(window, String(action), body || {}) };
  window.close = () => host.quit(window);
})();
