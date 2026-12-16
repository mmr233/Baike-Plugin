import { escapeHtml, getVisibleName } from './text.js'
import { renderJournalShell, renderReceipt } from './html.js'
import { linkSourceLine } from '../model/services/linkSummary.js'

function paymentLine(payment, reason) {
  const quota = payment.usedFreeQuota ? `免费额度 −${payment.freeQuotaUsed || 1}` : ''
  if (payment.usedInventory) {
    const used = payment.quantity - (payment.freeQuantity || 0)
    return [quota, `背包次数 −${used || 1}`].filter(Boolean).join(' · ')
  }
  if (quota && !payment.charged) return `${quota} · 剩余 ${payment.freeQuotaRemaining ?? 0}`
  if (!payment.charged) return `${reason || '未扣费'} · 免费`
  const balance = payment.favor === undefined ? '' : ` · 剩余 ${payment.favor}`
  return [quota, `好感度 −${payment.costFavor}${balance}`].filter(Boolean).join(' · ')
}

export function renderLinkCard(result, options = {}) {
  const { nickname, userId, payment = {}, reason } = options
  const points = result.points.map(({ heading, detail }, index) => `
    <section class="reading-point">
      <span class="number">${String(index + 1).padStart(2, '0')}</span>
      <div>${heading ? `<h2>${escapeHtml(heading)}</h2>` : ''}<p>${escapeHtml(detail)}</p></div>
    </section>`).join('')
  const receipt = renderReceipt({
    name: getVisibleName(nickname, userId, '读者'), userId,
    text: paymentLine(payment, reason), maxLength: options.userChipNameMaxLength
  })
  return renderJournalShell({
    variant: 'link', theme: options.theme, eyebrow: '网页速读', title: result.title,
    body: `<div class="source">${escapeHtml(linkSourceLine(result))}</div>
      <p class="lead">${escapeHtml(result.summary)}</p>${points}${receipt}`,
    footerMeta: {
      generatedAt: result.generatedAt,
      usage: payment.reason === 'cacheHit' ? null : { totalTokens: result.tokens }
    }
  })
}
