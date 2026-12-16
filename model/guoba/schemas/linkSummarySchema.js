import { enhanceSchemas } from './schemaHelpers.js'
import { LINK_SITES } from '../../services/linkSummary.js'

export const linkSummarySchema = enhanceSchemas([
  { component: 'SOFT_GROUP_BEGIN', label: '网页总结' },
  {
    field: 'linkSummary.enabled', label: '启用网页总结', component: 'Switch', defaultValue: true,
    bottomHelpMessage: '控制网页总结服务。开启后可发送「总结 https://…」，空格可省略；正文读取成功后会先发送网页预览，模型完成后再单独发送速读卡片。'
  },
  {
    field: 'linkSummary.autoEnabled', label: '自动总结分享链接', component: 'Switch', defaultValue: false,
    bottomHelpMessage: '群消息仅含一个已启用站点的链接时自动触发，费用由分享人承担。与 R 插件同时安装时，建议只开启其中一方的链接自动总结。'
  },
  {
    field: 'linkSummary.groups', label: '自动总结群列表', component: 'GSelectGroup',
    componentProps: { allowInput: true, placeholder: '留空表示所有群' },
    bottomHelpMessage: '限制自动总结生效的群聊。留空代表所有群；手动发送「总结 链接」不受此列表限制。'
  },
  {
    field: 'linkSummary.sites', label: '自动识别站点', component: 'Select',
    defaultValue: Object.keys(LINK_SITES),
    componentProps: {
      mode: 'multiple',
      options: Object.entries(LINK_SITES).map(([value, { label }]) => ({ label, value }))
    },
    bottomHelpMessage: '只控制自动触发可识别的站点。手动网页总结仍可处理通过公网安全校验的公开 HTTP(S) 链接。'
  },
  {
    field: 'linkSummary.githubFakeIp', label: 'GitHub Fake-IP 兼容', component: 'Switch', defaultValue: false,
    bottomHelpMessage: '沿用旧版范围，仅 GitHub HTTPS 页面和内置 README 接口使用代理地址。截图资源或其他网站也使用 Fake-IP 时，请改用下方通用开关。'
  },
  {
    field: 'linkSummary.proxyFakeIp', label: '代理 Fake-IP 兼容（仅 HTTPS）', component: 'Switch', defaultValue: false,
    bottomHelpMessage: '仅在服务器使用可信 Fake-IP 代理且日志出现 LINK_DNS_FAKE_IP 时开启。允许任意 HTTPS 网页及截图资源使用 198.18.0.0/15，无需再单独开启 GitHub 兼容。仍优先公网地址并校验证书，不改变自动总结的触发范围。'
  },
  {
    field: 'linkSummary.maxPageMiB', label: '网页下载上限（MiB）', component: 'InputNumber', defaultValue: 8,
    bottomHelpMessage: '限制读取网页时的响应大小，包含 HTML、内联样式和脚本，解压后也会检查。公众号等页面出现 LINK_TOO_LARGE 时可适当调高。数值越大越占内存，不改变发给模型的字数。',
    componentProps: { min: 1, max: 16, step: 1 }
  },
  {
    field: 'linkSummary.maxChars', label: '网页正文上限', component: 'InputNumber', defaultValue: 16000,
    bottomHelpMessage: '限制单次交给总结模型的正文长度，控制上下文成本。超出时仅取正文开头，并在预览和最终卡片中说明截取情况。',
    componentProps: { min: 1000, max: 50000, step: 1000 }
  },
  { component: 'Divider', label: '网页预览截图', componentProps: { orientation: 'left', plain: true } },
  {
    field: 'linkSummary.screenshot.enabled', label: '发送网页长截图', component: 'Switch', defaultValue: true,
    bottomHelpMessage: '正文读取成功并确认可用后，先引用原链接发送从页首向下的截图与阅读信息；关闭后只发送“正在总结”的文字提示。截图不进入模型上下文、不单独计费，也不会写入缓存。'
  },
  {
    field: 'linkSummary.screenshot.preferSingle', label: '优先发送一张长图', component: 'Switch', defaultValue: true,
    bottomHelpMessage: '尽量用一张长图展示完整网页。页面超过单张尺寸上限时用尽量少的长图，长图截取失败时改为分段截图。关闭后始终按下方分段高度截图。不影响识图模型的长图自动拆分。'
  },
  {
    field: 'linkSummary.screenshot.width', label: '截图页面宽度', component: 'InputNumber', defaultValue: 960,
    bottomHelpMessage: '控制浏览器渲染网页时的视口宽度，影响截图清晰度和文件体积。较大的数值更清楚，但发送更慢、图片更大。',
    componentProps: { min: 640, max: 1600, step: 40 }
  },
  {
    field: 'linkSummary.screenshot.segmentHeight', label: '分段截图高度', component: 'InputNumber', defaultValue: 2400,
    bottomHelpMessage: '仅在关闭单图优先或长图截取失败时生效。网页从顶部按此高度分段，数值越大，图片张数越少。',
    componentProps: { min: 800, max: 6000, step: 200 }
  },
  {
    field: 'linkSummary.screenshot.maxSegments', label: '最多发送截图张数', component: 'InputNumber', defaultValue: 8,
    bottomHelpMessage: '限制单次网页预览最多发送多少张截图，防止极长网页刷屏。超过上限时会保留从页首开始的截图，并在文字说明中标注。',
    componentProps: { min: 1, max: 20, step: 1 }
  },
  {
    field: 'linkSummary.screenshot.timeoutMs', label: '截图加载超时（毫秒）', component: 'InputNumber', defaultValue: 20000,
    bottomHelpMessage: '限制浏览器打开网页的最长等待时间。超时只会跳过截图，网页正文总结和最终卡片仍会继续执行。',
    componentProps: { min: 5000, max: 120000, step: 1000 }
  },
  {
    field: 'linkSummary.screenshot.waitMs', label: '截图资源等待（毫秒）', component: 'InputNumber', defaultValue: 6000,
    bottomHelpMessage: '在截图范围内滚动加载图片，等待样式、字体及页面高度稳定，提前就绪就提前截图。弱网可设为 6000 至 10000 毫秒，设为 0 跳过额外等待。关键样式缺失时只发送文字进度，仍会继续总结。',
    componentProps: { min: 0, max: 30000, step: 100 }
  },
  { component: 'Divider', label: '网页总结计费', componentProps: { orientation: 'left', plain: true } },
  {
    field: 'linkSummaryBilling.enabled', label: '启用网页总结计费', component: 'Switch', defaultValue: true,
    bottomHelpMessage: '控制独立商品 baike:link_summary_service 的自动扣费。按 Iris 商城规则使用免费额度、背包次数或好感度；缓存命中不扣费，模型或发送失败会退款。'
  },
  {
    field: 'linkSummaryBilling.defaultCostFavor', label: '默认消耗好感度', component: 'InputNumber', defaultValue: 3,
    bottomHelpMessage: '仅作为插件首次注册商品时的初始价格。Iris-Sign-Plugin 商城中同 ID 商品的价格和说明优先，可在商城统一覆盖。',
    componentProps: { min: 0, max: 9999, step: 1 }
  },
  {
    field: 'linkSummaryBilling.exemptMaster', label: '主人免计费', component: 'Switch', defaultValue: true,
    bottomHelpMessage: '开启后主人发起网页总结时不进入商城扣费流程；关闭后主人也按网页总结商品规则结算。'
  },
  {
    field: 'linkSummaryBilling.limit.enabled', label: '限制每群每人次数', component: 'Switch', defaultValue: true,
    bottomHelpMessage: '控制网页总结的插件侧使用次数限制。开启后，同一群成员在统计周期内超过上限会被拦截。'
  },
  {
    field: 'linkSummaryBilling.limit.maxUses', label: '周期内最多次数', component: 'InputNumber', defaultValue: 20,
    bottomHelpMessage: '每个群成员在一个统计周期内最多成功使用网页总结的次数。仅在“限制每群每人次数”开启时生效。',
    componentProps: { min: 1, max: 9999, step: 1 }
  },
  {
    field: 'linkSummaryBilling.limit.periodHours', label: '统计周期（小时）', component: 'InputNumber', defaultValue: 24,
    bottomHelpMessage: '次数限制的滚动统计窗口。修改后只影响之后的次数判断，不会改变网页总结缓存有效期。',
    componentProps: { min: 1, max: 8760, step: 1 }
  }
])
