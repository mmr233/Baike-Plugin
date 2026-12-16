import { enhanceSchemas } from './schemaHelpers.js'
import { LINK_SITES } from '../../services/linkSummary.js'

export const linkSummarySchema = enhanceSchemas([
  { component: 'SOFT_GROUP_BEGIN', label: '网页总结' },
  {
    field: 'linkSummary.enabled', label: '启用网页总结', component: 'Switch', defaultValue: true,
    bottomHelpMessage: '手动发送「总结 https://…」总结公开网页，空格可省略。使用总结模型，优先发图，失败时发文字'
  },
  {
    field: 'linkSummary.autoEnabled', label: '自动总结分享链接', component: 'Switch', defaultValue: false,
    bottomHelpMessage: '群消息仅含一个支持的链接时自动总结，费用由分享人承担。与 R 插件同时安装时请只开启一方的链接总结'
  },
  {
    field: 'linkSummary.groups', label: '自动总结群列表', component: 'GSelectGroup',
    componentProps: { allowInput: true, placeholder: '留空表示所有群' },
    bottomHelpMessage: '仅限制自动触发，手动命令不受此列表限制'
  },
  {
    field: 'linkSummary.sites', label: '自动识别站点', component: 'Select',
    defaultValue: Object.keys(LINK_SITES),
    componentProps: {
      mode: 'multiple',
      options: Object.entries(LINK_SITES).map(([value, { label }]) => ({ label, value }))
    }
  },
  {
    field: 'linkSummary.githubFakeIp', label: 'GitHub Fake-IP 兼容', component: 'Switch', defaultValue: false,
    bottomHelpMessage: '仅在服务器使用可信 Fake-IP 代理且日志出现 LINK_DNS_FAKE_IP 时开启。只对 GitHub HTTPS 页面和内置 README 接口允许 198.18.0.0/15，仍校验证书'
  },
  {
    field: 'linkSummary.maxChars', label: '网页正文上限', component: 'InputNumber', defaultValue: 16000,
    bottomHelpMessage: '提取正文后最多发送给模型的字符数，截取时会在结果中注明',
    componentProps: { min: 1000, max: 50000, step: 1000 }
  },
  { component: 'Divider', label: '网页总结计费', componentProps: { orientation: 'left', plain: true } },
  {
    field: 'linkSummaryBilling.enabled', label: '启用网页总结计费', component: 'Switch', defaultValue: true,
    bottomHelpMessage: '独立商品 baike:link_summary_service。按商城规则使用免费额度、背包次数或好感度，缓存命中免单，失败自动退款'
  },
  {
    field: 'linkSummaryBilling.defaultCostFavor', label: '默认消耗好感度', component: 'InputNumber', defaultValue: 3,
    bottomHelpMessage: '仅作注册初始价格，Iris 商城同 ID 商品的价格优先',
    componentProps: { min: 0, max: 9999, step: 1 }
  },
  { field: 'linkSummaryBilling.exemptMaster', label: '主人免计费', component: 'Switch', defaultValue: true },
  { field: 'linkSummaryBilling.limit.enabled', label: '限制每群每人次数', component: 'Switch', defaultValue: true },
  {
    field: 'linkSummaryBilling.limit.maxUses', label: '周期内最多次数', component: 'InputNumber', defaultValue: 20,
    componentProps: { min: 1, max: 9999, step: 1 }
  },
  {
    field: 'linkSummaryBilling.limit.periodHours', label: '统计周期（小时）', component: 'InputNumber', defaultValue: 24,
    componentProps: { min: 1, max: 8760, step: 1 }
  }
])
