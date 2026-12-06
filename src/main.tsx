import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/manrope/400.css'
import '@fontsource/manrope/500.css'
import '@fontsource/manrope/600.css'
import '@fontsource/manrope/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
import '@fontsource/jetbrains-mono/700.css'
import './index.css'
import './ui/theme.css'
import App from './App'
import { tryFastGo, nav } from './app/goBoot'
import { parseRoute } from './app/route'
import { loadBrands } from './icons/resolve'
import { loadSet } from './icons/sets'
import { bootTheme } from './theme/useTheme'

// Before first paint: re-resolve the cached theme inputs against today's system mode, so nothing flashes.
bootTheme()

async function start() {
  // A go-link with a match in the cached copy leaves before anything renders (cache only, never network).
  const route = parseRoute(location)
  if (route.kind === 'go' && (await tryFastGo(route, nav.replace))) return
  // Render once brand icons are known (LinkIcon doesn't re-render when they arrive).
  // Full-colour logos (a larger lazy chunk) land after first paint; rows re-render then (no favicon request meanwhile).
  void loadSet('logos')
  await loadBrands().catch(() => {})
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
void start()
