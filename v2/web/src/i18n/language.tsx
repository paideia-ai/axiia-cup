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
  englishMessages,
  initialLanguage,
  type Language,
  languageKey,
  loadEnglish,
} from './catalog'
import { translator } from './translate'
import { LanguageBar } from './language-bar'

const Review = import.meta.env.MODE === 'language-preview'
  ? lazy(() => import('../../preview/language/variants'))
  : null

const chinese = translator()
const LanguageContext = createContext(chinese)

export function useTranslation() {
  return useContext(LanguageContext)
}

export function useTranslate() {
  return useTranslation().translate
}

export function useLanguage() {
  return useTranslation().language
}

// An idle callback can fire while the first frame is still being painted.
// Use the buffered entry so a fast paint before the effect runs counts too.
function afterPaint(task: () => void) {
  if (
    !globalThis.PerformanceObserver?.supportedEntryTypes?.includes('paint') ||
    typeof requestIdleCallback !== 'function'
  ) {
    const timer = setTimeout(task, 1000)
    return () => clearTimeout(timer)
  }
  let idle: number | undefined
  const observer = new PerformanceObserver((list) => {
    if (!list.getEntriesByName('first-contentful-paint').length) return
    observer.disconnect()
    idle = requestIdleCallback(task, { timeout: 3000 })
  })
  observer.observe({ type: 'paint', buffered: true })
  return () => {
    observer.disconnect()
    if (idle !== undefined) cancelIdleCallback(idle)
  }
}

function remember(language: Language) {
  try {
    localStorage.setItem(languageKey, language)
  } catch {
    // Keep the choice in memory for this tab.
  }
}

type Selection = {
  language: Language
  source: 'initial' | 'manual' | 'storage' | 'error'
}

export function LanguageProvider({ children }: PropsWithChildren) {
  const [selection, setSelection] = useState<Selection>(() => ({
    language: initialLanguage(),
    source: 'initial',
  }))
  const { language, source } = selection
  const [english, setEnglish] = useState(() =>
    englishMessages && translator(englishMessages)
  )
  const loading = language === 'en' && !english
  // Never paint Chinese on an English first visit. Later switches keep the
  // current route mounted and responsive until the English copy is ready.
  const content = useDeferredValue(
    language === 'zh'
      ? chinese
      : english ?? (source === 'initial' ? null : chinese),
  )

  useLayoutEffect(() => {
    document.documentElement.lang = content?.language === 'zh' ? 'zh-CN' : 'en'
  }, [content])

  useEffect(() => {
    if (source === 'manual' && !loading) remember(language)
  }, [language, source, loading])

  useEffect(() => {
    if (english || source === 'error') return
    let active = true
    const prepare = () => {
      if (!active) return
      void loadEnglish().then((messages) => {
        if (active) setEnglish(translator(messages))
      }, () => {
        if (active && language === 'en') {
          setSelection({ language: 'zh', source: 'error' })
        }
      })
    }
    const cancel = language === 'zh' ? afterPaint(prepare) : prepare()
    return () => {
      active = false
      cancel?.()
    }
  }, [language, source, english])

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === languageKey || event.key === null) {
        setSelection({ language: initialLanguage(), source: 'storage' })
      }
    }
    globalThis.addEventListener('storage', sync)
    return () => globalThis.removeEventListener('storage', sync)
  }, [])

  function choose(next: Language) {
    setSelection({ language: next, source: 'manual' })
  }
  const props = { language, choose, loading }
  return (
    <LanguageContext.Provider value={content ?? chinese}>
      {Review
        ? (
          <Suspense fallback={null}>
            <Review {...props} />
          </Suspense>
        )
        : <LanguageBar {...props} />}
      {content && children}
      {source === 'error' && (
        <div role='alert' lang='en' className='language-error'>
          English could not load. Select EN to retry.
        </div>
      )}
    </LanguageContext.Provider>
  )
}

export function useLocale() {
  const language = useLanguage()
  return language === 'en' ? 'en' : 'zh-CN'
}
