// A tiny, independent module. The production HTML also starts it alongside
// the app so English readers don't have to wait for React to download first.
export type Language = 'zh' | 'en'
export type Messages = Readonly<Record<string, string>>
export const languageKey = 'axiia:language'

export function preferredLanguage(
  saved: string | null,
  languages: readonly string[],
): Language {
  if (saved === 'en' || saved === 'zh') return saved
  for (const tag of languages) {
    const primary = tag.split('-')[0].toLowerCase()
    if (primary === 'en' || primary === 'zh') return primary
  }
  return 'zh'
}

export function initialLanguage(): Language {
  if (typeof navigator === 'undefined') return 'zh'
  let saved = null
  try {
    saved = localStorage.getItem(languageKey)
  } catch {
    // Private browsing can disable storage.
  }
  return preferredLanguage(
    saved,
    navigator.languages?.length ? navigator.languages : [navigator.language],
  )
}

// When the early download wins the race with the app, the first render
// can use its result synchronously.
export let englishMessages: Messages | undefined
let request: Promise<Messages> | undefined

async function download(): Promise<Messages> {
  const response = await fetch(new URL('./en.json', import.meta.url), {
    signal: AbortSignal.timeout?.(10000),
  })
  if (!response.ok) throw new Error('English catalog unavailable')
  const messages: Messages = await response.json()
  if (typeof messages?.['登录'] !== 'string') {
    throw new Error('Invalid English catalog')
  }
  englishMessages = messages
  return messages
}

export function loadEnglish() {
  request ??= download().catch((error) => {
    request = undefined
    throw error
  })
  return request
}

// The application and this early start share a request. A failed warmup
// never blocks Chinese and leaves the next attempt free to retry.
if (typeof window !== 'undefined' && initialLanguage() === 'en') {
  void loadEnglish().catch(() => {})
}
