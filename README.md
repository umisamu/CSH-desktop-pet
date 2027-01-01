# CSH娘桌宠（Windows 桌面宠物，Electron）

一只蓝发 Q 版的桌面小人，常驻桌面。透明无边框窗口，不吃性能。

**三套皮肤可切换**：

- **Live2D（默认）**：CSH娘 Live2D 模型实时渲染（pixi.js + pixi-live2d-display / Cubism 4），自带呼吸、眨眼、待机动作与 4 个表情（开心 / 惊讶 / 俏皮眨眼 / 慵懒微闭）
- **全身动作（新）**：十二宫格全身立绘（站立 / 走路 / 奔跑 / 开心跳 / 挥手 / 坐姿 / 趴睡 / 加油 / 委屈 / 思考 / 用电脑 / 慌张）
- **半身表情（原）**：最初那 9 张半身表情素材，完整保留

---

> **注意**：本形象遵守 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 协议，不允许商用，可以进行二次创作。
> * 最终解释权归 [ClassSoftwareHub](https://github.com/c1201y/ClassSoftwareHub) 所有
> * 形象设计 by @林竹海寒
>
> CSH娘形象  © 2026 by 林竹海寒 is licensed under CC BY-NC-SA 4.0. To view a copy of this license, visit https://creativecommons.org/licenses/by-nc-sa/4.0/

---

## 效果预览

**新皮肤 · Live2D 模型**（待机 / 睡着）：

![Live2D 待机](docs/preview-live2d.png) ![Live2D 睡着](docs/preview-live2d-sleep.png)

**全身动作皮肤 · 十二宫格**（截图来自真实 Electron 渲染，小字为触发场景）：

![新皮肤十二宫格](docs/preview-emotes-full.png)

**新皮肤 · 桌面效果**（右边贴底站立在任务栏上沿；左边是拖到半空时的悬浮渐隐）：

![新皮肤桌面效果](docs/preview-desktop-full.png)

**新皮肤 · 演示**（随机表演 → 摸头 → 番茄钟胶囊）：

![新皮肤演示](docs/preview-demo-full.gif)

**原皮肤 · 半身表情九宫格**：

![原皮肤九宫格](docs/preview-emotes.png)

**原皮肤 · 桌面效果**：

![原皮肤桌面效果](docs/preview-desktop.png)

**原皮肤 · 演示**（待机 → 单击 → 双击 → 睡着 → 叫醒 → 悬浮 + 奶茶）：

![原皮肤演示](docs/preview-demo.gif)

> 预览图由 `test/preview.js` / `test/preview-full.js` + `scripts/make_preview.py`、`test/animate.js` / `test/animate-features.js` + `scripts/make_gif.py` 生成，可重新生成。

---

## 一、直接使用（Windows x64）

### 方式 A：安装器（推荐）

1. 运行 **`CSH-desktop-pet-setup-<版本>.exe`**（Inno Setup 安装器，可选安装目录、自动创建桌面与开始菜单快捷方式）。
2. 第一次运行 Windows SmartScreen 可能提示「已保护你的电脑」（安装器未做代码签名）：
   点「更多信息」→「仍要运行」即可。
3. 卸载：Windows 设置 →「应用」→「CSH娘桌宠」→ 卸载，或开始菜单里的卸载快捷方式。卸载默认保留配置（`%APPDATA%\CSH娘桌宠`），需要彻底清理可手动删除该目录。
4. 安装时若提示需要管理员权限：本安装器默认按当前用户安装（per-user，无需管理员）。

### 方式 B：免安装 zip

1. 解压 `CSH-desktop-pet-win32-x64-<版本>.zip` 到任意文件夹（如 `D:\CSH娘桌宠\`）。
2. 双击 **`CSH娘桌宠.exe`**（同样可能遇到 SmartScreen，点「更多信息」→「仍要运行」）。
3. 想卸载：先在托盘菜单点「退出桌宠」，再删掉整个文件夹。

> 不要单独把 exe 拎出来，它旁边的 `resources/`、`locales/`、`*.dll` 都是运行必需。

---

## 二、和桌宠互动

| 操作 | 反应 |
| --- | --- |
| **单击** 角色身体 | 随机反应：害羞 / 吓一跳 / 生气 / 开心 / 喝奶茶（Live2D 对应：俏皮眨眼 / 惊讶 / 惊讶 / 开心 / 开心；全身皮肤对应：挥手 / 慌张 / 委屈 / 开心跳 / 用电脑），并冒一句台词 |
| **单击** 角色头部 | **摸头** → 害羞或开心，说摸头专属台词 |
| **双击** 角色 | 兴奋（跳一下） |
| **鼠标停在角色上** 1.4 秒 | 偶尔走过来偷看 / 害羞（30 秒冷却一次） |
| **按住拖动** | 拎起来（慌张 / 惊讶表情 + 晃悠），松手后落地 |
| 松手位置靠近**屏幕底边** | 自动贴底站立（下半身被屏幕边缘裁掉，最自然的「从桌面边缘冒出来」） |
| 松手位置靠近**左右边缘** | 自动靠边吸附 |
| 拖到**半空** | 底部自动渐变融出，不会出现一条硬切口 |
| **什么都不做 90 秒** | 抱着团子睡着（Live2D：慵懒微闭；全身皮肤：趴着睡）；点一下叫醒 |
| **平时** | 每 20~35 秒自己换个动作；偶尔自言自语；深夜/早上/饭点会说对应的话 |
| **托盘图标** 单击 | 显示 / 隐藏桌宠 |
| **托盘图标** 双击 | 把桌宠叫回屏幕右下角并贴底 |
| **Alt+F4** | 只是收起到托盘（不会退出），托盘菜单里才有「退出桌宠」 |

**右键菜单**（角色上或托盘）：说句话 / AI 对话… / 换个表情 ▸ / 随机表演 / 喂奶茶 🧋 / 玩石头剪刀布 / 皮肤 ▸ / 大小 ▸ / 气泡主题 ▸ / 番茄钟 ▸ / 定时提醒 ▸ / 视线跟随鼠标 / 自由漫游 / 语音朗读 / 语音语速 ▸ / 回到屏幕底部 / 始终置顶 / 开机自启 / 说话气泡 / 全局快捷键 / 检查更新 / 注意事项 / 关于 / 退出桌宠

- **Live2D 视线跟随鼠标**（默认开）：桌宠的眼睛和头部会跟着鼠标指针转动（用 `screen.getCursorScreenPoint()` 全局轮询，鼠标在窗口外也生效）；可用左上角 HUD 的 👀/🙈 按钮或右键菜单「视线跟随鼠标」开关，睡着时不跟随。

**窗口左上角**还有一条常驻小 HUD：`🔇/🔊` 语音朗读开关按钮 + `👀/🙈` 视线跟随鼠标开关按钮 + `Lv.N ▮▮▯` 好感度条（平时半透明，鼠标移上去变清晰，可点击）。

额外特性：

- **透明区域不挡鼠标**：只有角色身体（逐像素判断 alpha）和对话气泡、番茄钟胶囊会接收鼠标，旁边透明的地方点下去直接穿透到下面的窗口。
- **多显示器安全**：拔显示器、改分辨率、换任务栏位置后，桌宠会被拉回可见区域；不会跑出屏幕。
- 窗口位置、大小、皮肤、置顶、自启、气泡、报时、护眼、快捷键等开关都会记在
  `%APPDATA%\CSH娘桌宠\pet-config.json`。

---

## 三、皮肤（三套素材）

右键菜单 → **皮肤** → 「Live2D（CSH娘）」/「全身动作（新）」/「半身表情（原）」，切换立即生效，并记在配置里。

- **Live2D（默认）**：`src/assets/live2d/csh/` —— CSH 的 Live2D（Cubism 4）模型（新版模型）：`csh.model3.json` + `csh.moc3` + 贴图 + 物理 + 待机动作 + 4 个表情。
  - 运行时：`src/vendor/pixi.min.js`（PixiJS 6.5.10）、`src/vendor/live2dcubismcore.min.js`（Live2D Cubism Core 5.1）、`src/vendor/pixi-live2d-display.min.js`（pixi-live2d-display 0.4.0 cubism4 构建）。
  - 模型资源通过自定义 `pet://` 协议本地读取（不联网）；画布透明、可拖动 / 翻转 / 晃动，透明处仍然鼠标穿透（对 WebGL 画布做透明度采样命中）。
  - 语义角色 → 表情映射：开心/兴奋/挥手/喝奶茶 → 开心；害羞/偷看 → 俏皮眨眼；惊讶/慌张/生气 → 惊讶；睡觉/委屈 → 慵懒微闭；其余角色回到中性表情（呼吸 + 眨眼 + 待机动作照常播放）。
  - 显卡驱动不支持 WebGL 时会在本次会话自动退回「全身动作」静态皮肤，不会变成隐形桌宠。
- 全身动作皮肤：`src/assets/full/emote1..12.png` —— 十二宫格全身动作，从 4×3 白底拼图处理而来（自动去白底、抠出 12 个动作、装饰符号跟着各自的动作走）。
- 半身表情皮肤：`src/assets/emote1..9.png` —— 最初的 9 张半身表情，未改动。

三套皮肤共用同一套交互逻辑（点击 / 双击 / 摸头 / 悬停 / 拖动 / 番茄钟 / 报时…），只是角色画面与动作不同。

> Live2D 相关许可：CSH娘模型沿用上方 CC BY-NC-SA 4.0（不可商用，二次创作需署名并以相同方式共享）；PixiJS 与 pixi-live2d-display 为 MIT；`live2dcubismcore.min.js` 为 Live2D 公司专有组件，随 Live2D Cubism SDK for Web 分发，需遵守 [Live2D Proprietary Software License](https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html)（本项目的非商用分发属于其允许范围）。

---

## 四、实用小功能（v1.1 新增）

### 番茄钟

右键菜单 → **番茄钟** → 「开始专注（25 分钟）」/「开始休息（5 分钟）」/「停止番茄钟」。

- 运行时窗口顶部出现小胶囊：`专注 25:00`（红色） / `休息 05:00`（绿色），每秒更新。
- 专注结束后：桌宠跳起来说一句 + 系统通知 + **自动开始 5 分钟休息**。
- 休息结束后：桌宠提醒你回来开始下一轮，胶囊消失。
- 时长可在 `%APPDATA%\CSH娘桌宠\pet-config.json` 里改 `focusMin` / `breakMin`（分钟，支持小数）。

### 整点报时 / 护眼提醒

右键菜单 → **定时提醒**：

- **整点报时**（默认开）：每到整点，桌宠报时一次，如「叮咚——现在是 14 点整。」
- **护眼提醒**（默认关，每 45 分钟）：说一句护眼台词并弹系统通知。

### 全局快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl+Shift+H` | 隐藏 / 显示桌宠（摸鱼老板键） |
| `Ctrl+Shift+T` | 让桌宠随便说句话 |
| `Ctrl+Shift+P` | 开始 / 停止番茄钟专注 |

菜单里的「全局快捷键」可以在冲突时关掉。**快捷键在桌宠没被选中的情况下也生效**（系统级）。

### 随机表演

右键菜单 → 「随机表演」：桌宠会随机挑 5 个表情/动作依次演一遍（带台词），点一下可以打断。

---

## 四·补、v1.3 新玩法

### 好感度

窗口左上角 HUD 显示 `Lv.N` 和进度条；摸头 / 戳一戳 / 喂奶茶 / 玩石头剪刀布 / 完成番茄钟都会加好感度（有冷却，防连点刷分）：

| 行为 | 好感度 |
| --- | --- |
| 摸头 | +2 |
| 戳一戳 | +1 |
| 喂奶茶 | +3 |
| 石头剪刀布：赢 / 平 / 输 | +5 / +2 / +1（宠物视角） |
| 完成一次专注 | +10 |

等级：Lv.1 初识（0）→ Lv.2 熟悉（60）→ Lv.3 朋友（180）→ Lv.4 亲密（400）→ Lv.5 挚友（750）。
升级时宠物会兴奋地报喜；等级越高，摸头 / 待机台词会换成更亲密的版本（`lines.js` 里的 `pat_2..5`、`idle_2..5`）。好感度存在配置里，重装前记得备份。

### 喂奶茶

右键菜单 →「喂奶茶 🧋」：宠物喝奶茶 + 说专属台词，+3 好感度。**25 秒冷却**，期间再喂会说「刚喝过啦，肚子好饱」。

### 石头剪刀布

右键菜单 →「玩石头剪刀布」：气泡下方弹出三个按钮（✊ ✋ ✌️），点一个即出招，宠物随机应对并播报结果、做表情，同时结算好感度。面板右上角 ✕ 关闭。

### 定时提醒

右键菜单 →「定时提醒」：

- **添加提醒…**：弹出输入面板，填「提醒内容 + N 分钟后」，支持多条，列表实时倒计时、可单条取消（✕）。
- 快捷项：5 分钟后喝口水 / 15 分钟后起身活动 / 30 分钟后休息眼睛。
- 到点时：桌面气泡 + 系统通知 + 兴奋动作；提醒存在配置里，重启后未到点的会保留。
- 「整点报时 / 护眼提醒」也挪到了这个子菜单里。

### 自由漫游

右键菜单 →「自由漫游」（默认开）：贴底站立时，每隔 18~43 秒有概率沿屏幕底边散步 70~260px（用走路素材 + 水平翻转表示朝向），不会走出工作区；拖动、专注中、悬浮状态或跨屏变化时自动中断。走到位会记住新位置。

### 语音朗读（TTS）

- 窗口左上角 **🔇/🔊 按钮** 一键开关；右键菜单「语音朗读」也可开关，并有「语音语速 ▸ 慢 / 正常 / 快」。
- 开启后每句气泡台词都会用系统中文语音（`speechSynthesis`，Windows 自带「Microsoft Huihui/Xiaoxiao 等中文语音」）念出来；关掉会立即停止朗读。
- 系统里没有中文语音包时不会报错，只是不出声。

### 气泡主题

右键菜单 →「气泡主题 ▸」：默认 / 深色 / 樱花 / 薄荷，气泡、番茄钟胶囊、顶部 HUD、面板和按钮配色一起切换。

### 番茄钟统计

- 每完成一个专注 +1 个番茄、累计分钟数；菜单顶部显示「📊 今日专注：N 个 · M 分钟」，托盘悬停也显示今日番茄数。
- 右键菜单「番茄钟 ▸ 播报今日战绩」：宠物用气泡念出来。
- 跨天后自动清零（按本地日期）。

---

## 四·补二、v1.4 新增：Live2D 皮肤

- 新增第三套皮肤 **Live2D（CSH娘）**，并设为新安装的默认皮肤；旧配置里选过的静态皮肤保持不变，可在右键菜单「皮肤」里随时切换。
- 使用 CSH 的 Cubism 4 模型（`src/assets/live2d/csh`），pixi.js + pixi-live2d-display 本地渲染（`src/vendor/`，不联网、不走 CDN）。
- 自带呼吸、眨眼、待机动作与 4 个表情（开心 / 惊讶 / 俏皮眨眼 / 慵懒微闭），与点击、摸头、悬停、拖动、喂奶茶、番茄钟、提醒、好感度升级、随机表演等全部交互打通（映射见第五节）。
- 画布透明：拖动、晃动、漫游翻转、悬浮渐隐等既有效果照常；透明区域依旧鼠标穿透（对 WebGL 画布逐像素采样 alpha）。
- 鼠标移动时，Live2D 模型的**视线与头部会跟随鼠标**（由 pixi-live2d-display 的 focusController 平滑驱动 `ParamEyeBallX/Y`、`ParamAngleX/Y/Z`）：窗口内走 mousemove，主进程同时每 50ms 全局轮询光标位置，所以鼠标在窗口外、桌面任意位置也会跟随；窗口失焦后回中。右键菜单「视线跟随鼠标」（默认开）可关闭。新增 `test/eye.js`、`test/v16.js` 覆盖。
- 新增 `test/live2d.js` 自动化测试；加载失败（无 WebGL）时自动回退到全身动作静态皮肤。

---

## 四·补三、v1.5 新增：菜单「检查更新」

- 右键菜单 → **检查更新**：手动从 GitHub 仓库读取 `main` 分支的 `package.json`，用其中的 `version` 与当前安装版本做语义化版本比较；如果 raw 文件拉取失败，会自动回退查询 GitHub Releases 最新版本的 `tag_name`。
- 有新版本时弹窗提示版本号对比，点「前往下载」会用默认浏览器打开 `releases/latest` 下载页（不会自动下载或静默替换文件）。
- 已是最新版本 / 网络连接失败也都有对应弹窗；失败弹窗里可以直接点「打开 Release 页」手动查看。
- **只在点击菜单（或调用 `window.pet.checkUpdate()`）时才访问 GitHub**，桌宠日常运行不会后台轮询联网。
- 自动化测试：`test/update.js`（版本比较 + 菜单项 + 本地模拟接口测试新版/同版/旧版/HTTP 异常/断网）。

---

## 四·补四、v1.6 新增：Live2D 视线跟随鼠标 + 自带 API Key 的 AI 对话

### Live2D 视线跟随鼠标

- 主进程每 50ms 用 `screen.getCursorScreenPoint()` 读取光标屏幕坐标，换算成窗口内坐标发给渲染进程，由 Live2D 的 `model.focus(x, y)` 驱动眼睛和头部朝向鼠标；**鼠标在桌宠窗口外、在桌面任意位置都有效**。
- **窗口左上角 HUD 的 👀 / 🙈 按钮** 可一键开关视线跟随（开启 👀 高亮，关闭 🙈 变灰，视线立刻回中）；右键菜单「视线跟随鼠标」（默认开）也可开关，睡着时不跟随。
- 只在屏幕上有 Live2D 皮肤且窗口可见时轮询，不联网、开销极小。

### AI 对话（用户自己的 API Key）

- 右键菜单 → **AI 对话…**：在气泡下方打开聊天面板，可直接和桌宠对话；回复会显示在面板里，开启语音朗读时也会念出来。
- 点面板里的 **⚙ 接口设置**，填写：
  - **接口地址**：任意 OpenAI 兼容的 `/chat/completions` 接口，例如 `https://api.openai.com/v1`（也支持第三方兼容服务/本地模型网关，但只接受 `http://` 或 `https://`）；
  - **模型名**：如 `gpt-4o-mini`；
  - **API Key**：你自己的 Key（`sk-…`），留空保存表示沿用已保存的 Key，「清除 Key」可删掉。
- **Key 只保存在本机**（`%APPDATA%\CSH娘桌宠\pet-config.json`）：系统支持时用 Electron `safeStorage`（Windows DPAPI）加密保存，且永远不会回传给页面；界面只显示打码后的 `sk-••••7890`。
- **只有你点「发送」时才会联网**请求你填写的接口；桌宠日常运行、Live2D、其他功能都不联网。对话内容以 OpenAI 兼容格式（`system` 人设 + 最近 12 条上下文）发送到该接口地址。
- 带上下文记忆（最近 6 轮），可「清空对话」；请求超时 45 秒；Key 错误（401）、地址/模型不对（404）、额度不足（429）、断网、超时都会在面板里用中文提示原因。
- 未配置 API Key 时点发送会提示先填写 Key，不会发起任何请求。
- 自动化测试：`test/v16.js`（菜单项 + 本地模拟接口验证请求头/请求体/上下文 + 401/404/断网 + 面板发送/保存/清除 Key + Live2D 视线跟随与开关）。

---

## 五、表情 / 动作对应的状态

### Live2D：语义角色 → 表情

| 表情 | 触发角色 | 说明 |
| --- | --- | --- |
| 开心 | happy / excited / greet / drink | 开心、兴奋、双击、喂奶茶等 |
| 俏皮眨眼 | shy / peek | 摸头、害羞、悬停偷看 |
| 惊讶 | surprised / panic / angry | 吓一跳、拖动、慌张、生气 |
| 慵懒微闭 | sleep / sad | 睡着 / 委屈 |
| （中性） | stand / walk / run / sit / work / thinking | 清除表情，保留呼吸 / 眨眼 / 待机动作 |

### 全身动作皮肤：十二宫格

| 编号 | 动作 | 在桌宠里的用途 |
| --- | --- | --- |
| 1 | 站立 | 平时待机 |
| 2 | 走路 | 平时轮换 / 悬停（偷看） |
| 3 | 奔跑 | 随机表演 |
| 4 | 开心跳 | 开心 / 双击 / 番茄钟专注完成 |
| 5 | 挥手 | 害羞 / 摸头 / 被叫醒 |
| 6 | 坐姿 | 平时轮换 |
| 7 | 趴睡 | 空闲 90 秒自动入睡 |
| 8 | 加油 | 兴奋（双击）/ 番茄钟完成 |
| 9 | 委屈 | 单击的「生气」分支 |
| 10 | 思考 | 平时轮换 / 思考 |
| 11 | 用电脑 | 单击的「喝奶茶」分支（台词换成工作类的 `work`） |
| 12 | 慌张 | 被拖动 / 惊讶 |

### 原皮肤：半身九表情

| 编号 | 素材 | 在桌宠里的用途 |
| --- | --- | --- |
| 1 | 开心张开手 | 平时轮换 / 舞台登场 / 点击开心 / 摸头开心 |
| 2 | 思考（问号） | 平时轮换 / 随机表演 |
| 3 | 期待（星星） | 双击 / 番茄钟专注完成 |
| 4 | 睡觉（Zzz） | 空闲 90 秒自动睡 |
| 5 | 生气（#） | 单击时的生气反应 / 随机表演 |
| 6 | 害羞捂嘴 | 单击 / 被叫醒 / 摸头 / 悬停 |
| 7 | 惊讶（!!） | 被拖动 / 单击 / 随机表演 |
| 8 | 奶茶 | 单击偶尔 / 平时轮换 / 随机表演 |
| 9 | 探头偷看 | 平时轮换 / 悬停 |

想改哪张图对应哪种情绪，改 `src/renderer.js` 顶部的 `SKINS` 里 `roles` 映射即可（如 `shy: 6`）。

---

## 六、改台词

所有台词在 **`src/lines.js`**，按场景分组（`idle` `shy` `surprised` `angry` `sleepy` `wake` `drag` `drop` `night` `morning` `meal` `pat` `chime` `eye_rest` `pomo_focus_done` `pomo_break_done` `work` `stand` `walk` `run` `greet` `sit` `sad` `panic` …）。
直接改文字、增删句子，保存后重启桌宠即可生效（重新打包后随 exe 生效）。

---

## 七、换 / 加素材

### 原皮肤（半身 9 表情）

- PNG，**透明背景**，所有表情同一张画布、水平对齐一致（直接画在 400×400 上就行）；
- 半身立绘：程序会自动**裁掉底部透明边**，让内容底边正好落在地面线上。

步骤：把新图按 `表情1.png … 表情9.png` 放进 `uploads/`（或直接覆盖 `src/assets/emote1.png … emote9.png`）→ 需要时运行 `python scripts/prepare_assets.py`（裁底部透明边）→ `npm run pack:win`。

### 新皮肤（全身动作十二宫格）

- 白底 JPG/PNG 拼图，**4 列 × 3 行**的十二宫格（每格约 362px），按「从左到右、从上到下」对应编号 1~12；
- 运行 `python scripts/prepare_full_skin.py [原图路径]`：从四周泛洪去掉白底（角色内部的白衣服不受影响）→ 取出 12 个主体 → 小装饰（`!` 汗滴 Zzz 速度线…）归给最近的主体 → 裁到各自 bbox → 统一画布宽度、水平居中、底边对齐 → 输出 `src/assets/full/emote1..12.png`。

> `scripts/*.py` 需要 Python 3 + Pillow + numpy + opencv-python（`pip install pillow numpy opencv-python`）。

---

## 八、开发 / 重新打包

需要 Node.js 18+。

```bash
npm install          # 装 electron（若国内慢：ELECTRON_MIRROR=https://cdn.npmmirror.com/binaries/electron/）
npm start            # 直接跑
npm run dev          # 跑 + 打开开发者工具
npm run pack:win          # 打免安装包 + Inno Setup 安装包
                          # → dist/CSH娘桌宠-win32-x64/ 及同名 zip
                          # → dist-inno/CSH-desktop-pet-setup-<版本>.exe
npm run pack:win:portable # 只打 Windows 免安装包 → dist/CSH娘桌宠-win32-x64/ 及同名 zip
npm run pack:win:inno     # 用 Inno Setup 把免安装目录打成安装器 → dist-inno/CSH-desktop-pet-setup-<版本>.exe
```

安装包使用 **Inno Setup**（脚本 `build/installer.iss`）：
- 先由 `scripts/build-win.js`（`pack:win:portable`）生成免安装目录：下载官方 Electron 31.7.7 win32-x64 运行时（缓存在 `.cache/`，可用 `ELECTRON_MIRROR` 换源），把 `main.js / preload.js / src / build` 放进 `resources/app/`，再用纯 JS 的 `resedit` 改写 exe 的图标与版本信息；
- 再由 `scripts/build-inno.js` 调 **ISCC.exe** 编译 `build/installer.iss`，版本号从 `package.json` 的 `version` 自动传入（`/DMyAppVersion=...`），产出 `dist-inno/CSH-desktop-pet-setup-<版本>.exe`。
- 前置条件：**Windows + Inno Setup 6.5+**（安装后 `ISCC.exe` 默认在 `C:\Program Files (x86)\Inno Setup 6\`，脚本会自动查找默认路径与注册表；也可用环境变量 `INNO_SETUP_ISCC` 指定完整路径）。
- **Linux / macOS 打包**：脚本会探测 wine 前缀里的 `ISCC.exe`（如 `~/.wine/drive_c/InnoSetup/ISCC.exe`），自动用 `wine` 调用它并把路径转成 `Z:\...`，所以装了 wine + Inno Setup 后直接 `npm run pack:win` 即可出 exe，无需手工拼命令。
- 安装器特性：简体中文 / 英文向导（简体中文语言文件 `build/ChineseSimplified.isl`）、可选安装目录（默认 per-user：`%LOCALAPPDATA%\Programs\CSH娘桌宠`）、桌面 / 开始菜单快捷方式、自带卸载程序；卸载不删除用户数据（`%APPDATA%\CSH娘桌宠`）。
- **exe 统一由 Inno Setup 生成**：`package.json` 已不再使用 electron-builder / NSIS 配置（依赖里也已移除 electron-builder），`dist-inno/CSH-desktop-pet-setup-<版本>.exe` 是唯一的安装器产物。

### 项目结构

```
desktop-pet/
├── main.js             主进程：透明窗口、拖动跟随、吸附、托盘、菜单、自启、多显示器、快捷键、番茄钟与统计、通知、皮肤/主题、好感度、定时提醒、自由漫游、检查更新、视线跟随、AI 对话
├── preload.js          只暴露白名单 IPC 给页面
├── src/
│   ├── index.html
│   ├── style.css       呼吸/跳动/摇晃等动画、底部渐隐遮罩、气泡/番茄钟胶囊/HUD/面板/AI 对话样式、四套主题变量
│   ├── renderer.js     三皮肤表情状态机（含 Live2D 加载/表情映射/视线跟随/画布透明度命中）、点击/双击/摸头/悬停/拖动、
│   │                   逐像素鼠标命中、定时行为、随机表演、好感度 HUD、石头剪刀布/提醒/AI 对话面板、漫游朝向、TTS 语音开关
│   ├── lines.js        台词表
│   ├── vendor/
│   │   ├── pixi.min.js                  PixiJS 6.5.10（MIT）
│   │   ├── live2dcubismcore.min.js      Live2D Cubism Core 5.1（Live2D 专有许可）
│   │   └── pixi-live2d-display.min.js   pixi-live2d-display 0.4.0 cubism4 构建（MIT）
│   └── assets/
│       ├── emote1~9.png     半身表情皮肤（原）
│       ├── full/emote1~12.png  全身动作皮肤（新）
│       └── live2d/CSH/      Live2D 模型（CSH.model3.json / CSH.moc3 / 贴图 / 物理 / 动作 / 表情）
├── build/              icon.ico / tray.ico / tray.png / installer.iss（Inno 安装包脚本）/ ChineseSimplified.isl（简体中文语言文件）
├── scripts/
│   ├── prepare_assets.py      原皮肤：裁底部透明边
│   ├── prepare_full_skin.py   新皮肤：十二宫格 → 12 张透明 PNG
│   ├── make_icons.py          生成 ico / 托盘图标
│   ├── build-win.js           组 Windows 免安装包（也被 pack:win 调用）
│   ├── build-inno.js          用 Inno Setup（ISCC.exe）把免安装目录打成 setup.exe
│   ├── zip-dir.js             自带 zip 打包（UTF-8 文件名）
│   ├── make_preview.py        合成桌面/宫格预览图
│   └── make_gif.py            合成演示 GIF
└── test/
    ├── smoke.js          冒烟测试（点击/双击/拖动/睡觉/换尺寸 + 截图）
    ├── drag.js           用 xdotool 驱动真实指针验证拖动与吸附
    ├── features.js       功能测试（悬停/摸头/随机表演/番茄钟/快捷键）
    ├── newfeatures.js    v1.3 新功能测试（好感度/喂奶茶/猜拳/提醒/漫游/TTS/主题）
    ├── skin.js           静态皮肤切换测试
    ├── live2d.js         Live2D 皮肤测试（模型加载/表情切换/画布逐像素命中/离开与回切）
    ├── eye.js            Live2D 视线跟随测试（鼠标移动→ focusController 变化 + 截图差异；移出窗口回中）
    ├── update.js         检查更新测试（版本比较/菜单项/本地模拟接口各分支）
    ├── v16.js            v1.6 新功能测试（Live2D 视线跟随 + 自带 API Key 的 AI 对话）
    ├── preview.js        原皮肤（9 表情）预览截图
    ├── preview-full.js   新皮肤（12 动作）预览截图
    ├── animate.js        原皮肤演示动画帧
    └── animate-features.js  新皮肤 + 新功能演示动画帧
```

### 测试（Linux / 有 Xvfb 的环境）

```bash
npm install --ignore-scripts
# 先按第八节把 linux 版 electron 本体装上（ELECTRON_MIRROR + node node_modules/electron/install.js）
apt-get install -y xvfb xdotool
xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/smoke.js
xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/features.js
xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/skin.js
xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/newfeatures.js
# Live2D 需要 WebGL：用 swiftshader 软件渲染，不能加 --disable-gpu
xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader test/live2d.js
xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader test/eye.js
xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/update.js
# v1.6：同时测 AI 对话（本地模拟接口）与 Live2D 视线跟随，需要 WebGL
xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader test/v16.js
PET_DISABLE_IGNORE=1 xvfb-run -a -s "-screen 0 1600x1000x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/drag.js
```

截图与 JSON 报告输出在 `.smoke/`。
（`features.js` 会临时把配置里的番茄钟改成 0.03 分钟以便测试，跑完可删掉 `pet-config.json` 恢复默认。）

---

## 九、已知事项

- **启动排查**：启动过程会写到 `%APPDATA%\CSH娘桌宠\startup.log`（主进程异常、页面加载失败、渲染进程崩溃都会记在里面）。如果双击没反应，先确认是**整包解压后**运行（不是直接在压缩包里双击 exe），再看这个日志；也可以在 PowerShell 里进到解压目录执行 `.\CSH娘桌宠.exe --enable-logging` 看控制台输出。

- **未签名**：exe 基于官方 Electron 运行时改的资源，Windows 首次运行可能弹 SmartScreen；杀软偶有误报属正常。
- **鼠标穿透**（`setIgnoreMouseEvents(..., {forward:true})`）只在 Windows / macOS 生效；Linux 上会自动降级为「不穿透」，不影响 Windows。
- **全局快捷键**如果和其它软件冲突，可在菜单「全局快捷键」里关掉；此时 `Ctrl+Shift+H/T/P` 不生效。
- **系统通知**（番茄钟完成、护眼提醒）走 Windows 通知中心；被系统「专注助手 / 勿扰」屏蔽时不会弹，但桌宠本体仍会说话。Linux 下同样可用（需要桌面会话提供 `org.freedesktop.Notifications` 服务，如 `xfce4-notifyd`），点击通知会把桌宠唤到前台。
- 新皮肤的十二宫格是从白底 JPG 抠的，边缘会有极轻微的 JPEG 压缩痕迹；身体内部的白衣服是完整的（只去除与画面边缘连通的白色）。
- **Live2D 需要 WebGL**：极老的显卡 / 远程桌面 / 虚拟机没有 WebGL 时会自动退回全身动作静态皮肤；普通 Windows 10/11 机器都自带可用驱动。运行时切到 Live2D 若渲染画面为空（如软件 WebGL 下着色器编译失败），也会自动退回全身动作皮肤，详见第十节。
- Live2D 页面 CSP 中开启了 `'unsafe-eval'`（pixi.js v6 渲染管线需要），页面只加载本地脚本、不加载任何远程内容；Electron 打包后不会再显示安全警告。
- **AI 对话**默认不配置 Key，也不会上传任何数据；只有你在「AI 对话 → ⚙ 接口设置」填好自己的 Key 并点「发送」后，才会请求你填写的那个接口地址。Key 存于本机 `pet-config.json`（系统支持时经 `safeStorage` 加密），发送时只放在 `Authorization` 请求头里直连你填的接口。清理 Key 可在设置面板点「清除 Key」。
- 打包体积约 265 MB（Electron 运行时本身 + Live2D 运行库与模型约 7 MB）。
- 只打了 **win32-x64**；ARM 版 Windows 未打包。
- 「开机自启」写的是当前用户注册表 `HKCU\...\Run`，移动 exe 位置后需要在菜单里重新开关一次。

---

## 十、Linux 适配与 Live2D 渲染自检（新增改动）

### 1. 桌面通知（`main.js` → `notify()`）

- Linux 下通知不认 `.ico`，显式传入 PNG 图标 `build/tray.png`；
- 点击系统通知时把桌宠唤到前台（`win.show(); win.focus()`），Linux 下通知点击不会自动激活窗口；
- Linux 上要弹出系统通知，需要桌面会话里有通知服务（如 `xfce4-notifyd`），且进程要继承会话的 `DBUS_SESSION_BUS_ADDRESS`。

### 2. 切换形象后桌宠消失：原因与修复（`src/renderer.js`）

**现象**：从「全身动作 / 半身表情」切到「Live2D」时，桌宠可能整个消失，只剩空白。

**原因**：在没有 GPU 的环境（WebGL 走 SwiftShader 软件渲染，如 Linux 沙箱、远程桌面、部分虚拟机）下，
运行中**首次**创建 Live2D 渲染器时，Cubism 的顶点着色器会编译失败
（控制台 `Vertex shader compile error!`，随后 `getAttribLocation` 抛 `TypeError`），
模型一帧都没有画出来（画布采样 alpha 恒为 0）。
原代码的容错只处理了「Live2D 模型加载失败 → 退回全身动作皮肤」，
没有覆盖「模型加载成功但渲染画面为空」的情况，于是桌宠直接隐身。

**修复（渲染自检逻辑）**：

1. 切换到 Live2D 且渲染器尚未初始化时，不再强行在运行中创建，而是**重载渲染页面**，
   让 Live2D 走启动路径初始化（`main.js` 里 `config.skin` 已保存为 `live2d`，重载后 `init()` 会直接按 live2d 启动）；
2. **画面自检 `ensureLive2dRendered()`**：Live2D 初始化完成后 1.5 秒采样画布（`l2dRenderBlank()`），
   若整幅画布透明（渲染失败），自动回退到「全身动作」皮肤并保存配置、气泡提示，桌宠不再消失；
3. Live2D 已确认加载失败（如无 WebGL，`l2d.failed`）时，忽略切换到 live2d 的请求，避免切进空白皮肤。

**验证**：无 GPU 的 Linux 沙箱中，`full` 皮肤启动 → 切 Live2D → 触发自检 → 自动回退到全身动作皮肤（可见）；
已成功初始化过 Live2D 的进程切到 full 再切回 live2d 渲染正常。
