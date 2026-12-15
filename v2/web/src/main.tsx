import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { initialLanguage } from './i18n/catalog'
import App from './app'
import { AuthProvider } from './context/auth'
import { initAnalytics } from './lib/analytics'
import './styles.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element not found')
}

async function boot() {
  if (
    import.meta.env.MODE === 'language-preview' &&
    location.pathname === '/motion'
  ) {
    const { MotionComparison } = await import('../preview/language/motion')
    createRoot(rootElement!).render(<MotionComparison />)
    return
  }
  // Production builds on a real host only (see lib/analytics.ts); never blocks
  // the render.
  void initAnalytics()
  if (import.meta.env.VITE_SORTIE_BROWSER_DEMO === 'true') {
    const { installSortieDemo } = await import('./testing/sortie-browser-demo')
    await installSortieDemo()
  }
  createRoot(rootElement!).render(
    <StrictMode>
      <AuthProvider>
        <App />
      </AuthProvider>
    </StrictMode>,
  )
}
void boot().catch(() => {
  rootElement.textContent = initialLanguage() === 'en'
    ? 'Failed to load demo. Please refresh the page and try again.'
    : '演示加载失败，请刷新页面重试。'
})
