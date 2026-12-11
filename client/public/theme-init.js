// Applies the saved (or system) colour theme before first paint, so dark mode never flashes white.
// A separate file rather than an inline script, so the page works under a strict CSP.
;(function () {
  try {
    var saved = localStorage.getItem('auction-house:theme')
    var dark =
      saved === 'dark' ||
      ((saved === null || saved === 'system') &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  } catch {
    // Storage blocked: fall back to light.
  }
})()
