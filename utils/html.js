import fs from 'node:fs'
import path from 'node:path'
import { pluginName, pluginRoot, packageInfo } from '../model/constant.js'
import { escapeHtml, getVisibleName, stripSummaryHighlightMarkers } from './text.js'

const journalCSS = fs.readFileSync(path.join(pluginRoot, 'resources', 'journal.css'), 'utf8')
let footerTextCache = null

function formatHostName(name = '') {
  const normalized = String(name || '').trim().toLowerCase()
  if (normalized === 'trss-yunzai') {
    return 'TRSS-Yunzai'
  }
  if (normalized === 'miao-yunzai') {
    return 'Miao-Yunzai'
  }
  if (normalized === 'yunzai-bot') {
    return 'Yunzai-Bot'
  }
  return normalized ? String(name) : 'Yunzai'
}

function getFooterText() {
  if (footerTextCache) {
    return footerTextCache
  }

  const pluginVersion = packageInfo?.version || '1.0.0'
  let hostName = 'Yunzai'
  let hostVersion = ''

  try {
    const hostPackagePath = path.join(pluginRoot, '..', '..', 'package.json')
    const hostPackage = JSON.parse(fs.readFileSync(hostPackagePath, 'utf8'))
    hostName = formatHostName(hostPackage?.name || hostName)
    hostVersion = hostPackage?.version ? ` ${hostPackage.version}` : ''
  } catch {}

  footerTextCache = `${pluginName} ${pluginVersion} · ${hostName}${hostVersion}`
  return footerTextCache
}

function formatFooterTime(timestamp = Date.now()) {
  const date = new Date(Number(timestamp) || Date.now())
  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

function normalizeUsageInfo(usage = null) {
  if (!usage || typeof usage !== 'object') {
    return null
  }

  const promptTokens = Number(usage.promptTokens ?? usage.prompt_tokens ?? usage.inputTokens ?? usage.input_tokens ?? 0) || 0
  const completionTokens = Number(usage.completionTokens ?? usage.completion_tokens ?? usage.outputTokens ?? usage.output_tokens ?? 0) || 0
  const totalTokens = Number(usage.totalTokens ?? usage.total_tokens ?? (promptTokens + completionTokens) ?? 0) || 0
  if (promptTokens <= 0 && completionTokens <= 0 && totalTokens <= 0) {
    return null
  }

  return {
    promptTokens,
    completionTokens,
    totalTokens,
    incomplete: usage.incomplete === true
  }
}

function renderJournalFooter(meta = {}) {
  const usage = normalizeUsageInfo(meta.usage)
  const generatedAt = formatFooterTime(meta.generatedAt)
  const items = [
    getFooterText(),
    generatedAt ? `生成 ${generatedAt}` : '',
    usage ? `上下文 Token ${usage.totalTokens.toLocaleString('en-US')}${usage.incomplete ? '（部分）' : ''}` : ''
  ].filter(Boolean)

  return `
    <footer class="journal-footer">
      ${items.map(item => `<span>${escapeHtml(item)}</span>`).join('')}
    </footer>
  `
}

function normalizeTheme(theme = 'light') {
  return String(theme || '').toLowerCase() === 'night' ? 'night' : 'light'
}

function normalizeTextBlocks(text = '') {
  return String(text || '')
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map(item => item.trim())
    .filter(Boolean)
}

function isListLine(line = '') {
  return /^([•\-*]|\d+\.)\s+/.test(String(line || '').trim())
}

function stripListMarker(line = '') {
  return String(line || '').trim().replace(/^([•\-*]|\d+\.)\s+/, '')
}

function truncateDisplayName(name = '', maxLength = 8) {
  const normalized = getVisibleName(name)
  const limit = Number(maxLength)
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 8
  const chars = Array.from(normalized)
  return chars.length > safeLimit
    ? `${chars.slice(0, safeLimit).join('')}…`
    : normalized
}

function getUserChipDisplayName(name = '', options = {}) {
  return truncateDisplayName(name, options.userChipNameMaxLength)
}

function normalizeUserMap(userMap = {}) {
  if (userMap instanceof Map) {
    return Object.fromEntries(userMap.entries())
  }
  return userMap && typeof userMap === 'object' ? userMap : {}
}

function getUserChipData(userId = '', options = {}) {
  const actualUserId = String(userId || '').trim()
  if (!actualUserId) {
    return null
  }

  const userMap = normalizeUserMap(options.userMap)
  const user = userMap[actualUserId] || {}
  const name = getVisibleName(user.nickname, user.name, user.card, actualUserId)
  return {
    userId: actualUserId,
    name,
    avatar: user.avatar || getAvatarUrl(actualUserId)
  }
}

function getUserChipDataByName(name = '', options = {}) {
  const actualName = getVisibleName(name)
  if (!actualName) {
    return null
  }

  const userMap = normalizeUserMap(options.userMap)
  const matches = Object.values(userMap)
    .filter(user => {
      const userId = String(user?.userId || user?.user_id || '').trim()
      const aliases = [
        user?.nickname,
        user?.name,
        user?.card,
        user?.rawNickname,
        ...(Array.isArray(user?.aliases) ? user.aliases : []),
        userId
      ].map(value => getVisibleName(value)).filter(Boolean)
      return aliases.includes(actualName)
    })

  if (matches.length !== 1) {
    return null
  }

  const user = matches[0]
  const userId = String(user.userId || user.user_id || '').trim()
  if (!userId) {
    return null
  }

  return {
    userId,
    name: getVisibleName(user.nickname, user.name, user.card, user.rawNickname, actualName, userId),
    avatar: user.avatar || getAvatarUrl(userId)
  }
}

function renderUserChipData(user = {}, options = {}, extraClasses = []) {
  const userId = String(user?.userId || user?.user_id || '').trim()
  const name = getVisibleName(user?.name, user?.nickname, user?.card, userId, '匿名')
  const avatar = String(user?.avatar || '').trim()
  const displayName = getUserChipDisplayName(name, options)
  const classes = [
    ...extraClasses,
    'user-chip',
    options.mini ? 'mini' : ''
  ].filter(Boolean).join(' ')
  const title = userId ? `${name} (${userId})` : name

  return [
    `<span class="${classes}" title="${escapeHtml(title)}">`,
    avatar ? `<img class="user-chip-avatar" src="${escapeHtml(avatar)}" alt="">` : '',
    `<span class="user-chip-name">${escapeHtml(displayName)}</span>`,
    '</span>'
  ].join('')
}

function renderUserChip(userId = '', options = {}) {
  const user = getUserChipData(userId, options)
  if (!user) {
    return escapeHtml(userId)
  }

  return renderUserChipData(user, options)
}

function renderUserChipByName(name = '', options = {}) {
  const user = getUserChipDataByName(name, options)
  if (!user) {
    const label = getVisibleName(name)
    return label ? `<span class="topic-contributor">${escapeHtml(label)}</span>` : ''
  }

  return renderUserChipData(user, options, ['topic-contributor'])
}

function getHighlightUserChipData(item = {}, options = {}) {
  const userId = String(item?.userId || item?.user_id || '').trim()
  const byUserId = userId ? getUserChipData(userId, options) : null
  if (byUserId) {
    return {
      ...byUserId,
      avatar: item?.avatar || byUserId.avatar,
      name: getVisibleName(byUserId.name, item?.sender, item?.nickname, item?.name, userId)
    }
  }

  const byName = getUserChipDataByName(item?.sender || item?.nickname || item?.name, options)
  if (byName) {
    return {
      ...byName,
      avatar: item?.avatar || byName.avatar
    }
  }

  const fallbackName = getVisibleName(item?.sender, item?.nickname, item?.name, userId, '匿名')
  const fallbackAvatar = String(item?.avatar || '').trim()
  return fallbackName || fallbackAvatar
    ? { userId, name: fallbackName, avatar: fallbackAvatar }
    : null
}

function renderHighlightAuthorChip(item = {}, options = {}) {
  const user = getHighlightUserChipData(item, options)
  return user
    ? renderUserChipData(user, options, ['quote-author'])
    : '<span class="quote-author">匿名</span>'
}

function getUserAliasEntries(options = {}) {
  if (Array.isArray(options.userAliasEntries)) {
    return options.userAliasEntries
  }

  const userMap = normalizeUserMap(options.userMap)
  const entries = []
  const seen = new Set()

  for (const user of Object.values(userMap)) {
    const userId = String(user?.userId || user?.user_id || '').trim()
    if (!userId) {
      continue
    }
    const aliases = [
      user?.nickname,
      user?.name,
      user?.card,
      user?.rawNickname,
      ...(Array.isArray(user?.aliases) ? user.aliases : []),
      userId
    ].map(value => getVisibleName(value)).filter(Boolean)

    for (const alias of [...new Set(aliases)]) {
      if (alias.length < 2 && !/^\d{5,12}$/.test(alias)) {
        continue
      }
      const key = `${alias}:${userId}`
      if (seen.has(key)) {
        continue
      }
      seen.add(key)
      entries.push({ alias, userId })
    }
  }

  return entries.sort((a, b) => b.alias.length - a.alias.length)
}

function renderUserStatChip(item = {}, fallbackLabel = '', options = {}) {
  const userId = String(item?.userId || item?.user_id || '').trim()
  if (userId) {
    const userMap = normalizeUserMap(options.userMap)
    const originalUser = userMap[userId] || {}
    userMap[userId] = {
      ...originalUser,
      userId,
      nickname: getVisibleName(item.nickname, item.name, item.card, originalUser.nickname, originalUser.name, originalUser.card, userId),
      name: getVisibleName(item.nickname, item.name, item.card, originalUser.name, originalUser.nickname, originalUser.card, userId),
      card: getVisibleName(item.card, originalUser.card),
      avatar: item.avatar || originalUser.avatar || getAvatarUrl(userId)
    }
    return renderUserChip(userId, { ...options, userMap })
  }

  return escapeHtml(getVisibleName(item?.nickname, item?.name, fallbackLabel, '未知成员'))
}

function renderInlineBaseText(text = '', options = {}) {
  const source = String(text || '')
  const pattern = /(\[(\d{5,12})\]|@(\d{5,12}))/g
  let html = ''
  let lastIndex = 0
  let match = pattern.exec(source)
  const renderPlainText = (value = '') => {
    const raw = String(value || '')
    if (!options.replaceUserNames) {
      return escapeHtml(raw)
    }

    const aliases = getUserAliasEntries(options)
    if (aliases.length === 0) {
      return escapeHtml(raw)
    }

    let result = ''
    let cursor = 0
    while (cursor < raw.length) {
      const matched = aliases.find(item => raw.startsWith(item.alias, cursor))
      if (!matched) {
        result += escapeHtml(raw[cursor])
        cursor += 1
        continue
      }
      result += renderUserChip(matched.userId, { ...options, mini: true })
      cursor += matched.alias.length
    }
    return result
  }

  while (match) {
    html += renderPlainText(source.slice(lastIndex, match.index))
    const userId = match[2] || match[3] || ''
    if (match[3]) {
      html += '<span class="mention-prefix">@</span>'
    }
    html += renderUserChip(userId, { ...options, mini: Boolean(options.miniUserChips) })
    lastIndex = match.index + match[0].length
    match = pattern.exec(source)
  }

  html += renderPlainText(source.slice(lastIndex))
  return html
}

function renderInlineRichText(text = '', options = {}) {
  const source = String(text || '')
  const pattern = /\[\[(K|S|P)\]\]([\s\S]*?)\[\[\/\1\]\]/gi
  const classMap = {
    K: 'keyword',
    S: 'sentence',
    P: 'paragraph'
  }
  let html = ''
  let lastIndex = 0
  let match = pattern.exec(source)

  while (match) {
    html += renderInlineBaseText(stripSummaryHighlightMarkers(source.slice(lastIndex, match.index)), options)
    const type = String(match[1] || '').toUpperCase()
    const content = stripSummaryHighlightMarkers(match[2] || '')
    html += `<span class="pdf-highlight ${classMap[type] || 'sentence'}">${renderInlineBaseText(content, options)}</span>`
    lastIndex = match.index + match[0].length
    match = pattern.exec(source)
  }

  html += renderInlineBaseText(stripSummaryHighlightMarkers(source.slice(lastIndex)), options)
  return html
}

function renderListHtml(items = [], options = {}) {
  if (items.length === 0) {
    return ''
  }

  return `
    <ul class="rich-list">
      ${items.map(item => `<li>${renderInlineRichText(item, options)}</li>`).join('')}
    </ul>
  `
}

function renderTextBlock(block = '', options = {}) {
  const lines = String(block || '')
    .split('\n')
    .map(item => item.trim())
    .filter(Boolean)

  if (lines.length === 0) {
    return ''
  }

  const segments = []
  let paragraphLines = []
  let listItems = []

  const flushParagraph = () => {
    if (paragraphLines.length === 0) {
      return
    }
    segments.push(`<div class="rich-paragraph">${renderInlineRichText(paragraphLines.join('\n'), options)}</div>`)
    paragraphLines = []
  }

  const flushList = () => {
    if (listItems.length === 0) {
      return
    }
    segments.push(renderListHtml(listItems, options))
    listItems = []
  }

  for (const line of lines) {
    if (isListLine(line)) {
      flushParagraph()
      listItems.push(stripListMarker(line))
    } else {
      flushList()
      paragraphLines.push(line)
    }
  }

  flushParagraph()
  flushList()

  return segments.join('')
}

function renderRichTextHtml(text = '', options = {}) {
  const blocks = normalizeTextBlocks(text)
  if (blocks.length === 0) {
    return '<div class="empty-state">暂无内容</div>'
  }

  return blocks.map(block => renderTextBlock(block, options)).join('')
}

function parseBracketSections(text = '') {
  const normalized = String(text || '').replace(/\r/g, '').trim()
  if (!normalized) {
    return []
  }

  const sections = []
  const pattern = /(?:^|\n)【([^】\n]+)】\n([\s\S]*?)(?=(?:\n【[^】\n]+】\n)|$)/g
  let match = pattern.exec(normalized)

  while (match) {
    sections.push({
      title: String(match[1] || '').trim(),
      content: String(match[2] || '').trim()
    })
    match = pattern.exec(normalized)
  }

  return sections.filter(item => item.title && item.content)
}

function getHostLabel(url = '') {
  try {
    return new URL(url).hostname.replace(/^www\./i, '')
  } catch {
    return '参考链接'
  }
}

function renderMetricCard(icon, label, value, colorClass = '') {
  return `
    <div class="metric-card ${colorClass}">
      <div class="metric-card-inner">
        ${icon ? `<div class="metric-icon">${icon}</div>` : ''}
        <div class="metric-label">${escapeHtml(label)}</div>
        <div class="metric-value">${escapeHtml(String(value))}</div>
      </div>
    </div>
  `
}

function renderBarChart(items = [], title = '统计') {
  const normalized = items
    .map(item => ({
      label: String(item?.label || '').trim(),
      labelHtml: String(item?.labelHtml || '').trim(),
      value: Math.max(0, Number(item?.value) || 0),
      color: item?.color === 'blue' ? 'blue' : ''
    }))
    .filter(item => item.label || item.labelHtml)

  if (normalized.length === 0) {
    return ''
  }

  const maxValue = Math.max(...normalized.map(item => item.value), 1)

  return `
    <div class="chart-panel">
      <div class="chart-title">${escapeHtml(title)}</div>
      ${normalized.map(item => `
        <div class="chart-row">
          <div class="chart-meta">
            <span class="chart-label">${item.labelHtml || escapeHtml(item.label)}</span>
            <span class="chart-value">${escapeHtml(String(item.value))}</span>
          </div>
          <div class="chart-track">
            <div class="chart-fill ${item.color}" style="width:${item.value / maxValue * 100}%;"></div>
          </div>
        </div>
      `).join('')}
    </div>
  `
}

function renderVerticalBarChart(items = [], title = '时间分布') {
  const normalized = items
    .map(item => ({
      label: String(item?.label || '').trim(),
      value: Math.max(0, Number(item?.value) || 0)
    }))
    .filter(item => item.label)

  if (normalized.length === 0) {
    return ''
  }

  const maxValue = Math.max(...normalized.map(item => item.value), 1)

  return `
    <div class="vertical-chart-panel">
      <div class="vertical-chart-title">${escapeHtml(title)}</div>
      <div class="vertical-chart-grid">
        ${normalized.map(item => `
          <div class="vertical-chart-item">
            <div class="vertical-chart-value">${escapeHtml(String(item.value))}</div>
            <div class="vertical-chart-track">
              <div class="vertical-chart-fill" style="height:${item.value / maxValue * 100}%;"></div>
            </div>
            <div class="vertical-chart-label">${escapeHtml(item.label)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `
}

export function renderJournalShell({ title = '', eyebrow = '', variant = 'summary', theme = 'light', body = '', footerMeta = {} } = {}) {
  const normalizedTheme = normalizeTheme(theme)
  const bodyClass = normalizedTheme === 'night' ? 'theme-night' : 'theme-light'
  const generatedAt = formatFooterTime(footerMeta.generatedAt).replaceAll('/', '.')
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><style>${journalCSS}</style></head>
    <body class="${bodyClass}"><article class="journal journal-${escapeHtml(variant)}">
      <header>
        <div class="masthead">
          <span class="brand">胡桃的手帐</span>
          <span class="category">${escapeHtml(eyebrow)}</span>
          <time>${escapeHtml(generatedAt)}</time>
        </div>
        <h1>${escapeHtml(title)}</h1>
      </header>
      <main>${body}</main>
      ${renderJournalFooter(footerMeta)}
    </article></body></html>`
}

function getAvatarUrl(userId = '') {
  const actualUserId = String(userId || '').trim()
  return actualUserId ? `https://q1.qlogo.cn/g?b=qq&s=0&nk=${actualUserId}` : ''
}

function parseBillingUser(text = '') {
  const match = String(text || '').match(/^使用者：([^\n]+?)。?(?:\n|$)/)
  if (!match) {
    return null
  }

  const label = String(match[1] || '').trim()
  const idMatch = label.match(/\((\d+)\)$/)
  const userId = idMatch?.[1] || (/^\d+$/.test(label) ? label : '')
  const name = idMatch ? label.replace(/\(\d+\)$/, '').trim() : label
  return {
    name,
    userId
  }
}

function stripBillingUserLine(text = '') {
  return String(text || '').replace(/^使用者：[^\n]*(?:\n|$)/, '').trim()
}

function renderBillingSection(text = '') {
  const actualText = String(text || '').trim()
  if (!actualText) {
    return ''
  }
  const user = parseBillingUser(actualText)
  return renderReceipt({ ...user, text: user ? stripBillingUserLine(actualText) : actualText })
}

export function renderReceipt({ name, userId, text, maxLength }) {
  const label = truncateDisplayName(name || userId, maxLength)
  const avatar = /^\d+$/.test(userId) ? `<img src="${escapeHtml(getAvatarUrl(userId))}" alt="">` : ''
  return `<div class="receipt">
    ${label ? `<span class="initial">${escapeHtml(Array.from(label)[0])}${avatar}</span>
      <div class="reader"><strong>${escapeHtml(label)}</strong>${avatar ? `<small>QQ ${escapeHtml(userId)}</small>` : ''}</div>` : ''}
    <div class="payment">${escapeHtml(text)}</div>
  </div>`
}

function renderSection({ title = '', content = '', className = '' } = {}) {
  const actualContent = String(content || '').trim()
  if (!actualContent) {
    return ''
  }

  return `
    <div class="section ${className}">
      ${title ? `<div class="section-title">${escapeHtml(title)}</div>` : ''}
      ${actualContent}
    </div>
  `
}

function renderInfoCard(title = '', content = '', options = {}) {
  return `
    <div class="info-card">
      <div class="info-card-title">${escapeHtml(title || '内容')}</div>
      ${renderRichTextHtml(content, options)}
    </div>
  `
}

function getContentSummaryTone(title = '') {
  const normalized = normalizeContentSummaryHeading(title)
  if (/(风险|争议|问题|不足|局限|注意|提醒|警示)/.test(normalized)) {
    return { className: 'warning', badge: '注意' }
  }
  if (/(要点|重点|关键|亮点|结论|建议|行动|核心)/.test(normalized)) {
    return { className: 'key', badge: '重点' }
  }
  if (/(补充|背景|说明|延伸|附录|其他)/.test(normalized)) {
    return { className: 'supplement', badge: '补充' }
  }
  return { className: 'detail', badge: '解读' }
}

function isContentSummaryLead(title = '') {
  return normalizeContentSummaryHeading(title) === '核心结论'
}

function normalizeContentSummaryHeading(title = '') {
  const normalized = String(title || '')
    .replace(/[：:]+$/g, '')
    .replace(/\s+/g, '')
    .trim()

  if (/^(?:摘要|内容摘要|内容概述|概述|总览|总结|核心结论)$/.test(normalized)) {
    return '核心结论'
  }
  if (/^(?:要点|重点|关键要点|核心要点|主要内容|重点内容)$/.test(normalized)) {
    return '关键要点'
  }
  if (/^(?:详细分析|内容分析|分析|具体分析|深入分析)$/.test(normalized)) {
    return '详细分析'
  }
  if (/^(?:风险与注意|风险提示|注意事项|注意|风险|争议与注意)$/.test(normalized)) {
    return '风险与注意'
  }
  if (/^(?:补充说明|补充|背景说明|背景|延伸说明|其他说明)$/.test(normalized)) {
    return '补充说明'
  }
  return String(title || '').trim()
}

function getInlineContentSummaryHeading(line = '') {
  const normalized = String(line || '').trim()
  if (!normalized || normalized.length > 18 || /^[•*\-]/.test(normalized)) {
    return ''
  }

  const withoutOrder = normalized.replace(/^(?:\d+[.、]|[一二三四五六七八九十]+[、.])\s*/, '')
  const heading = normalizeContentSummaryHeading(withoutOrder)
  return heading !== withoutOrder || /^(?:核心结论|关键要点|详细分析|风险与注意|补充说明)$/.test(heading)
    ? heading
    : ''
}

function isContentSummaryHeadingPlaceholder(content = '') {
  const normalized = stripSummaryHighlightMarkers(content)
    .replace(/\s+/g, '')
    .replace(/[：:。！!]+$/g, '')
  return /^(?:核心结论|关键要点|详细分析|风险与注意|补充说明)$/.test(normalized)
}

function normalizeContentSummarySections(content = '') {
  const sections = parseBracketSections(content)
  const normalizedSections = []

  for (const section of sections) {
    let activeTitle = normalizeContentSummaryHeading(section.title)
    let lines = []
    const flush = () => {
      const sectionContent = lines.join('\n').trim()
      if (sectionContent && !isContentSummaryHeadingPlaceholder(sectionContent)) {
        normalizedSections.push({
          title: activeTitle || '内容解读',
          content: sectionContent
        })
      }
      lines = []
    }

    for (const line of String(section.content || '').replace(/\r/g, '').split('\n')) {
      const heading = getInlineContentSummaryHeading(line)
      if (heading) {
        flush()
        activeTitle = heading
      } else {
        lines.push(line)
      }
    }
    flush()
  }

  const seen = new Set()
  return normalizedSections.filter(item => {
    const key = `${item.title}\u0000${item.content}`
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

function renderContentSummaryCard(item = {}, index = 0, options = {}) {
  const tone = getContentSummaryTone(item.title)
  return `
    <div class="summary-card ${tone.className}">
      <div class="summary-card-head">
        <div class="summary-card-index">${String(index + 1).padStart(2, '0')}</div>
        <div class="summary-card-title">${escapeHtml(item.title || '内容')}</div>
        <div class="summary-card-badge">${escapeHtml(tone.badge)}</div>
      </div>
      ${renderRichTextHtml(item.content || '', options)}
    </div>
  `
}

function renderContentSummaryLayout(content = '', options = {}) {
  const actualContent = String(content || '').trim()
  if (!actualContent) {
    return ''
  }

  const sections = normalizeContentSummarySections(actualContent)
  if (sections.length === 0) {
    return renderStructuredContentSection(actualContent, '内容解读', options)
  }

  const leadIndex = Math.max(0, sections.findIndex(item => isContentSummaryLead(item.title)))
  const lead = sections[leadIndex]
  const details = sections.filter((_, index) => index !== leadIndex)
  const leadHtml = `
    <div class="summary-lead">
      <div class="summary-lead-label">先看结论</div>
      <div class="summary-lead-title">${escapeHtml(lead.title || '核心结论')}</div>
      ${renderRichTextHtml(lead.content || '', options)}
    </div>
  `
  const detailsHtml = details.length > 0
    ? renderSection({
        className: 'paper-section summary-detail-section',
        content: `<div class="summary-card-stack">${details.map((item, index) => renderContentSummaryCard(item, index, options)).join('')}</div>`
      })
    : ''

  return `${leadHtml}${detailsHtml}`
}

function renderStructuredContentSection(content = '', title = '核心内容', options = {}) {
  const actualContent = String(content || '').trim()
  if (!actualContent) {
    return ''
  }

  const sections = parseBracketSections(actualContent)
  const contentHtml = sections.length > 0
    ? `
      <div class="card-stack">
        ${sections.map(item => renderInfoCard(item.title, item.content, options)).join('')}
      </div>
    `
    : renderRichTextHtml(actualContent, options)

  return renderSection({
    title,
    className: 'paper-section',
    content: contentHtml
  })
}

function renderNoticeSection(notices = []) {
  const actualNotices = Array.isArray(notices) ? notices.filter(Boolean) : []
  if (actualNotices.length === 0) {
    return ''
  }

  return renderSection({
    title: '处理提示',
    className: 'source-section',
    content: renderRichTextHtml(actualNotices.map(item => `• ${item}`).join('\n'))
  })
}

function renderSourceSection(citations = [], hiddenSourceCount = 0, titles = []) {
  const items = Array.isArray(citations) ? citations.filter(Boolean) : []
  if (items.length === 0 && hiddenSourceCount <= 0) {
    return ''
  }

  const content = `
    <div class="source-list">
      ${items.map((item, index) => `
        <div class="source-item">
          <div class="source-index">${index + 1}</div>
          <div class="source-main">
            <div class="source-host">${escapeHtml(titles[index] || getHostLabel(item))}</div>
            <div class="source-url">${escapeHtml(titles[index] ? getHostLabel(item) : item)}</div>
          </div>
        </div>
      `).join('')}
      ${hiddenSourceCount > 0
        ? `<div class="source-more">另有 ${hiddenSourceCount} 个来源未展示</div>`
        : ''}
    </div>
  `

  return renderSection({
    title: '参考来源',
    className: 'source-section',
    content
  })
}

function renderSupplementSections(extraSections = [], options = {}) {
  const items = Array.isArray(extraSections) ? extraSections.filter(item => item?.title || item?.content) : []
  if (items.length === 0) {
    return ''
  }

  return renderSection({
    title: '补充观察',
    className: 'source-section',
    content: `
      <div class="supplement-list">
        ${items.map(item => `
          <div class="supplement-card">
            <div class="supplement-card-title">${escapeHtml(item.title || '补充信息')}</div>
            ${renderRichTextHtml(item.content || '', options)}
          </div>
        `).join('')}
      </div>
    `
  })
}

function renderTopicContributors(contributors = [], options = {}) {
  const html = (Array.isArray(contributors) ? contributors : [])
    .slice(0, 5)
    .map(name => renderUserChipByName(name, options))
    .filter(Boolean)
    .join('')

  return html ? `<div class="topic-contributors">${html}</div>` : ''
}

function renderTopicSection(topics = [], topicSummary = '', isMemberMode = false, options = {}) {
  const items = (Array.isArray(topics) ? topics : [])
    .filter(item => item?.topic || item?.detail)
    .slice(0, 5)
  if (items.length === 0) {
    return topicSummary
      ? renderSection({
        title: isMemberMode ? '成员话题总结' : '话题总结',
        className: 'paper-section',
        content: renderRichTextHtml(topicSummary, { ...options, replaceUserNames: true, miniUserChips: true })
      })
      : ''
  }

  const summaryHtml = topicSummary ? `
    <div class="topic-summary">
      ${renderRichTextHtml(topicSummary, { ...options, replaceUserNames: true, miniUserChips: true })}
    </div>
  ` : ''

  return renderSection({
    title: isMemberMode ? '成员今日话题' : '今日话题',
    className: 'paper-section',
    content: `
      <div class="topic-list">
        ${items.map((item, index) => `
          <div class="topic-card">
            <div class="topic-index">${index + 1}</div>
            <div class="topic-main">
              <div class="topic-name">${escapeHtml(item.topic || `话题 ${index + 1}`)}</div>
              ${renderTopicContributors(item.contributors, options)}
              <div class="topic-detail">${renderInlineRichText(item.detail || '', { ...options, replaceUserNames: true, miniUserChips: true })}</div>
            </div>
          </div>
        `).join('')}
      </div>
      ${summaryHtml}
    `
  })
}

function renderHighlightSection(highlights = [], isMemberMode = false, options = {}) {
  const items = Array.isArray(highlights) ? highlights : []
  if (items.length === 0) {
    return ''
  }

  return renderSection({
    title: isMemberMode ? '成员消息精选' : '群消息精选',
    className: 'quote-section',
    content: items.map(item => `
      <div class="quote-card">
        <div class="quote-body">
          <div class="quote-main">
            <div class="quote-meta">
              ${renderHighlightAuthorChip(item, options)}
              <span>${escapeHtml(item.time || '')}</span>
            </div>
            <div class="quote-content">${renderRichTextHtml(item.content || '', options)}</div>
            ${item.roast ? `
              <div class="quote-note">
                <div class="quote-note-label">胡桃锐评</div>
                ${renderRichTextHtml(item.roast, options)}
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `).join('')
  })
}

function renderQualityReviewSection(qualityReview = null, isMemberMode = false, options = {}) {
  const review = qualityReview && typeof qualityReview === 'object' ? qualityReview : null
  if (!review) {
    return ''
  }

  const dimensions = (Array.isArray(review.dimensions) ? review.dimensions : [])
    .map(item => ({
      name: String(item?.name || '').trim(),
      percentage: Math.max(0, Math.min(Number(item?.percentage) || 0, 100)),
      comment: String(item?.comment || '').trim()
    }))
    .filter(item => item.name || item.comment)
    .slice(0, 6)
  const hasContent = review.title || review.subtitle || review.summary || dimensions.length > 0
  if (!hasContent) {
    return ''
  }

  const colors = ['#ff8a5b', '#6ca9dc', '#4db6ac', '#d980a6', '#d4a574', '#8f90d8']
  const total = dimensions.reduce((sum, item) => sum + item.percentage, 0)
  const barItems = dimensions.map((item, index) => {
    const width = total > 0 ? item.percentage / total * 100 : 100 / dimensions.length
    return { ...item, width, color: colors[index % colors.length] }
  })

  return renderSection({
    title: isMemberMode ? '个人表现锐评' : '群聊质量锐评',
    className: 'source-section quality-section',
    content: `
      <div class="quality-shell">
        <div class="quality-head">
          <div class="quality-title">${escapeHtml(review.title || (isMemberMode ? '成员互动观察' : '今日群聊主题'))}</div>
          ${review.subtitle ? `<div class="quality-subtitle">${escapeHtml(review.subtitle)}</div>` : ''}
        </div>
        ${barItems.length > 0
          ? `
            <div class="quality-bar">
              ${barItems.map(item => `
                <div class="quality-segment" style="width:${item.width}%; background:${item.color};">${escapeHtml(item.name)}</div>
              `).join('')}
            </div>
          `
          : ''}
        ${dimensions.length > 0
          ? `
            <div class="quality-dimension-grid">
              ${dimensions.map((item, index) => `
                <div class="quality-dimension-card" style="border-color:${colors[index % colors.length]};">
                  <div class="quality-dimension-head">
                    <div class="quality-dimension-name">${escapeHtml(item.name || '观察项')}</div>
                    ${item.percentage > 0 ? `<div class="quality-percent">${escapeHtml(`${item.percentage}%`)}</div>` : ''}
                  </div>
                  <div class="quality-dimension-comment">${renderInlineRichText(item.comment || '', options)}</div>
                </div>
              `).join('')}
            </div>
          `
          : ''}
        ${review.summary ? `<div class="quality-summary">${renderInlineRichText(review.summary, options)}</div>` : ''}
      </div>
    `
  })
}

function renderUserPortraits(portraits = [], isMemberMode = false, options = {}) {
  const items = (Array.isArray(portraits) ? portraits : []).filter(item => item?.nickname || item?.userId)
  if (items.length === 0) {
    return ''
  }

  return renderSection({
    title: isMemberMode ? '群友画像' : '精选用户画像',
    className: 'source-section',
    content: `
      <div class="portrait-grid">
        ${items.map(item => `
          <div class="portrait-card">
            ${item.avatar ? `<img class="portrait-avatar" src="${escapeHtml(item.avatar)}" alt="">` : ''}
            <div class="portrait-main">
              <div class="portrait-name">${escapeHtml(item.nickname || item.userId || '未知成员')}</div>
              ${item.title ? `<div class="portrait-title">${escapeHtml(item.title)}</div>` : ''}
              <div class="portrait-meta">${escapeHtml([
                Number(item.messageCount) > 0 ? `${item.messageCount} 条消息` : '',
                item.mbti ? `MBTI ${item.mbti}` : '',
                item.latestTime ? `最近 ${item.latestTime}` : ''
              ].filter(Boolean).join(' · '))}</div>
              <div class="portrait-summary">${renderInlineRichText(item.summary || '', options)}</div>
              ${(item.tags || []).length > 0
                ? `<div class="portrait-tags">${item.tags.map(tag => `<span class="portrait-tag">${escapeHtml(tag)}</span>`).join('')}</div>`
                : ''}
            </div>
          </div>
        `).join('')}
      </div>
    `
  })
}

export function generateHutaoHTML(title, content, stats = null, notices = [], options = {}) {
  const billingText = String(options?.billingText || '').trim()
  const theme = normalizeTheme(options?.theme)
  const footerMeta = options?.footerMeta || options?.generationInfo || {}
  const body = [
    renderContentSummaryLayout(content),
    renderNoticeSection(notices),
    renderBillingSection(billingText)
  ].join('')

  return renderJournalShell({
    title,
    eyebrow: '内容摘记',
    variant: 'summary',
    theme,
    body,
    footerMeta
  })
}

export function generateSearchHTML(keyword, content, citations = [], options = {}) {
  const billingText = String(options?.billingText || '').trim()
  const hiddenSourceCount = Math.max(0, Number(options?.hiddenSourceCount) || 0)
  const theme = normalizeTheme(options?.theme)
  const footerMeta = options?.footerMeta || options?.generationInfo || {}
  const body = [
    renderStructuredContentSection(content, ''),
    renderSourceSection(citations, hiddenSourceCount, options.sourceTitles),
    renderBillingSection(billingText)
  ].join('')

  return renderJournalShell({
    title: keyword,
    eyebrow: '百科搜索',
    variant: 'search',
    theme,
    body,
    footerMeta
  })
}

export function generateGroupSummaryHTML(title, parsedContent, data = {}) {
  const {
    messageCount = 0,
    memberCount = 0,
    sortedMembers = [],
    memberStats = [],
    hourlyActivity = {},
    isMemberMode = false,
    billingText = '',
    userPortraits = [],
    userMap = {},
    generationInfo = {},
    theme = 'light'
  } = data
  const normalizedTheme = normalizeTheme(theme)
  const richOptions = { userMap, userChipNameMaxLength: data.userChipNameMaxLength }
  richOptions.userAliasEntries = getUserAliasEntries(richOptions)
  const {
    topicSummary = '',
    topics = [],
    highlights = [],
    qualityReview = null,
    extraSections = []
  } = parsedContent || {}
  const displayTitle = isMemberMode ? '群友画像' : title
  const rankItems = Array.isArray(memberStats) && memberStats.length > 0
    ? memberStats.map(item => ({
        userId: item.userId || item.user_id || '',
        nickname: item.nickname || item.name || item.userId || item.user_id || '未知成员',
        avatar: item.avatar || '',
        count: item.count || 0
      }))
    : (Array.isArray(sortedMembers) ? sortedMembers : []).map(([name, count]) => ({
        nickname: name || '未知成员',
        count: count || 0
      }))
  const rankChartHtml = !isMemberMode && rankItems.length > 0
    ? renderBarChart(
      rankItems.slice(0, 10).map((item, index) => ({
        label: getVisibleName(item.nickname, item.userId, '未知成员'),
        labelHtml: `${renderUserStatChip(item, '', richOptions)}${index === 0 ? '<span class="chart-label-badge">TOP1</span>' : ''}`,
        value: item.count,
        color: index === 0 ? '' : 'blue'
      })),
      '发言数量统计'
    )
    : ''
  const activityChartHtml = Object.keys(hourlyActivity).length > 0
    ? renderVerticalBarChart(
      Object.entries(hourlyActivity)
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([hour, count]) => ({
          label: String(hour).padStart(2, '0'),
          value: count
        })),
      '时间活跃分布'
    )
    : ''

  const statsHtml = isMemberMode
    ? `
      <div class="metric-row">
        ${renderMetricCard('', '相关消息', messageCount)}
      </div>
    `
    : `
      <div class="metric-row">
        ${renderMetricCard('', '消息数量', messageCount)}
        ${renderMetricCard('', '活跃成员', memberCount, 'blue')}
      </div>
    `

  const topicHtml = renderTopicSection(topics, topicSummary, isMemberMode, richOptions)
  const qualityHtml = renderQualityReviewSection(qualityReview, isMemberMode, richOptions)
  const highlightsHtml = renderHighlightSection(highlights, isMemberMode, richOptions)
  const extraSectionsHtml = renderSupplementSections(extraSections, richOptions)
  const userPortraitsHtml = renderUserPortraits(userPortraits, isMemberMode, richOptions)
  const billingHtml = renderBillingSection(billingText)
  const body = isMemberMode
    ? [
        statsHtml,
        topicHtml,
        userPortraitsHtml,
        qualityHtml,
        highlightsHtml,
        activityChartHtml,
        extraSectionsHtml,
        billingHtml
      ].join('')
    : [
        statsHtml,
        rankChartHtml,
        activityChartHtml,
        topicHtml,
        qualityHtml,
        highlightsHtml,
        userPortraitsHtml,
        extraSectionsHtml,
        billingHtml
      ].join('')

  return renderJournalShell({
    title: displayTitle,
    eyebrow: isMemberMode ? '成员观察' : '群聊日报',
    variant: 'group',
    theme: normalizedTheme,
    body,
    footerMeta: generationInfo
  })
}
