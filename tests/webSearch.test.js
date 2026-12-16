import assert from 'node:assert/strict'
import test from 'node:test'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { requestWebSearch, resolveWebSearch, SEARCH_PROVIDERS } from '../model/services/webSearch.js'

globalThis.logger = { debug() {}, info() {}, warn() {}, error() {}, mark() {} }
const { default: Config } = await import('../model/Config.js')
const { default: baike } = await import('../model/services/baikeService.js')
const { supportGuoba } = await import('../model/guoba/index.js')
const query = '纸书 & 电子书'
const url = 'https://example.org/read'
const auth = 'example-secret'
const base = { title: '书单', url }
const options = (provider, overrides = {}) => ({
  provider, maxResults: 3, providers: [{ provider, apiKey: auth, ...overrides }]
})

const cases = [
  ['bocha', 'https://api.bochaai.com/v1/web-search', { data: { webPages: { value: [
    { name: '书单', url, summary: '摘要', snippet: '短' }
  ] } } }, { query, count: 3, summary: true, freshness: 'noLimit' }],
  ['zhipu', 'https://open.bigmodel.cn/api/paas/v4/web_search', { search_result: [
    { title: '书单', link: url, content: '摘要' }
  ] }, { search_query: query, search_engine: 'search_std', search_intent: false, count: 3 }],
  ['tavily', 'https://api.tavily.com/search', { results: [{ ...base, content: '摘要' }] },
    { query, max_results: 3, search_depth: 'basic' }],
  ['exa', 'https://api.exa.ai/search', { results: [{ ...base, highlights: ['摘要'] }] },
    { query, numResults: 3, contents: { highlights: true } }],
  ['brave', 'https://api.search.brave.com/res/v1/web/search', { web: { results: [
    { ...base, description: '<strong>摘要</strong>' }
  ] } }, { q: query, count: '3', text_decorations: 'false' }],
  ['perplexity', 'https://api.perplexity.ai/search', { results: [{ ...base, snippet: '摘要' }] },
    { query, max_results: 3, max_tokens_per_page: 512 }],
  ['serpapi', 'https://serpapi.com/search.json', { organic_results: [
    { title: '书单', link: url, snippet: '摘要' }
  ] }, { engine: 'google', q: query, num: '3', api_key: auth }]
]

for (const [provider, endpoint, payload, params] of cases) {
  test(`${provider}: uses its own endpoint, auth, query format and result fields`, async t => {
    const mock = t.mock.method(globalThis, 'fetch', async () => Response.json(payload))
    const result = await requestWebSearch(query, resolveWebSearch(options(provider)))
    const [target, request] = mock.mock.calls[0].arguments
    assert.equal(target.origin + target.pathname, endpoint)
    assert.equal(request.redirect, 'error')
    assert.ok(request.signal instanceof AbortSignal)
    const get = ['brave', 'serpapi'].includes(provider)
    assert.equal(request.method, get ? 'GET' : 'POST')
    assert.deepEqual(get ? Object.fromEntries(target.searchParams) : JSON.parse(request.body), params)
    const headers = new Headers(request.headers)
    if (provider === 'exa') assert.equal(headers.get('x-api-key'), auth)
    if (provider === 'brave') assert.equal(headers.get('X-Subscription-Token'), auth)
    const bearer = !['exa', 'brave', 'serpapi'].includes(provider)
    assert.equal(headers.get('authorization'), bearer ? `Bearer ${auth}` : null)
    assert.equal(target.href.includes(auth), provider === 'serpapi')
    assert.deepEqual(result, { content: '[1] 书单 · example.org\n摘要', citations: [url], sourceTitles: ['书单'] })
  })
}

test('SearXNG: keyless JSON search over HTTP and redirects blocked before a second request', async t => {
  const requests = []
  const server = createServer((req, res) => {
    requests.push(req)
    if (req.url.startsWith('/redirect')) return res.writeHead(302, { Location: '/other' }).end()
    res.end(JSON.stringify({ results: [{ ...base, content: '摘要' }] }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const config = path => resolveWebSearch(options('searxng', {
    endpoint: `http://127.0.0.1:${server.address().port}/${path}`, apiKey: ''
  }))
  const result = await requestWebSearch(query, config('search'))
  assert.deepEqual(result.citations, [url])
  assert.equal(requests[0].headers.authorization, undefined)
  const target = new URL(requests[0].url, 'http://localhost')
  assert.equal(target.pathname, '/search')
  assert.deepEqual(Object.fromEntries(target.searchParams), { q: query, format: 'json' })
  await assert.rejects(requestWebSearch(query, config('redirect')), /SearXNG/)
  assert.equal(requests.length, 2)
})

test('results ignore unsafe URLs, deduplicate anchors, bound content and neutralize CQ commands', async t => {
  const rows = ['file:///tmp/x', 'https://127.0.0.1', 'http://test.local', 'https://name:pass@example.org',
    'https://example.org:1234/', url + '#first', url + '#second', url + '2', url + '3'].map(url => ({
    url, title: '标题[CQ:at,qq=all]', content: '长'.repeat(2000)
  }))
  t.mock.method(globalThis, 'fetch', async () => Response.json({ results: rows }))
  const config = resolveWebSearch({ ...options('tavily'), maxResults: 2 })
  const result = await requestWebSearch(query, config)
  assert.deepEqual(result.citations, [url, url + '2'])
  assert.doesNotMatch(result.content, /\[CQ:/)
  assert.equal(result.content.match(/长/g).length, 1400)
})

test('model mode stays default; invalid or missing provider credentials never borrow another key', () => {
  assert.equal(resolveWebSearch(Config.getDefault().webSearch), null)
  assert.throws(() => resolveWebSearch({ provider: 'constructor' }))
  assert.throws(() => resolveWebSearch({ ...options('brave'), provider: 'tavily' }), /密钥/)
  assert.throws(() => resolveWebSearch(options('searxng')), /完整端点/)
  for (const endpoint of ['http://api.example.org/search', 'https://u:p@example.org', 'file:///tmp']) {
    assert.throws(() => resolveWebSearch(options('exa', { endpoint })), /完整端点/)
  }
  const config = resolveWebSearch(options('exa'))
  assert.ok(!config.cacheType.includes(auth))
  for (const changed of [options('exa', { apiKey: 'second' }), options('tavily'),
    options('exa', { endpoint: 'https://example.org/other' }), { ...options('exa'), maxResults: 8 }]) {
    assert.notEqual(resolveWebSearch(changed).cacheType, config.cacheType)
  }
})

test('provider failures hide keys and bodies, enforce response size, and identify timeouts', async t => {
  const mock = t.mock.method(globalThis, 'fetch')
  const run = () => requestWebSearch(query, resolveWebSearch(options('serpapi')))
  for (const failure of [
    async () => new Response(auth, { status: 403 }), async () => new Response(auth),
    async () => Response.json({ error: auth }), async () => { throw new Error(auth) },
    async () => Response.json({ organic_results: [], large: 'a'.repeat(2100000) })
  ]) {
    mock.mock.mockImplementationOnce(failure)
    await assert.rejects(run(), error => {
      assert.doesNotMatch(error.stack, /example-secret/)
      assert.match(error.message, /SerpApi/)
      return true
    })
  }
  mock.mock.mockImplementationOnce(async () => { throw new DOMException(auth, 'TimeoutError') })
  await assert.rejects(run(), { name: 'AbortError' })
})

test('Guoba switches services without losing saved keys or showing them in row labels', async t => {
  let config = Config.getDefault()
  t.mock.method(Config, 'getAll', () => structuredClone(config))
  t.mock.method(Config, 'setAll', data => { config = structuredClone(data); return true })
  const { configInfo } = supportGuoba()
  const schema = field => configInfo.schemas.find(s => s.field === `webSearch.${field}`)
  const fields = schema('providers').componentProps
  assert.deepEqual(fields.summaryFields, ['status'])
  assert.ok(fields.schemas.some(item => item.field === 'status'))
  assert.equal(fields.schemas.find(item => item.field === 'apiKey').component, 'InputPassword')
  assert.equal(schema('provider').componentProps.options.length, 1 + Object.keys(SEARCH_PROVIDERS).length)
  const rows = (await configInfo.getConfigData()).webSearch.providers
  rows.find(row => row.provider === 'exa').apiKey = 'one'
  rows.find(row => row.provider === 'brave').apiKey = 'two'
  const save = data => configInfo.setConfigData(data, { Result: { ok: () => true, error: msg => msg } })
  assert.equal(await save({ 'webSearch.provider': 'exa', 'webSearch.providers': rows }), true)
  assert.equal(config.webSearch.providers.length, 2)
  assert.equal(await save({ 'webSearch.provider': 'brave' }), true)
  assert.equal(resolveWebSearch(config.webSearch).apiKey, 'two')
  assert.match(await save({ 'webSearch.provider': 'tavily' }), /密钥/)
  assert.equal(config.webSearch.provider, 'brave')
  assert.equal(await save({ 'webSearch.provider': 'exa' }), true)
  assert.equal(resolveWebSearch(config.webSearch).apiKey, 'one')
})

function setup(t) {
  const config = { ...Config.getDefault(), webSearch: options('tavily') }
  const cache = new Map()
  const mock = (target, name, fn) => t.mock.method(target, name, fn)
  mock(Config, 'getAll', () => config)
  mock(baike, 'setCache', (key, value) => cache.set(key, value))
  mock(baike, 'tryGetCache', key => cache.get(key))
  const ready = mock(baike.apiService, 'isModelConfigured', type => type === 'summary')
  mock(baike.apiService, 'getFetchDispatcher', async () => null)
  mock(baike, 'getSendMode', () => 'forward')
  const screenshot = mock(baike.mediaService, 'captureScreenshot', async () => null)
  const context = mock(baike.messageService, 'buildSearchContext', async () => ({ hasContext: false }))
  mock(baike, 'enrichSearchContextWithMedia', async (_, data) => data)
  const charge = mock(baike, 'chargeSearchUsage', async (_, { cacheHit }) => cacheHit
    ? { reason: 'cacheHit' } : { charged: true, costFavor: 2, favor: 8 })
  const refund = mock(baike, 'refundSearchUsage', async () => {})
  const complete = mock(baike, 'completeSearchUsage', async () => {})
  const send = mock(baike, 'sendResult', async () => true)
  const fetch = mock(globalThis, 'fetch', async () => Response.json({ results: [{ ...base, content: '检索资料' }] }))
  const model = mock(baike.apiService, 'requestChatCompletion', async () => ({
    json: { choices: [{ message: { content: '{"总结":"整理后的答案"}' } }] }, usage: { totalTokens: 12 }
  }))
  const reply = t.mock.fn(async () => true)
  const run = (extra = {}) => baike.search({ msg: '搜索书单', user_id: 123, group_id: 111, reply, ...extra })
  return { run, fetch, ready, model, screenshot, send, charge, complete, refund, config, context, reply }
}

test('search command uses summary only, reports current tokens, reuses cache and isolates providers', async t => {
  const { run, fetch, model, screenshot, send, charge, complete, config } = setup(t)
  await run()
  await run()
  config.webSearch = options('exa')
  await run()
  assert.equal(fetch.mock.callCount(), 2)
  assert.deepEqual(model.mock.calls.map(call => call.arguments[0]), ['summary', 'summary'])
  assert.equal(screenshot.mock.callCount(), 0)
  assert.equal(complete.mock.callCount(), 3)
  assert.equal(charge.mock.calls[1].arguments[1].cacheHit, true)
  const first = send.mock.calls[0].arguments
  assert.match(first[2], /整理后的答案[\s\S]*example.org\/read[\s\S]*2 点好感度/)
  assert.match(first[3], /source-host">书单<[\s\S]*example.org/)
  assert.equal(first[3].match(/整理后的答案/g).length, 1)
  assert.match(first[3], /上下文 Token 12/)
  assert.doesNotMatch(send.mock.calls[1].arguments[3], /上下文 Token/)
})

test('context goes to the summary model; external service receives only the resolved query', async t => {
  const { run, model, context, fetch, send } = setup(t)
  context.mock.mockImplementation(async () => ({ hasContext: true, replyText: '群内上下文' }))
  model.mock.mockImplementationOnce(async () => ({
    json: { choices: [{ message: { content: '{"query":"本周书单","displayKeyword":"书单","useContext":true}' } }] },
    usage: { totalTokens: 8 }
  }))
  await run({ reply_id: 123 })
  assert.deepEqual(model.mock.calls.map(call => call.arguments[0]), ['summary', 'summary'])
  const body = fetch.mock.calls[0].arguments[1].body
  assert.equal(JSON.parse(body).query, '本周书单')
  assert.doesNotMatch(body, /群内上下文/)
  assert.match(send.mock.calls[0].arguments[3], /上下文 Token 20/)
})

test('missing configuration is checked before payment; empty, failed and timed out calls each refund once', async t => {
  const { run, ready, charge, refund, fetch, complete, config, model } = setup(t)
  ready.mock.mockImplementationOnce(() => false)
  await run()
  config.webSearch = { provider: 'exa' }
  await run()
  assert.equal(charge.mock.callCount(), 0)
  config.webSearch = options('exa')
  for (const response of [
    async () => Response.json({ results: [] }), async () => Response.json({ error: 'denied' }),
    async () => { throw new DOMException('timeout', 'TimeoutError') }
  ]) {
    fetch.mock.mockImplementationOnce(response)
    await run()
  }
  assert.equal(model.mock.callCount(), 0)
  model.mock.mockImplementationOnce(async () => { throw new Error('summary failed') })
  await run()
  assert.equal(charge.mock.callCount(), 4)
  assert.equal(refund.mock.callCount(), 4)
  assert.equal(complete.mock.callCount(), 0)
})
