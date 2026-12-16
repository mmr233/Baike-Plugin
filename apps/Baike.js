import plugin from '../../../lib/plugins/plugin.js'
import baikeService from '../model/services/baikeService.js'
import { pluginTitle } from '#model'
import { createScheduledSummaryTask } from '../model/services/taskService.js'
import { LINK_SUMMARY_REG } from '../model/services/linkSummary.js'

const SUMMARY_COMMAND_REG = '^总结(?:\\s*(?:@\\S+|\\[CQ:(?:at|image|video|record|file),[^\\]]+\\]))*\\s*$'

export default class BaikeApp extends plugin {
  constructor() {
    super({
      name: `${pluginTitle}:主功能`,
      dsc: '百科搜索、内容总结与群聊总结',
      event: 'message',
      priority: 5000,
      rule: [
        {
          reg: '^搜索[\\s\\S]*$',
          fnc: 'search'
        },
        {
          reg: SUMMARY_COMMAND_REG,
          fnc: 'summarize'
        },
        {
          reg: '^.+(是什么东西|是什么|是啥|什么东西|是谁|谁)[啊呀哦噢]?$',
          fnc: 'search'
        }
      ]
    })

    const scheduledTask = createScheduledSummaryTask()
    this.task = scheduledTask ? [scheduledTask] : []
  }

  async search(e) {
    return baikeService.search(e)
  }

  async summarize(e) {
    return baikeService.summarize(e)
  }
}

export class BaikeLinkSummary extends plugin {
  constructor() {
    super({
      name: `${pluginTitle}:网页总结`,
      dsc: '手动总结网页或自动总结群内分享的链接',
      event: 'message',
      // 仅网页总结先于椰奶的 GitHub 缩略图规则（500）执行。
      priority: 499,
      rule: [{ reg: LINK_SUMMARY_REG, fnc: 'summarizeLink' }]
    })
  }

  async summarizeLink(e) {
    return baikeService.summarizeLink(e)
  }
}
