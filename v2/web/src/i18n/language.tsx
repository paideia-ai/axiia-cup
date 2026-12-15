import {
  createContext,
  lazy,
  type PropsWithChildren,
  Suspense,
  useContext,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react'
import {
  type Language,
  languageKey,
  preferredLanguage,
  translator,
} from './translate'
import { LanguageBar } from './language-bar'

const Review = import.meta.env.MODE === 'language-preview'
  ? lazy(() => import('../../preview/language/variants'))
  : null

const translate = { zh: translator('zh'), en: translator('en') }
const LanguageContext = createContext<Language>('zh')

export function useTranslate() {
  return translate[useContext(LanguageContext)]
}

export function useLanguage() {
  return useContext(LanguageContext)
}

export function initialLanguage(): Language {
  if (typeof navigator === 'undefined') return 'zh'
  let saved = null
  try {
    saved = localStorage.getItem(languageKey)
  } catch {
    // A disabled storage API must not prevent sign-in or language selection.
  }
  return preferredLanguage(
    saved,
    navigator.languages?.length ? navigator.languages : [navigator.language],
  )
}

export function LanguageProvider({ children }: PropsWithChildren) {
  const [language, setLanguage] = useState(initialLanguage)
  // Prioritize the switch. On a dense page, React can interrupt the copy
  // update if the user chooses the other language again.
  const contentLanguage = useDeferredValue(language)
  useLayoutEffect(() => {
    document.documentElement.lang = contentLanguage === 'en' ? 'en' : 'zh-CN'
  }, [contentLanguage])

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === languageKey || event.key === null) {
        setLanguage(initialLanguage())
      }
    }
    globalThis.addEventListener('storage', sync)
    return () => globalThis.removeEventListener('storage', sync)
  }, [])

  function choose(next: Language) {
    setLanguage(next)
    try {
      localStorage.setItem(languageKey, next)
    } catch {
      // Keep the choice in memory for this tab.
    }
  }
  return (
    <LanguageContext.Provider value={contentLanguage}>
      {Review
        ? (
          <Suspense fallback={null}>
            <Review language={language} choose={choose} />
          </Suspense>
        )
        : <LanguageBar language={language} choose={choose} />}
      {children}
    </LanguageContext.Provider>
  )
}

export function useLocale() {
  const language = useLanguage()
  return language === 'en' ? 'en' : 'zh-CN'
}
