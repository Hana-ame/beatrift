# src/partypad — PartyPad Host SDK 内联副本（vendor）

BeatRift 的 PC 端作为 PartyPad 房间主机（Host），手机端直接使用 PartyPad 手机手柄应用：
https://hana-ame.github.io/partypad/

- 上游仓库: https://github.com/Hana-ame/partypad
- 同步自 commit `b2a423f9330269f3193e0071c5ec6818da239832`
- 拷贝文件（保持上游目录结构，未改 import）:
  - `core/constants.js`（房间码 `partypad-<6位>`、`PKT`/`MSG`/`TRANSPORT_MODE`、`buildJoinUrl` 等）
  - `core/codec.js`（16B input / 28B motion / 14B draw / control JSON 编解码）
  - `core/transport.js`（PeerJS DataConnection + `partypad-fast` 不可靠通道 + KCP 热切换）
  - `core/kcp.js`（KCP ARQ 实现）
  - `sdk/PartyHost.js`（主机端房间/玩家/布局下发/私信/震动）
  - `layouts/presets.js`（上游布局预设 + `loadCustomLayout` 等）
- 对上游的补丁（两处，均标 `[BeatRift vendor patch]`）:
  1. `sdk/PartyHost.js` 的 `onControl` 增加 `MSG.CALIBRATE` 分支并 `_emit('calibrate', boundPlayerId)`，
     让手机端点击「校准正面」重置 IMU 参考系时，BeatRift 主机能同步重新锚定光剑正面。
  2. `core/transport.js` 的 `_setupFastDataChannel`（非发起方/主机侧）包了一层 `pc.ondatachannel`：
     PeerJS 1.5.5 会把同一 PeerConnection 上后出现的 `partypad-fast` DataChannel 误当成主连接重新初始化，
     把 `conn.dataChannel` 顶成 fast 通道，造成 host→手机的 layout / 私信 / PONG 等控制消息全部丢失。
     现在只把 `label === conn.label` 的通道交还 PeerJS，其余交给 PartyTransport 自己的监听器。
- BeatRift 自己的专用布局在 `beatriftLayout.js`（左侧摇杆瞄准 + 「设为正面」「开始 / 重开」action 按钮）。
- 升级 PartyPad SDK 时：重新拷贝以上 6 个文件，并补回这两处 `[BeatRift vendor patch]`（PartyHost 的 CALIBRATE 事件、transport 的 ondatachannel 防覆盖）。