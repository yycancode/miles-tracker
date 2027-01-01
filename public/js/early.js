// Runs before the page is drawn, so it opens in the right colours instead of flashing white. theme.js works the colours out.
(() => {
  const root = document.documentElement; const system = matchMedia('(prefers-color-scheme: dark)');
  const HEAD = { light: '#1b2f66', dark: '#17223f' };
  let look = {}; let used = [];
  try { look = JSON.parse(localStorage.getItem('mmt.paint')) || {}; } catch { /* use the normal colours */ }
  window.paint = (next = look) => {
    look = next;
    const mode = look.look || (system.matches ? 'dark' : 'light'); const colours = look[mode] || {};
    root.dataset.mode = mode;
    for (const n of used) root.style.removeProperty(n);
    used = Object.keys(colours).map((n) => `--${n}`);
    for (const [n, v] of Object.entries(colours)) root.style.setProperty(`--${n}`, v);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', colours.head || HEAD[mode]);
  };
  window.paint();
  system.addEventListener('change', () => window.paint());
})();
