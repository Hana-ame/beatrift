// BeatRift 游戏内核使用的控制消息类型。
// 手机手柄已改用 PartyPad（PeerJS 房间 partypad-<6位码>），pc.js 里的适配器负责把 P.* 翻译成
// PartyPad 的 action / 震动 / 私信卡片（见 src/partypad/）。
export const P = {
  HELLO: 'hello',
  READY: 'ready',
  START: 'start',
  STATE: 'state',
  END: 'end',
  PING: 'ping',
  PONG: 'pong',
  RECALIB: 'recalib',
  VIBRATE: 'vibrate',
};