import { describe, expect, it } from 'vitest'
import { allDeckSets } from '../scenarios/decks'
import { scenarioIntroCopies, sourceStrings } from '../scenarios/intro-copy'
import { scenarioModule } from '../scenarios'
import { editedCopy, recordCopy } from '../lib/version-label'
import { versions } from '../testing/v34-fixtures'
import english from './en.json'
import { preferredLanguage } from './catalog'
import { translator } from './translate'

const { translate: en, reference: translatedReference } = translator(english)
const { translate: zh } = translator()
const han = /\p{Script=Han}/u

describe('language on the same route', () => {
  it('matches the first supported language and honors an explicit choice', () => {
    expect(preferredLanguage(null, ['en-GB', 'zh-CN'])).toBe('en')
    expect(preferredLanguage(null, ['zh-Hant', 'en-US'])).toBe('zh')
    expect(preferredLanguage('stale', ['fr', 'EN'])).toBe('en')
    expect(preferredLanguage('zh', ['en'])).toBe('zh')
    expect(preferredLanguage('en', ['zh'])).toBe('en')
    expect(preferredLanguage(null, ['fr', 'de'])).toBe('zh')
  })
  it('preserves every placeholder, including ones reordered by English grammar', () => {
    const slots = (s: string) => s.match(/\{\d+\}/g)?.sort() ?? []
    const bad = Object.entries(english).filter(([key, value]) =>
      !value.trim() || han.test(value) ||
      slots(key).join() !== slots(value).join()
    )
    expect(bad).toEqual([])
  })
  it('keeps shared scenario and role labels consistent across separator spacing', () => {
    const labels = new Map<string, string>()
    for (const [key, value] of Object.entries(english)) {
      if (!key.includes('·')) continue
      const label = key.replace(/\s*·\s*/g, '·')
      if (labels.has(label)) expect(value, key).toBe(labels.get(label))
      labels.set(label, value)
    }
  })
  it('retains original text, counts and literal placeholder-like input', () => {
    expect(zh('有罪 {0} 票 / 无罪 {1} 票', 0, 11)).toBe(
      '有罪 0 票 / 无罪 11 票',
    )
    expect(en('真目标 {0} 被{1}识破', '$& {1}', 'A')).toBe(
      'A identified real goal $& {1}',
    )
    expect(en('第 {0} 轮', 1)).toBe('Round 1')
    expect(en('{0} 胜', 1)).toBe('1 win')
    expect(en('{0} 胜', 0)).toBe('0 wins')
    expect(en('每侧各赢 ≥{0} 场 PVE 练习解锁 PVP', 1)).toContain(
      '1 PvE match on',
    )
    expect(en('未知的文本 {0}', 0)).toBe('未知的文本 0')
    expect(en('constructor')).toBe('constructor')
    expect(en(null)).toBe(null)
    expect(en(editedCopy(1, 121000))).toContain('2')
    expect(en(recordCopy({ ...versions[0], matchCount: 2, winCount: 1 }))).not
      .toMatch(han)
  })
  it('covers the five scenario introductions and every preset question and choice', () => {
    const sources = scenarioIntroCopies.flatMap(
      (copy) => [copy.catalogSummary, ...sourceStrings(copy)],
    )
    for (
      const id of [
        'shangyang-court',
        'fengyiting-real',
        'honnoji-decision',
        'trolley-problem',
        'legal-harbor-murder-jury',
      ]
    ) {
      const guide = scenarioModule(id)!.education!
      sources.push(
        guide.hook,
        guide.background,
        guide.scoring,
        guide.hiddenGoalHowTo,
        guide.formatLabel,
        guide.judgeSummary,
        guide.winConditions.a,
        guide.winConditions.b,
        guide.openingLine,
      )
    }
    for (const set of allDeckSets()) {
      for (const deck of Object.values(set.decks)) {
        for (const q of deck.questions) {
          sources.push(
            q.prompt,
            ...q.options.map((o) => o.label),
          )
        }
      }
    }
    expect(sources.filter((s) => s && han.test(en(s)))).toEqual([])
  })
  it('renders complete read-only role and judge references without changing the sources', () => {
    const missing: string[] = []
    for (const set of allDeckSets()) {
      const module = scenarioModule(set.slotID)!
      for (
        const source of [
          module.education?.judgePrompt,
          ...Object.values(module.roleTemplates ?? {}),
        ]
      ) {
        if (!source) continue
        missing.push(
          ...translatedReference(source).split('\n').filter((line) =>
            han.test(line)
          ),
        )
        expect(zh(source)).toBe(source)
      }
    }
    expect(missing).toEqual([])
    expect(translatedReference('原文 {0}，保持不变。')).toBe(
      '原文 {0}，保持不变。',
    )
  })
})
