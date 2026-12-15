import { LanguageProvider } from './i18n/language'
import { AppRouter } from './app-router'
import { SoundProvider } from './context/sound'

export default function App() {
  return (
    <LanguageProvider>
      <SoundProvider>
        <AppRouter />
      </SoundProvider>
    </LanguageProvider>
  )
}
