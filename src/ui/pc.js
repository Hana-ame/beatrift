import { showScreen, navigate, $ } from './screens.js';
import { GAME, DIFFICULTY, DEFAULT_DIFFICULTY, genRoomCode } from '../constants.js';
import { P } from '../net/protocol.js';
import QRCode from 'qrcode';
import { PartyHost } from '../partypad/sdk/PartyHost.js';
import { BEATRIFT_PP_LAYOUT, buildPartyPadJoinUrl } from '../partypad/beatriftLayout.js';
import { qNormalize, qRotate } from '../../lib/attitude.js';
import { startGame, handleMotion, handleControl } from '../game/index.js';
import * as discovery from '../net/discovery.js';
import { createHost } from '../net/connection.js';
import { buildJoinUrl as buildClassicJoinUrl } from '../net/joinUrl.js';

const HINT_PRIVATE = {
  title: 'BeatRift 连接成功',
  body: '① 点手机顶部「体感: 关」→「体感: 开」并允许动作权限\n② 握持手机，让顶边指向 PC 屏幕，点手机顶部「校准正面」或手机右侧「设为正面」\n③ 不开体感也能玩: 直接拖左下摇杆瞄准',
  style: 'card',
  secret: false,
};

const PAD_MODE_KEY = 'beatrift_pad_mode';
const PAD_ROOM_HINTS = {
  partypad: '手机用 PartyPad 扫码或输入 6 位房间码加入; 连接后打开「体感」并让手机顶边指向屏幕, 点「校准正面」或「设为正面」完成校准 (不开体感也可拖左下摇杆瞄准)',
  classic: '手机扫描二维码, 或在手机打开 BeatRift 首页选「经典手机手柄 (原版内置页)」输入 5 位房间码加入; 连接后像握光剑般手持手机, 手机顶边指向屏幕, 点「设为正面 (校准)」',
};

function readPadMode() {
  try {
    return localStorage.getItem(PAD_MODE_KEY) === 'classic' ? 'classic' : 'partypad';
  } catch {
    return 'partypad';
  }
}

export function initPc() {
  const ac = new AbortController();
  const sig = { signal: ac.signal };

  const els = {
    status: $('#pc-status'),
    code: $('#pc-roomcode'),
    qr: $('#pc-qr'),
    hint: $('#pc-room-hint'),
    start: $('#pc-start'),
    solo: $('#pc-solo'),
    devices: $('#pc-devices'),
    newcode: $('#pc-newcode'),
    padBtns: [...document.querySelectorAll('.pad-mode-btn')],
  };
  let padMode = readPadMode(); // 'partypad' | 'classic'
  let ppHost = null;           // PartyHost 实例（PartyPad 房间主机）
  let classicHost = null;      // 经典内置手机手柄的 PeerJS 主机（#/mobile）
  let cleanupAnnounce = null;  // 经典模式 MQTT 房间广播清理函数
  let roomCode = '';
  let hostEpoch = 0;           // 防止并发 makeHost / 模式切换时旧实例回写
  let activePlayerId = null;   // 当前操控光剑的 PartyPad 玩家 id
  let connected = false;       // 当前所选手柄是否已连接
  let lastMotionTs = 0;        // 最近一次 PartyPad IMU 体感帧时间（用于判断摇杆回退是否生效）
  let diff = DEFAULT_DIFFICULTY;
  let song = 'pulse';

  const songBtns = [...document.querySelectorAll('.song-btn')];
  const setSong = (id) => {
    song = id;
    songBtns.forEach((b) => b.classList.toggle('active', b.dataset.song === id));
  };
  songBtns.forEach((b) => b.addEventListener('click', () => setSong(b.dataset.song), sig));
  setSong(song);

  const roomDiffBtns = [...document.querySelectorAll('.room-diff-btn')];
  const setRoomDiff = (id) => {
    if (!DIFFICULTY[id]) return;
    diff = id;
    roomDiffBtns.forEach((b) => b.classList.toggle('active', b.dataset.diff === id));
  };
  roomDiffBtns.forEach((b) => b.addEventListener('click', () => setRoomDiff(b.dataset.diff), sig));
  setRoomDiff(diff);

  const setStatus = (text, ok) => {
    if (!els.status) return;
    els.status.textContent = text;
    els.status.classList.toggle('ok', !!ok);
  };

  function syncPadModeUI() {
    els.padBtns.forEach((b) => {
      b.classList.toggle('active', b.dataset.pad === padMode);
    });
    if (els.hint) els.hint.textContent = PAD_ROOM_HINTS[padMode];
  }

  function refreshCodeUI() {
    if (els.code) els.code.textContent = roomCode || (padMode === 'classic' ? '-----' : '------');
    if (els.qr && roomCode) {
      const target = padMode === 'classic' ? buildClassicJoinUrl(roomCode) : buildPartyPadJoinUrl(roomCode);
      QRCode.toCanvas(els.qr, target, { width: 256, margin: 1 })
        .catch((e) => console.error('qr failed', e));
    }
  }

  // 设备列表：PartyPad 走多玩家列表；经典模式只有单个连接状态。全部用 createElement + textContent，
  // 手机端昵称属于外部输入，不拼 innerHTML。
  function renderDevices() {
    if (!els.devices) return;
    els.devices.classList.remove('hidden');
    els.devices.textContent = '';
    if (padMode === 'classic') {
      const row = document.createElement('div');
      row.className = 'device-item';
      const label = document.createElement('span');
      label.textContent = connected ? '经典手机手柄已连接' : '正在等待经典手机手柄…';
      const dot = document.createElement('span');
      dot.className = `dot${connected ? ' on' : ''}`;
      row.append(label, dot);
      els.devices.appendChild(row);
      return;
    }
    const allPlayers = ppHost ? ppHost.getPlayers() : [];
    // 隐藏已断开的旧手柄记录（保留 PartyHost 记录用于同一标签页刷新后的槽位恢复）
    const players = allPlayers.filter((p) => p.connected || p.id === activePlayerId);
    const title = document.createElement('div');
    title.className = 'devices-title';
    title.textContent = players.length
      ? `PartyPad 设备 (${players.filter((p) => p.connected).length}/${players.length} 在线)`
      : '正在等待 PartyPad 设备…';
    els.devices.appendChild(title);
    for (const p of players) {
      const row = document.createElement('div');
      row.className = 'device-item';
      const label = document.createElement('span');
      const rawName = String(p.name || `玩家 ${(p.slot ?? 0) + 1}`).slice(0, 24);
      const tag = p.id === activePlayerId ? (p.connected ? ' · 操控中' : ' · 操控中(已断开)') : (p.connected ? '' : ' · 已断开');
      label.textContent = `${rawName} · 槽位 ${(p.slot ?? 0) + 1}${tag}`;
      const dot = document.createElement('span');
      dot.className = `dot${p.connected ? ' on' : ''}`;
      row.append(label, dot);
      els.devices.appendChild(row);
    }
  }

  function isActiveConnected() {
    if (!ppHost || !activePlayerId) return false;
    return ppHost.getPlayers().some((p) => p.id === activePlayerId && p.connected);
  }

  // 传给游戏内核的「手机通道」适配器（PartyPad 模式）: 把 BeatRift 的 P.* 控制消息翻译成 PartyPad 的震动 / 私信卡片
  const hostAdapter = {
    sendControl(msg) {
      const pp = ppHost;
      const pid = activePlayerId;
      if (!msg || !pp || !pid) return;
      if (msg.t === P.VIBRATE) {
        const s = Math.min(Math.max(Number(msg.strength) || 0.6, 0.1), 1.5);
        pp.vibrate(pid, [Math.round(12 + s * 55)]);
      } else if (msg.t === P.START) {
        pp.clearPrivateMessages(pid);
        pp.vibrate(pid, [45]);
      } else if (msg.t === P.END) {
        pp.vibrate(pid, [90, 50, 130]);
        const score = msg.score ?? 0;
        const acc = msg.acc ?? 0;
        const combo = msg.maxCombo ?? 0;
        const title = msg.cleared ? `🎉 曲目完成 · ${msg.rank || 'S'}` : '对局结束';
        pp.sendPrivateMessage(pid, {
          title,
          body: `得分 ${score} · 命中率 ${acc}%\n最高连击 ${combo}`,
          style: 'card',
          secret: false,
        });
      }
      // P.STATE 等高频状态 PartyPad 手柄没有对应面板，直接忽略（PartyPad 顶部自带 RTT ping）
    },
  };

  function onControlMsg(msg) {
    if (!msg) return;
    if (msg.t === P.READY && msg.diff && DIFFICULTY[msg.diff]) setRoomDiff(msg.diff);
    handleControl(msg);
  }

  // ======================= PartyPad 手机手柄 =======================

  function givePhoneSetup(pid) {
    if (!ppHost) return;
    const pp = ppHost;
    pp.setPlayerLayout(pid, BEATRIFT_PP_LAYOUT);
    pp.sendPrivateMessage(pid, HINT_PRIVATE);
    pp.vibrate(pid, [35]);
    // PartyPad 手机端在 WELCOME 到达的瞬间可能还没创建 ControllerUI，会漏掉首包 layout / 私信；
    // 加入后 0.5s / 1.6s 各补发一次布局（幂等），0.5s 时补发一次操作提示。
    const stillHere = () => ppHost === pp && pp.getPlayers().some((p) => p.id === pid && p.connected);
    setTimeout(() => {
      if (!stillHere()) return;
      pp.setPlayerLayout(pid, BEATRIFT_PP_LAYOUT);
      pp.sendPrivateMessage(pid, HINT_PRIVATE);
    }, 500);
    setTimeout(() => {
      if (stillHere()) pp.setPlayerLayout(pid, BEATRIFT_PP_LAYOUT);
    }, 1600);
  }

  function activatePlayer(pid, player, isReconnect) {
    const pp = ppHost;
    if (!pp) return;
    activePlayerId = pid;
    connected = true;
    renderDevices();
    if (els.start) els.start.disabled = false;
    givePhoneSetup(pid);
    const gameVisible = !document.querySelector('#screen-game')?.classList.contains('hidden');
    if (gameVisible) {
      // 已有对局/校准画面: 不打断；重连时手机 IMU 参考系可能重置，重新锚定光剑正面
      if (isReconnect) onControlMsg({ t: P.RECALIB });
      setStatus('PartyPad 已连接', true);
      return;
    }
    setStatus('PartyPad 已连接，校准光剑中…', true);
    startGame({ host: hostAdapter, roomCode: pp.roomCode, diff, song, calibrate: true, pad: 'partypad' });
    showScreen('screen-game');
  }

  function handleActiveLost() {
    if (!ppHost || isActiveConnected()) return;
    connected = false;
    if (els.start) els.start.disabled = true;
    // 旧手柄掉线/换标签页重新加入: 若房间里有在线的新手柄, 自动把操控权交给它
    const fallback = ppHost.getPlayers().find((p) => p.connected);
    if (fallback) {
      activatePlayer(fallback.id, fallback, true);
      return;
    }
    renderDevices();
    setStatus('PartyPad 手机已断开，等待重新扫码连接…', false);
  }

  function bindHostEvents(pp) {
    pp.on('playerJoin', (pid, player) => {
      if (pp !== ppHost) return;
      if (!isActiveConnected()) {
        activatePlayer(pid, player, false);
      } else if (pid !== activePlayerId) {
        // 单人光剑: 其他玩家只发布局与提示，不抢当前操控权
        givePhoneSetup(pid);
        renderDevices();
      }
    });
    pp.on('playerReconnect', (pid, player) => {
      if (pp !== ppHost) return;
      if (!isActiveConnected() || pid === activePlayerId) {
        activatePlayer(pid, player, true);
      } else {
        givePhoneSetup(pid);
        renderDevices();
      }
    });
    pp.on('playerLeave', (pid) => {
      if (pp !== ppHost) return;
      renderDevices();
      if (pid === activePlayerId && !isActiveConnected()) handleActiveLost();
    });
    // 体感 IMU 帧: PartyPad q 是相对参考系的设备姿态四元数, 取手机顶边 (0,1,0) 旋转后的世界方向当作光剑方向
    pp.on('motion', (pid, frame) => {
      if (pp !== ppHost || pid !== activePlayerId || !frame?.q) return;
      lastMotionTs = performance.now();
      const dir = qRotate(qNormalize(frame.q), { x: 0, y: 1, z: 0 });
      handleMotion({ dir, omega: Number(frame.omega) || 0, hit: Number(frame.hit) || 0 });
    });
    // 摇杆回退瞄准: 未开体感（或 500ms 内没有体感帧）时, 左下摇杆等价于屏幕上的鼠标/触控指针
    pp.on('input', (pid, frame) => {
      if (pp !== ppHost || pid !== activePlayerId || !frame) return;
      if (performance.now() - lastMotionTs < 500) return;
      const lx = Number(frame.lx) || 0;
      const ly = Number(frame.ly) || 0;
      if (Math.hypot(lx, ly) < 0.08) return;
      const canvas = document.querySelector('#game-canvas');
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const clientX = rect.left + Math.max(0, Math.min(1, lx * 0.5 + 0.5)) * rect.width;
      const clientY = rect.top + Math.max(0, Math.min(1, ly * 0.5 + 0.5)) * rect.height;
      try {
        canvas.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, bubbles: true, pointerType: 'touch' }));
      } catch { /* noop */ }
    });
    pp.on('action', (pid, evt) => {
      if (pp !== ppHost || pid !== activePlayerId) return;
      const id = String(evt?.id || '');
      if (id === 'beatrift_calib') onControlMsg({ t: P.RECALIB });
      else if (id === 'beatrift_start') onControlMsg({ t: P.START, bpm: GAME.BPM });
    });
    // [BeatRift vendor patch] 手机顶部「校准正面」: PartyPad 重置了 IMU 参考系, 主机同步重锚
    pp.on('calibrate', (pid) => {
      if (pp !== ppHost || pid !== activePlayerId) return;
      onControlMsg({ t: P.RECALIB });
    });
    pp.on('error', (e) => console.error('[pc] partypad error', e));
  }

  async function makePartyHost(epoch) {
    setStatus('正在创建 PartyPad 房间（PeerJS 信令）…');
    const pp = new PartyHost({ defaultLayout: BEATRIFT_PP_LAYOUT });
    bindHostEvents(pp);
    try {
      await pp.start();
    } catch (e) {
      if (epoch === hostEpoch) {
        console.error(e);
        try { pp.destroy(); } catch { /* noop */ }
        setStatus('信令服务器连不上，点「换一个」重试，或直接「单机鼠标/触控畅玩」', false);
      } else {
        try { pp.destroy(); } catch { /* noop */ }
      }
      return;
    }
    if (epoch !== hostEpoch) {
      try { pp.destroy(); } catch { /* noop */ }
      return;
    }
    ppHost = pp;
    roomCode = pp.roomCode;
    refreshCodeUI();
    renderDevices();
    setStatus('房间已就绪 · 手机用 PartyPad 扫码或输入 6 位房间码加入', true);
  }

  // ======================= 经典内置手机手柄 (#/mobile) =======================

  function classicHandlers() {
    return {
      onOpen() {
        if (padMode !== 'classic' || !classicHost) return;
        connected = true;
        renderDevices();
        if (els.start) els.start.disabled = false;
        setStatus('已连接, 校准光剑中…', true);
        startGame({ host: classicHost, roomCode, diff, song, calibrate: true, pad: 'classic' });
        showScreen('screen-game');
      },
      onControl(msg) {
        if (msg?.t === P.PING) classicHost?.sendControl({ t: P.PONG, ts: msg.ts });
        if (msg?.t === P.READY && msg.diff && DIFFICULTY[msg.diff]) {
          setRoomDiff(msg.diff);
        }
        handleControl(msg);
      },
      onMotion(frame) {
        if (padMode !== 'classic') return;
        handleMotion(frame);
      },
      onClose() {
        if (padMode !== 'classic') return;
        connected = false;
        if (els.start) els.start.disabled = true;
        renderDevices();
        setStatus('手机已断开', false);
      },
      onError(e) { console.error('[pc] classic conn error', e); },
    };
  }

  async function announceClassic(epoch, host) {
    if (epoch !== hostEpoch || padMode !== 'classic' || classicHost !== host) return;
    setStatus('正在启动房间发现服务…');
    const ok = await discovery.connect();
    if (epoch !== hostEpoch || padMode !== 'classic' || classicHost !== host) return;
    cleanupAnnounce?.();
    if (ok) {
      cleanupAnnounce = discovery.pcAnnounce(roomCode, host.id);
      setStatus('房间已广播 · 手机扫码或在 BeatRift 首页选「经典手机手柄」输入 5 位房间码加入', true);
    } else {
      setStatus('房间已就绪（发现服务不可用，请在手机输入 5 位房间码连接）', true);
    }
  }

  async function makeClassicHost(epoch, attempt = 0, freshCode = false) {
    if (epoch !== hostEpoch) return;
    if (freshCode) {
      roomCode = genRoomCode();
      refreshCodeUI();
    }
    renderDevices();
    setStatus(attempt > 0 ? `正在重连经典信令服务器 (${attempt}/3)…` : '正在创建经典房间（PeerJS 信令）…');
    try {
      const host = await createHost(roomCode, classicHandlers());
      if (epoch !== hostEpoch) {
        try { host.close(); } catch { /* noop */ }
        return;
      }
      classicHost = host;
      renderDevices();
      await announceClassic(epoch, host);
    } catch (e) {
      if (epoch !== hostEpoch) return;
      if (e?.type === 'unavailable-id') {
        return makeClassicHost(epoch, 0, true);
      }
      if (attempt < 3) {
        setTimeout(() => {
          if (epoch === hostEpoch) makeClassicHost(epoch, attempt + 1, false);
        }, 800);
        return;
      }
      console.error(e);
      setStatus('信令服务器连不上, 可点「换一个」重试或直接「单机鼠标/触控畅玩」', false);
    }
  }

  // ======================= 主机生命周期 =======================

  function disposeHost() {
    if (ppHost) {
      try { ppHost.destroy(); } catch { /* noop */ }
    }
    ppHost = null;
    activePlayerId = null;
    lastMotionTs = 0;
    cleanupAnnounce?.();
    cleanupAnnounce = null;
    if (classicHost) {
      try { classicHost.close(); } catch { /* noop */ }
    }
    classicHost = null;
    try { discovery.close(); } catch { /* noop */ }
    connected = false;
    if (els.start) els.start.disabled = true;
  }

  async function makeHost() {
    const epoch = ++hostEpoch;
    disposeHost();
    roomCode = '';
    refreshCodeUI();
    renderDevices();
    if (padMode === 'classic') {
      await makeClassicHost(epoch, 0, true);
    } else {
      await makePartyHost(epoch);
    }
  }

  function onStart() {
    if (!connected) return;
    if (padMode === 'classic') {
      if (!classicHost) return;
      classicHost.sendControl({ t: P.START, bpm: GAME.BPM });
      startGame({ host: classicHost, roomCode, diff, song, keepCalib: true, pad: 'classic' });
    } else {
      if (!ppHost) return;
      startGame({ host: hostAdapter, roomCode: ppHost.roomCode, diff, song, keepCalib: true, pad: 'partypad' });
    }
    showScreen('screen-game');
  }

  function onSolo() {
    // 单机也走「校准/开始」覆盖层: 可选难度、可切无敌练习, 准备好再点开始
    startGame({ host: null, roomCode: '', diff, song, solo: true, calibrate: true, keepCalib: false });
    showScreen('screen-game');
  }

  // 心跳看门狗: 手机关标签页/断网时 WebRTC close 可能很慢甚至不触发（PartyHost 依赖 conn close）。
  // PartyPad 手机端每 1.5s 发 PING（以及 60Hz input/motion），8s 没任何消息就判定掉线并让出操控权。
  const STALE_MS = 8000;
  const livenessTimer = setInterval(() => {
    if (!ppHost) return;
    const now = Date.now();
    let activeLost = false;
    for (const p of ppHost.getPlayers()) {
      if (p.connected && now - (p.lastSeen || 0) > STALE_MS) {
        p.connected = false;
        if (p.id === activePlayerId) activeLost = true;
      }
    }
    if (activeLost) handleActiveLost();
  }, 2000);

  showScreen('screen-pc');
  syncPadModeUI();
  refreshCodeUI();
  makeHost();
  if (import.meta.env.DEV) {
    window.__beatriftPcDebug = {
      getHost: () => ppHost,
      getClassicHost: () => classicHost,
      getActive: () => activePlayerId,
      getMode: () => padMode,
    };
  }

  els.padBtns.forEach((b) => b.addEventListener('click', () => {
    const mode = b.dataset.pad === 'classic' ? 'classic' : 'partypad';
    if (mode === padMode) return;
    padMode = mode;
    try { localStorage.setItem(PAD_MODE_KEY, padMode); } catch { /* noop */ }
    syncPadModeUI();
    makeHost();
  }, sig));
  els.newcode?.addEventListener('click', () => {
    makeHost();
  }, sig);
  els.start?.addEventListener('click', onStart, sig);
  if (els.start) els.start.disabled = true;
  els.solo?.addEventListener('click', onSolo, sig);
  $('#pc-back')?.addEventListener('click', () => navigate('/'), sig);

  return () => {
    hostEpoch += 1;
    ac.abort();
    clearInterval(livenessTimer);
    disposeHost();
  };
}