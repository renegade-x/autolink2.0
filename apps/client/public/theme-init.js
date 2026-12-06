// Runs before the app renders so the page never flashes the wrong theme.
// A separate file (not inline) because the CSP allows scripts from 'self' only.
(function applyStoredTheme() {
  var theme = 'dark';
  try {
    var stored = window.localStorage.getItem('autolink.theme');
    if (stored === 'dark' || stored === 'light') {
      theme = stored;
    } else if (window.matchMedia('(prefers-color-scheme: light)').matches) {
      theme = 'light';
    }
  } catch {
    // Storage blocked (privacy mode): keep the default theme.
  }
  document.documentElement.dataset.theme = theme;
})();
