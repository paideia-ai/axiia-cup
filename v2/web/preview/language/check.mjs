import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:5196'
const browser = await chromium.launch()
const errors = []
async function open(locale, width = 1366) {
  const context = await browser.newContext({
    locale,
    viewport: { width, height: 860 },
  })
  context.setDefaultTimeout(6000)
  await context.route(
    '**/*',
    (r) =>
      new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  )
  context.on(
    'page',
    (page) => page.on('pageerror', (e) => errors.push(e.message)),
  )
  return context.newPage()
}
async function checkLanguage(frame, en) {
  await frame.locator(en ? 'html[lang=en]' : 'html[lang=zh-CN]').waitFor()
  const panel = frame.locator('.language-float')
  await panel.waitFor()
  await panel.evaluate(async (el) => {
    void el.offsetWidth
    await Promise.allSettled(
      el.getAnimations({ subtree: true }).map((a) => a.finished),
    )
  })
  const credit = panel.locator('.language-credit')
  assert.equal(await credit.getAttribute('aria-hidden'), String(!en))
  assert.equal(await credit.isVisible(), en)
  assert.equal((await panel.boundingBox()).width, en ? 224 : 130)
  assert.equal((await panel.boundingBox()).height, 50)
  if (en) {
    assert.equal(await credit.textContent(), 'Translated by Gemini 4 Neon')
  } else {
    assert.doesNotMatch(await panel.innerText(), /Gemini|Neon|翻译/)
    assert.doesNotMatch(await panel.ariaSnapshot(), /Gemini|Neon|翻译/)
  }
}
async function switchTo(frame, language) {
  await frame.locator('.language-buttons button[lang|=' + language + ']')
    .click()
  await checkLanguage(frame, language === 'en')
}
async function compare() {
  const page = await open('zh-CN')
  await page.goto(base + '/motion')
  await page.locator('#play[aria-pressed=true]').click()
  const bars = page.locator('.language-float')
  assert.equal(await bars.count(), 10)
  const atRest = async (en) => {
    const widths = await bars.evaluateAll(async (els) => {
      await Promise.allSettled(document.getAnimations().map((a) => a.finished))
      return els.map((el) => el.offsetWidth)
    })
    assert.deepEqual(widths, Array(10).fill(en ? 224 : 130))
    assert.equal(
      await page.locator('.language-credit:visible').count(),
      en ? 10 : 0,
    )
  }
  await atRest(false)
  await page.getByRole('button', { name: '0.5×', exact: true }).click()
  const moving = await page.evaluate(async () => {
    document.querySelector('#swap').click()
    await Promise.resolve()
    return [...document.querySelectorAll('.language-float')].map((el) => {
      const sleeve = el.querySelector('.language-sleeve')
      if (
        sleeve &&
        el.getAnimations({ subtree: true }).some((a) =>
          !['transform', 'opacity', 'visibility'].includes(a.transitionProperty)
        )
      ) throw Error('Unexpected transition on capsule 01')
      const transition = sleeve
        ? sleeve.getAnimations({ subtree: true }).find((a) =>
          a.transitionProperty === 'transform'
        )
        : el.getAnimations().find((a) => a.transitionProperty === 'width')
      return transition?.effect.getTiming().duration
    })
  })
  assert.ok(moving.length === 10 && moving.every((ms) => ms >= 560))
  await page.evaluate(async () => {
    for (let i = 0; i < 6; i++) {
      await new Promise((resolve) => setTimeout(resolve, 75))
      document.querySelector('#swap').click()
    }
  })
  await atRest(true)
  await page.locator('[data-variant="1"] [lang=zh-CN]').click()
  await page.locator('[data-variant="1"] .language-credit').waitFor({
    state: 'hidden',
  })
  assert.equal(await page.locator('.language-credit:visible').count(), 9)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await page.locator('#play[aria-pressed=false]').waitFor()
  await page.click('#swap')
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
  await atRest(true)
  await page.click('#swap')
  await atRest(false)
  await page.setViewportSize({ width: 320, height: 640 })
  assert.ok(
    await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth
    ),
  )
  await page.context().close()
  console.log(
    'Motion comparison, half speed, six reversals, independent controls and reduced motion passed',
  )
}
async function geometry(frame) {
  const info = await frame.locator('.language-float').evaluate((el) => {
    const rect = (e) => {
      const { x, y, width, height } = e.getBoundingClientRect()
      return [x, y, width, height]
    }
    const nav = document.querySelector('.shell-mobile-nav')
    const edge = nav?.offsetHeight
      ? nav.getBoundingClientRect().top
      : innerHeight
    const box = el.getBoundingClientRect()
    return {
      boxes: [el, ...el.querySelectorAll('button,select,.language-handle svg')]
        .map(rect),
      fits: box.left >= 0 && box.right <= innerWidth && box.top >= 0 &&
        box.bottom <= edge,
      overflow: [
        el,
        ...el.querySelectorAll(
          'button, .language-credit[aria-hidden=false], select',
        ),
      ]
        .filter((e) =>
          e.scrollWidth > e.clientWidth + 1 ||
          e.scrollHeight > e.clientHeight + 1
        ).map((e) => e.className + ' ' + e.innerText),
    }
  })
  assert.ok(info.fits, JSON.stringify(info))
  assert.deepEqual(info.overflow, [])
  return info.boxes
}
async function review(width) {
  const page = await open('en-GB', width)
  await page.goto(base + '/preview?motion')
  const frame = page.frameLocator('iframe')
  await checkLanguage(frame, true)
  await page.selectOption('#page', '/scenarios')
  await frame.locator('.shell-header').waitFor()
  assert.equal(
    await frame.locator('.shell-header').evaluate((el) =>
      el.getBoundingClientRect().top
    ),
    0,
  )
  await frame.locator('body').evaluate(() => document.fonts.ready)
  const address = await frame.locator('body').evaluate(() => location.href)
  for (let n = 1; n <= 10; n++) {
    await page.selectOption('#variant', { index: n - 1 })
    await frame.locator('.language-float[data-variant="' + n + '"]').waitFor()
    await checkLanguage(frame, true)
    const start = await geometry(frame)
    await switchTo(frame, 'zh')
    const collapsed = await geometry(frame)
    assert.equal(collapsed[0][0] + collapsed[0][2], start[0][0] + start[0][2])
    assert.equal(collapsed[0][1], start[0][1])
    if ([1, 3, 4, 7, 9].includes(n)) {
      assert.deepEqual(collapsed.slice(1), start.slice(1))
    }
    await switchTo(frame, 'en')
    assert.deepEqual(
      await geometry(frame),
      start,
      'Changed after switching to English in ' + n,
    )
    assert.equal(
      await frame.locator('body').evaluate(() => location.href),
      address,
    )
    await frame.locator('body').evaluate(() =>
      scrollBy(0, scrollY > 0 ? -500 : 500)
    )
    assert.deepEqual(await geometry(frame), start)
  }
  await page.selectOption('#variant', { index: 0 })
  const handle = frame.locator(
    '.language-float[data-variant="1"] .language-handle',
  )
  await handle.click()
  await checkLanguage(frame, true)
  const left = await geometry(frame)
  assert.ok(left[0][0] < 24)
  const box = await handle.boundingBox()
  await page.mouse.move(box.x + 15, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + 65, box.y - 143, { steps: 6 })
  await page.mouse.up()
  const moved = await geometry(frame)
  assert.ok(Math.abs(moved[0][0] - left[0][0] - 50) < 1)
  assert.ok(Math.abs(moved[0][1] - left[0][1] + 153) < 1)
  await switchTo(frame, 'zh')
  await geometry(frame)
  await switchTo(frame, 'en')
  assert.deepEqual(await geometry(frame), moved)
  await page.setViewportSize({ width: 320, height: 490 })
  await geometry(frame)
  console.log(
    '10 motions, consistent endpoints, navigation clearance, dragging and scroll passed at',
    width,
  )
  await page.context().close()
}
async function login() {
  const page = await open('zh-CN')
  const url = base + '/login?from=preview#sample'
  await page.goto(url)
  await checkLanguage(page, false)
  const input = page.locator('input[type=email]')
  await input.fill('example@example.com')
  await switchTo(page, 'en')
  assert.equal(page.url(), url)
  assert.equal(await input.inputValue(), 'example@example.com')
  await page.reload()
  await checkLanguage(page, true)
  const tab = await page.context().newPage()
  await tab.goto(base + '/')
  await checkLanguage(tab, true)
  await switchTo(tab, 'zh')
  await checkLanguage(page, false)
  await page.context().close()
  console.log('URL, form, manual override, reload, cross-tab sync passed')
}
async function references() {
  const page = await open('en-US')
  await page.goto(base + '/agents/1100/build')
  await checkLanguage(page, true)
  const draft = page.locator('#prompt-input')
  await draft.fill('Draft in progress {0} 中文')
  await switchTo(page, 'zh')
  await switchTo(page, 'en')
  assert.equal(await draft.inputValue(), 'Draft in progress {0} 中文')
  await page.getByText('Role system prompt', { exact: true }).click()
  await page.getByText('See original', { exact: true }).first().click()
  const original = page.locator('span[translate=no][lang=zh-CN]').first()
  await original.waitFor()
  assert.match(await original.innerText(), /\p{Script=Han}/u)
  await page.getByText('Read in English', { exact: true }).first().click()
  assert.doesNotMatch(
    await page.locator('span[translate=no][lang=en]').first().innerText(),
    /\p{Script=Han}/u,
  )
  await page.getByText('Choose a preset strategy', { exact: true }).first()
    .click()
  const modal = page.locator('[role=dialog],dialog[open]').first()
  await modal.waitFor()
  assert.doesNotMatch(await modal.innerText(), /\p{Script=Han}/u)
  await page.keyboard.press('Escape')
  assert.equal(await draft.inputValue(), 'Draft in progress {0} 中文')
  await page.context().close()
  console.log(
    'Builder draft, English references, Chinese originals and preset dialog passed',
  )
}

async function factionLabels() {
  const page = await open('en-US', 320)
  await page.goto(base + '/scenarios/honnoji-decision')
  await checkLanguage(page, true)
  const actions = page.locator('.portrait-choice-anchor button')
  await actions.nth(1).waitFor()
  await page.evaluate(() => document.fonts.ready)
  const labels = await actions.allInnerTexts()
  assert.deepEqual(labels, [
    'Build another agent for Attack Honnō-ji',
    'Build another agent for March west against the Mōri',
  ])
  assert.ok(
    await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth
    ),
  )
  await switchTo(page, 'zh')
  assert.deepEqual(await actions.allInnerTexts(), [
    '再建一个袭击本能寺智能体',
    '再建一个西进毛利智能体',
  ])
  await page.context().close()
  console.log('English and Chinese faction labels fit the 320px scenario page')
}

async function storageOff() {
  const page = await open('en-US')
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem
    const set = Storage.prototype.setItem
    Storage.prototype.getItem = function (key) {
      if (key === 'axiia:language') {
        throw new DOMException('Blocked', 'SecurityError')
      }
      return get.call(this, key)
    }
    Storage.prototype.setItem = function (key, v) {
      if (key === 'axiia:language') {
        throw new DOMException('Blocked', 'SecurityError')
      }
      return set.call(this, key, v)
    }
  })
  await page.goto(base + '/')
  await checkLanguage(page, true)
  await switchTo(page, 'zh')
  await page.context().close()
  console.log('Language preference storage blocked, tab-only switch passed')
}

async function speed() {
  const page = await open('en-US')
  await page.goto(base + '/scenarios')
  await checkLanguage(page, true)
  await page.getByText(/Shang Yang/).first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  const requests = []
  page.on('request', (r) => {
    const { pathname } = new URL(r.url())
    // The achievement feed polls every two seconds independently of locale.
    if (pathname !== '/v1/achievements/events') requests.push(pathname)
  })
  const stats = await page.evaluate(async () => {
    const original = location.href
    const body = document.querySelector('main')
    const before = body.textContent
    const ms = []
    for (let i = 0; i < 40; i++) {
      await new Promise(requestAnimationFrame)
      const target = i % 2 === 0 ? 'zh-CN' : 'en'
      const button = document.querySelector(
        '.language-buttons button[lang="' + target + '"]',
      )
      const time = performance.now()
      button.click()
      await Promise.resolve()
      if (button.getAttribute('aria-pressed') !== 'true') {
        throw Error('Language selection was delayed')
      }
      ms.push(performance.now() - time)
      while (document.documentElement.lang !== target) {
        if (performance.now() - time > 1000) {
          throw Error('Language update timed out')
        }
        await new Promise(requestAnimationFrame)
      }
      if (
        original !== location.href || document.querySelector('main') !== body ||
        (body.textContent === before) !== (target === 'en')
      ) {
        throw Error('Switch did not preserve route and translate content')
      }
    }
    ms.sort((a, b) => a - b)
    return { samples: ms.length, medianMs: ms[19], p95Ms: ms[37] }
  })
  console.log(
    'Catalog, click to button state update (before paint)',
    stats,
    'requests',
    requests,
  )
  await checkLanguage(page, true)
  const session = await page.context().newCDPSession(page)
  await session.send('Performance.enable')
  async function layoutCount() {
    const { metrics } = await session.send('Performance.getMetrics')
    return metrics.find((metric) => metric.name === 'LayoutCount').value
  }
  const initial = await layoutCount()
  await switchTo(page, 'zh')
  await switchTo(page, 'en')
  const layouts = await layoutCount() - initial
  console.log('Catalog layouts for two full transitions', layouts)
  assert.ok(layouts < 10, 'Capsule motion should not lay out every frame')
  assert.deepEqual(requests, [])
  await page.context().close()
}
try {
  await compare()
  await Promise.all([review(1366), review(375), review(320)])
  await login()
  await factionLabels()
  await storageOff()
  await references()
  await speed()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
