const $ = (sel) => document.querySelector(sel);

export function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.add('hidden'));
  $(`#${id}`)?.classList.remove('hidden');
}

export function parseRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [path, query] = raw.split('?');
  const params = new URLSearchParams(query || '');
  return { path: path || 'role', params };
}

export function navigate(hash) {
  window.location.hash = hash;
}

let bound = false;
export function bindRoleButtons({ onPc, onMobile, onMobileClassic } = {}) {
  if (bound) return;
  bound = true;
  $('#btn-pc')?.addEventListener('click', () => {
    navigate('/pc');
    onPc?.();
  });
  $('#btn-mobile')?.addEventListener('click', () => {
    // PartyPad 手机手柄：打开 PartyPad 应用（由 main.js 传 onMobile 外部跳转）
    if (onMobile) onMobile();
    else navigate('/mobile');
  });
  $('#btn-mobile-classic')?.addEventListener('click', () => {
    // 经典内置手机手柄：BeatRift 自带 #/mobile 页面
    navigate('/mobile');
    onMobileClassic?.();
  });
}

export { $ };
