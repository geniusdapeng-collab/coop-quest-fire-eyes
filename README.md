# 小鸡下蛋之火眼金睛

**Coop Quest: Fire Eyes · Generative** 是一款生成式消费养成游戏：先让玩家丝滑、爽快地买买买，再在主动结束时，用一笔笔可核对的账单制造终局 Surprise。

当前版本：**v0.3.4，商品化提问与双角色对话版**。

> **先痛快买，再慢慢算。** 点击快捷购买和语音说“买”可以下单，自由文字用于多角色讨论；AI 与本地无限生成双模式并行，没有密钥时也能完整玩通。

![小鸡守护钱袋，与消费恶龙搏斗](public/products/splash-dragon.webp)

## v0.3.4 商品化提问与双角色对话

- 快捷问题按商品属性生成：风衣关注版型与保暖，咖啡机关注清洁与耗材，课程关注时间投入，食品关注份量与口味；价格、运费、附加项、订阅和分期也会进入提问。
- 页面自由文字一律打开角色讨论，不再直接跳转下单；只有明确点击购买按钮或语音说“买”才执行购买。
- 每次提问由两位不同 ORCA 人格并行回答，在底部对话窗中展示用户原话、人格标签、两种立场，并支持连续追问、点名角色和整组重试。
- 两位角色使用各自人格与情绪音色顺序播报，等待回答时不会重播旧场景台词。
- 角色回复保存增加 revision 冲突重试：预生成先写入时，使用已生成的同一组答案重试，不重复调用模型，也不丢失回答。

## v0.3.2 真实交互修复清单

- 移动端商品主视觉改为正常文档流，保留约三分之一屏独立商品图，不再被绝对定位控件完全遮挡。
- 全部快捷回复携带当前商品名，普通文字默认进入角色对话，只有明确购买指令才下单。
- 庆祝 TTS 改由小鸡或闺蜜播报，避免连击后误切恶龙音色；自然语音在生成阶段预热，并在起播时确认。
- 新增预览安装流程 `postinstall`，自动检查并安装 `edge-tts`，不再依赖手动配置 Python 环境。
- 副本持久化改为数据库优先、内存兜底；远端数据库超时不再阻断开局，内存也执行 revision 并发校验。
- AI 场景与角色回复均有超时降级，购买和预生成独立发送，避免模型或数据库波动拖住主流程。

## v0.3.1 体验修复清单

- 商品图真正铺满应用底层，不再只是顶部小条；桌面和手机都使用全屏背景。
- 快捷回复包含当前商品名，疑问句先回答，明确行动句才下单，避免“怎么报名”被误当成购买。
- 角色回复改为可靠文本生成，商品与价格继续由程序约束，避免结构化回复失败掩盖 AI 内容。
- 购买与 AI 预生成请求解耦，购买不再等待慢速生成。
- 每章按商品 ID 轮换独立 cue，不再只按视觉类型复用音效。
- TTS 在场景生成阶段预热，优先播放自然音色，播放状态改为确认真实起播而不是整段结束。
- AI 场景和角色回复均增加超时降级，避免模型异常时无限等待。

## 这版完整实现了什么

### 先爽后痛的消费过山车

- 全屏商品、具体生活想象、默认附加奖励、快乐连击和即时赞美。
- 下单不等待模型，点击后立即生成本地订单、动画和反馈。
- 后续 2 个场景始终预生成，模型慢或失败不会阻断购买。
- 现金用完后可以模拟使用信用，继续消费，直到玩家主动结束。
- 商品价格从日常小物逐步升级到体验、大件和夸张人生套餐。
- 终局逐笔显示已支付、剩余承诺、信用使用和总承诺，并换算工资年数。

### AI 与本地双模式无限生成

- `seed + chapter` 决定场景，支持同 seed 复现和不同 seed 生成不同副本。
- 开局批量生成连续三章，AI 不再只是后台装饰；后续章节继续批量预生成。
- LangGraph.js 执行“设计 → 校验 → 角色 → 提交”的导演流程。
- AI SDK 使用结构化 `SceneSpec`，模型不能直接写余额、执行代码或调用真实支付。
- 商品、价格、附加项、会员费、分期、角色和台词可以持续生成。
- ORCA BigFive 人格会影响角色措辞、情绪和接话方式；可直接点名老丈人、丈母娘、闺蜜、小鸡和恶龙。
- 最新回复在独立角色对话窗中逐字出现并顺序播报；商品化快捷问题随场景与对话轮次变化。
- “ORCA 角色幕后”展示人格原型、五维特质、角色目标和当前情绪。
- 真实模型不可用、输出为空、结构不合格、包含真实品牌或业务校验失败时，自动回退到本地无限场景。
- 连续 100 章下单测试保证生成与账务一致。

### 一二十种角色人格

`contracts/personas.ts` 目前包含 18 种人格卡：小鸡、恶龙、老丈人、丈母娘、闺蜜、鸡贼商家、直播主播、满减策划师、分期导购、会员客服、拼团团长、盲盒机、测评顾问、银行账单君、温柔售后、透明商店老板、愿望管家和复盘记者。

每张卡包含：

- BigFive 五维人格。
- 角色目标、说话风格和关系。
- 音高、语速、音量。
- 允许执行的角色动作。

每个场景只让最合适的一两个角色开口，避免二十个 Agent 串行拖慢游戏。

### 点击、打字和语音统一交互

- 点击“就它了”直接购买。
- 页面自由文字只发起双角色讨论，不自动购买；快捷购买按钮和语音指令仍映射到同一订单引擎。
- 浏览器语音识别与点击购买共用订单规则；文字提问、连续追问与角色点名共用多角色对话协议。
- 两位角色回复由 AI 并行生成；单角色空回复使用独立兜底并明确标识，支持用户主动整组重试。
- 优先通过 `edge-tts` 生成自然神经音色，按人格与情绪调整音高、语速和音量；本地 sherpa-onnx VITS 作为降级，Web Speech 作为最后兜底。
- 台词逐字显示与语音同步播放，支持开心、严厉、尖锐、柔和、兴奋、鸡贼和平静等情绪。
- 未安装语音模型或浏览器不支持时，只回退到当前文字，不播放其他场景的旧录音。

### 可核对的终局 Surprise

```text
总承诺 = 已支付金额 + 剩余分期 + 未来订阅义务

工资年数 = 总承诺 ÷（设定月薪 × 12）
可支配收入年数 = 总承诺 ÷（设定月薪 × 35% × 12）
```

- 不把未建模利息算进去，不冒充贷款报价。
- 同时展示名义工资和可支配收入两种口径。
- 历史记录可逐笔追回商品、点击／打字／语音下单、会员续费和分期扣款。
- 结束后可以继续逛，账单继续累积，也可以开新副本。

## 沉浸式视觉与角色呈现

- 会员、咖啡、课程、测评、保温杯、外套、收纳和演出等 8 类视觉，每类 3 套全屏摄影图，随场景轮换。
- 商品价格、附加项、角色和下单按钮使用半透明“塑料卡片”，保留背景图的想象空间。
- 最新对话以底部角色对话窗呈现，展示两位角色、ORCA 人格标签、逐字回答和连续追问输入框。
- “ORCA 角色幕后”可展开查看五维人格，不再只有固定头像和固定台词。

## ORCA 与开源选型结论

| 项目 | 在本项目中的位置 | License 与说明 |
| --- | --- | --- |
| [Airoura/OrcaText](https://github.com/Airoura/OrcaText) | BigFive 人格卡的研究参考 | Apache-2.0；是人格训练研究，不是现成的多角色游戏运行时。 |
| [OpenChara/OpenCharaAgent](https://github.com/OpenChara/OpenCharaAgent) | 持久角色卡与记忆格式参考 | Apache-2.0；本版未嵌入其 Beta 运行时。 |
| [langchain-ai/langgraphjs](https://github.com/langchain-ai/langgraphjs) | 场景导演、校验和生成状态机 | MIT，当前持续维护。 |
| [vercel/ai](https://github.com/vercel/ai) | 模型接口与结构化输出 | Apache-2.0，项目使用平台固定版本。 |
| [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | 本地动态中文 TTS | Apache-2.0，原生模块随生产包外置。 |
| [crewAIInc/crewAI](https://github.com/crewAIInc/crewAI) | 多角色编排备选 | MIT；本版更需要明确的订单状态机，因此选 LangGraph.js。 |
| [stablyai/orca](https://github.com/stablyai/orca) | 无 | 是编程 Agent 工作台，不是消费角色游戏引擎，未采用。 |

## 技术架构

```text
React / Three.js 商城、角色和语音交互
                  │
                  ▼
       Hono + tRPC 全栈接口
                  │
       ┌──────────┴──────────┐
       ▼                     ▼
确定性订单引擎          LangGraph 场景导演
现金、信用、分期        AI 生成 / 本地生成
订阅、工资年数          结构、品牌与业务校验
       │                     │
       ▼                     ▼
MySQL 修订号检查点      sherpa-onnx 中文 WAV
旧任务不能覆盖新单      动态角色语音
```

### 关键边界

- **模型不记账**：`basePrice`、附加项、信用、分期、订阅和终局都由 `order-engine.ts` 计算。
- **模型不执行代码**：只返回 Zod 校验过的 JSON，不生成可执行 HTML、脚本或工具调用。
- **旧预生成不能覆盖新订单**：数据库通过 `revision` 比较后写入。过期预生成被丢弃，购买写入冲突则从最新副本重放。
- **AI 不阻塞购买**：购买使用本地同步规则；AI 只负责预生成和角色回复。
- **密钥不出服务端**：模型网关凭据只从后端环境读取，浏览器永远接触不到。

## 数据协议

`contracts/generative.ts` 定义：

- `SceneSpec`：商品、视觉、价格、附加项、未来费用、角色和生成模式。
- `RunState`：修订号、章节、现金、信用、订单、未来费用、队列和反馈。
- `RunIntent`：点击／文字／语音对应的购买、换批、聊天、结束和继续。
- `FinalSummary`：已支付、剩余承诺、总承诺、信用使用和工资年数。

`db/schema.ts` 中的 `fire_runs` 保存完整模拟副本和 `revision`，不保存真实财务信息。数据库暂时不可用时，当前副本会在服务进程内存中继续运行；进程重启后内存副本不保证恢复，数据库恢复后会优先使用数据库记录。

## 本地运行

### 环境

- Node.js 20.19+。
- MySQL／TiDB 兼容数据库。
- 可选：sherpa-onnx 中文 TTS 模型，用于离线动态配音。

### 启动

```bash
git clone https://github.com/geniusdapeng-collab/coop-quest-fire-eyes.git
cd coop-quest-fire-eyes
npm ci
npm run db:push
npm run dev
```

开发地址：`http://localhost:3000`。

已有旧版本数据库时使用迁移：

```bash
npm run db:migrate
```

`db/migrations/` 中的迁移只追加修订号列，不需要删除表或历史副本。

## AI 配置

平台部署环境自动注入：

- `KIMI_AGENTGW_API_KEY`
- `KIMI_AGENTGW_BASE_URL`
- `APP_ID`

项目使用平台固定的 `ai@6.0.290` 和 `@ai-sdk/openai-compatible@2.0.78`。可用模型通过 `listModels()` 在运行时选择，不硬编码模型 ID。

如果需要使用独立的 OpenAI 兼容服务，可在服务端 `.env` 配置，key 不进入前端或仓库：

```bash
OPENAI_COMPATIBLE_API_KEY=your-server-side-key
OPENAI_COMPATIBLE_BASE_URL=https://api.example.com/v1
OPENAI_COMPATIBLE_MODEL=your-preferred-model
```

存在独立配置时优先走独立接口，否则使用平台网关。

验证真实模型链路：

```bash
npx tsx -r dotenv/config scripts/check-ai.ts
```

该检查覆盖模型清单、流式文本、结构化对象和 `X-Kimi-App-Id` 归因头。没有配置时，游戏自动进入本地无限生成，不显示原始堆栈。

## 动态情绪语音

语音分三级：

1. **`edge-tts` 自然神经音色**：默认优先，按人格与情绪动态生成 MP3，依赖 `scripts/requirements-audio.txt`。
2. **sherpa-onnx 本地 VITS**：没有 Edge 服务时使用，生成中文 WAV。
3. **Web Speech**：最后的当前文字兜底，不播放旧场景录音。

`sherpa-onnx` 模型权重**不提交到仓库**，需要单独下载。运行时会检查 `SHERPA_ONNX_ZH_LL_DIR`；未安装则尝试前一级或最后兜底。

```bash
mkdir -p models
curl -fL https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-vits-zh-ll.tar.bz2 -o /tmp/sherpa-onnx-vits-zh-ll.tar.bz2
tar -xjf /tmp/sherpa-onnx-vits-zh-ll.tar.bz2 -C models
export SHERPA_ONNX_ZH_LL_DIR=models/sherpa-onnx-vits-zh-ll
npm run dev
```

也可设置绝对路径：

```bash
export SHERPA_ONNX_ZH_LL_DIR=/absolute/path/to/sherpa-onnx-vits-zh-ll
```

`models/` 已被 `.gitignore` 排除。生产包包含原生 `sherpa-onnx-node` 与所需共享库，不需要完整 `node_modules`。模型文件本身仍需按上节单独部署。

## Docker 部署

```bash
docker build -t coop-quest-fire-eyes .
docker run --rm -p 3000:3000 --env-file .env coop-quest-fire-eyes
```

镜像使用 Debian Bookworm 以兼容原生语音共享库。若使用离线 TTS，请把模型挂载进去：

```bash
docker run --rm -p 3000:3000 --env-file .env \
  -v "$(pwd)/models:/app/models" \
  coop-quest-fire-eyes
```

`models/` 不会被打包进镜像，未挂载时回退到当前文字的 Web Speech。

## 测试与验收

```bash
npm run check
npm test
npm run build
```

当前 **61 项 Vitest 测试**覆盖：

- 同 seed 复现与不同 seed 差异。
- 点击、文字、语音订单一致性。
- 现金、信用、订阅、分期和终局公式。
- 连续 100 章生成与账务一致。
- 真实品牌与非法费用校验。
- 商品属性提问、角色分工、语义配图与文字意图边界。
- 原版本保留的余额、分支、商品和音频规则。

完整浏览器验收需要先启动服务：

```bash
npm run dev
# 或生产模式：npm start
xvfb-run -a -s "-screen 0 1440x900x24" npm run verify:generative
```

覆盖：

- 快速连续下单与快乐连击。
- 真实 AI 场景进入副本。
- 页面文字输入立即弹出双角色对话、连续追问、角色点名与主动重试。
- 输入“买”仍停留在讨论页，只有明确购买按钮才下单；模拟语音识别保留语音下单。
- 音频 Range 请求与真实 BGM／cue 播放。
- 浏览器实际播放服务端合成 MP3／WAV。
- 订阅到期扣款、终局、继续消费和重新开局。
- 桌面与移动布局、控制台错误和 404。

生产构建：

```bash
npm run build
npm start
```

`dist/` 包含前端、服务端 bundle 和原生语音依赖；已在没有完整 `node_modules` 的目录中验证启动。

## 当前边界与诚实说明

- 当前是全栈模拟游戏，不接真实账户、支付、贷款、广告跳转或真实商户。
- AI 场景会因模型与 seed 不同而变化，上线前仍需内容审核和抽样评估。
- 浏览器语音识别依赖其原生实现；本版没有把离线 STT 模型纳入仓库。
- 离线 TTS 已实测，但模型权重需单独下载，未安装时不是“离线模型已部署”的假象。
- 本版不是电话式全双工，主要使用按钮、文字输入和按住说话／点击说话。
- 预生成、模型调用和 TTS 都可能产生服务端费用或资源消耗，不能宣称免费。

## 参与贡献

优先改进：

- 新消费场景、角色人格与爽感动效。
- 生成稳定性、场景去重、成本控制与可复现评测。
- 手机端可访问性、语音识别、动态配音和错误降级。
- 订单、并发修订号、长副本性能与迁移兼容。

提交前请运行完整测试和 `verify:generative`。不要把真实财务数据、模型密钥或模型权重提交到仓库。

## 开源许可

原创内容采用 [MIT License](LICENSE)。第三方依赖、字体、图像、预生成音频、语音引擎和模型权重的来源及注意事项见 [CREDITS.md](