import { createHash } from 'node:crypto'
import { checkPublicUrl } from './linkSummary.js'

export const SEARCH_PROVIDERS = {
  bocha: {
    label: '博查',
    endpoint: 'https://api.bochaai.com/v1/web-search',
    body: (query, count) => ({ query, count, summary: true, freshness: 'noLimit' }),
    results: json => json.data?.webPages?.value
  },
  zhipu: {
    label: '智谱',
    endpoint: 'https://open.bigmodel.cn/api/paas/v4/web_search',
    body: (query, count) => ({
      search_engine: 'search_std', search_query: Array.from(query).slice(0, 70).join(''), search_intent: false, count
    }),
    results: json => json.search_result
  },
  tavily: {
    label: 'Tavily',
    endpoint: 'https://api.tavily.com/search',
    body: (query, count) => ({ query, max_results: count, search_depth: 'basic' })
  },
  exa: {
    label: 'Exa',
    endpoint: 'https://api.exa.ai/search',
    headers: key => ({ 'x-api-key': key }),
    body: (query, count) => ({ query, numResults: count, contents: { highlights: true } })
  },
  brave: {
    label: 'Brave Search',
    endpoint: 'https://api.search.brave.com/res/v1/web/search',
    headers: key => ({ 'X-Subscription-Token': key }),
    params: (q, count) => ({ q, count, text_decorations: false }),
    results: json => json.web?.results
  },
  perplexity: {
    label: 'Perplexity Search',
    endpoint: 'https://api.perplexity.ai/search',
    body: (query, count) => ({ query, max_results: count, max_tokens_per_page: 512 })
  },
  serpapi: {
    label: 'SerpApi (Google)',
    endpoint: 'https://serpapi.com/search.json',
    headers: () => ({}),
    params: (q, count, key) => ({ engine: 'google', q, num: count, api_key: key }),
    results: json => json.organic_results
  },
  searxng: {
    label: 'SearXNG',
    endpoint: '',
    params: q => ({ q, format: 'json' })
  }
}

export function resolveWebSearch(config = {}) {
  const provider = config.provider || 'model'
  if (provider === 'model') return null
  if (!Object.hasOwn(SEARCH_PROVIDERS, provider)) throw new Error('请在锅巴中选择有效的搜索来源。')
  const service = SEARCH_PROVIDERS[provider]
  const rows = Array.isArray(config.providers) ? config.providers.filter(row => row?.provider === provider) : []
  if (rows.length > 1) throw new Error(`${service.label} 搜索接口配置重复。`)
  const apiKey = String(rows[0]?.apiKey || '').trim()
  if ((!apiKey && provider !== 'searxng') || /[\r\n]/.test(apiKey)) {
    throw new Error(`请先配置 ${service.label} 的搜索密钥。`)
  }
  let endpoint
  try {
    endpoint = new URL(String(rows[0]?.endpoint || '').trim() || service.endpoint)
    const localInstance = provider === 'searxng' && endpoint.protocol === 'http:'
    if ((!localInstance && endpoint.protocol !== 'https:') || endpoint.username || endpoint.password || endpoint.hash) {
      throw new Error()
    }
  } catch {
    throw new Error(`请检查 ${service.label} 的搜索接口地址，需填写完整端点。`)
  }
  const maxResults = Math.max(1, Math.min(10, Math.trunc(config.maxResults) || 5))
  const timeoutMs = Math.max(1000, Math.min(120000, Math.trunc(config.timeoutMs) || 20000))
  const scope = createHash('sha256').update(JSON.stringify([provider, endpoint.href, maxResults, apiKey])).digest('hex')
  return { provider, endpoint: endpoint.href, apiKey, maxResults, timeoutMs, cacheType: `web-search:${scope}` }
}

function cleanText(value, limit) {
  if (typeof value !== 'string') return ''
  const text = value.slice(0, limit * 4).replace(/<[^>]{1,256}>/g, '').replace(/\[CQ:/gi, '［CQ:')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim()
  return Array.from(text).slice(0, limit).join('')
}

function normalizeResults(rows, limit) {
  const citations = []
  const sourceTitles = []
  const passages = []
  for (const row of rows) {
    const raw = row?.url || row?.link
    if (typeof raw !== 'string' || raw.length > 2048 || /\[CQ:|[\r\n]/i.test(raw)) continue
    let url
    try {
      url = checkPublicUrl(new URL(raw))
    } catch {
      continue
    }
    if (citations.includes(url.href)) continue
    const title = cleanText(row.title || row.name, 120)
    const highlights = Array.isArray(row.highlights) ? row.highlights.join(' ') : ''
    const snippet = cleanText(row.summary || row.content || row.description || row.snippet || highlights || row.text, 700)
    if (!title && !snippet) continue
    const date = cleanText(row.datePublished || row.publish_date || row.date || row.publishedDate, 32)
    citations.push(url.href)
    sourceTitles.push(title)
    passages.push(`[${citations.length}] ${[title, url.hostname, date].filter(Boolean).join(' · ')}\n${snippet}`)
    if (citations.length >= limit) break
  }
  return { content: passages.join('\n\n'), citations, sourceTitles }
}

export async function requestWebSearch(query, config, dispatcher) {
  const { provider, endpoint, apiKey, maxResults, timeoutMs } = config
  const service = SEARCH_PROVIDERS[provider]
  const url = new URL(endpoint)
  const headers = service.headers ? service.headers(apiKey) : apiKey ? { Authorization: `Bearer ${apiKey}` } : {}
  const signal = AbortSignal.timeout(timeoutMs)
  const options = { method: 'GET', headers: { Accept: 'application/json', ...headers }, redirect: 'error', signal }
  if (dispatcher) options.dispatcher = dispatcher
  if (service.body) {
    options.method = 'POST'
    options.headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(service.body(query, maxResults))
  } else {
    for (const [key, value] of Object.entries(service.params(query, maxResults, apiKey))) url.searchParams.set(key, value)
  }

  // A URL, upstream error body or fetch cause may contain credentials (notably SerpApi).
  let status
  try {
    const response = await fetch(url, options)
    status = response.status
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error()
    }
    const chunks = []
    let size = 0
    for await (const chunk of response.body) {
      size += chunk.length
      if (size > 2 * 1024 * 1024) throw new Error()
      chunks.push(chunk)
    }
    const json = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    const rows = service.results ? service.results(json) : json.results
    if (json.error || !Array.isArray(rows)) throw new Error()
    return normalizeResults(rows, maxResults)
  } catch (error) {
    if (signal.aborted || ['AbortError', 'TimeoutError'].includes(error.name)) {
      throw new DOMException('搜索请求超时', 'AbortError')
    }
    throw new Error(`${service.label} 搜索失败${status ? `（HTTP ${status}）` : ''}`)
  }
}
