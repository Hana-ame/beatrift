// BeatRift 在 PartyPad 手机手柄上的专用布局与连接地址
import { buildJoinUrl, normalizeRoomCode } from './core/constants.js';

// PartyPad 手机端应用地址（GitHub Pages 部署，HTTPS 满足 iOS 陀螺仪权限要求）
export const PARTYPAD_JOIN_BASE = 'https://hana-ame.github.io/partypad/';

// 输入与主机约定:
// - 左下摇杆: 未开体感时充当「屏幕坐标瞄准」(相当于鼠标/触控)，开体感后以 IMU 姿态为准
// - action: beatrift_calib -> 设为正面; beatrift_start -> 开始 / 重开
export const BEATRIFT_PP_LAYOUT = {
  id: 'beatrift_sword',
  name: 'BeatRift 体感光剑',
  imuEnabled: true,
  controls: [
    { id: 'br_joy_aim', type: 'joystick', stick: 'left', label: '瞄准', x: 5, y: 24, w: 26, h: 68 },
    { id: 'br_calib', type: 'action_btn', actionId: 'beatrift_calib', value: 1, label: '设为正面', color: '#4de3ff', x: 56, y: 16, w: 38, h: 30 },
    { id: 'br_start', type: 'action_btn', actionId: 'beatrift_start', value: 1, label: '开始 / 重开', color: '#ff4d8d', x: 56, y: 54, w: 38, h: 32 },
  ],
};

/**
 * 构造指向 PartyPad 手机端应用的加入链接。
 * 例: https://hana-ame.github.io/partypad/#/pad?room=ABC234
 */
export function buildPartyPadJoinUrl(roomCode) {
  const code = normalizeRoomCode(roomCode);
  return code ? buildJoinUrl(code, PARTYPAD_JOIN_BASE) : PARTYPAD_JOIN_BASE;
}