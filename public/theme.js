// Runs before the page draws so a light theme choice doesn't flash dark first.
try {
  if (localStorage.getItem('tf-theme') === 'light') document.documentElement.dataset.theme = 'light'
} catch {}
document.querySelector('meta[name="theme-color"]').content =
  document.documentElement.dataset.theme === 'light' ? '#f3ecdd' : '#0c0b09'
