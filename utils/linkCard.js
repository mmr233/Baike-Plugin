import { escapeHtml, getVisibleName } from './text.js'
import { linkSourceLine } from '../model/services/linkSummary.js'

// The masthead is self-contained so rendering never loads assets from the shared page.
const landscape = `<svg viewBox="0 0 704 165" aria-hidden="true">
  <defs>
    <linearGradient id="mist" x2="0" y2="1">
      <stop stop-color="var(--sky)"/><stop offset="1" stop-color="var(--paper)"/>
    </linearGradient>
    <linearGradient id="ink" x2=".28" y2="1">
      <stop stop-color="var(--pine)"/><stop offset="1" stop-color="var(--jade)"/>
    </linearGradient>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".56" numOctaves="3" stitchTiles="stitch"/></filter>
    <path id="tree" d="M0 0l4-12-2 1 4-11 4 11-2-1 4 12Z"/>
    <g id="woods"><use href="#tree"/><use href="#tree" transform="translate(7 1) scale(.72 1.44)"/>
      <use href="#tree" x="13"/><use href="#tree" transform="translate(19 -3) scale(.6 .69)"/></g>
  </defs>
  <rect width="704" height="165" fill="url(#mist)"/>
  <circle cx="523" cy="57" r="31" fill="var(--sun)"/>
  <path stroke="var(--paper)" opacity=".75" d="M476 53h68m-54 4h21m24 8h52m-97-21h14m54-14h86"/>
  <path fill="var(--far)" d="M118 137l97-26 33-4 36-21 9 1 35-12 18-13 18 5 10-4 26 12 30-10 36 9 29-6 24 16 27-9 40-19 24 4 26-11 55 25 34 4v70Z"/>
  <path fill="var(--mid)" d="M242 137l44-32 33-9 12-9 20 2 42-26 24-9 10 4 16 14 25 12 18 14 28 6 22 7 64 14v17Z"/>
  <path fill="var(--far)" d="M417 54l-14 19-22 5-32 28-26 3-25 18 43-7 44-22 26-8 22-18-11 3Z"/>
  <path fill="var(--jade)" d="M351 131l52-28 29-8 12-9 21-4 24 16 24 7 25 3 24 16 47 9Z"/>
  <path fill="url(#ink)" d="M485 139l44-23 36-16 14-17 22-3 15-14 11-1 19-19 21-10 18 6 19-17v116Z"/>
  <path fill="var(--mid)" opacity=".48" d="M667 36l-8 21-10 2-16 25-22 10-5 15-47 15 48-32 20-27 19-19Z"/>
  <path fill="var(--water)" d="M0 132l178-19 122 9 140-8 110 5 154 6v40H0Z"/>
  <path fill="var(--jade)" d="M0 126l47-6 58 6 44-9 26 2 47-12 34-1 17-5 25 3 18 10 58 12 36 2-23 5-193 9L0 154Z"/>
  <path fill="var(--pine)" d="M0 122l73 10 52-4 64 5 69-15 24 1 41 13 37 4-192 10-168 17ZM704 82l-34 16-19 3-36 16-41 3-23 9 103 8 50 13Z"/>
  <g fill="var(--pine)">
    <use href="#woods" transform="translate(643 106) scale(1.1)"/><use href="#woods" transform="translate(664 104) scale(1.6)"/>
    <use href="#woods" transform="translate(617 119) scale(.8)"/><use href="#woods" transform="translate(600 122) scale(.56)"/>
    <use href="#woods" transform="translate(252 123) scale(.6)"/><use href="#woods" transform="translate(275 124) scale(.48)"/>
  </g>
  <path stroke="var(--paper)" opacity=".85" d="M314 127h116m-56-2h66m-220 21h90m139-24h116m-67 7h80m-248 10h124m-186 16h117m64-13h50m92-5h94m-118 14h57"/>
  <path stroke="var(--mid)" d="M377 152h68m-29-4h81m26-10h35m-342 12h24m219 8h70m14-4h24"/>
  <g fill="var(--boat)"><path d="M431 139q22 2 49-2l-7 6h-34Z"/><path d="M458 138v-36l-17 33Z" fill="var(--sail)"/><path d="M459 107v30l13-5Z" fill="var(--sun)"/></g>
  <path stroke="var(--boat)" fill="none" d="M458 102v38m-17 3h31"/>
  <rect width="704" height="165" opacity=".105" filter="url(#grain)"/>
</svg>`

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
  const { nickname, userId, userChipNameMaxLength = 8, payment = {}, reason } = options
  const chars = [...getVisibleName(nickname, userId, '读者')]
  const name = chars.slice(0, userChipNameMaxLength).join('') + (chars.length > userChipNameMaxLength ? '…' : '')
  const avatar = /^\d+$/.test(userId) ? `<img src="https://q1.qlogo.cn/g?b=qq&amp;s=0&amp;nk=${userId}" alt="">` : ''
  const time = new Date(result.generatedAt).toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
  })
  const tokens = result.tokens && payment.reason !== 'cacheHit' ? `${Number(result.tokens).toLocaleString('en-US')} Tokens` : ''
  const points = result.points.map(({ heading, detail }, i) => `
    <section>
      <span class="number">0${i + 1}</span>
      <div>${heading ? `<h2>${escapeHtml(heading)}</h2>` : ''}<p>${escapeHtml(detail)}</p></div>
    </section>`).join('')

  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}
    body{
      --bg:#e1eae6;--paper:#fffefa;--sky:#e3eee9;--far:#c1d9d3;--mid:#86b7ac;--jade:#548e85;
      --water:#d1e6df;--pine:#1b514f;--sun:#ef8662;--sail:#fff8df;--boat:#17383b;
      --ink:#162e2e;--text:#354744;--muted:#59716d;--accent:#22655b;--red:#b54a36;--line:#d5ded9;
      --serif:"Noto Serif SC","Source Han Serif SC","Songti SC","SimSun",serif;
      background:var(--bg);color:var(--ink);padding:28px 0 0 28px;font:21px/1.65 "Noto Sans SC","Microsoft YaHei",sans-serif;
    }
    .night{
      --bg:#101a1c;--paper:#1c292b;--sky:#21373e;--far:#3a545b;--mid:#48767b;--jade:#2e5458;
      --water:#47696d;--pine:#152f33;--sun:#f6d392;--sail:#edebce;--boat:#101e24;
      --ink:#f5f1e8;--text:#d6e0da;--muted:#a8beb8;--accent:#93d5be;--red:#fe9679;--line:#3b4e4e;
    }
    .journal{width:704px;background:var(--paper);box-shadow:0 5px 18px #0d292616;overflow:hidden;border-radius:6px;overflow-wrap:anywhere}
    header{position:relative}svg{display:block;width:100%}
    .brand{position:absolute;top:29px;left:40px;font:900 36px/1.2 var(--serif);display:flex;align-items:center;gap:12px}
    .seal{font:700 14px/1.05 var(--serif);padding:3px;border:1px solid currentColor;outline:1px solid #bd4933;outline-offset:1px;border-radius:2px;background:#bd4933;color:white}
    time{position:absolute;top:82px;left:41px;font:16px Georgia,serif;color:var(--muted)}
    main{padding:30px 40px 0}
    .source{font-size:18px;font-weight:600;color:var(--accent);display:flex;gap:10px;align-items:center}
    .source:before{content:"";width:18px;height:3px;flex:none;background:var(--red)}
    h1{font:900 36px/1.42 var(--serif);margin:8px 0 15px;text-wrap:balance}
    .lead{font-size:23px;line-height:1.7;margin-bottom:26px}
    section{display:grid;grid-template-columns:58px minmax(0,1fr);border-top:1px solid var(--line);padding:19px 0 22px}
    .number{font:italic 30px/1.2 Georgia,serif;color:var(--red)}
    h2{font-size:23px;line-height:1.5;margin-bottom:4px;color:var(--accent)}
    section p{color:var(--text)}
    footer{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;color:var(--muted);font-size:17px;padding:19px 40px 21px;background:var(--sky)}
    .avatar{position:relative;display:grid;place-items:center;border-radius:50%;width:36px;height:36px;overflow:hidden;background:var(--accent);color:var(--paper);font:700 18px var(--serif)}
    img{position:absolute;width:100%;height:100%;object-fit:cover}
    strong{max-width:205px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink)}
    small{margin-left:auto;font:16px Georgia,serif}
  </style><body class="${options.theme === 'night' ? 'night' : 'light'}">
    <article class="journal">
      <header>${landscape}<div class="brand">百科速读<span class="seal">摘<br>要</span></div><time>${time}</time></header>
      <main><div class="source">${escapeHtml(linkSourceLine(result))}</div>
        <h1>${escapeHtml(result.title)}</h1><p class="lead">${escapeHtml(result.summary)}</p>${points}
      </main>
      <footer><span class="avatar">${escapeHtml(chars[0])}${avatar}</span><strong>${escapeHtml(name)}</strong>
        <span>${escapeHtml(paymentLine(payment, reason))}</span><small>${tokens}</small></footer>
    </article>
  </body></html>`
}
