// 录一段演示动画的帧：真实 Electron 渲染 + 真实鼠标输入事件（sendInputEvent）
// 时间线：待机 → 单击反应 → 双击 → 睡着 → 点击叫醒 → 悬浮渐隐 + 奶茶
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/animate.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

require('../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.join(__dirname, '..', '.anim');
const FRAME_MS = 100;
const TOTAL = 11200;

// 每个表情图里“不透明、最靠近身体中心”的归一化点击点（由素材 alpha 计算）
const HIT = {
  1: [0.495, 0.533], 2: [0.505, 0.535], 3: [0.532, 0.534],
  4: [0.495, 0.551], 5: [0.51, 0.546], 6: [0.542, 0.547],
  7: [0.495, 0.562], 8: [0.52, 0.549], 9: [0.52, 0.544],
};

app.whenReady().then(async () => {
  await sleep(3200);
  const win = BrowserWindow.getAllWindows()[0];
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  await win.webContents.executeJavaScript(`window.pet.setSkin('half')`);
  await win.webContents.executeJavaScript(`window.pet.setSize('medium')`);
  await sleep(500);

  async function hitPoint() {
    const src = await win.webContents.executeJavaScript(`document.getElementById('pet').getAttribute('src')`);
    const n = Number((/(\d+)\.png/.exec(src) || [])[1] || 1);
    const r = await win.webContents.executeJavaScript(
      `(() => { const r = document.getElementById('pet').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })()`);
    const f = HIT[n] || [0.5, 0.54];
    return { x: Math.round(r.x + r.w * f[0]), y: Math.round(r.y + r.h * f[1]) };
  }

  async function click() {
    const p = await hitPoint();
    win.webContents.sendInputEvent({ type: 'mouseMove', x: p.x, y: p.y });
    await sleep(30);
    win.webContents.sendInputEvent({ type: 'mouseDown', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    await sleep(40);
    win.webContents.sendInputEvent({ type: 'mouseUp', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  }

  async function dblclick() {
    const p = await hitPoint();
    win.webContents.sendInputEvent({ type: 'mouseMove', x: p.x, y: p.y });
    await sleep(30);
    for (let i = 0; i < 2; i++) {
      win.webContents.sendInputEvent({ type: 'mouseDown', x: p.x, y: p.y, button: 'left', clickCount: i + 1 });
      await sleep(30);
      win.webContents.sendInputEvent({ type: 'mouseUp', x: p.x, y: p.y, button: 'left', clickCount: i + 1 });
      await sleep(70);
    }
  }

  const t0 = Date.now();
  win.webContents.send('pet:talk'); // 开场先冒一句，给 GIF 开头加料
  const at = (ms, fn) => setTimeout(() => { Promise.resolve(fn()).catch((e) => console.error('[anim]', e.message)); }, ms);
  const stamps = [];
  const timeline = [];

  at(600, () => { timeline.push([600, 'click']); return click(); });
  at(2900, () => { timeline.push([2900, 'dblclick']); return dblclick(); });
  at(5500, () => { timeline.push([5500, 'sleep']); win.webContents.send('pet:emote', 4); });
  at(7100, () => { timeline.push([7100, 'wake-click']); return click(); });
  at(9000, () => {
    timeline.push([9000, 'float+drink']);
    win.webContents.send('pet:state', { fade: true, talk: true, size: 'medium' });
    win.webContents.send('pet:emote', 8);
  });

  let i = 0;
  const samples = [];
  while (Date.now() - t0 < TOTAL) {
    const target = t0 + i * FRAME_MS;
    const wait = target - Date.now();
    if (wait > 0) await sleep(wait);
    const png = (await win.webContents.capturePage()).toPNG();
    fs.writeFileSync(path.join(OUT, `f${String(i).padStart(4, '0')}.png`), png);
    stamps.push(Date.now() - t0);
    try {
      const s = await win.webContents.executeJavaScript(
        `(() => { const i=document.getElementById('pet'); const b=document.getElementById('bubble');
           return i.getAttribute('src') + '|' + (b.classList.contains('show') ? b.textContent : ''); })()`);
      samples.push([Date.now() - t0, s]);
    } catch (_) { /* 忽略 */ }
    i += 1;
  }

  fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify({ stamps, timeline, samples }));
  console.log('ANIM_OK frames=' + stamps.length);
  for (const [t, s] of samples) console.log('S', t, s);
  app.exit(0);
});
