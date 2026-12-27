import { chromium } from 'playwright';

const BASE = process.env.E2E_BASE || 'http://localhost:5173/';
const PARTYPAD_BASE = process.env.PARTYPAD_BASE || 'https://hana-ame.github.io/partypad/';
const results = [];
const ok = (label, cond, detail = '') => {
  results.push({ label, cond });
  console.log(`  [${cond ? 'PASS' : 'FAIL'}] ${label}${detail ? ' — ' + detail : ''}`);
};

const browser = await chromium.launch();
const ctxPc = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const ctxMobile = await browser.newContext({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
});
const pc = await ctxPc.newPage();
const mob = await ctxMobile.newPage();
const errs = [];
const watch = (p, tag) => {
  p.on('pageerror', (e) => errs.push(`${tag}: ${e.message}`));
};
watch(pc, 'PC');
watch(mob, 'PARTYPAD');

try {
  await pc.goto(BASE + '#/pc');
  await pc.waitForSelector('#pc-roomcode', { state: 'visible' });
  await pc.waitForFunction(() => /^[A-Z0-9]{6}$/.test(document.querySelector('#pc-roomcode').textContent), null, { timeout: 25000 });
  const code = (await pc.textContent('#pc-roomcode')).trim();
  ok('PC 生成 PartyPad 6 位房间码', /^[A-Z0-9]{6}$/.test(code), code);
  await pc.waitForFunction(() => document.querySelector('#pc-status').textContent.includes('已就绪'), null, { timeout: 5000 });
  ok('PC 房间已就绪', true, await pc.textContent('#pc-status'));

  await mob.goto(`${PARTYPAD_BASE}#/pad?room=${code}`);
  await pc.waitForSelector('#calib-overlay:not(.hidden)', { state: 'visible', timeout: 30000 });
  ok('手机 PartyPad 扫码加入后 PC 自动进入校准界面', true);

  await mob.waitForSelector('#view-pad.active', { state: 'visible', timeout: 20000 });
  await mob.waitForFunction(() => [...document.querySelectorAll('#pad-stage .ctrl-btn')].some((b) => b.textContent.includes('开始 / 重开')), null, { timeout: 10000 });
  const btns = await mob.$$eval('#pad-stage .ctrl-btn', (els) => els.map((b) => b.textContent.trim()));
  ok('PartyPad 收到 BeatRift 专用布局', btns.includes('设为正面') && btns.join().includes('开始 / 重开'), btns.join(' | '));

  await mob.click('#pad-imu-toggle');
  await pc.waitForFunction(() => !!window.__beatriftDebug?.getGame()?.swordVisible, null, { timeout: 15000 });
  ok('PartyPad IMU 帧到达 PC（光剑可见）', true);
  await pc.waitForTimeout(800);

  await mob.locator('#pad-stage .ctrl-btn', { hasText: '开始 / 重开' }).click();
  await pc.waitForSelector('#hud:not(.hidden)', { state: 'visible', timeout: 8000 });
  ok('手机「开始 / 重开」action 启动游戏', true);

  await pc.waitForTimeout(1500);
  const scoreBefore = await pc.textContent('#score');
  const injected = await pc.evaluate(async () => {
    const d = window.__beatriftDebug;
    const pivot = { x: 0, y: 0.5, z: 1.4 };
    const planeY = -4.4;
    let swings = 0;
    for (let i = 0; i < 80; i++) {
      const game = d.getGame();
      let best = null, bestP = Infinity;
      if (game) {
        for (const n of game.notes) {
          if (n.dead) continue;
          const y = n.mesh.position.y;
          if (y < planeY - 2.2 || y > planeY + 1.6) continue;
          const dist = n.mesh.position.distanceToSquared(new (n.mesh.position.constructor)(pivot.x, pivot.y, pivot.z));
          if (dist < bestP) { bestP = dist; best = n; }
        }
        if (best) {
          const dir = best.mesh.position.clone().sub(new (best.mesh.position.constructor)(pivot.x, pivot.y, pivot.z)).normalize();
          d.handleMotion({ dir: { x: dir.x, y: dir.y, z: dir.z }, omega: 4, hit: 4 });
          swings++;
        }
      }
      await new Promise((r) => setTimeout(r, 90));
    }
    return swings;
  });
  await pc.waitForTimeout(800);
  const scoreAfter = await pc.textContent('#score');
  ok('PC 计分增长（注入命中）', Number(scoreAfter) > Number(scoreBefore), `注入 ${injected} 次, ${scoreBefore} -> ${scoreAfter}`);

  const lives = await pc.textContent('#lives');
  ok('PC 生命显示', lives.length > 0, lives);

  const ping = await mob.textContent('#pad-ping');
  ok('PartyPad 收到主机 PONG（ping 有读数）', /\d+\s*ms/.test(ping), ping);
} catch (e) {
  ok('EXCEPTION', false, e.message);
}

console.log('\n--- page errors ---');
if (errs.length === 0) console.log('  (none)');
else errs.forEach((e) => console.log('  ' + e));

const passed = results.filter((r) => r.cond).length;
console.log(`\nPass ${passed}/${results.length}`);
await browser.close();
process.exit(results.every((r) => r.cond) ? 0 : 1);