import english from './en.json'

export type Language = 'zh' | 'en'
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

const messages: Readonly<Record<string, string>> = english
const plural: Record<string, string> = {
  wins: 'win',
  matches: 'match',
  losses: 'loss',
  draws: 'draw',
  days: 'day',
  hours: 'hour',
  minutes: 'minute',
  seconds: 'second',
  versions: 'version',
  points: 'point',
  rounds: 'round',
  agents: 'agent',
  votes: 'vote',
  characters: 'character',
  units: 'unit',
  times: 'time',
}

function format(pattern: string, values: readonly unknown[], en: boolean) {
  if (!values.length) return pattern
  // Replace once, so braces or dollars in an interpolated value stay literal.
  return pattern.replace(
    /\{(\d+)\}((?: (?:NPC practice|PvE))? [a-z]+\b)?/g,
    (match, i, suffix = '') => {
      if (i >= values.length) return match
      const value = values[i]
      const noun = suffix.slice(suffix.lastIndexOf(' ') + 1)
      const unit = en && String(value) === '1' && Object.hasOwn(plural, noun)
        ? suffix.slice(0, -noun.length) + plural[noun]
        : suffix
      return String(value ?? '') + unit
    },
  )
}

// Some shared presenters (time, scores, errors) supply already formatted
// strings. Match only known message shapes. Never substitute individual words
// in arbitrary prose. The normal render path is a single dictionary lookup.
const shapes = Object.keys(messages).filter((key) =>
  key.includes('{0}') && !key.includes('}{') && /[\u3400-\u9fff]/.test(key)
).sort((a, b) => b.length - a.length).map((key) => ({
  key,
  parts: key.split(/\{\d+\}/g),
}))

function assembled(text: string) {
  if (text.length > 512 || !/[\u3400-\u9fff]/.test(text)) return text
  for (const { key, parts } of shapes) {
    if (!text.startsWith(parts[0]) || !text.endsWith(parts[parts.length - 1])) {
      continue
    }
    let start = parts[0].length
    const args: string[] = []
    for (let i = 1; i < parts.length; i++) {
      const sep = parts[i]
      const end = i === parts.length - 1
        ? text.length - sep.length
        : text.indexOf(sep, start)
      if (end <= start) break
      const arg = text.slice(start, end)
      args.push(Object.hasOwn(messages, arg) ? messages[arg] : arg)
      start = end + sep.length
    }
    if (args.length === parts.length - 1) {
      return format(messages[key], args, true)
    }
  }
  return text
}

// Quotes and sample prompts are reference materials. Never partially
// rewrite unrecognized lines or run formatted-message matching on them.
export function translatedReference(text: string) {
  return text.split('\n').map((line) => {
    const key = line.trim()
    return Object.hasOwn(messages, key)
      ? line.replace(key, () => messages[key])
      : line
  }).join('\n')
}

function line(text: string) {
  if (Object.hasOwn(messages, text)) return messages[text]
  const trimmed = text.trim()
  if (!trimmed) return text
  if (Object.hasOwn(messages, trimmed)) {
    return text.replace(trimmed, () => messages[trimmed])
  }
  return assembled(text)
}

export function translator(language: Language) {
  const en = language === 'en'
  function translate(source: string, ...values: unknown[]): string
  function translate<T>(source: T): T extends string ? string : T
  function translate(source: unknown, ...values: unknown[]): unknown {
    if (typeof source !== 'string') return source
    if (!en) return format(source, values, false)
    if (Object.hasOwn(messages, source)) {
      return format(messages[source], values, true)
    }
    if (values.length) return format(source, values, false)
    return source.includes('\n')
      ? source.split('\n').map(line).join('\n')
      : line(source)
  }
  return translate
}
