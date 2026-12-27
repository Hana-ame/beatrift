import './style.css';
import { bindRoleButtons, parseRoute, showScreen } from './ui/screens.js';
import { VERSION_STR } from './version.js';
import { buildPartyPadJoinUrl } from './partypad/beatriftLayout.js';

document.title = `BeatRift · 体感节奏击打 ${VERSION_STR}`;
const vBadge = document.getElementById('version-badge');
if (vBadge) vBadge.textContent = VERSION_STR;

let current = { role: null, cleanup: null };

async function startPc() {
  const { initPc } = await import('./ui/pc.js');
  stopFlow();
  current.role = 'pc';
  current.cleanup = initPc();
}

function stopFlow() {
  if (current.cleanup) {
    try { current.cleanup(); } catch (e) { console.error(e); }
  }
  current.cleanup = null;
}

bindRoleButtons();
window.addEventListener('hashchange', route);
route();

function route() {
  const { path, params } = parseRoute();
  if (path === 'pc') startPc();
  else if (path === 'mobile') {
    // 旧版手机控制器页面已退役：手机手柄统一改用 PartyPad 应用（保留 ?room= 房间码直达）
    stopFlow();
    current.role = null;
    const room = params.get('room');
    window.location.replace(buildPartyPadJoinUrl(room || ''));
  } else {
    stopFlow();
    current.role = null;
    showScreen('screen-role');
  }
}