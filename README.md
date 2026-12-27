# BeatRift · 体感节奏击打

一个 **3D 体感节奏游戏** —— 用手机当作光剑控制器，挥舞它击打飞来的音符方块。

PC 端运行游戏画面；手机端可选两种手柄：使用 [PartyPad](https://hana-ame.github.io/partypad/)（同一作者的手机派对手柄应用，推荐）采集 IMU 姿态并通过 WebRTC 实时同步，或切回原版 BeatRift 自带手机页（`#/mobile`，经典摇杆/体感）。无需任何实体手柄，一部手机就是一把光剑；不开体感也能用 PartyPad 左下摇杆或鼠标/触控瞄准。

![BeatRift 游戏画面](docs/gameplay.png)

## 功能特性

### 🎮 游戏体验

- **3D 光剑**：基于 Three.js 的全 3D 场景，光剑跟随手机朝向实时摆动，带拖尾轨迹和粒子特效
- **纯接触命中**：剑刃线段到音符中心的距离 ≤ 判定半径、且处于节拍窗口即命中（与挥动速度无关，停着碰到也算）；没手机时可用鼠标/触控直接瞄准
- **命中评级**：PERFECT / GOOD / MISS；连击倍率、FEVER 时段、黄金音符 / 连锁音符 / 炸弹（误触炸弹扣命并清零连击）
- **碎裂物理**：音符被砍中后碎成碎片，cannon-es 物理引擎模拟下落、翻滚、淡出
- **多难度**：简单 / 普通 / 困难 / 大师（Easy / Normal / Hard / Master），影响判定半径、时机窗口与飞行速度
- **无敌模式**：默认开启（`GAME.INVINCIBLE = true`，漏击不断命、生命显示 ∞）；在校准/开始覆盖层可切换为「闯关挑战」

### 🎵 音乐系统

- **Web Audio 合成**：内置三首原创合成曲目（脉冲/冲刺/回响），各有独立的和弦进行、旋律和节奏密度
- **Lookahead 调度**：提前 120ms 排好音符，20ms 定时器推动，保证节拍精确同步
- **外链歌曲**：支持加载外部 MP3 文件（CORS），自动回退合成器
- **实时时钟**：`currentStep` / `currentBeat` 精确到 16 分音符，游戏判定与音乐完美对齐

### 📱 手机控制器（PartyPad / 经典内置页，可选）

- **双手柄可选**：PC 房间页顶部「控制手柄」可在 **PartyPad 手机手柄**（默认，6 位房间码）与 **经典手机手柄**（原版 BeatRift 内置页 `#/mobile`，5 位房间码）之间切换，选择会被记住
- **PartyPad 手机手柄**：手机端使用 PartyPad 应用扫码加入；PC 端内联 PartyPad Host SDK（`src/partypad/`，vendor 自 Hana-ame/partypad@b2a423f）作为房间主机，房间 ID 为 `partypad-<6 位无歧义码>`
- **PartyPad 专用布局**：连接后自动下发 BeatRift 布局 —— 左下「瞄准」摇杆 +「设为正面」「开始 / 重开」大按钮，并弹出操作提示卡片
- **PartyPad 体感光剑**：点手机顶部「体感: 关」开启体感（并允许动作权限）；PartyPad 上传相对四元数，PC 端取手机顶边方向映射为光剑方向，「校准正面」/「设为正面」重新锚定，支持轴翻转修正
- **PartyPad 摇杆回退**：未开体感（或 500ms 内没有体感帧）时，左下摇杆等价于屏幕上的鼠标/触控指针
- **PartyPad 反馈**：命中 / 开始 / 结束震动；曲目结束向手机推送结算卡片（得分 / 命中率 / 最高连击）
- **PartyPad 心跳看门狗**：手机 1.5s PING；8s 无消息判定掉线，支持刷新重连与新标签页自动接管操控权
- **经典手机手柄（原版内置页）**：保留原 `#/mobile` 页面（`src/ui/mobile.js` + `src/motion/*` + `src/net/{discovery,connection,joinUrl}.js`）；PeerJS 房间 `beatrift-<5 位码>` + MQTT 房间发现列表，手机扫码/输入房间码加入，体感挥舞、校准、震动与 PC 端 `P.*` 协议与原版一致；首页「我是经典手机手柄 (原版内置页)」入口保留

### 📡 网络连接

- **PartyPad 房间协议（PeerJS WebRTC）**：P2P 直连，可靠控制通道（layout / action / 私信 / 心跳）+ 不可靠 `partypad-fast` 通道传 60Hz 输入/体感帧，低延迟（通常 <50ms）
- **PartyPad QR 码分享**：PC 端二维码指向 `https://hana-ame.github.io/partypad/#/pad?room=<6 位房间码>`，手机扫码直达并自动连接
- **PartyPad 房间码**：6 位唯一码（排除易混字符），也可在 PartyPad 手动输入
- **经典手柄网络（原版）**：PeerJS 房间 `beatrift-<5 位码>` + 公共 MQTT 发现广播（`wss://broker.hivemq.com:8884/mqtt`，topic `beatrift/rooms/+`）；二维码指向 BeatRift 自身 `#/mobile?room=<5 位码>`
- **内联 SDK 补丁**：`src/partypad/README.md` 记录了两处 `[BeatRift vendor patch]`（手机「校准正面」事件同步、PeerJS 额外 DataChannel 不覆盖主连接）

## 技术栈

| 类别 | 技术 |
|------|------|
| 3D 渲染 | Three.js (WebGL) |
| 物理引擎 | cannon-es |
| 音频 | Web Audio API |
| 网络 | PeerJS (WebRTC)，内联 PartyPad Host SDK；经典内置页另含 MQTT 房间发现 |
| 传感器 | PartyPad IMU（Device Orientation/Motion 四元数）或经典手机页 IMU → 光剑方向映射 |
| 构建 | Vite |
| 测试 | Playwright (E2E) |
| 二维码 | qrcode |
| 包管理 | npm |

## 安装

```bash
git clone https://github.com/Hana-ame/beatrift.git
cd beatrift
npm install
```

## 使用

### 启动开发服务器

```bash
npm run dev
```

访问 `http://localhost:5173/`

### 游戏流程

1. **PC 端**：打开网页 → 点击「我是 PC 显示器」→ 在「控制手柄」选择 **PartyPad 手机手柄**（默认，6 位房间码 + 二维码指向 PartyPad）或 **经典手机手柄**（5 位房间码 + 二维码指向 BeatRift `#/mobile`）
2. **手机端（PartyPad）**：打开 PartyPad 应用（可点首页「我是手机手柄 (PartyPad)」，或直接用手机相机/PartyPad 扫 PC 二维码，或手输 6 位码）→ 自动连接
3. **手机端（经典手机手柄）**：手机扫经典二维码，或在 BeatRift 首页点「我是经典手机手柄 (原版内置页)」→ 选择发现的房间或输入 5 位房间码 → 点连接
4. **校准**：连接后 PC 自动进入「校准光剑」页。PartyPad：手机自动切到 BeatRift 布局并弹出操作提示 → 点手机顶部「体感: 关」开启体感（允许动作权限）→ 像握光剑般手持手机、顶边指向 PC 屏幕 → 点手机「设为正面」/顶部「校准正面」或 PC「设为正面」；不想开体感也可直接拖手机左下摇杆瞄准。经典手柄：手机端点「设为正面 (校准)」或 PC「设为正面」
5. **开始**：选好难度（简单/普通/困难/大师）与模式（默认无敌练习，可切闯关挑战）→ 点手机「开始 / 重开」或 PC「光剑 OK · 开始游戏」
6. **单机**：没有手机时点「单机鼠标/触控畅玩 (免手机)」，在弹出的覆盖层选好难度/模式后点开始，移动鼠标/拖动手指瞄准音符即可

### 构建生产版本

```bash
npm run build
```

输出到 `dist/` 目录。

### 运行 E2E 测试

```bash
npm run test:e2e
```

### 可用的子应用

| 路径 | 说明 |
|------|------|
| `/` | 主游戏（PC + PartyPad / 经典手机手柄 + 单机鼠标模式） |
| `/#/mobile` | 经典内置手机手柄页（原版，5 位房间码 / MQTT 房间发现） |
| `/sword/` | 光剑调试（纯视觉） |
| `/ahrs/` | AHRS 姿态测试台 |
| `/test/` | 姿态/连接测试台 |

## 谱面格式

谱面为 JSON 文件，放在 `charts/` 目录：

```json
{
  "song": {
    "name": "星光练习",
    "bpm": 120,
    "synth": "pulse"
  },
  "notes": [
    { "beat": 8, "x": -1, "y": 1 },
    { "beat": 9, "x": 1, "y": 1 },
    { "beat": 10, "x": 0, "y": 2, "type": "gold" },
    { "beat": 11, "x": 1.5, "y": 2, "type": "chain" },
    { "beat": 12, "x": -2.2, "y": 0.8, "type": "bomb" }
  ]
}
```

- `beat`：音符到达判定平面的拍数
- `x` / `y`：判定平面上的坐标（中心约 0 / 1.65，x 约 ±2.4、y 约 0.3~3.0）
- `type`：`normal`（默认）/ `gold`（黄金音符）/ `chain`（连锁音符）/ `bomb`（炸弹，不可碰）
- 当前版本不读取 `dir` / `move` 字段

## 项目结构

```
beatrift/
├── src/                    # 主游戏源码
│   ├── game/               # 游戏核心
│   │   ├── scene.js        # Three.js 场景装配
│   │   ├── gameplay.js     # 音符碰撞、节奏判定、计分
│   │   ├── music.js        # Web Audio 合成器与节拍时钟
│   │   ├── fx.js           # 粒子特效
│   │   ├── physics.js      # cannon-es 碎裂物理
│   │   └── index.js        # 游戏主控、校准、主循环
│   ├── partypad/           # 内联 PartyPad Host SDK（vendor: core/ sdk/ layouts/）+ BeatRift 专用布局 beatriftLayout.js
│   ├── net/                # protocol.js（P.* 控制协议 + motion 编解码）、connection/discovery/joinUrl（经典手柄 PeerJS+MQTT）
│   ├── motion/             # 经典手机手柄 IMU 姿态采集与挥舞检测（sensor/quat/forward/calibrate）
│   ├── ui/                 # 路由与屏幕、PC 房间（双柄切换主机）、经典手机手柄页（mobile.js）
│   ├── constants.js        # 全局常量（难度、判定参数、经典房间码/MQTT/SENSOR）
│   ├── version.js          # 版本信息（构建时自动生成，不入库）
│   └── main.js             # 入口
├── lib/
│   └── attitude.js         # 姿态数学（四元数、Mahony 滤波）
├── public/charts/          # 谱面 JSON（song1/2/3.json、default.json）
├── sword/                  # 光剑调试
├── ahrs/                   # AHRS 姿态测试台
├── test/                   # 姿态测试台
├── e2e/                    # E2E 测试
├── docs/                   # 文档
└── .github/workflows/      # CI/CD
```

## 校准指南

详见 [IMU-CALIBRATION-CHECK.md](docs/IMU-CALIBRATION-CHECK.md)，包含手机姿态自检步骤和判定标准。

## 许可

MIT License
