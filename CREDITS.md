# 素材与许可记录

## 生成图像

以下图像均在本会话中通过图像生成能力生成，并进行了裁切与压缩：

- `public/products/upgrade.webp`：升级套餐商业摄影图。
- `public/products/stand.webp`：手机支架生活方式图。
- `public/products/concert.webp`：演出票与现场氛围图。
- `public/products/storage.webp`：收纳空间图。
- `public/products/coat.webp`：冬季外套时尚图。
- `public/products/cup.webp`：保温杯生活方式图。
- `public/products/splash-dragon.webp`：西方喷火恶龙与紧抱钱袋的小鸡；小鸡带少量焦羽和擦伤，开屏使用大战后守护钱袋的非血腥表现。
- `public/products/food-noodles.webp`、`food-curry.webp`、`food-burger.webp`、`food-bbq.webp`、`food-hotpot.webp`、`food-taro.webp`：用于 15 次“一口升级”的具象食物商业摄影图。
- `public/products/fire-membership.webp`、`fire-coffee.webp`、`fire-course.webp`、`fire-quiz.webp`：分别为《火眼金睛》的会员试用、咖啡机分期、课程日历与人格测评场景生成，并进行了底部标识裁切与 WebP 压缩。
- `public/products/fire-*-v2.webp`、`fire-*-v3.webp`：会员、咖啡、课程、测评、保温杯、外套、收纳和演出等 8 类视觉的第二、第三套生成摄影图，用于场景轮换与全屏沉浸背景。
- `public/products/matched/*.webp`：为 31 种商品和服务场景生成的虚构配图，从六套 ImageGen 图集裁切并压缩。包含现制和瓶装饮品、手冲器具、串珠、平底锅、桌面置物架、箱包衣物、出行、护理、写真、演出、课程、电子手册和晚宴等画面。

## 音频素材

- `public/audio/bgm-happy.mp3`、`bgm-sad.mp3`、`bgm-victory.mp3`：本项目生成的程序化合成循环音乐，分别用于欢快消费、凄凉断崖和胜利结算。
- `public/audio/tts/*.mp3`：通过开源项目 `edge-tts` 调用可用神经音色预生成的角色语音，并按角色调整语速、音高与音量。“省钱篇”93 段台词通过显式 `voiceKey` 绑定购买成功、固定支出、跳过、Battle 与清算；《火眼金睛》另有 39 段当前场景配音，均不以关键词猜测场景。当前为原型演示素材；正式商业使用前应按目标发行范围重新确认所选语音服务与输出音频的授权条款。
- `public/audio/cues/products/*.mp3`：本项目生成的 64 套商品专属声音设计，以气泡、音调、和弦、节奏与少量塑形噪声区分食物、饮品、衣物、居家、出行、娱乐、学习与护理；不同商品不复用同一音频文件。同一外套的冷静回访共用同一套 cue。
- `public/audio/cues/roar.mp3`：本项目合成的恶龙低吼。进入断崖时先停止上一段角色语音并播放低吼，再进入 `mother-crash-v3.mp3` 的刻薄清算台词。
- `scripts/export-audio-manifest.mjs`、`scripts/export-fire-audio.mjs`、`scripts/generate-audio-assets.py`：从当前 TypeScript 商品与台词数据重建音频清单和 MP3 的可复现脚本；语音生成依赖见 `scripts/requirements-audio.txt`。
- `edge-tts`：用于动态自然神经音色与角色情绪配音，来源为 [rany2/edge-tts](https://github.com/rany2/edge-tts)，通过 `scripts/edge-tts-worker.py` 在服务端生成 MP3。在线语音服务及其输出音频的正式商业使用范围需另行复核。
- `sherpa-onnx`：用于服务端动态中文语音合成，代码采用 Apache License 2.0，来源于 [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)。生产构建将 `sherpa-onnx-node`、`sherpa-onnx-linux-x64` 及其 `libonnxruntime.so`、`libsherpa-onnx-c-api.so` 一并外置打包。
- `sherpa-onnx-vits-zh-ll`：中文 VITS 模型，来自 [官方 tts-models 发布页](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models)。模型 README 说明由社区基于 VITS-fast-fine-tuning 贡献训练；权重未随仓库发布，正式商业使用前需单独复核其数据与输出音频许可。

图像未使用第三方品牌标识；生成结果边缘的生成标识已通过裁切移除。上述图像不是实际广告主提供的商品图。

## 字体

- 站酷快乐体（ZCOOL KuaiLe）用于游戏标题。字体由 [Google Fonts 官方仓库](https://github.com/google/fonts/tree/main/ofl/zcoolkuaile) 提供，以 WOFF2 收录。许可证见 [OFL-ZCOOLKuaiLe.txt](public/fonts/OFL-ZCOOLKuaiLe.txt)。

### 历史书法素材

- 原始字体：Ma Shan Zheng（马善政毛笔楷书风格资源）。
- 来源包：`@fontsource/ma-shan-zheng@5.3.1`，其上游项目为 `googlefonts/mashanzheng`。
- 许可：SIL Open Font License 1.1；原始许可证随项目保存在 `public/fonts/OFL-MaShanZheng.txt`。
- 本项目的 `CoopBrush-Title.woff2` 为仅包含游戏完整名称所需字符的子集，内部名称改为 `Coop Brush Title`，用于避免与原始字体混淆。
- `FireBrush-Title.ttf` 为《小鸡下蛋之火眼金睛》新标题字符子集，同样来源于 Ma Shan Zheng，并沿用 SIL Open Font License 1.1。

## 推广详情演示

消费选项中的“推广／查看详情”进入内置模拟商品详情页，可继续模拟下单；店铺、价格、库存、优惠与订单均为演示内容，不发生真实支付。当前不代表与任何平台或商家存在商业合作，也不代表平台对游戏内容的认可。正式投放时可再接入经审核的广告主商品页。
