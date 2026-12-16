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
    bottomHelpMessage: '仅在可信 Fake-IP 代理环境且日志出现 LINK_DNS_FAKE_IP 时开启。只放行 GitHub HTTPS 页面与内置 README 接口的 198.18.0.0/15 地址，证书与其余公网校验仍会执行。'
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
    field: 'linkSummary.screenshot.width', label: '截图页面宽度', component: 'InputNumber', defaultValue: 960,
    bottomHelpMessage: '控制浏览器渲染网页时的视口宽度，影响截图清晰度和文件体积。较大的数值更清楚，但发送更慢、图片更大。',
    componentProps: { min: 640, max: 1600, step: 40 }
  },
  {
    field: 'linkSummary.screenshot.segmentHeight', label: '单张截图高度', component: 'InputNumber', defaultValue: 2400,
    bottomHelpMessage: '网页会从顶部向下按此高度切成多张图片发送。较小更适合 QQ 浏览，较大能减少图片张数。',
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
    field: 'linkSummary.screenshot.waitMs', label: '截图资源等待（毫秒）', component: 'InputNumber', defaultValue: 1200,
    bottomHelpMessage: '页面主文档打开后，额外等待图片和字体加载的时间。数值越大截图更完整，但用户看到预览的时间也会更晚。',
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
