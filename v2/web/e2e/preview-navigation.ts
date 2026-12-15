import {
  productMeetingAPI,
  productMeetingLanding,
} from './product-meeting-preview.ts'
import {
  firstBattlePreviewAPI,
  firstBattlePreviewCookie,
  firstBattlePreviewLanding,
} from './first-battle-preview.ts'
import { extname, resolve, sep } from 'node:path'
import {
  config,
  expressScoring,
  finishedMatch,
  inventory,
  notificationsFixture,
  scenario,
  scenarioList,
  versions,
} from '../src/testing/v34-fixtures.ts'

import {
  agentPreviewInventory,
  agentPreviewScenarios,
  previewAgent,
} from '../src/testing/scenario-agent-fixtures.ts'

const language = Deno.args.includes('--language')
const productMeeting = Deno.args.includes('--product-meeting')
const firstBattlePreview = Deno.args.includes('--first-battle')
const expressPreview = Deno.args.includes('--express')
const agentCreation = Deno.args.includes('--agent-creation')
const scenarioAgents = language || agentCreation ||
  Deno.args.includes('--scenario-agents')
const root = resolve(language ? 'build/language' : 'build/client')
const clientHTML = await Deno.readTextFile(`${root}/index.html`)
const html = language ? clientHTML : firstBattlePreview
  ? clientHTML.replace(
    /<body\b[^>]*>/,
    (body) =>
      `${body}<aside role="note" style="padding:8px 12px;border-bottom:1px solid #e04a2f;background:#171717;color:#fff;font:12px sans-serif">本地模拟 · 不消耗真实积分 · <a href="/preview" style="color:inherit;text-decoration:underline">体验说明 / 重来</a></aside>`,
  )
  : clientHTML.replace(
    '</body>',
    '<aside role="note" style="position:fixed;bottom:12px;left:12px;z-index:9999;padding:8px 12px;border:1px solid #e04a2f;border-radius:8px;background:#171717;color:#fff;font:12px sans-serif;pointer-events:none">本地交互预览 · 模拟数据 · 不影响真实账号</aside></body>',
  )
const mine = structuredClone(inventory)
mine.scenarios[0].sides.b = []

const sessions = new Map<string, typeof agentPreviewInventory>()
let nextAgentID = 2000

async function api(request: Request, path: string): Promise<Response> {
  if (language) {
    const referrer = request.headers.get('referer')
    if (
      path === '/auth/me' && referrer &&
      ['/', '/login', '/register'].includes(new URL(referrer).pathname)
    ) {
      return Response.json({ error: 'unauthorized' }, { status: 401 })
    }
    if (
      path === '/auth/me' && referrer &&
      new URL(referrer).pathname.startsWith('/admin')
    ) {
      return Response.json({
        account: {
          id: 'language-review',
          displayName: 'Alex',
          email: 'review@example.test',
          isAdmin: true,
          hasTOTP: true,
        },
        elevated: true,
        firstBattleDone: true,
      })
    }
    if (path === '/admin/slots') {
      return Response.json({
        slots: [{
          id: 'shangyang-court',
          title: '商鞅变法',
          scriptSHA: 'local-preview',
          params: {},
          status: 'live',
        }],
      })
    }
    if (path === '/admin/scripts/local-preview') {
      return Response.json({
        sha: 'local-preview',
        source: '// Local preview',
        createdAt: 1,
      })
    }
    const identity = {
      scenarioID: 'shangyang-court',
      scenarioTitle: '商鞅变法',
      side: 'b',
      sideName: '甘龙',
    }
    const record = {
      matchCount: 3,
      winCount: 2,
      drawCount: 0,
      lossCount: 1,
      modelID: 'preview',
    }
    if (path === '/scenarios/shangyang-court/npcs/preview') {
      return Response.json({
        ...identity,
        ...record,
        sourceMatchID: 9001,
        key: 'preview',
        label: 'NPC',
        prompt: '',
        versionTag: 'v1',
        challengeCount: 3,
      })
    }
    if (path === '/agents/7999/draft') {
      return Response.json({ error: 'forbidden' }, { status: 403 })
    }
    if (path === '/agents/7999/public') {
      return Response.json({
        ...identity,
        agentID: 7999,
        ownerName: 'Lee',
        name: 'Nova',
        versions: [{
          ...record,
          id: 1,
          ordinal: 1,
          isEntry: true,
          createdAt: 1,
        }],
      })
    }
    if (path === '/landing') {
      return Response.json({
        demoMatches: [],
        topPlayers: [],
        totalBattles: 1280,
      })
    }
    if (path === '/scenarios/shangyang-court') {
      return Response.json({ ...scenario, scoring: expressScoring })
    }
    if (path === '/ladder') return Response.json({ entries: [] })
    if (path === '/my/archived-agents') return Response.json({ agents: [] })
    if (path === '/account/preset-usage') {
      return Response.json({ scenarioIDs: [] })
    }
    if (/^\/agents\/\d+\/stream$/.test(path)) {
      return new Response('retry: 60000\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      })
    }
    const subjects: Record<string, string> = {
      'trolley-problem': '伦理',
      'legal-harbor-murder-jury': '法律',
    }
    const preview = agentPreviewScenarios.map((detail) => ({
      ...detail,
      summary: {
        ...detail.summary,
        subject: subjects[detail.summary.id] ?? '历史',
        sideALabel: '',
        sideBLabel: '',
      },
    }))
    if (path === '/scenarios') {
      return Response.json({ scenarios: preview.map((item) => item.summary) })
    }
    const detail = preview.find((item) =>
      path === '/scenarios/' + item.summary.id
    )
    if (detail) return Response.json(detail)
    if (path === '/my/agents') {
      return Response.json({
        ...agentPreviewInventory,
        scenarios: agentPreviewInventory.scenarios.map((group) => ({
          ...group,
          sides: Object.fromEntries(
            Object.entries(group.sides).map((
              [key, agents],
            ) => [
              key,
              agents.map((agent) => ({
                ...agent,
                name: 'Nova ' + agent.agentID,
              })),
            ]),
          ),
        })),
      })
    }
  }
  if (firstBattlePreview) return firstBattlePreviewAPI(request, path)
  if (productMeeting) {
    const response = await productMeetingAPI(request, path)
    if (response) return response
  }
  if (agentCreation) {
    const cookie = /preview-session=([a-z0-9-]+)/.exec(
      request.headers.get('cookie') ?? '',
    )?.[1]
    const sessionID = cookie ?? crypto.randomUUID()
    if (!sessions.has(sessionID)) {
      sessions.set(sessionID, structuredClone(agentPreviewInventory))
    }
    const data = sessions.get(sessionID)!
    const respond = (body: unknown, status = 200) =>
      Response.json(body, {
        status,
        headers: {
          'Set-Cookie':
            `preview-session=${sessionID}; Path=/; HttpOnly; SameSite=Lax`,
        },
      })
    if (path === '/my/agents') return respond(data)
    if (path === '/agents' && request.method === 'POST') {
      const { scenarioID, side } = await request.json() as {
        scenarioID: string
        side: string
      }
      const scenario = data.scenarios.find((item) =>
        item.scenarioID === scenarioID
      )
      if (!scenario || (side !== 'a' && side !== 'b')) {
        return respond({ error: 'invalid' }, 400)
      }
      const agentID = nextAgentID++
      scenario.sides[side].push({
        agentID,
        name: null,
        versionCount: 0,
        entryVersionID: null,
      })
      return respond({ agentID })
    }
    const match = /^\/agents\/(\d+)(?:\/(draft|versions))?$/.exec(path)
    if (match) {
      for (const scenario of data.scenarios) {
        for (const side of ['a', 'b'] as const) {
          const agent = scenario.sides[side].find((item) =>
            item.agentID === Number(match[1])
          )
          if (!agent) continue
          if (request.method === 'PATCH') {
            agent.name = (await request.json()).name
            return respond({ ok: true })
          }
          if (match[2] === 'draft') {
            return respond({
              fields: {},
              scenarioID: scenario.scenarioID,
              side,
            })
          }
          if (match[2] === 'versions') {
            return respond({
              versions: previewAgent(agent.agentID)?.versions ?? [],
              entryVersionID: agent.entryVersionID,
            })
          }
        }
      }
    }
  }
  const json = Response.json
  if (request.method === 'POST' && path === '/agents/ensure') {
    const { side } = await request.json()
    return json({ agentID: side === 'b' ? 102 : 101 })
  }
  if (request.method !== 'GET') {
    return json({
      error: 'preview_only',
      message: '这里只预览页面跳转，不保存更改或发起对战。',
    }, { status: 409 })
  }
  if (scenarioAgents) {
    if (path === '/my/agents') return json(agentPreviewInventory)
    if (path === '/scenarios') {
      return json({
        scenarios: agentPreviewScenarios.map((item) => item.summary),
      })
    }
    const detail = agentPreviewScenarios.find((item) =>
      path === `/scenarios/${item.summary.id}`
    )
    if (detail) return json(detail)
    const match = /^\/agents\/(\d+)\/(draft|versions)$/.exec(path)
    const agent = match ? previewAgent(Number(match[1])) : null
    if (agent && match) {
      return json(
        match[2] === 'draft'
          ? { fields: {}, scenarioID: agent.scenarioID, side: agent.side }
          : {
            versions: agent.versions,
            entryVersionID: agent.agent.entryVersionID,
          },
      )
    }
  }
  switch (path) {
    case '/auth/me':
      return json({
        account: {
          id: 'navigation-preview',
          displayName: language ? 'Alex' : '预览用户',
          email: 'preview@example.test',
          isAdmin: false,
          hasTOTP: false,
        },
        elevated: false,
        firstBattleDone: false,
      })
    case '/landing':
      return json({ demoMatches: [], topPlayers: [], totalMatches: 1 })
    case '/config':
      return json(config)
    case '/rewards':
      return json({
        balance: 1000,
        dailyAllowance: 1000,
        battleCost: 100,
        dailyRuns: 10,
        pveWinRefundPercent: 50,
        pvpWinRefundPercent: 80,
        pointsPerYuan: 100,
        nextGrantAt: 0,
        claimableRewards: [{ matchID: 9001, points: 50, kind: 'pve' }],
      })
    case '/rewards/quote':
      return json({
        cost: 100,
        perBattleCost: 100,
        repeatRoleSurcharge: false,
        battleCosts: [100],
      })
    case '/rewards/matches/9001':
      return json({
        matchID: 9001,
        points: 50,
        status: 'claimable',
        kind: 'pve',
      })
    case '/models':
      return json({ models: config.models })
    case '/achievements':
      return json({ achievements: [], eventCursor: 0 })
    case '/achievements/events':
      return json({ events: [], cursor: 0 })
    case '/scenarios':
      return json(scenarioList)
    case `/scenarios/${scenario.summary.id}`:
      return json(
        expressPreview ? { ...scenario, scoring: expressScoring } : scenario,
      )
    case `/scenarios/${scenario.summary.id}/opponents`:
      return json({ opponents: [] })
    case '/my/agents':
      return json(mine)
    case '/matches':
      return json({ matches: [finishedMatch.summary] })
    case '/matches/9001':
      return json(finishedMatch)
    case '/notifications':
      return json(notificationsFixture)
  }
  const agent = /^\/agents\/(101|102)\/(draft|versions|stream)$/.exec(path)
  if (agent?.[2] === 'draft') {
    return json({
      fields: {},
      scenarioID: scenario.summary.id,
      side: agent[1] === '102' ? 'b' : 'a',
    })
  }
  if (agent?.[2] === 'versions') {
    return json(
      agent[1] === '101'
        ? { versions, entryVersionID: 1002 }
        : { versions: [], entryVersionID: null },
    )
  }
  if (path === '/notifications/bell' || agent?.[2] === 'stream') {
    const body = path === '/notifications/bell'
      ? 'retry: 60000\ndata: {"unreadCount":1}\n\n'
      : 'retry: 60000\n\n'
    return new Response(body, {
      headers: { 'Content-Type': 'text/event-stream' },
    })
  }
  return json({
    error: 'preview_unavailable',
    message: '此预览未提供这项数据。',
  }, { status: 404 })
}

const contentTypes: Record<string, string> = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
}

Deno.serve(
  {
    hostname: productMeeting || expressPreview || firstBattlePreview
      ? '0.0.0.0'
      : '127.0.0.1',
    port: language
      ? 5196
      : expressPreview
      ? 6081
      : productMeeting || firstBattlePreview
      ? 5237
      : agentCreation
      ? 5188
      : scenarioAgents
      ? 5178
      : 5177,
  },
  async (request) => {
    const path = new URL(request.url).pathname
    if (language && path === '/preview') {
      return new Response(
        await Deno.readTextFile('preview/language/index.html'),
        { headers: { 'content-type': 'text/html; charset=utf-8' } },
      )
    }
    if (firstBattlePreview && path === '/preview/reset') {
      return firstBattlePreviewAPI(request, path)
    }
    if (firstBattlePreview && path === '/preview') {
      return new Response(firstBattlePreviewLanding, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Set-Cookie': firstBattlePreviewCookie(request),
        },
      })
    }
    if (productMeeting && path === '/preview') {
      return new Response(productMeetingLanding, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
    }
    if (path.startsWith('/v1/')) return api(request, path.slice(3))
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405 })
    }
    if (
      path.startsWith('/assets/') || path.startsWith('/scenario-assets/') ||
      (language && path.startsWith('/sounds/'))
    ) {
      const file = resolve(root, `.${decodeURIComponent(path)}`)
      if (!file.startsWith(`${root}${sep}`)) {
        return new Response(null, { status: 404 })
      }
      try {
        return new Response(await Deno.readFile(file), {
          headers: {
            'Content-Type': contentTypes[extname(file)] ??
              'application/octet-stream',
          },
        })
      } catch {
        return new Response(null, { status: 404 })
      }
    }
    return new Response(
      language ? await Deno.readTextFile(`${root}/index.html`) : html,
      {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          ...(firstBattlePreview
            ? { 'Set-Cookie': firstBattlePreviewCookie(request) }
            : {}),
        },
      },
    )
  },
)
