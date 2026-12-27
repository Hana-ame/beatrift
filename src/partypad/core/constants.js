export const PEER_PREFIX = 'partypad';

// 31-char unambiguous alphabet (excludes 0/O/1/I/L)
// 6 chars => 31^6 = 887,503,681 combinations (~887M)
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LEN = 6;

// Wire packet tags (first byte of binary frames)
export const PKT = {
  INPUT: 0x01,   // High-frequency touch/button/joystick state (16 bytes)
  MOTION: 0x02,  // High-frequency IMU quaternion + omega + swing hit (28 bytes)
  CONTROL: 0x03, // UTF-8 JSON control payload (used over KCP or single-channel mode)
  DRAW: 0x04,    // High-frequency drawing stroke point (14 bytes)
};

export const DRAW_OP = {
  START: 0,
  MOVE: 1,
  END: 2,
  CLEAR: 3,
  UNDO: 4,
};

// Control message types
export const MSG = {
  HELLO: 'hello',                 // Phone -> Host: { clientId, name, transport }
  WELCOME: 'welcome',             // Host -> Phone: { playerId, slot, roomCode, layout, transport, pendingPrivate }
  LAYOUT: 'layout',               // Host -> Phone: { layout }
  SET_TRANSPORT: 'set_transport', // Bidirectional: hot-switch { mode: 'dual-dc' | 'kcp' }
  PRIVATE_MSG: 'private_msg',     // Host -> Phone: { msgId, title, body, style, secret, ts }
  PRIVATE_ACK: 'private_ack',     // Phone -> Host: { msgId }
  PRIVATE_CLEAR: 'private_clear', // Host -> Phone: { msgId? }
  ACTION: 'action',               // Phone -> Host: { id, value } (quiz choice, text reply, custom event)
  DRAW: 'draw',                   // Phone -> Host: reliable start/end/clear/undo stroke events
  VIBRATE: 'vibrate',             // Host -> Phone: { pattern }
  CALIBRATE: 'calibrate',         // Bidirectional: reset IMU front reference
  PING: 'ping',                   // Bidirectional: { ts }
  PONG: 'pong',                   // Bidirectional: { ts }
  KICK: 'kick',                   // Host -> Phone: { reason }
};

export const TRANSPORT_MODE = {
  DUAL_DC: 'dual-dc', // Default: reliable ctrl DataChannel + unreliable input DataChannel
  KCP: 'kcp',         // Optional: KCP ARQ over raw unreliable (ordered:false, maxRetransmits:0) DataChannel
};

export const IMU_DEFAULTS = {
  HZ: 60,
  SWING_PEAK: 3.2,
  SWING_COOLDOWN_MS: 140,
};

export function genRoomCode(len = ROOM_CODE_LEN) {
  let out = '';
  const buf = new Uint32Array(1);
  for (let i = 0; i < len; i++) {
    crypto.getRandomValues(buf);
    out += ROOM_CODE_ALPHABET[buf[0] % ROOM_CODE_ALPHABET.length];
  }
  return out;
}

export function normalizeRoomCode(raw, maxLen = 8) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, maxLen);
}

/**
 * Build the mobile controller join URL, preserving subpath deployments
 * (such as GitHub Pages: https://<user>.github.io/partypad/).
 *
 * @param {string} roomCode
 * @param {string} [baseUrl] Optional explicit base URL (useful in tests or custom hosts)
 */
export function buildJoinUrl(roomCode, baseUrl) {
  let base;
  if (typeof baseUrl === 'string' && baseUrl.trim()) {
    const resolved = new URL(baseUrl, 'http://localhost/');
    resolved.search = '';
    resolved.hash = '';
    if (!resolved.pathname.endsWith('/')) {
      resolved.pathname = resolved.pathname.replace(/[^/]*$/, '');
    }
    base = resolved.href;
  } else if (typeof window !== 'undefined' && window.location?.href) {
    const resolved = new URL('./', window.location.href);
    // If opened from adapters/frontend/example-canvas.html, resolve back to app root
    resolved.pathname = resolved.pathname.replace(/\/adapters\/frontend\/?$/, '/');
    resolved.search = '';
    resolved.hash = '';
    base = resolved.href;
  } else {
    base = '/';
  }
  return `${base}#/pad?room=${encodeURIComponent(roomCode)}`;
}

/**
 * Merge optional `iceServers` into PeerJS `peerOptions` without mutating the caller's object.
 *
 * @param {object} [peerOptions]
 * @param {Array<object>} [iceServers]
 */
export function buildPeerOptions(peerOptions = {}, iceServers = null) {
  const base = { debug: 0, ...peerOptions };
  if (Array.isArray(iceServers) && iceServers.length > 0) {
    base.config = {
      ...(base.config || {}),
      iceServers,
    };
  }
  return base;
}

export function getOrCreateClientId() {
  const key = 'partypad_client_id';
  try {
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = `p_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return `p_${Math.random().toString(36).slice(2, 10)}`;
  }
}
