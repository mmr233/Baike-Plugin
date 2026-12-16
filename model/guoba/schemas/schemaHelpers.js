function normalizeText(value = '') {
  return String(value || '').trim()
}

const LABEL_HELP = {
  '接口名称': '给接口预设设置面板显示名，用于模型配置中选择来源；不会改变接口地址、端点格式或密钥。',
  '归属接口': '指定该密钥分组属于哪个接口预设。保存后模型候选和调用时会按这个归属自动切换。',
  '分组名称': '给同一接口下的一组密钥设置标识，便于按用途选择。建议使用简短且稳定的名称，修改后需要同步检查模型配置。',
  '接口密钥': '填写该分组实际调用时使用的密钥。仅用于请求认证，面板不会展示原文；留空时该分组无法完成请求。',
  '模型列表缓存': '只读展示各接口密钥分组最近一次拉取到的模型列表。刷新模型列表会更新它，不需要手动编辑。',
  '模型列表按钮': '仅供当前密钥分组执行“获取模型列表”和查看结果，属于面板临时操作，不会单独写入配置。',
  '服务 ID': '只读的搜索服务标识，用于插件内部匹配请求格式和认证方式，不需要修改。',
  '搜索服务': '只读展示当前搜索服务名称；切换服务请使用上方的搜索来源选项。',
  '上次保存': '只读展示该搜索服务的保存状态，便于确认切换服务后密钥和地址是否已写入本地配置。',
  '启用缓存': '控制总结和搜索结果是否写入本地缓存。关闭后每次都会重新请求模型或搜索服务，响应更实时但消耗会增加。',
  '缓存时长（分钟）': '设置缓存结果可复用的最长时间。时间内重复请求会优先复用结果并按计费规则处理；到期后会重新请求。',
  '缓存容量': '限制本地最多保留多少条缓存记录。达到上限后会淘汰较旧记录，数值越大占用的本地存储越多。',
  '计费商品名称': '设置 Baike 注册到 Iris 商城时显示的总结商品名称。已在 Iris 商城固化的同 ID 商品以商城配置为准。',
  '主人免计费': '开启后主人使用总结不会进入商城扣费和次数结算；关闭后主人也按当前总结商品规则处理。',
  '周期内最多次数': '设置每个限制范围在统计周期内最多成功使用总结的次数。仅在对应次数限制开启时生效。',
  '统计周期（小时）': '设置次数限制使用的滚动统计窗口。修改只影响之后的判断，不会回写已完成的统计记录。',
  '限制范围': '选择次数限制按每个群成员、整群或其他范围统计。范围越宽，越容易限制高频使用。',
  '缓存命中计入次数': '控制复用完整缓存的总结是否占用次数。关闭时缓存命中免费且不计次数；不影响模型实际失败时的退款规则。',
  '主人计入次数': '控制主人使用总结是否计入次数限制。与“主人免计费”独立，开启后即使免扣费也可消耗次数。',
  '搜索商品名称': '设置 Baike 注册到 Iris 商城时显示的搜索商品名称。已在 Iris 商城固化的同 ID 商品以商城配置为准。',
  '搜索主人免计费': '开启后主人使用搜索不会进入商城扣费和次数结算；关闭后主人也按当前搜索商品规则处理。',
  '搜索周期内最多次数': '设置每个限制范围在统计周期内最多成功使用搜索的次数。仅在搜索次数限制开启时生效。',
  '搜索统计周期（小时）': '设置搜索次数限制使用的滚动统计窗口。修改只影响之后的判断，不会回写已完成的统计记录。',
  '搜索限制范围': '选择搜索次数限制按每个群成员、整群或其他范围统计。范围越宽，越容易限制高频使用。',
  '搜索缓存命中计入次数': '控制复用完整搜索缓存是否占用次数。关闭时缓存命中不会额外计次或扣费。',
  '搜索主人计入次数': '控制主人使用搜索是否计入次数限制。与“搜索主人免计费”独立，开启后免扣费的搜索也会计次。',
  '主发送方式': '设置未单独指定功能时的默认发送形式。HTML 图片更适合卡片阅读，合并转发和纯文本更适合兼容性较弱的环境。',
  '搜索结果发送方式': '单独覆盖搜索结果的发送形式。选择“跟随主发送方式”时使用上方主发送方式。',
  '内容总结发送方式': '单独覆盖图片、文件、引用等内容总结的发送形式。选择“跟随主发送方式”时使用上方主发送方式。',
  '群聊总结发送方式': '单独覆盖整群和定时群总结的发送形式。选择“跟随主发送方式”时使用上方主发送方式。',
  '@成员总结发送方式': '单独覆盖 @成员总结的发送形式。选择“跟随主发送方式”时使用上方主发送方式。',
  '来源截图模式': '选择搜索引用来源的截图范围。视口截图更快，整页截图信息更多但更耗时；网页总结截图使用自己的独立设置。',
  '搜索 API 超时（毫秒）': '限制单次外部搜索 API 的最长等待时间。超时会按搜索服务的失败流程处理，避免单个来源长时间阻塞搜索结果。',
  '单次视频上限': '限制一次内容总结最多下载和分析的视频数量，避免多视频任务占用过多带宽、临时空间和模型请求。',
  '单次语音上限': '限制一次内容总结最多下载和识别的语音数量，避免长会话或合并转发带来过多处理时间。',
  '整群默认消息数': '设置手动“总结”整群时默认读取的最近消息数量。数值越大覆盖更完整，但上下文、媒体处理和模型成本也会增加。',
  '@成员默认消息数': '设置 @成员总结时默认回溯的最近消息数量。成员筛选会在历史消息读取后进行，数值过小可能漏掉较早发言。',
  '文档截取字符数': '限制单个文档正文交给模型的最多字符数，控制上下文成本。超出部分会截取，不会影响附件原文件。',
  '话题数量': '限制群聊总结卡片最多展示的话题数。较少更利于浏览，较多能覆盖更分散的讨论。',
  '精选数量': '限制群聊总结卡片最多展示的消息精选数。只影响展示和提示词目标，不改变原始发言统计。',
  '启用定时群总结': '控制定时任务是否注册和执行。关闭后不会自动发起群聊总结，手动“总结”仍可正常使用。'
}

function findOptionLabel(options = [], value) {
  for (const option of options) {
    if (!option || typeof option !== 'object') {
      continue
    }

    if (Array.isArray(option.options)) {
      const nestedLabel = findOptionLabel(option.options, value)
      if (nestedLabel) {
        return nestedLabel
      }
    }

    if (String(option.value) === String(value)) {
      return option.label || String(option.value)
    }
  }

  return ''
}

function formatRecommendedValue(value, schema = {}) {
  if (schema?.componentProps?.disabled) {
    return '只读展示'
  }

  if (schema?.component === 'GSubForm') {
    return ''
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '留空'
    }

    const options = Array.isArray(schema?.componentProps?.options) ? schema.componentProps.options : []
    return value
      .map(item => findOptionLabel(options, item) || formatRecommendedValue(item, { ...schema, component: '' }))
      .filter(Boolean)
      .join('、')
  }

  if (typeof value === 'boolean') {
    return value ? '开启' : '关闭'
  }

  if (value === undefined || value === null || value === '') {
    return ''
  }

  if (schema?.component === 'Select' || schema?.component === 'RadioGroup') {
    const options = Array.isArray(schema?.componentProps?.options) ? schema.componentProps.options : []
    return findOptionLabel(options, value) || String(value)
  }

  if (typeof value === 'object') {
    const label = normalizeText(value.label || value.name || value.title || value.id || value.value)
    if (label) {
      return label
    }

    try {
      return JSON.stringify(value)
    } catch {
      return ''
    }
  }

  return String(value)
}

function deriveRecommendedValue(schema = {}, recommendationMap = {}) {
  if (!schema?.field) {
    return ''
  }

  if (schema.componentProps?.disabled) {
    return '只读展示'
  }

  if (recommendationMap[schema.field] !== undefined) {
    return formatRecommendedValue(recommendationMap[schema.field], schema)
  }

  if (schema.recommendedValue !== undefined) {
    return formatRecommendedValue(schema.recommendedValue, schema)
  }

  if (schema.defaultValue !== undefined) {
    return formatRecommendedValue(schema.defaultValue, schema)
  }

  const placeholder = normalizeText(schema?.componentProps?.placeholder)
  if (placeholder) {
    if (placeholder === '可多选') {
      return '按需多选'
    }

    if (placeholder.startsWith('点击选择')) {
      return '按需选择'
    }

    if (placeholder === '留空使用默认') {
      return '留空使用默认'
    }

    const exampleMatch = placeholder.match(/^例如[:：]?\s*(.+)$/)
    if (exampleMatch?.[1]) {
      return normalizeText(exampleMatch[1])
    }
  }

  if (schema.component === 'Switch') {
    return '按需开关'
  }

  if (schema.component === 'InputPassword') {
    return '按需填写'
  }

  if (schema.component === 'GSelectGroup' || schema.component === 'GSelectFriend') {
    return '按需选择'
  }

  if (schema.component === 'GSubForm') {
    return ''
  }

  if (schema.component === 'InputTextArea') {
    return '保持默认模板'
  }

  if (['Input', 'InputNumber', 'Select', 'RadioGroup'].includes(schema.component)) {
    return '按需配置'
  }

  return ''
}

function buildDescription(schema = {}) {
  const label = normalizeText(schema.label || schema.field || '')
  if (!label) {
    return ''
  }

  if (schema.runtimeOnly || schema.componentProps?.disabled) {
    return '仅供锅巴面板显示或联动使用，由插件自动维护，不会作为可编辑配置保存。'
  }

  if (LABEL_HELP[label]) {
    return LABEL_HELP[label]
  }

  if (schema.component === 'Switch' || /启用|开启|开关|调试/.test(label)) {
    return `控制「${label}」是否生效。关闭后相关处理不会执行；保存后影响后续任务。`
  }

  if (schema.component === 'InputPassword') {
    return `填写「${label}」，只会用于对应服务的请求认证。面板会隐藏内容，请妥善保管。`
  }

  if (schema.component === 'InputNumber') {
    return `设置「${label}」的数值范围或阈值。仅会保存面板允许范围内的值，并影响后续处理。`
  }

  if (schema.component === 'Select' || schema.component === 'RadioGroup') {
    return `选择「${label}」的处理方式。不同选项会影响后续请求或渲染结果。`
  }

  if (schema.component === 'InputTextArea') {
    return `编辑「${label}」的文本内容。建议保留默认结构、占位符和输出格式，避免影响解析。`
  }

  if (schema.component === 'GSelectGroup' || schema.component === 'GSelectFriend') {
    return `选择「${label}」的目标范围。留空时是否作用于全部目标，以当前字段的占位提示和功能规则为准。`
  }

  return `配置「${label}」的行为。保存后会用于后续任务，不会回溯修改已经完成的结果。`
}

function appendRecommendedHelpMessage(helpText = '', recommendedValue = '') {
  const help = normalizeText(helpText)
  const recommended = normalizeText(recommendedValue)
  if (!recommended) {
    return help
  }

  if (help.includes('推荐值：')) {
    return help
  }

  return help ? `${help}\n推荐值：${recommended}` : `推荐值：${recommended}`
}

function enhanceFieldHelp(schema = {}, recommendationMap = {}) {
  if (!schema?.field) {
    return schema
  }

  const description = normalizeText(schema.bottomHelpMessage) || buildDescription(schema)
  const recommended = deriveRecommendedValue(schema, recommendationMap)
  const bottomHelpMessage = appendRecommendedHelpMessage(description, recommended)

  return {
    ...schema,
    bottomHelpMessage
  }
}

export function enhanceSchemas(items = [], options = {}) {
  const recommendationMap = options.recommendationMap || {}

  return items.map(item => {
    if (!item || typeof item !== 'object') {
      return item
    }

    let next = { ...item }
    if (next.componentProps && Array.isArray(next.componentProps.schemas)) {
      next = {
        ...next,
        componentProps: {
          ...next.componentProps,
          schemas: enhanceSchemas(next.componentProps.schemas, options)
        }
      }
    }

    return enhanceFieldHelp(next, recommendationMap)
  })
}
