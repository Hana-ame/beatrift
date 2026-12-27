# beatrift (my-node-app)

体感光剑节奏击打游戏。vite 前端 + 双手机手柄可选（PartyPad 内联 Host SDK，或原版内置 `#/mobile` 页）+ Three.js 3D 场景。HTML 页面有 `/sword/` 调试页。

## 环境与启动
- 项目名 `beatrift`（package.json）。远程 git@github.com:Hana-ame/beatrift.git，分支 `main`（曾用 proj/webrtc，已改名）。
- dev server: `( setsid npx -- vite --port 5173 </dev/null >/tmp/vite.log 2>&1 & )`；验证 `curl -s -o /dev/null -w "%{http_code}" http://localhost:5173/`。
- 注意 `:5173` 可能被 /home/lumin/Hana-ame(gsap-framework) 抢占；隧道 `wsl-5173.moonchan.xyz` → :5173。
- e2e: `timeout 150 node e2e/e2e.mjs`（Playwright，连本机浏览器 CDP 9222）。
- 语法检查: `node --check <file>`。

## 架构与坐标系
- 世界 z-up；INTO=(0,-1,0)；SWORD_PIVOT=(0,0.5,1.4)；NOTE_PLANE_Y=-4.4、NOTE_SPAWN_Y=-56；SWORD_LEN=5.6、SWORD_OFFSET=0.7。
- `/sword/` 调试页保持不动（commit 22988c0 之后用户明确"不要还原"）；游戏与它同用 INTO=(0,-1,0)。
- 主文件: `src/game/index.js`、`src/game/gameplay.js`、`src/game/music.js`、`src/game/physics.js`、`src/ui/pc.js`、`src/partypad/*`、`src/net/protocol.js`、`lib/attitude.js`。

## 关键设计约定
- 校准: PC 端 calibState{mapQ,ref,flips{x/y/z},top}，`mapQ=shortestArc(ref,INTO)`，每帧 `dir=qRotate(mapQ,top)` 乘 flips；#calib-overlay 有反转 x/y/z、设为正面、开始。
- 手机端链路（双柄可选，`src/ui/pc.js` 房间页「控制手柄」切换，localStorage `beatrift_pad_mode` 记住；默认 PartyPad）：PartyPad `motion` 帧 `q` 是相对参考系的设备四元数，`src/ui/pc.js` 里取手机顶边方向 `dir=qRotate(qNormalize(q),{x:0,y:1,z:0})` 连同 `omega/hit` 喂给 `handleMotion(frame)`；经典手机手柄（`#/mobile`）走原版 `src/ui/mobile.js` + `src/motion/*`（绝对 DeviceOrientation/Mahony 四元数→`dir`，二进制 motion 帧经 `src/net/connection.js` 送到 PC）。PC 端校准逻辑不变（calibState/mapQ 仍只在 PC 端）。`startGame({pad:'partypad'|'classic'})` 决定 `#calib-hint` 文案。
- 命中=**纯接触**（与速度无关）: 剑刃线段(枢轴→剑尖)到音符中心距离 ≤ HIT_RADIUS(1.2)；时机窗口 |step−target|≤4.5 step。
- 碎裂: SHARD_COUNT=2，OctahedronGeometry 非均匀缩放（音符碎片，不是方块），**无地面/墙交互**，只受重力+沿剑刃切向散开、淡出删除；splitNote(pos,color,cutDir,scene)。
- 漂移修复: sensor.js 加 deviceorientation 监听 → `_deviceQ=quatFromDeviceEuler(a,b,g)`，有则用绝对姿态，否则回退 Mahony。
- 三首歌: SONGS=[pulse 霓虹脉冲 song1 bpm128 / rush 激光冲刺 song2 bpm150 / void 深空回响 song3 bpm96]；chart JSON 支持 `{song:{name,bpm,synth,url?},notes:[...]}`；外链 url 在 beginPlay `await music.loadSong(url)`(fetch cors→decodeAudioData→循环)，失败回退合成；music.js 三风格 buildPattern(STYLES)，有真歌时 _scheduleStep 提前 return。
- 难度按钮显示（简单/普通/困难/大师），默认 `DEFAULT_DIFFICULTY='easy'`；难度只改判定半径/时机窗口/飞行速度，不要与挥动速度扯上关系。
- 默认 `GAME.INVINCIBLE=true`（无敌练习，漏击不断命、生命显示 ∞），校准/开始覆盖层可切「闯关挑战」；单机畅玩也走该覆盖层（calibrate:true）以便切难度/无敌。
- 节拍锚点: music.start 的 `_startCtxTime` 与 `_nextTime` 同取 `currentTime + 0.06`（音符与音频对齐）；`_tick` 落后 >0.5s 自动快进丢弃积压；gameplay 对 `step - targetStep > 16` 的在场上音符静默丢弃，且积压跳帧后已超过 `missSteps` 窗口的待生成音符不再补生成（切后台回来不集体 MISS / 不凭空 MISS，均不计分不断连击）。
- 计分边界: 同帧多个 MISS 时 `_missLater` 循环遇 `game.ended` 立即 break，`_collideNotes` 头部也判 `ended`，保证结算后不再扣命/改计数，HUD 与结算页 MISS 一致。
- 退出/重开: `#hud-exit`/`#end-exit` → cleanup+showScreen('screen-pc')；`#end-replay` → startGame({keepCalib:true}) 保校准立即 beginPlay()。
- 全景按钮已整套删除（#debugcam-toggle/#debugcam-badge/C 键）。
- 谱面: `public/charts/default.json`(简单示例)、song1.json(74 音, 含 3 炸弹)、song2.json(93 音)、song3.json(41 音)。

## PartyPad 适配（2026-12-27）
- PC 端房间主机改用内联 PartyPad Host SDK：`src/partypad/` vendor 自 `Hana-ame/partypad@b2a423f`（`core/{constants,codec,transport,kcp}.js`、`sdk/PartyHost.js`、`layouts/presets.js`），不构建/不发布 PartiPad，只作为主机端库；vite 混淆排除 `partypad/`。**两处 `[BeatRift vendor patch]` 必须保留**（升级 PartiPad 源码重拷时补回，详见 `src/partypad/README.md`）：
  1. `sdk/PartyHost.js` `onControl`：`MSG.CALIBRATE` → `_emit('calibrate', boundPlayerId)`（手机点「校准正面」重置 IMU 参考系后 PC 同步重锚）。
  2. `core/transport.js` `_setupFastDataChannel`（非发起方）：包 `pc.ondatachannel` 忽略 `label !== conn.label` 的通道；否则 PeerJS 1.5.5 会把手机后建的 `partypad-fast` 通道当成主连接重新初始化，导致 `conn.dataChannel` 被顶掉、host→手机所有控制消息（layout/私信/PONG）丢失。
- 房间/二维码：PartyPad 房间码是 PartiPad 6 位码（`partypad-<code>`）；二维码 URL = `buildPartyPadJoinUrl(code)` → `https://hana-ame.github.io/partypad/#/pad?room=<CODE>`（`src/partypad/beatriftLayout.js`，空/非法码回退 PartiPad 首页）。首页「我是手机手柄 (PartyPad)」按钮直接跳 PartiPad 应用。
- 加入流程：`bindHostEvents` 里 `playerJoin/playerReconnect → activatePlayer`：下发布局（`setPlayerLayout(pid, BEATRIFT_PP_LAYOUT)`：左下摇杆「瞄准」+ action 按钮 `beatrift_calib`「设为正面」/`beatrift_start`「开始 / 重开」）+ 操作提示私信卡片 + 震动；因 PartyPad 手机端 ControllerUI 绑定晚于 WELCOME，会漏掉首包，`givePhoneSetup` 在 0.5s（layout+私信）/1.6s（layout）补发。随后若不在游戏页则 `startGame({host: hostAdapter, roomCode, diff, song, calibrate:true})` + `showScreen('screen-game')`。
- 输入映射（pc.js）：`motion` → `handleMotion({dir: qRotate(qNormalize(q),{0,1,0}), omega, hit})`；未开体感（500ms 内无 motion 帧）时 `input(lx,ly)` 向 `#game-canvas` 派发 `PointerEvent('pointermove')` 走鼠标瞄准（`ly` 向下为正 → clientY=(ly*0.5+0.5)*h）；`action` beatrift_calib → `P.RECALIB`，beatrift_start → `P.START`；`calibrate` 事件 → `P.RECALIB`。
- 下行映射：游戏内核照旧 `host?.sendControl(P.*)`，`hostAdapter.sendControl` 翻译：`P.VIBRATE`→`vibrate(pattern)`、`P.START`→`clearPrivateMessages`+短震、`P.END`→结算私信卡片（得分/命中率/最高连击）、`P.STATE` 忽略。`startGame` 的 host 参数现在传 pc.js 的 `hostAdapter`（单机传 null）。
- 掉线处理：PartyHost 依赖 WebRTC close，但手机直接关标签页时 close 可能长时间不触发 → pc.js 每 2s 看门狗，`lastSeen > 8000ms`（PartyPad 手机 1.5s PING + 60Hz input/motion）判掉线：有其它在线手柄自动 `activatePlayer` 接管，否则提示「手机已断开，等待重新扫码连接…」。
- 经典内置手机手柄（原版，可选，2026-12-27 恢复）：`#/mobile` 页面（`src/ui/mobile.js`）+ `src/motion/*` + `src/net/{discovery,connection,joinUrl}.js`、`constants.js` 的 MQTT/PEER_PREFIX/SENSOR 全部保留；PC 房间页 `#pad-mode-partypad` / `#pad-mode-classic`（`.pad-mode-btn`）切换，`makeHost()` 按 `padMode` 走 `makePartyHost()`（6 位 PartyPad）或 `makeClassicHost()`（5 位 `genRoomCode()`，PeerJS `beatrift-<5位>` + MQTT `discovery.pcAnnounce` 房间广播）；二维码分别指向 PartiPad 或 `buildClassicJoinUrl`（`#/mobile?room=`）。经典模式 `classicHost` 直接作为 `startGame({host, pad:'classic'})` 的 host（`P.*` 对象经 PeerJS 发送，`P.STATE` 手机端直接显示得分/连击/护盾）；切换模式/换码会 `disposeHost()` 销毁两种 host 并 `discovery.close()`。**注意** `/test/ /ahrs/ /sword/` 子调试页仍用旧 5 位码 + 自带 test/net.js（MQTT），所以 `src/constants.js` 的 `ROOM_CODE_ALPHABET/ROOM_CODE_LEN/genRoomCode/normalizeCode`、package.json 的 `mqtt` 依赖与 vite manualChunks `net` 必须保留。
- 测试钩子：dev 下 `window.__beatriftPcDebug = { getHost(), getClassicHost(), getActive(), getMode() }`（`import.meta.env.DEV` 守卫，生产没有）；`__beatriftDebug`（game/index.js）仍用于测试校准/对局。经典手机端可用 `#/mobile?room=<5位>&sim=1` 强制模拟传感器跑通链路。

## 文档
- `docs/MATCHING-FLOW.md` 剑方向匹配、`docs/CHART-GUIDE.md` 谱面指南、`src/partypad/README.md` PartyPad SDK 来源与补丁。
- `docs/PEERJS-CONNECTION.md` / `docs/PROTOCOL.md` / `docs/README.md` 曾是旧版自带手机页+MQTT 时代文档，顶部标注「历史文档（已过时）」；其中连接/协议细节已随经典手柄恢复——以当前 `src/net/*`、`src/ui/mobile.js` 和 `docs/PLAYTEST.md` 为准。
- `docs/AUDIT.md` 是 2026-08-29 对另一份快照的审计（其中 editor/、scripts/、gamepad/、pad/、music/ 等文件不在当前 main 快照中），仅作参考。

## 部署
- Cloudflare Pages 项目 `hana-ame`，域名 `beatrift.moonchan.xyz`，构建 `CI=false npm run build` 输出 `dist`。
- **API 无法切换 git 源**（见全局 AGENTS.md）；改源/重连只能在面板: Settings → Connect to Git → Hana-ame/beatrift → main。
- 仓库 `Hana-ame/beatrift`（新建，独立于旧的 Hana-ame/Hana-ame）。

## git 现状
- 分支 `main`，跟踪 origin/main。提交/推送前先 `git status`/`git diff` 确认。
