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
import { bootTheme } from './theme/useTheme'

// Before first paint: re-resolve the cached theme inputs against today's system mode, so nothing flashes.
bootTheme()

// Render once brand icons are known (LinkIcon doesn't re-render when they arrive).
loadBrands().finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
