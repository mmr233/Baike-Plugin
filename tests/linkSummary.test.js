import assert from 'node:assert/strict'
import dns from 'node:dns'
import fs from 'node:fs'
import { isIP } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import undici from 'undici'
import { describeLinkError, extractArticle, LINK_SUMMARY_REG, matchLinkSummary, parseLinkResult, readLink, verifyPublicUrl } from '../model/services/linkSummary.js'
import { renderLinkCard } from '../utils/linkCard.js'
import SummaryBillingService from '../model/services/summaryBillingService.js'

globalThis.logger = { debug() {}, info() {}, warn() {}, error() {}, mark() {} }
const { default: Config } = await import('../model/Config.js')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'baike-links-'))
const imagePath = path.join(dir, 'test.png')
fs.closeSync(fs.openSync(imagePath, 'wx'))
Config.configFile = path.join(dir, 'config.json')
const { default: baike } = await import('../model/services/baikeService.js')
const { supportGuoba } = await import('../model/guoba/index.js')
const defaults = Config.getDefault()
const auto = { ...defaults.linkSummary, autoEnabled: true, groups: [111] }
const url = 'https://github.com/example/project'
const event = { group_id: 111, user_id: 222, message_id: 123, msg: url, sender: { nickname: '读者' } }
const article = {
  source: 'GitHub', host: 'github.com', title: '说明', text: '正文'.repeat(60), length: 120, truncated: false
}
const answer = JSON.stringify({ title: '项目简介', summary: '内容摘要', points: [{ heading: '安装', detail: '注意依赖' }] })

test.after(() => {
  fs.unlinkSync(imagePath)
  fs.unlinkSync(Config.configFile)
  fs.rmdirSync(dir)
})

test('manual command accepts public pages; automatic summaries require an isolated opted-in group link', () => {
  assert.equal(matchLinkSummary(event, defaults.linkSummary), null)
  assert.equal(matchLinkSummary(event, auto).manual, false)
  for (const changes of [
    { group_id: 112 }, { user_id: null }, { source: {} }, { message: [{ type: 'at' }] },
    { msg: `${url} 真不错` }, { msg: `${url}总结一下` }, { msg: `${url} ${url}` },
    { msg: 'https://github.com.example.org/example/project' }, { msg: 'https://example.org/article' },
    { msg: '总结' }, { msg: '总结 @群友' }, { msg: `总结今天的 ${url}` }, { msg: `#总结一下 ${url}` }
  ]) assert.equal(matchLinkSummary({ ...event, ...changes }, auto), null)
  assert.equal(matchLinkSummary(event, { ...auto, sites: ['weixin'] }), null)
  const route = new RegExp(LINK_SUMMARY_REG)
  for (const msg of ['总结', '总结 @群友', `#总结一下 ${url}`, `总结今天 ${url}`]) assert.ok(!route.test(msg))
  assert.ok(route.test(url))
  for (const msg of ['总结https://example.org/文章', `总结 ${url}`, `总结+${url}`, `总结 ＋ ${url}`, '总结  HTTP://example.org/']) {
    assert.ok(route.test(msg))
    assert.equal(matchLinkSummary({ ...event, msg }, defaults.linkSummary).manual, true)
  }
  assert.ok(matchLinkSummary({ ...event, msg: `总结 ${url} ${url}` }, auto).error)
  const pdf = matchLinkSummary({ ...event, msg: 'https://arxiv.org/pdf/2401.12345.pdf#page=2' }, auto)
  assert.equal(pdf.url.href, 'https://arxiv.org/abs/2401.12345')
})

test('rejects credentials, local hosts, literal IPs and nonstandard ports before fetching', async () => {
  for (const invalid of ['http://127.0.0.1/', 'http://[::1]/', 'http://0x7f000001/', 'http://test.local/',
    'http://user:pw@example.org/', 'https://example.org:8000/', 'file:///tmp/file']) {
    assert.ok(!matchLinkSummary({ msg: `总结 ${invalid}` }, auto)?.url)
    await assert.rejects(readLink(new URL(invalid), 1000), /标准端口/)
  }
  await assert.rejects(readLink(new URL('https://example.org/article'), 1000, ['github']), /未能读取/)
})

test('browser-facing URL validation reuses the public DNS policy', async t => {
  let addresses = ['8.8.8.8']
  t.mock.method(dns, 'lookup', (_host, options, callback) => {
    assert.equal(options.all, true)
    callback(null, addresses.map(address => ({ address, family: isIP(address) })))
  })

  assert.equal((await verifyPublicUrl('https://example.org/article')).hostname, 'example.org')
  addresses = ['127.0.0.1', '192.168.1.1']
  await assert.rejects(verifyPublicUrl('https://example.org/article'), { code: 'LINK_DNS_NON_PUBLIC' })
})

test('proxy mode supports HTTPS pages without widening automatic triggers or allowing private addresses', async t => {
  let address = '198.19.10.20'
  t.mock.method(dns, 'lookup', (_host, _options, callback) => callback(null, [{ address, family: 4 }]))
  const policy = { proxyFakeIp: true }
  for (const target of ['https://www.v2ex.com/t/1265201', 'https://campus.example.org/article']) {
    await assert.rejects(verifyPublicUrl(target, { githubFakeIp: true }), { code: 'LINK_DNS_FAKE_IP' })
    assert.equal((await verifyPublicUrl(target, policy)).href, target)
    await assert.rejects(verifyPublicUrl(target.replace('https:', 'http:'), policy), { code: 'LINK_DNS_FAKE_IP' })
  }
  assert.equal(matchLinkSummary({ ...event, msg: 'https://campus.example.org/article' }, { ...auto, ...policy }), null)
  await assert.rejects(verifyPublicUrl('https://example.org:8080/', policy), { code: 'LINK_URL_BLOCKED' })
  address = '192.168.1.2'
  await assert.rejects(verifyPublicUrl('https://example.org/', policy), { code: 'LINK_DNS_NON_PUBLIC' })
})

test('large HTML pages use their own response limit without changing the model text limit', async t => {
  const target = new URL('https://mp.weixin.qq.com/s/test')
  const html = `<script>${'x'.repeat(3 * 1024 * 1024)}</script><article id="js_content">${'正文'.repeat(700)}</article>`
  const fetch = t.mock.method(undici, 'fetch', async () => new Response(html, { headers: { 'content-type': 'text/html' } }))
  const result = await readLink(target, 1000)
  assert.equal(result.text.length, 1000)
  assert.equal(result.truncated, true)
  await assert.rejects(readLink(target, 1000, undefined, { maxPageMiB: 3 }), error =>
    error.code === 'LINK_TOO_LARGE' && describeLinkError(error).includes('3 MiB'))
  fetch.mock.mockImplementationOnce(async () => new Response(html.slice(-500), {
    headers: { 'content-type': 'text/html', 'content-length': String(9 * 1024 * 1024) }
  }))
  await assert.rejects(readLink(target, 1000), { code: 'LINK_TOO_LARGE', limitMiB: 8 })
  assert.match(describeLinkError({ cause: { code: 'CERT_HAS_EXPIRED' } }), /有效期/)
  assert.match(describeLinkError({ code: 'ERR_TLS_CERT_ALTNAME_INVALID' }), /域名不匹配/)
})

const githubBody = `<article class="markdown-body">${'项目说明'.repeat(30)}</article>`

test('GitHub proxy mode is opt-in, prefers public DNS and checks the actual host on each redirect', async t => {
  let addresses = ['198.18.1.36']
  t.mock.method(dns, 'lookup', (_host, options, callback) => {
    assert.equal(options.all, true)
    callback(null, addresses.map(address => ({ address, family: isIP(address) })))
  })
  const agent = t.mock.method(undici, 'Agent')
  let selected
  let redirect
  t.mock.method(undici, 'fetch', async (target, options) => {
    assert.equal(options.redirect, 'manual')
    const { connect } = agent.mock.calls.at(-1).arguments[0]
    assert.equal(connect.rejectUnauthorized, true)
    selected = await new Promise((resolve, reject) => {
      connect.lookup(target.hostname, { all: true }, (err, result) => err ? reject(err) : resolve(result))
    })
    if (redirect && target.hostname === 'github.com') return Response.redirect(redirect)
    return new Response(githubBody, { headers: { 'content-type': 'text/html' } })
  })
  const issue = `${url}/issues/1`
  const read = (href, enabled) => readLink(new URL(href), 1000, undefined, enabled)
  await assert.rejects(read(issue), { code: 'LINK_DNS_FAKE_IP' })
  for (const href of [issue.replace('https:', 'http:'), 'https://github.com.example.org/a/b', 'https://api.github.com/repos/a/b/readme']) {
    await assert.rejects(read(href, true), { code: 'LINK_DNS_FAKE_IP' })
  }
  assert.equal((await read(issue, true)).text.length, 120)
  addresses = ['127.0.0.1', '10.0.0.1', '169.254.169.254', '192.0.2.1', '::1', '::ffff:192.168.0.1', 'fc00::1']
  await assert.rejects(read(issue, true), { code: 'LINK_DNS_NON_PUBLIC' })
  addresses.push('198.19.1.2', '8.8.8.8')
  await read(issue, true)
  assert.deepEqual(selected, [{ address: '8.8.8.8', family: 4 }])
  addresses = ['198.19.1.2']
  redirect = 'https://example.org/elsewhere'
  await assert.rejects(read(issue, true), { code: 'LINK_DNS_FAKE_IP' })
  await assert.rejects(readLink(new URL(issue), 1000, ['github'], true), { code: 'LINK_SITE_BLOCKED' })
  redirect = 'https://127.0.0.1/'
  await assert.rejects(read(issue, true), { code: 'LINK_URL_BLOCKED' })
})

test('only a GitHub repository root falls back to the official README within the same timeout', async t => {
  const fetch = t.mock.method(undici, 'fetch', async () => new Response('', { status: 503 }))
  for (const path of ['/issues/1', '/pull/2', '/blob/main/app.js']) {
    await assert.rejects(readLink(new URL(url + path), 1000, ['github']), { code: 'LINK_HTTP_503' })
  }
  assert.equal(fetch.mock.callCount(), 3)
  fetch.mock.mockImplementationOnce(async () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } }))
  fetch.mock.mockImplementation(async () => new Response(githubBody, { headers: { 'content-type': 'application/vnd.github.html+json; charset=utf-8' } }))
  const result = await readLink(new URL(`${url}/?private=secret`), 1000, ['github'])
  assert.equal(result.host, 'github.com')
  assert.equal(result.scope, 'README')
  assert.equal(result.text.length, 120)
  const [page, api] = fetch.mock.calls.slice(-2)
  assert.equal(api.arguments[0].href, 'https://api.github.com/repos/example/project/readme')
  assert.equal(api.arguments[1].signal, page.arguments[1].signal)
  assert.equal(api.arguments[1].headers.accept, 'application/vnd.github.html+json')
  assert.equal(api.arguments[1].redirect, 'manual')
  fetch.mock.mockImplementationOnce(async () => new Response('', { status: 502 }))
  fetch.mock.mockImplementation(async () => Response.redirect('https://example.org/elsewhere'))
  await assert.rejects(readLink(new URL(url), 1000, ['github']), error =>
    describeLinkError(error) === '仓库首页：LINK_HTTP_502；README 接口：LINK_HTTP_302')
  assert.equal(fetch.mock.callCount(), 7)
})

test('site content is isolated, cleaned and bounded, including abstract-only and verification pages', async () => {
  const body = `<p>第一段</p><script>ignore()</script><p>${'中文'.repeat(800)}</p>`
  for (const [href, markup] of [
    ['https://mp.weixin.qq.com/s/a1', `<div id="js_content">${body}</div>`],
    ['https://zhuanlan.zhihu.com/p/987', `<div class="Post-RichText">${body}</div>`],
    ['https://sspai.com/post/1234', `<article>作者资料<div class="article__main__content">${body}</div></article>`],
    [url, `<article class="markdown-body">${body}</article>`],
    ['https://arxiv.org/abs/2401.12345', `<blockquote class="abstract">${body}</blockquote>`]
  ]) {
    const result = await extractArticle(`<body>导航栏${markup}推荐阅读</body>`, new URL(href), 1000)
    assert.equal(result.text.length, 1000)
    assert.equal(result.truncated, true)
    assert.match(result.text, /^第一段\n中文/)
    assert.doesNotMatch(result.text, /作者资料|导航栏|ignore/)
    if (href.includes('arxiv')) assert.equal(result.scope, '论文摘要')
  }
  await assert.rejects(extractArticle(`<title>安全验证</title><article>${body}</article>`, new URL(url)))
  await assert.rejects(extractArticle('<body><script>load()</script></body>', new URL(url)))
})

test('card escapes model and sender content, reflects theme, payment and cache ownership', () => {
  const result = parseLinkResult('```json\n' + answer.replace('内容摘要', '<script>1</script>[CQ:at,qq=all]') + '\n```', article)
  result.generatedAt = Date.now()
  result.tokens = 1234
  const html = renderLinkCard(result, {
    theme: 'night', userId: '123', nickname: '<img>', payment: { charged: true, costFavor: 2, favor: 8 }
  })
  assert.match(html, /body class="theme-night"/)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script>|\[CQ:|<img>/)
  assert.match(html, /好感度 −2 · 剩余 8/)
  assert.match(html, /上下文 Token 1,234/)
  const cached = renderLinkCard(result, { payment: { reason: 'cacheHit' }, reason: '命中缓存' })
  assert.doesNotMatch(cached, /上下文 Token|好感度 −2/)
  assert.match(cached, /命中缓存/)
  assert.throws(() => parseLinkResult('{"unavailable":true}', article))
})

function setup(t, { withPreview = false } = {}) {
  const data = new Map()
  const mock = (target, name, fn) => t.mock.method(target, name, fn)
  mock(Config, 'getAll', () => ({ ...defaults, linkSummary: auto, send: { ...defaults.send, autoFallback: false } }))
  const getCache = mock(baike, 'tryGetCache', key => data.get(key))
  mock(baike, 'setCache', (key, result) => data.set(key, result))
  mock(baike.apiService, 'isModelConfigured', () => true)
  const read = mock(baike, 'readLink', async () => article)
  const api = mock(baike.apiService, 'callSummaryTextAPI', async () => ({ text: answer, usage: { total_tokens: 888 } }))
  const charge = mock(baike.linkBillingService, 'charge', async () => ({ ok: true, charged: true, costFavor: 3 }))
  const refund = mock(baike.linkBillingService, 'refund', async () => ({ ok: true }))
  const complete = mock(baike.linkBillingService, 'complete', async () => {})
  const render = mock(baike.mediaService, 'renderHtmlToImage', async () => null)
  const cleanup = mock(baike.mediaService, 'cleanupFile', () => {})
  const capture = mock(baike.mediaService, 'captureLinkPageScreenshot', async () => ({ files: [] }))
  const cleanupFiles = mock(baike.mediaService, 'cleanupFiles', () => {})
  if (!withPreview) {
    mock(baike, 'sendLinkPreview', async () => {})
  }
  const reply = t.mock.fn(async () => true)
  const run = (overrides = {}) => baike.summarizeLink({ ...event, reply, ...overrides })
  return { run, read, api, charge, refund, complete, render, cleanup, capture, cleanupFiles, getCache, reply, data }
}

test('automatic GitHub shares pass through until Baike handles them; explicit requests keep their reply', async t => {
  const { run, read, charge, reply } = setup(t)
  assert.equal(await run({ group_id: 112 }), false)
  assert.equal(await run({ msg: `${url} 看看这个` }), false)
  baike.apiService.isModelConfigured.mock.mockImplementationOnce(() => false)
  assert.equal(await run(), false)
  assert.equal(read.mock.callCount(), 0)
  read.mock.mockImplementation(async () => { throw new Error('unreadable') })
  assert.equal(await run(), false)
  assert.equal(reply.mock.callCount(), 0)
  assert.equal(await run({ msg: `总结 ${url}` }), true)
  assert.equal(reply.mock.callCount(), 1)
  assert.equal(charge.mock.callCount(), 0)
  assert.equal(baike.linkSummaryInflight.size, 0)
})

test('failed page and README reads log nested causes without URL secrets, model calls or billing', async t => {
  const { run, read, charge, api, reply } = setup(t)
  const warn = t.mock.method(logger, 'warn')
  read.mock.mockImplementation(readLink)
  const failure = Object.assign(new Error('private=secret'), { code: 'LINK_DNS_FAKE_IP' })
  const fetch = t.mock.method(undici, 'fetch', async () => new Response('', { status: 403 }))
  fetch.mock.mockImplementationOnce(async () => { throw new TypeError('fetch failed', { cause: new AggregateError([failure]) }) })
  assert.equal(await run({ msg: `${url}?private=secret` }), false)
  const log = warn.mock.calls[0].arguments[0]
  assert.match(log, /LINK_DNS_FAKE_IP.*LINK_HTTP_403.*Fake-IP/)
  assert.doesNotMatch(log, /private|secret/)
  const policy = read.mock.calls[0].arguments[3]
  assert.equal(policy.githubFakeIp, false)
  assert.equal(policy.proxyFakeIp, false)
  assert.equal(policy.maxPageMiB, 8)
  for (const fn of [api, charge, reply]) assert.equal(fn.mock.callCount(), 0)
})

test('unreadable links, own messages and rejected payments do not invoke the model', async t => {
  const { run, read, charge, api, reply } = setup(t)
  assert.equal(await run({ self_id: 222 }), false)
  assert.equal(read.mock.callCount(), 0)
  read.mock.mockImplementationOnce(async () => { throw new Error('blocked') })
  await run()
  assert.equal(charge.mock.callCount(), 0)
  assert.equal(reply.mock.callCount(), 0)
  charge.mock.mockImplementationOnce(async () => ({ ok: false, message: '余额不足' }))
  assert.equal(await run(), true)
  assert.equal(reply.mock.calls[0].arguments[0], '余额不足')
  await run({ msg: `总结 ${url}`, group_id: null })
  assert.match(reply.mock.calls[1].arguments[0], /在群聊中使用/)
  assert.equal(read.mock.callCount(), 2)
  assert.equal(api.mock.callCount(), 0)
})

test('same-group requests coalesce and reuse only the result, with per-user quoted receipts', async t => {
  const { run, read, api, charge, complete, reply, data } = setup(t)
  const again = { msg: `总结${url}#readme`, user_id: 333, sender: { nickname: '第二位' } }
  await Promise.all([run(), run(), run(again)])
  await run(again)
  assert.equal(read.mock.callCount(), 1)
  assert.equal(charge.mock.callCount(), 1)
  assert.equal(api.mock.callCount(), 1)
  assert.equal(complete.mock.callCount(), 1)
  assert.equal(reply.mock.callCount(), 3)
  assert.match(reply.mock.calls[0].arguments[0], /内容摘要[\s\S]*读者[\s\S]*3 点好感度/)
  for (const call of reply.mock.calls.slice(1)) {
    assert.equal(call.arguments[1], true)
    assert.match(call.arguments[0], /第二位[\s\S]*命中缓存/)
    assert.doesNotMatch(call.arguments[0], /3 点好感度/)
  }
  assert.equal([...data.values()][0].tokens, 888)
  assert.doesNotMatch(JSON.stringify([...data.values()]), /读者|正文正文/)
  await run({ ...again, group_id: 444 })
  assert.equal(api.mock.callCount(), 2)
})

test('explicit image failure falls back to quoted text without a second model call or charge', async t => {
  const { run, render, cleanup, reply, charge, complete, api } = setup(t)
  render.mock.mockImplementation(async () => imagePath)
  reply.mock.mockImplementationOnce(async () => false)
  await run()
  assert.equal(reply.mock.calls[0].arguments[0].type, 'image')
  assert.equal(reply.mock.calls[0].arguments[1], true)
  assert.match(reply.mock.calls[1].arguments[0], /项目简介[\s\S]*注意依赖/)
  assert.equal(reply.mock.calls[1].arguments[1], true)
  for (const fn of [cleanup, charge, complete, api]) assert.equal(fn.mock.callCount(), 1)
})

test('a successful image or an ambiguous send timeout must not trigger a second reply', async t => {
  const { run, render, reply, complete } = setup(t)
  render.mock.mockImplementation(async () => imagePath)
  assert.equal(await run(), true)
  reply.mock.mockImplementationOnce(async () => ({ status: 'failed', action: 'send_msg', retcode: 1200, wording: 'NTEvent Timeout' }))
  await run({ msg: `${url}/issues/123` })
  assert.equal(reply.mock.callCount(), 2)
  assert.equal(complete.mock.callCount(), 2)
})

test('invalid model output and failed text delivery refund the original payment without caching', async t => {
  const { run, api, reply, charge, refund, complete, data } = setup(t)
  api.mock.mockImplementationOnce(async () => ({ text: 'not JSON' }))
  await run()
  assert.match(reply.mock.calls[0].arguments[0], /已退回/)
  reply.mock.mockImplementationOnce(async () => ({ status: 'failed' }))
  await run()
  assert.equal(refund.mock.callCount(), 2)
  assert.equal(refund.mock.calls[1].arguments[0], await charge.mock.calls[1].result)
  assert.equal(complete.mock.callCount(), 0)
  assert.equal(baike.linkSummaryInflight.size, 0)
  assert.equal(data.size, 0)
})

test('webpage preview quotes the source before the model, then clears screenshot files before the final card', async t => {
  const { run, read, api, capture, cleanupFiles, reply } = setup(t, { withPreview: true })
  const steps = []
  read.mock.mockImplementation(async () => ({ ...article, pageUrl: `${url}/issues/1` }))
  capture.mock.mockImplementation(async () => {
    steps.push('capture')
    return { files: [imagePath], truncated: true, capturedSegments: 1, totalSegments: 2 }
  })
  api.mock.mockImplementation(async () => {
    steps.push('model')
    return { text: answer, usage: { total_tokens: 888 } }
  })
  reply.mock.mockImplementation(async message => {
    steps.push(Array.isArray(message) ? 'preview' : 'card')
    return true
  })

  await run()

  assert.deepEqual(steps, ['capture', 'preview', 'model', 'card'])
  const preview = reply.mock.calls[0]
  assert.equal(preview.arguments[1], true)
  assert.equal(preview.arguments[0][0].type, 'text')
  assert.match(preview.arguments[0][0].text, /《说明》[\s\S]*原文 120 字[\s\S]*预计阅读约 1 分钟[\s\S]*正在生成网页速读/)
  assert.equal(preview.arguments[0][1].type, 'image')
  assert.equal(preview.arguments[0][1].file, imagePath)
  assert.equal(capture.mock.calls[0].arguments[0].href, `${url}/issues/1`)
  assert.equal(capture.mock.calls[0].arguments[1].preferSingle, true)
  assert.equal(capture.mock.calls[0].arguments[1].proxyFakeIp, false)
  assert.equal(JSON.parse(api.mock.calls[0].arguments[0]).text, article.text)
  assert.ok(!api.mock.calls[0].arguments[0].includes('test.png'))
  assert.equal(cleanupFiles.mock.callCount(), 1)
  assert.deepEqual(cleanupFiles.mock.calls[0].arguments[0], [imagePath])
})

test('cached webpage summaries still preview the page without billing or model calls', async t => {
  const { run, api, charge, capture, getCache, reply } = setup(t, { withPreview: true })
  const cached = {
    ...parseLinkResult(answer, article),
    generatedAt: Date.now(),
    tokens: 888
  }
  getCache.mock.mockImplementation(() => cached)

  await run({ msg: `总结${url}` })

  assert.equal(capture.mock.callCount(), 1)
  assert.equal(api.mock.callCount(), 0)
  assert.equal(charge.mock.callCount(), 0)
  assert.equal(reply.mock.callCount(), 2)
  assert.match(reply.mock.calls[0].arguments[0][0].text, /正在生成网页速读/)
  assert.match(reply.mock.calls[1].arguments[0], /项目简介[\s\S]*命中缓存/)
})

test('a failed webpage screenshot falls back to progress text and does not block the summary', async t => {
  const { run, api, charge, capture, reply } = setup(t, { withPreview: true })
  capture.mock.mockImplementation(async () => {
    throw Object.assign(new Error('blocked'), { code: 'LINK_DNS_NON_PUBLIC' })
  })

  await run()

  assert.equal(capture.mock.callCount(), 1)
  assert.equal(charge.mock.callCount(), 1)
  assert.equal(api.mock.callCount(), 1)
  assert.equal(reply.mock.callCount(), 2)
  assert.match(reply.mock.calls[0].arguments[0], /正在生成网页速读/)
  assert.match(reply.mock.calls[1].arguments[0], /项目简介/)
})

test('Iris registration, free quota refund, duplicate payment and usage limit share one transaction per message', async t => {
  const billing = new SummaryBillingService(baike.linkBillingService.options)
  billing.usageDataPath = path.join(dir, 'usage.json')
  t.after(() => fs.rmSync(billing.usageDataPath, { force: true }))
  const config = billing.getConfig()
  config.limit.maxUses = 1
  t.mock.method(billing, 'getConfig', () => config)
  const shop = {
    registerType: t.mock.fn(() => ({ ok: true })),
    registerItem: t.mock.fn(item => ({ ok: true, item })),
    payItem: t.mock.fn(async () => ({ ok: true, usedFreeQuota: true, costFavor: 0, transactionId: 'quota' })),
    refundTransaction: t.mock.fn(async () => ({ ok: true }))
  }
  t.mock.method(billing, 'loadShop', async () => shop)
  const first = await billing.charge(event)
  assert.equal(shop.registerType.mock.calls[0].arguments[0].inventoryMode, 'iris')
  assert.equal(shop.registerItem.mock.calls[0].arguments[0].allowDirectCharge, true)
  assert.equal(shop.payItem.mock.calls[0].arguments[0].itemId, 'baike:link_summary_service')
  assert.equal(first.reason, 'freeQuota')
  await billing.refund(first)
  await billing.refund(first)
  assert.equal(shop.refundTransaction.mock.callCount(), 1)
  assert.equal(shop.refundTransaction.mock.calls[0].arguments[0].transactionId, 'quota')
  shop.payItem.mock.mockImplementationOnce(async () => ({ ok: true, code: 'idempotent_replay' }))
  assert.equal((await billing.charge(event)).code, 'duplicate')
  const keys = shop.payItem.mock.calls.map(call => call.arguments[0].idempotencyKey)
  assert.equal(keys[0], keys[1])
  shop.payItem.mock.mockImplementationOnce(async () => ({ ok: true, usedInventory: true, quantity: 1, transactionId: 'bag' }))
  const paid = await billing.charge({ ...event, message_id: 124 })
  assert.equal(paid.usedInventory, true)
  await billing.complete(paid)
  assert.equal((await billing.charge({ ...event, message_id: 125 })).code, 'link_summary_usage_limit_exceeded')
  assert.equal((await billing.charge({ ...event, isMaster: true })).reason, 'master')
  assert.equal(shop.payItem.mock.callCount(), 3)
})

test('Guoba saves and reloads the selected groups, sites and separate item price', async () => {
  const { configInfo } = supportGuoba()
  assert.ok(configInfo.schemas.some(field => field.field === 'linkSummary.autoEnabled'))
  assert.equal(configInfo.schemas.find(field => field.field === 'linkSummary.githubFakeIp').defaultValue, false)
  assert.equal(configInfo.schemas.find(field => field.field === 'linkSummary.proxyFakeIp').defaultValue, false)
  assert.equal(configInfo.schemas.find(field => field.field === 'linkSummary.maxPageMiB').defaultValue, 8)
  assert.equal(configInfo.schemas.find(field => field.field === 'linkSummary.screenshot.enabled').defaultValue, true)
  assert.equal(configInfo.schemas.find(field => field.field === 'linkSummary.screenshot.preferSingle').defaultValue, true)
  const saved = await configInfo.setConfigData({
    'linkSummary.groups': ['12345', '12345'], 'linkSummary.sites': ['github'],
    'linkSummary.autoEnabled': true, 'linkSummary.githubFakeIp': true,
    'linkSummary.proxyFakeIp': true, 'linkSummary.maxPageMiB': 12,
    'linkSummary.screenshot.preferSingle': false, 'linkSummary.screenshot.waitMs': 9000,
    'linkSummary.screenshot.maxSegments': 12, 'linkSummary.screenshot.enabled': false,
    'linkSummaryBilling.defaultCostFavor': 5
  }, { Result: { ok: () => true, error: msg => assert.fail(msg) } })
  assert.equal(saved, true)
  const config = await configInfo.getConfigData()
  assert.deepEqual(config.linkSummary.groups, ['12345'])
  assert.deepEqual(Config.get('linkSummary.groups'), [12345])
  assert.deepEqual(config.linkSummary.sites, ['github'])
  assert.equal(config.linkSummary.autoEnabled, true)
  assert.equal(config.linkSummary.githubFakeIp, true)
  assert.equal(config.linkSummary.proxyFakeIp, true)
  assert.equal(config.linkSummary.maxPageMiB, 12)
  assert.equal(config.linkSummary.screenshot.preferSingle, false)
  assert.equal(config.linkSummary.screenshot.waitMs, 9000)
  assert.equal(Config.get('fileRequest.longImageAutoSplit.enabled'), true)
  assert.equal(config.linkSummary.screenshot.maxSegments, 12)
  assert.equal(config.linkSummary.screenshot.enabled, false)
  assert.equal(config.linkSummaryBilling.defaultCostFavor, 5)
  assert.equal(config.linkSummaryBilling.itemId, 'baike:link_summary_service')
})
