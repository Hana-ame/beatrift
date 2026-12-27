# BeatRift · 体感节奏击打

一个 **3D 体感节奏游戏** —— 用手机当作光剑控制器，挥舞它击打飞来的音符方块。

PC 端运行游戏画面，手机端通过 IMU 传感器捕捉姿态并通过 WebRTC 实时同步。无需任何实体手柄，一部手机就是一把光剑。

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

### 📱 手机控制器

- **姿态解算**：基于 W3C Device Orientation + Device Motion 规范；优先用 deviceorientation 绝对姿态四元数，缺失时回退 Mahony 互补滤波（陀螺仪积分 + 加速度计重力修正）
- **校准流程**：像握光剑一样手持手机，顶边指向屏幕，一键设为基准方向
- **轴翻转修正**：反转 X/Y/Z 轴，无需重新校准即可适配不同握法
- **震动反馈**：命中时手机端振动

### 📡 网络连接

- **MQTT 房间发现**：通过公共 MQTT broker 广播房间码，手机自动发现可用的 PC 房间
- **PeerJS WebRTC**：P2P 直连传输姿态数据，低延迟（通常 <50ms）
- **QR 码分享**：PC 端生成二维码，手机一扫即连
- **房间码**：5 位唯一码（排除易混字符），也支持手动输入

## 技术栈

| 类别 | 技术 |
|------|------|
| 3D 渲染 | Three.js (WebGL) |
| 物理引擎 | cannon-es |
| 音频 | Web Audio API |
| 网络 | PeerJS (WebRTC), MQTT |
| 传感器 | W3C Device Orientation/Motion, Mahony 互补滤波 |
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

1. **PC 端**：打开网页 → 点击「我是 PC 显示器」→ 自动生成房间码和二维码
2. **手机端**：打开同一网页（手机浏览器）→ 点击「我是手机控制器」→ 扫码或输入房间码
3. **校准**：连接后 PC 进入校准页；像握光剑一样手持手机、顶边指向 PC 屏幕中心 → 点「设为正面」（手机端也可点「设为正面 (校准)」）
4. **开始**：在校准页选好难度（简单/普通/困难/大师）与模式（默认无敌练习，可切闯关挑战）→ 点击「光剑 OK · 开始游戏」
5. **单机**：没有手机时点「单机鼠标/触控畅玩 (免手机)」，在弹出的覆盖层选好难度/模式后点开始，移动鼠标/拖动手指瞄准音符即可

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
| `/` | 主游戏（PC + 手机 + 单机鼠标模式） |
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
│   ├── motion/             # 手机传感器与姿态读取
│   ├── net/                # PeerJS 连接 / MQTT 房间发现 / 协议
│   ├── ui/                 # 路由与屏幕、PC 房间、手机遥控
│   ├── constants.js        # 全局常量（难度、判定参数）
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
