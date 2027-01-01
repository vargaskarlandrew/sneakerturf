// Runs before the stylesheets so a saved dark theme doesn't flash white on navigation.
;(() => {
  const system = window.matchMedia('(prefers-color-scheme: dark)')
  const root = document.documentElement
  let choice
  try {
    choice = localStorage.getItem('turf.theme')
  } catch {
    // A shopper can still switch themes with storage disabled.
  }
  const apply = () => {
    const dark = choice === 'dark' || (choice !== 'light' && system.matches)
    root.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('.themeToggle')?.setAttribute('aria-pressed', String(dark))
  }
  apply()
  system.addEventListener('change', apply)
  window.addEventListener('storage', (event) => {
    if (event.key !== 'turf.theme' && event.key !== null) return
    choice = event.newValue
    apply()
  })
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('.themeToggle')) return
    choice = root.dataset.theme === 'dark' ? 'light' : 'dark'
    apply()
    try {
      localStorage.setItem('turf.theme', choice)
    } catch {
      // Keep the selection for this page.
    }
  })
})()
