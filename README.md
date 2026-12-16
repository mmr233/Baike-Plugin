<div align="center">

# [mmr233](https://github.com/mmr233)

</div>

## 注意事项

> 请先看完下面内容再使用本插件
> 需要你已经具备正常使用 Yunzai 和修改插件配置的基础能力
> 搜索、总结、语音识别和视频分析需要在 Baike 中配置模型接口
> 默认模板配置里不再附带可直接使用的密钥

如果你连 `config/config/config.json` 和锅巴面板都不想看，那这个插件大概率不适合你。

---

## 功能说明

- 全面适配 [TRSS Yunzai v3.1.3](https://github.com/TimeRainStarSky/Yunzai)
- 兼容 [Miao-Yunzai v3.1.3](https://github.com/yoimiya-kokomi/Miao-Yunzai)
- 支持百科搜索、引用消息总结、图片/视频/语音总结、群聊总结、@成员总结
- 支持锅巴面板配置管理
- 支持帮助 HTML 渲染
- 支持定时群总结

---

## 主要能力

- `搜索xxx` 或 `搜索 xxx` 可直接查询资料；`xxx是谁 / xxx是什么 / xxx是啥` 便捷问法默认关闭，可在锅巴开启
- `总结 + 引用消息` 可统一总结文本、图片、视频、语音、合并转发
- `总结 https://…` 可手动总结公开网页，空格可省略，支持在指定群自动总结独立分享的链接
- 群里直接发送 `总结` 可分析最近群聊
- 群里发送 `总结 @成员` 可只分析指定成员发言
- 群聊总结采用“内容分析 + 人物分析”双路结构化请求，正常仅调用两次；字段缺失时只补修对应部分
- 可选从 Yunzai 根目录 `config/config/other.yaml` 读取纯数字主人 QQ，并接入 Iris-Sign-Plugin 赞助身份，为用户画像增加差异化称呼；关闭功能、未安装 Iris 或读取失败均不影响正常总结
- 搜索可使用搜索模型或独立搜索 API，支持来源整理、显示上限；搜索模型可选合并转发来源截图
- 总结结果支持 `HTML 图片 / 合并转发 / 文本` 三种发送方式并可自动降级
- 自动过滤各接口标记的模型思考内容及常见思考标签，仅展示最终回答；这不会关闭模型思考或减少思考 Token 消耗

---

## 锅巴配置说明

- 搜索模型、总结模型、视频模型、音频模型都能在锅巴里单独配置
- 缓存时长、缓存容量、发送方式、HTML 卡片主题与夜晚时段、来源显示上限和截图数量都能直接调
- 定时群总结支持直接配置每日执行时间、目标群和消息条数
- “总结与媒体 → 群聊总结 → 合并复读消息”默认开启，适用于群聊、群友及定时总结。本地配置为 `chatSummary.repeatCompression`：`enabled` 控制开关，`windowSeconds` 默认 120 秒，`minCount` 默认 3 条（含首条）。
- 从每轮首条起算，窗口内相同的完整纯文字可穿插其他消息。合并时保留首条原文，附结束时间、人数、条数和各人次数；未达到门槛或概览不比原文短时保留原记录。引用、@、表情段、媒体及被截断的文本不参与合并。原始统计、精选消息编号不变。调试日志 `summary.repeat` 记录每份聊天记录减少的字符数，不是模型计费 token 数。
- 锅巴保存后会自动刷新定时任务，无需手动重启
- 运行中的真实配置文件在 `config/config/config.json`
- 仓库中的 `config/default/config.json` 只是模板，不包含可直接使用的密钥

---

## 搜索服务

`搜索关键词` 和 `搜索 关键词` 都可用。默认使用原来的搜索模型，不需要迁移。要改用独立接口：

1. 在锅巴「接口配置 → 搜索服务 → 搜索 API 配置」中打开对应服务，填写它自己的密钥。官方端点可留空；自定义时必须填写可信的完整 HTTPS 端点，插件不会自动补 `/v1` 或 `/search`。
2. 把「搜索来源」切换到该服务，确认总结模型已配置，保存。各家配置独立保留，不读取主接口密钥。切回「搜索模型」即可恢复原有流程。
3. 默认取 5 条，最多 10 条，超时默认 20000 毫秒。独立接口只接收查询词，引用消息等上下文由总结模型理解，可能影响改写后的查询词。结果经去重、摘要截短后再交给总结模型整理，卡片列出来源标题和域名，文字及转发保留链接，不自动访问来源截图。

可选服务：博查 `bocha`、智谱 `zhipu`、Tavily `tavily`、Exa `exa`、Brave Search `brave`、Perplexity Search `perplexity`、SerpApi（Google）`serpapi`、自建 SearXNG `searxng`。SearXNG 须在实例开启 JSON 输出并填写完整地址，如 `http://localhost:8080/search`，密钥可留空。SerpApi 的密钥随查询参数发送，请注意代理访问日志。

本地配置示例（`config/config/config.json` 中的 `webSearch` 字段）：

```json
{
  "webSearch": {
    "provider": "tavily",
    "maxResults": 5,
    "timeoutMs": 20000,
    "providers": [
      { "provider": "tavily", "apiKey": "替换为搜索密钥", "endpoint": "" },
      { "provider": "searxng", "apiKey": "", "endpoint": "http://localhost:8080/search" }
    ]
  }
}
```

独立接口沿用原搜索商品及次数限制。切换来源、端点、密钥或结果数后缓存相互隔离。失败不自动跨服务重试，按现有搜索计费设置处理退款。卡片的 Token 只统计本次模型返回的用量，不包含搜索服务商的单独费用。

## 网页总结

- 在锅巴「网页总结」中设置。手动命令默认开启；**自动总结默认关闭**，开启后只处理群内单独发送的一条纯文本链接，由分享者承担费用。自动总结群列表留空表示所有群，可单独勾选微信公众号、知乎、GitHub、arXiv、少数派、V2EX、China Daily、哔哩哔哩专栏。与 rconsole-plugin 同时安装时，请只启用一方的链接总结。
- 手动命令不限上述站点。只读取标准端口的公开 HTTP(S) 网页或纯文本，拒绝内网、带登录凭证的链接，默认拦截保留地址。正文提取不执行网页脚本，需要登录、验证或 JavaScript 加载的页面可能无法读取。arXiv PDF 链接读取论文摘要。GitHub 仓库首页读取失败时会尝试一次官方 README 接口，不会用 README 替代文件、Issue 或 PR 正文。
- 如果日志出现 `LINK_DNS_FAKE_IP`，仅在运行 Yunzai 的服务器使用可信 Fake-IP 代理时开启「代理 Fake-IP 兼容（仅 HTTPS）」（`linkSummary.proxyFakeIp`，默认关闭）。网页和截图资源优先使用公网地址，没有公网地址时允许 HTTPS 使用 `198.18.0.0/15`，仍校验 TLS 证书。只需要 GitHub 页面和 README 接口时可单独启用旧的「GitHub Fake-IP 兼容」。两个开关都不改变自动总结范围，也不能解决证书错误或 `LINK_HTTP_403`。
- 「网页下载上限」默认 8 MiB，包含 HTML、内联样式和脚本，解压后也会检查；出现 `LINK_TOO_LARGE` 时可调至最多 16 MiB。此项不改变交给模型的正文字数。
- 默认先发送原文字数、预计阅读时长和网页预览，再发总结卡片。截图浏览器会加载公开的跨域样式和图片，并滚动触发懒加载。「截图资源等待」默认 6000 毫秒，旧配置如保留了 1200 毫秒，可手动调高。截图失败时只发文字进度，不影响正文总结。
- 「优先发送一张长图」（`linkSummary.screenshot.preferSingle`）默认开启。单张最高 16000 像素、最多 2000 万像素，超出时尽量少分图；关闭此项或长图截取失败时按「分段截图高度」分图。两种模式均受「最多发送截图张数」限制。网页截图只作预览，不发给模型；图片总结等识图请求仍独立使用「长图自动裁剪」（`fileRequest.longImageAutoSplit`）。
- 复用总结模型，默认最多发送前 16000 字，截断会在卡片上标明。优先引用原消息发送「网页速读」手帐图片，沿用现有日夜主题；渲染或发送明确失败时改发文字。读不到正文不调用模型、不扣费。
- 默认在 Iris-Sign-Plugin 注册独立商品 `baike:link_summary_service`（网页总结服务，初始 3 好感度）。实际价格与折扣以 Iris 商城为准，按商城规则优先使用免费额度（如有）、背包次数，再扣好感度。需使用支持 `payItem` 和 `refundTransaction` 的 Iris 版本；不使用商城时可在锅巴关闭网页总结计费。
- 默认每群每人 24 小时最多 20 次，主人免单。计费开启时普通用户需在群聊中使用。同群同链接并发共用一次生成，缓存时长与容量沿用全局设置。命中缓存免费，生成失败或图文均明确发送失败会申请退回本次消耗，不计入次数。
- 三个服务商品都会在 Iris 交易元数据中记录模型实际返回的输入、输出与总 Token，并在卡片页脚显示本次上下文 Token。默认仍按次计费；若将商城商品改为“按量”、单位填 `Token`，会在模型完成后按实际总 Token 结算。接口未返回完整用量时，按量商品不会扣费或发送结果，避免以猜测值结算。

## 总结风格

- 锅巴「总结与媒体」可选“胡桃 · 短句冷幽默”或中性表达。胡桃风格只借鉴简短、克制、偶有冷幽默的措辞，不扮演角色，也不会改变事实、引用、成员评价标准或 JSON 协议。
- 需要本地自定义时，在 `config/config.json` 设置 `"summaryStyle": "custom"`，并在 `prompt.summaryPersona` 写入简短风格描述；该段预设不通过锅巴传输。
- 从旧版升级时，请在 Yunzai 根目录执行 `pnpm install --filter=baike-plugin` 安装网页解析和地址检查依赖，再重启 Yunzai。

## 安装指南

#### Yunzai 根目录执行命令安装

- GitHub 源
```bash
git clone --depth=1 https://github.com/mmr233/Baike-Plugin.git ./plugins/Baike-Plugin/
```

- 安装依赖
```bash
pnpm install --filter=baike-plugin
```

- 填写你自己的接口配置
```text
plugins/Baike-Plugin/config/config/config.json
```

## 使用说明

> 使用 `#百科帮助` 或 `#百科查询帮助` 获取完整帮助

| 分类 | 示例 |
|------|------|
| 搜索 | `搜索胡桃` `搜索 往生堂` |
| 引用总结 | `总结 + 引用消息` |
| 网页总结 | `总结 https://github.com/mmr233/Baike-Plugin` |
| 媒体总结 | `总结 + 图片/视频/语音` |
| 群聊总结 | `总结` |
| 成员总结 | `总结 @某人` |
| 插件帮助 | `#百科帮助` `#百科查询帮助` |
| 更新 | `#百科更新` `#百科强制更新` `#百科更新日志` |

---

## 目录结构

```text
Baike-Plugin/
├─ apps/                  # 命令入口
├─ model/                 # 配置、服务、锅巴适配
├─ utils/                 # 文本与 HTML 工具
├─ resources/             # 帮助页模板和公共样式
├─ config/                # 默认配置与运行配置
├─ lib/                   # 动态加载器
├─ index.js
├─ guoba.support.js
└─ package.json
```

---

## 免责声明

> 1. 本插件仅供学习交流使用，严禁用于违法或滥用场景
> 2. 搜索与总结结果来自你自行配置的模型接口，结果仅供参考，请自行判断准确性
> 3. 请勿把你自己的 API Key、私有接口地址和运行配置直接公开到公共仓库

---

## 致谢

| Nickname | Contribution |
| -------- | ------------ |
| [TRSS Yunzai](https://github.com/TimeRainStarSky/Yunzai) | TRSS Yunzai 主框架 |
| [Miao-Yunzai](https://github.com/yoimiya-kokomi/Miao-Yunzai) | Miao-Yunzai 兼容参考 |
| [Guoba-Plugin](https://github.com/guoba-yunzai/guoba-plugin) | 锅巴面板支持 |
