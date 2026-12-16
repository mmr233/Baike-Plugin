import { checkPublicUrl, createLinkDispatcher, describeLinkError, getLinkSite, readLimitedBody } from './linkSummary.js'

const MAX_RESOURCE_BYTES = 48 * 1024 * 1024
export const MAX_PREVIEW_HEIGHT = 16000
const RESPONSE_HEADERS = [
  'content-type', 'access-control-allow-origin', 'access-control-allow-credentials',
  'cross-origin-resource-policy', 'x-content-type-options', 'content-security-policy'
]

// Chromium is pinned to the page host. Fetch other origins through a checked
// socket instead of validating DNS and letting the browser resolve it again.
export async function attachPreviewResources(page, initialUrl, { autoSites, proxyFakeIp }) {
  const { default: undici } = await import('undici')
  const https = await createLinkDispatcher(proxyFakeIp === true)
  // Bundled scripts can otherwise queue ahead of the CSS and images needed for layout.
  const scripts = await createLinkDispatcher(proxyFakeIp === true)
  const http = initialUrl.protocol === 'http:' ? await createLinkDispatcher(false) : null
  let bytes = 0
  let requests = 0
  const failures = new Set()

  async function handle(request) {
    const target = checkPublicUrl(new URL(request.url()))
    if (target.protocol === 'http:' && !http) return request.abort('blockedbyclient')
    if (request.isNavigationRequest()) {
      if (request.frame() !== page.mainFrame() || target.hostname !== initialUrl.hostname ||
        (autoSites && !autoSites.has(getLinkSite(target)))) return request.abort('blockedbyclient')
    }
    if (target.hostname === initialUrl.hostname) return request.continue()
    if (request.method() !== 'GET' || ++requests > 256 || bytes >= MAX_RESOURCE_BYTES) {
      return request.abort('blockedbyclient')
    }

    const incoming = request.headers()
    const headers = { accept: incoming.accept || '*/*', 'user-agent': incoming['user-agent'] }
    if (incoming.origin === initialUrl.origin) headers.origin = initialUrl.origin
    if (incoming.referer) headers.referer = `${initialUrl.origin}/`
    const dispatcher = target.protocol === 'http:' ? http : request.resourceType() === 'script' ? scripts : https
    const response = await undici.fetch(target, {
      dispatcher,
      headers, redirect: 'manual', signal: AbortSignal.timeout(10000)
    })
    const outgoing = {}
    for (const key of RESPONSE_HEADERS) {
      if (response.headers.has(key)) outgoing[key] = response.headers.get(key)
    }
    if (response.status >= 300 && response.status < 400 && response.headers.has('location')) {
      await response.body?.cancel()
      outgoing.location = checkPublicUrl(new URL(response.headers.get('location'), target)).href
      return request.respond({ status: response.status, headers: outgoing })
    }
    const body = await readLimitedBody(response, 8, size => {
      bytes += size
      if (bytes > MAX_RESOURCE_BYTES) throw Object.assign(new Error(), { code: 'LINK_ASSET_LIMIT' })
    })
    return request.respond({ status: response.status, headers: outgoing, body })
  }

  page.on('request', request => handle(request).catch(async error => {
    if (failures.size < 4) failures.add(describeLinkError(error))
    try { await request.abort('blockedbyclient') } catch {}
  }))
  return {
    failures,
    close: () => Promise.allSettled([https.destroy(), scripts.destroy(), http?.destroy()])
  }
}

// Runs in Chromium. Scan only the part that will be sent, including images
// inserted during scrolling, then measure again after layout settles.
export async function preparePreview({ waitMs, maxHeight }) {
  const root = document.documentElement
  const height = () => Math.max(root.scrollHeight, document.body?.scrollHeight || 0, innerHeight)
  const deadline = performance.now() + waitMs
  const sleep = ms => new Promise(resolve => setTimeout(resolve, Math.min(ms, Math.max(0, deadline - performance.now()))))
  const scroll = top => window.scrollTo({ top, behavior: 'instant' })
  const loadImages = () => {
    let pending = 0
    for (const image of document.images) {
      const bounds = image.getBoundingClientRect()
      if (bounds.top + scrollY >= maxHeight || !image.getClientRects().length) continue
      const lazy = image.dataset.src || image.dataset.original || image.dataset.lazySrc
      if (lazy && (!image.getAttribute('src') || image.src.startsWith('data:'))) image.src = lazy
      if (image.loading === 'lazy') image.loading = 'eager'
      if (!image.complete) pending++
    }
    return pending
  }
  if (waitMs > 0) {
    loadImages()
    const step = Math.max(400, Math.floor(innerHeight * 0.85))
    for (let top = step; top - step + innerHeight < Math.min(height(), maxHeight) && performance.now() < deadline; top += step) {
      scroll(top)
      await sleep(45)
    }
    scroll(0)
    let stableSince = performance.now()
    let lastHeight = height()
    let lastImages = document.images.length
    while (performance.now() < deadline) {
      const pending = loadImages() || [...document.querySelectorAll('[aria-busy="true"], [class*="skeleton" i]')]
        .some(node => node.getClientRects().length && node.getBoundingClientRect().top < maxHeight)
      if (height() !== lastHeight || document.images.length !== lastImages || pending ||
        document.readyState !== 'complete' || document.fonts?.status === 'loading') {
        stableSince = performance.now()
        lastHeight = height()
        lastImages = document.images.length
      }
      if (performance.now() - stableSince >= 300) break
      await sleep(75)
    }
  }
  const styles = [...document.querySelectorAll('link[rel~="stylesheet"][href]')]
    .filter(link => link.getAttribute('href').trim() && !link.disabled && !link.relList.contains('alternate') &&
      (!link.media || matchMedia(link.media).matches))
  return {
    width: Math.max(root.scrollWidth, document.body?.scrollWidth || 0, innerWidth),
    height: height(),
    missingStyles: styles.filter(link => !link.sheet).length > styles.length * 0.2,
    empty: !document.body?.innerText.trim() && !document.querySelector('img, canvas, svg')
  }
}
