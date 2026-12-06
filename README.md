# 台球记分 · 微信小程序

记录打球场次、逐局比分和账单分摊的本机小程序。一期只做 1v1 黑8，数据存本机，不联网。

## 功能范围

- **计分**：每胜一局记 1 分，保留逐局顺序，支持改判、删除、撤销
- **账单**：台费自动算 + 其他消费录入，AA 分摊，记录付款人与结清状态
- **历史**：日历视图（有记录的日期打点）+ 列表视图，场次详情可编辑/删除
- **统计**：次数、时长、支出、胜率，按本月/近三月/全年切换，含对手与球厅维度
- **管理**：球友、球厅（分时计价）、本地数据备份恢复
- **主题**：夜场绿（深色）/ 晴空蓝（亮色），CSS 变量驱动

## 运行方式

原生微信小程序，无构建步骤、无第三方依赖。

1. 用微信开发者工具「导入项目」，目录选 **`billiard-score/`**（`project.config.json` 在这一层）
2. AppID 可用测试号，或填自己的
3. 直接编译预览

## 目录结构

```
billiard-score/
├── app.js / app.json / app.wxss     入口、页面注册、全局样式与主题变量
├── pages/
│   ├── index/            首页：最近场次、快捷入口、待结清汇总
│   ├── session-new/      新建场次：日期、起止时间、球厅、对手、预估台费
│   ├── score/            计分板：逐局记录
│   ├── bill/             账单：台费、其他消费、AA 分摊
│   ├── session-detail/   场次详情：比分顺序、账单明细、结算
│   ├── history/          历史：日历 + 列表
│   ├── stats/            统计
│   ├── profile/          我的：主题切换、入口聚合
│   ├── player-list/      球友管理
│   ├── venue-list/       球厅管理（含分时计价配置）
│   └── backup/           备份恢复
└── utils/
    ├── store.js          数据层：读写本地存储 + 全部业务计算
    ├── theme.js          主题：读写、系统栏同步、Page 包装
    └── ui.js             统一 showModal 封装

tests/                    Node 环境下的自测脚本（不进小程序包）
```

## 数据存储

- 全部数据在 `wx.getStorageSync('billiard_score_data_v1')`，一个 JSON
- 主题在 `wx.getStorageSync('billiard_theme')`，值为 `dark` / `light`
- `loadData()` 会对旧数据做规范化（补默认字段），所以模型加字段不需要写迁移脚本
- 结构：`{ version, players[], venues[], sessions[], settings{} }`
  - `sessions[].games[]` 逐局记录，`seq` 为顺序号
  - `sessions[].bill` 账单，`splits[]` 为分摊明细

## 台费计价规则

`store.calcTableFee(venue, date, startTime, endTime)` 是唯一入口，新建场次页和账单页都调它。

球厅支持三层配置，可组合：

| 维度 | 字段 | 说明 |
|---|---|---|
| 统一价 | `defaultHourlyRate` | 所有天同一个白天价 |
| 按周几 | `weekdayRates[7]` | 索引 0=周一，`null` 表示退回统一价 |
| 白天/夜间 | `nightRate` + `nightRates[7]` | 夜间起算时间 `nightStart`，如 `20:00` |

- **夜间时段** = `nightStart` 起到次日 `08:00`（`NIGHT_END_MINUTES` 常量），不用单独配结束时间
- **按周几 + 昼夜** 时，每天各有白天价和夜间价：`weekdayRates[i]` + `nightRates[i]`
- 某个价格填 0 视为该天不设该时段价，回退到纯白天价
- **跨时段自动分段**：一场跨过 `nightStart` 就拆成两段，各段分别向上取整到 0.5 小时，再各乘各的价相加
- 例：白天 30、夜间 40、`nightStart` 20:00，19:00–22:00 → `1h×30 + 2h×40 = 110`
- 用户在账单页仍可手动改台费金额，以手动值为准

## 自测脚本

不需要装依赖，Node 直接跑（`wx` 对象在脚本里 mock）：

```bash
node tests/night-rate.js        # 分时计价：分段、跨零点、按周几×昼夜、取整
node tests/venue-weekly-night.js # 球厅表单：保存/回填/校验
node tests/venue-toggle.js      # 昼夜开关交互
node tests/venue-night.js       # 统一价模式的夜间价
node tests/bill-night.js        # 账单页默认台费与明细文案
node tests/session-night.js     # 新建场次页提示
node tests/probe.js             # 11 个页面加载 + 交互链路回归（49 项）
```

`probe.js` 里有一条已知提示项：`19:00-09:00` 会被算成跨夜 14 小时。这是跨夜逻辑的固有行为，提交时已有「超过 12 小时」的拦截，不影响正常使用。

## 踩过的坑（改代码前先看）

- **WXML 不支持嵌套三元表达式**，带括号的会编译失败导致整页白屏。复杂判断在 JS 里预算好再 setData
- **预览环境不完整支持原生组件**：`<switch>` 的 change 不触发、`wx.showActionSheet` 不存在。开关一律用 `view + bindtap` 自绘
- **tabBar 页面 `onShow` 里不要调** `setTabBarStyle` / `setBackgroundColor` / `setNavigationBarColor`，真机上会干扰 tab 切换导致页面打不开。系统栏只在 `App.onLaunch` 和主题切换时设置
- **每个页面都要有同名 `.json`**，缺失会在真机加载异常
- **不用 flex `gap`**，旧 webview 不认，用 margin
- 按钮文字偏下：全局 `button` 用 flex 居中，并清掉 `line-height`

## 后续可做

- 按时段浮动（如早场特价、包时段一口价）
- 多人场次（现在固定 1v1）
- 云同步（一期刻意不做）
