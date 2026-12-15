import { useEffect, useState } from 'react'
import { LanguageBar, type LanguageProps } from '../../src/i18n/language-bar'
import './variants.css'

function selection() {
  try {
    const n = Number(sessionStorage.getItem('cup-capsule-motion'))
    if (Number.isInteger(n) && n >= 1 && n <= 10) return n
  } catch {
    // The default switch works with private storage disabled.
  }
  return 1
}

export default function Variants(props: LanguageProps) {
  const [variant, setVariant] = useState(selection)
  useEffect(() => {
    const change = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== parent) return
      if (e.data === 'review-motion') setVariant(selection())
      if (e.data === 'toggle-motion') {
        props.choose(props.language === 'en' ? 'zh' : 'en')
      }
    }
    addEventListener('message', change)
    return () => removeEventListener('message', change)
  }, [props])
  return <LanguageBar {...props} variant={variant} />
}
