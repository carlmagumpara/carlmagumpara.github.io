// Runs before the page renders so the saved/system theme is applied without a
// flash of the wrong colors. Kept in sync with ThemeToggle via the .dark class.
const themeInit = `
(function () {
  try {
    var saved = localStorage.getItem('theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var useDark = saved === 'dark' || (saved !== 'light' && prefersDark);
    document.documentElement.classList.toggle('dark', useDark);
  } catch (_) {}
})();
`

export function Head() {
  return (
    <>
      <link rel="icon" href="/logo.png" type="image/png" />
      <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      {/* Without JavaScript the loader timer never runs, so hide it entirely. */}
      <noscript><style>{'.loader-overlay{display:none!important}'}</style></noscript>
    </>
  )
}
