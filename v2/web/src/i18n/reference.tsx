import { useState } from 'react'
import { useLanguage } from './language'
import { translatedReference } from './translate'

// Read-only comparison. Keeping the source separate protects the exact text
// used for clipboard actions, game prompts and API submissions.
export function ReferenceText({ source }: { source: string }) {
  const language = useLanguage()
  const [original, setOriginal] = useState(false)
  if (language === 'zh') return source
  return (
    <>
      <span className='mb-2 flex items-center justify-between gap-3'>
        <span>
          {original
            ? 'Original match text'
            : 'English reference · The match uses Chinese'}
        </span>
        <button
          type='button'
          className='shrink-0 underline underline-offset-4'
          onClick={() => setOriginal(!original)}
        >
          {original ? 'Read in English' : 'See original'}
        </button>
      </span>
      <span lang={original ? 'zh-CN' : 'en'} translate='no'>
        {original ? source : translatedReference(source)}
      </span>
    </>
  )
}
