// 新功能演示帧：随机表演 → 摸头 → 番茄钟胶囊
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/animate-features.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// 用正常的 25/5 分钟番茄钟配置（胶囊显示 25:00）
const cfgPath = path.join(app.getPath('userData'), 'pet-config.json');
try {
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify({
    size: 'medium', alwaysOnTop: true, autoLaunch: false, talk: true,
    chime: true, eyeRest: false, hotkeys: true, focusMin: 25, breakMin: 5, skin: 'full', x: null, y: null,
  }), 'utf8');
} catch (_) { /* ignore */ }

require('../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.join(__dirname, '..', '.anim2');
const FRAME_MS = 100;
const TOTAL = 12600;

app.whenReady().then(async () => {
  await sleep(3200);
  const win = BrowserWindow.getAllWindows()[0];
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  await win.webContents.executeJavaScript(`window.pet.setSize('medium')`);
  await sleep(400);

  const rectOf = () => win.webContents.executeJavaScript(
    `(() => { const r = document.getElementById('pet').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })()`);

  async function clickHead() {
    const r = await rectOf();
    const x = Math.round(r.x + r.w * 0.5);
    const y = Math.round(r.y + r.h * 0.12); // 全身站姿的头部命中点
    win.webContents.sendInputEvent({ type: 'mouseMove', x, y });
    await sleep(30);
    win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    await sleep(40);
    win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
  }

  const t0 = Date.now();
  const at = (ms, fn) => setTimeout(() => { Promise.resolve(fn()).catch((e) => console.error('[anim2]', e.message)); }, ms);

  at(0, () => win.webContents.send('pet:talk'));
  at(700, () => win.webContents.send('pet:show'));           // 随机表演 5 个表情 ≈ 5.75s
  at(6900, () => win.webContents.send('pet:emote', 1));       // 固定到 emote1 方便点中头部
  at(7600, () => clickHead());                                // 摸头 → 害羞 + pat 台词
  at(9800, () => win.webContents.executeJavaScript(`window.pet.pomodoroStart('focus')`)); // 番茄钟开始（25:00）

  const stamps = [];
  const samples = [];
  let i = 0;
  while (Date.now() - t0 < TOTAL) {
    const target = t0 + i * FRAME_MS;
    const wait = target - Date.now();
    if (wait > 0) await sleep(wait);
    const png = (await win.webContents.capturePage()).toPNG();
    fs.writeFileSync(path.join(OUT, `f${String(i).padStart(4, '0')}.png`), png);
    stamps.push(Date.now() - t0);
    try {
      const s = await win.webContents.executeJavaScript(
        `(() => { const i=document.getElementById('pet'); const b=document.getElementById('bubble'); const t=document.getElementById('timer');
           return i.getAttribute('src') + '|' + (b.classList.contains('show') ? b.textContent : '') + '|' + (t.classList.contains('show') ? document.getElementById('timer-mode').textContent + ' ' + document.getElementById('timer-clock').textContent : ''); })()`);
      samples.push([Date.now() - t0, s]);
    } catch (_) { /* ignore */ }
    i += 1;
  }

  fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify({ stamps, samples }));
  console.log('ANIM2_OK frames=' + stamps.length);
  app.exit(0);
});
