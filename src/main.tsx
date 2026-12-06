import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/manrope/400.css'
import '@fontsource/manrope/500.css'
import '@fontsource/manrope/600.css'
import '@fontsource/manrope/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import './index.css'
import './ui/theme.css'
import App from './App'
import { loadBrands } from './icons/resolve'
import { replayTheme } from './theme/apply'

// Before first paint: replay the last applied theme, else follow the system, so nobody sees a wrong-theme flash.
if (!replayTheme()) document.documentElement.dataset.mode = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'

// Render once brand icons are known (LinkIcon doesn't re-render when they arrive).
loadBrands().finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
