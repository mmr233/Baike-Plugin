import assert from 'node:assert/strict'
import dns from 'node:dns'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import undici from 'undici'
import { attachPreviewResources } from '../model/services/linkPreview.js'

globalThis.logger = { debug() {}, info() {}, warn() {}, error() {} }
const { default: MediaService } = await import('../model/services/mediaService.js')
const url = 'https://github.com/example/project'

function preview(t, size, failAt = []) {
  t.mock.method(dns, 'lookup', (_host, _options, callback) => callback(null, [{ address: '8.8.8.8', family: 4 }]))
  const media = new MediaService()
  media.tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'baike-preview-'))
  const shots = []
  const page = {
    setUserAgent() {}, setViewport() {}, setRequestInterception() {}, on() {},
    goto: () => ({ ok: () => true }),
    url: () => url,
    evaluate: t.mock.fn(() => ({ width: 960, ...size })),
    screenshot(options) {
      shots.push(options)
      fs.writeFileSync(options.path, 'jpeg')
      if (failAt.includes(shots.length)) throw new Error('screenshot failed')
    }
  }
  const browser = { newPage: () => page, close: t.mock.fn() }
  t.mock.method(media, 'launchBrowser', async () => browser)
  t.after(() => {
    media.cleanupFiles(shots.map(shot => shot.path))
    fs.rmdirSync(media.tempDir)
    assert.equal(browser.close.mock.callCount(), 1)
  })
  return { media, page, shots, run: options => media.captureLinkPageScreenshot(url, options) }
}

test('one preview covers the whole page even with a one-image cap; model inputs still go through splitting', async t => {
  const { media, page, shots, run } = preview(t, { height: 9200 })
  const result = await run({ maxSegments: 1 })
  assert.equal(result.files.length, 1)
  assert.equal(result.truncated, false)
  assert.deepEqual(shots[0].clip, { x: 0, y: 0, width: 960, height: 9200 })
  assert.ok(page.evaluate.mock.calls[0].arguments[1].maxHeight >= 9200)
  const split = t.mock.method(media, 'splitLongImage', async (file, meta) =>
    [1, 2].map(partIndex => ({ ...meta, localPath: file, splitMeta: { partIndex, totalParts: 2 } })))
  t.mock.method(media, 'downloadFile', async () => result.files[0])
  const images = await media.downloadImages([{ url: 'https://example.org/long.jpg' }])
  assert.equal(split.mock.callCount(), 1)
  assert.deepEqual(images.map(image => image.splitMeta.partIndex), [1, 2])
})

test('oversized pages use the fewest balanced images without gaps or a tiny last slice', async t => {
  const { shots, run } = preview(t, { height: 16001 })
  const result = await run()
  assert.equal(result.totalSegments, 2)
  assert.equal(result.truncated, false)
  assert.deepEqual(shots.map(({ clip }) => [clip.y, clip.height]), [[0, 8001], [8001, 8000]])
})

test('wide previews respect pixel and image caps and report truncation', async t => {
  const { shots, run } = preview(t, { width: 1600, height: 31000 })
  const result = await run({ maxSegments: 2 })
  assert.equal(result.totalSegments, 3)
  assert.equal(result.capturedSegments, 2)
  assert.equal(result.truncated, true)
  assert.deepEqual(shots.map(({ clip }) => [clip.y, clip.height]), [[0, 12500], [12500, 12500]])
})

test('disabling single-image previews keeps the configured segment height', async t => {
  const { shots, run } = preview(t, { height: 5300 })
  const result = await run({ preferSingle: false, segmentHeight: 2400 })
  assert.equal(result.capturedSegments, 3)
  assert.deepEqual(shots.map(({ clip }) => [clip.y, clip.height]), [[0, 2400], [2400, 2400], [4800, 500]])
})

test('failed long screenshots discard partial files and restart in fixed-height mode', async t => {
  const { shots, run } = preview(t, { height: 18000 }, [2])
  const result = await run({ segmentHeight: 6000 })
  assert.equal(result.truncated, false)
  assert.deepEqual(result.files, shots.slice(2).map(shot => shot.path))
  assert.deepEqual(shots.slice(2).map(({ clip }) => clip.y), [0, 6000, 12000])
  assert.ok(shots.slice(0, 2).every(shot => !fs.existsSync(shot.path)))
})

test('failed fallback leaves no partial screenshots behind', async t => {
  const { shots, run } = preview(t, { height: 7200 }, [1, 3])
  assert.deepEqual((await run()).files, [])
  assert.equal(shots.length, 3)
  assert.ok(shots.every(shot => !fs.existsSync(shot.path)))
})

test('pages missing styles skip the screenshot instead of sending an unformatted document', async t => {
  const { shots, run } = preview(t, { height: 7200, missingStyles: true })
  assert.deepEqual((await run()).files, [])
  assert.equal(shots.length, 0)
})

test('cross-origin preview assets use checked HTTPS without forwarding credentials or allowing navigation', async t => {
  let handle
  const page = { on(_event, fn) { handle = fn }, mainFrame: () => page }
  const agent = t.mock.method(undici, 'Agent')
  const fetch = t.mock.method(undici, 'fetch', async () => new Response('body{}', {
    headers: { 'content-type': 'text/css', 'set-cookie': 'private' }
  }))
  const resources = await attachPreviewResources(page, new URL(url), { proxyFakeIp: true, autoSites: new Set(['github']) })
  t.after(() => resources.close())
  const request = async (href, navigation = false) => {
    let result
    await handle({
      url: () => href, frame: () => page, isNavigationRequest: () => navigation,
      headers: () => ({ cookie: 'private', authorization: 'secret', referer: `${url}?secret=1`, 'user-agent': 'test' }),
      method: () => 'GET', resourceType: () => 'stylesheet',
      abort() { result = 'blocked' }, continue() { result = 'continue' }, respond(data) { result = data }
    })
    return result
  }
  const asset = 'https://cdn.example.org/style.css'
  assert.equal(await request(url, true), 'continue')
  for (const target of ['http://cdn.example.org/style.css', 'https://127.0.0.1/', 'https://host.local/', 'https://example.org:9000/']) {
    assert.equal(await request(target), 'blocked')
  }
  assert.equal(await request(asset, true), 'blocked')
  const css = await request(asset)
  assert.equal(css.body.toString(), 'body{}')
  assert.deepEqual(css.headers, { 'content-type': 'text/css' })
  assert.equal(fetch.mock.callCount(), 1)
  const options = fetch.mock.calls[0].arguments[1]
  assert.equal(options.redirect, 'manual')
  assert.deepEqual(options.headers, { accept: '*/*', 'user-agent': 'test', referer: 'https://github.com/' })
  const { connect } = agent.mock.calls.find(call => call.result === options.dispatcher).arguments[0]
  assert.equal(connect.rejectUnauthorized, true)
  t.mock.method(dns, 'lookup', (_host, _options, callback) => callback(null, [{ address: '10.1.2.3', family: 4 }]))
  connect.lookup('cdn.example.org', { all: true }, error => assert.equal(error.code, 'LINK_DNS_NON_PUBLIC'))
  fetch.mock.mockImplementationOnce(async () => Response.redirect('https://127.0.0.1/'))
  assert.equal(await request(asset), 'blocked')
})
