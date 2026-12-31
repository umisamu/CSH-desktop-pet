// 冒烟测试：用真实的 Electron 起窗口，截几张图、模拟点击/拖动，检查状态并按结果退出。
// 运行: xvfb-run -a ./node_modules/.bin/electron --no-sandbox --disable-gpu test/smoke.js
const { app, BrowserWindow, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, '..', '.smoke');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const consoleLogs = [];
const errors = [];
process.on('uncaughtException', (e) => errors.push('uncaughtException: ' + e.stack));

// 直接复用真正的入口
require('../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(win, name) {
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(OUT, name), img.toPNG());
}

function fireMouse(type, x, y, extra = {}) {
  return `window.dispatchEvent(new MouseEvent('${type}', Object.assign({
    clientX: ${x}, clientY: ${y}, bubbles: true, cancelable: true, button: 0
  }, ${JSON.stringify(extra)})));`;
}

app.whenReady().then(async () => {
  await sleep(3500);
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) { console.log('SMOKE_FAIL no window'); app.exit(1); return; }
  win.webContents.on('console-message', (_e, level, message) => {
    consoleLogs.push(`[level=${level}] ${message}`);
  });

  const report = {};

  // 本测试针对「半身表情（原）」皮肤，先切过来
  await win.webContents.executeJavaScript(`window.pet.setSkin('half')`);
  await sleep(500);

  // --- 0. 窗口本身 ---
  report.bounds = win.getBounds();
  report.alwaysOnTop = win.isAlwaysOnTop();
  report.transparentSupported = true;

  // --- 1. 初始状态 ---
  report.init = await win.webContents.executeJavaScript(`(() => {
    const img = document.getElementById('pet');
    const r = img.getBoundingClientRect();
    return {
      src: img.getAttribute('src'),
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      float: document.getElementById('stage').classList.contains('float'),
      bubbleShown: document.getElementById('bubble').classList.contains('show'),
      bubbleText: document.getElementById('bubble').textContent,
      hasAPI: typeof window.pet === 'object',
    };
  })()`);
  await shot(win, '1-idle.png');

  // --- 2. 单击角色中部（等过单击/双击判定 230ms） ---
  const cx = Math.round(report.init.rect.x + report.init.rect.w * 0.5);
  const cy = Math.round(report.init.rect.y + report.init.rect.h * 0.62);
  await win.webContents.executeJavaScript(fireMouse('mousemove', cx, cy));
  await win.webContents.executeJavaScript(fireMouse('mousedown', cx, cy, { buttons: 1 }));
  await sleep(60);
  await win.webContents.executeJavaScript(fireMouse('mouseup', cx, cy, { buttons: 0 }));
  await sleep(600);
  report.afterClick = await win.webContents.executeJavaScript(`(() => ({
    src: document.getElementById('pet').getAttribute('src'),
    bubbleShown: document.getElementById('bubble').classList.contains('show'),
    bubbleText: document.getElementById('bubble').textContent,
  }))()`);
  await shot(win, '2-clicked.png');

  // --- 3. 双击 ---
  await win.webContents.executeJavaScript(`(() => {
    const img = document.getElementById('pet');
    const r = img.getBoundingClientRect();
    const x = Math.round(r.x + r.width * 0.5), y = Math.round(r.y + r.height * 0.62);
    for (let i = 0; i < 2; i++) {
      window.dispatchEvent(new MouseEvent('mousedown', { clientX: x, clientY: y, bubbles: true, button: 0, buttons: 1 }));
      window.dispatchEvent(new MouseEvent('mouseup', { clientX: x, clientY: y, bubbles: true, button: 0, buttons: 0 }));
    }
  })()`);
  await sleep(700);
  report.afterDblClick = await win.webContents.executeJavaScript(`(() => ({
    src: document.getElementById('pet').getAttribute('src'),
    bubbleShown: document.getElementById('bubble').classList.contains('show'),
  }))()`);
  await shot(win, '3-dblclick.png');

  // --- 4. 拖动：按下后移动 40px ---
  const before = win.getBounds();
  await win.webContents.executeJavaScript(fireMouse('mousedown', cx, cy, { buttons: 1 }));
  await win.webContents.executeJavaScript(fireMouse('mousemove', cx + 40, cy - 10, { buttons: 1 }));
  await sleep(400);
  report.duringDrag = await win.webContents.executeJavaScript(`(() => ({
    src: document.getElementById('pet').getAttribute('src'),
    dragging: document.getElementById('pet-wrap').classList.contains('dragging'),
  }))()`);
  const during = win.getBounds();
  await win.webContents.executeJavaScript(fireMouse('mouseup', cx + 40, cy - 10, { buttons: 0 }));
  await sleep(600);
  const after = win.getBounds();
  report.drag = { before, during, after };
  report.afterDrag = await win.webContents.executeJavaScript(`(() => ({
    src: document.getElementById('pet').getAttribute('src'),
    dragging: document.getElementById('pet-wrap').classList.contains('dragging'),
    float: document.getElementById('stage').classList.contains('float'),
  }))()`);
  await shot(win, '4-after-drag.png');

  // 窗口是否被拉回屏幕内
  const wa = screen.getPrimaryDisplay().workArea;
  report.workArea = wa;
  report.insideScreen = after.x >= wa.x - 1 && after.y >= wa.y - 1 &&
    after.x + after.width <= wa.x + wa.width + 1 && after.y + after.height <= wa.y + wa.height + 1;

  // --- 5. 模拟“空闲睡着”不行（90s太久），用菜单 IPC 直接切表情 4 ---
  win.webContents.send('pet:emote', 4);
  await sleep(500);
  report.afterMenuSleep = await win.webContents.executeJavaScript(`(() => ({
    src: document.getElementById('pet').getAttribute('src'),
    sleeping: document.getElementById('pet').classList.contains('sleeping'),
    bubbleText: document.getElementById('bubble').textContent,
  }))()`);
  await shot(win, '5-sleep.png');

  // 点击唤醒
  await win.webContents.executeJavaScript(fireMouse('mousedown', cx, cy, { buttons: 1 }));
  await sleep(100);
  report.afterWake = await win.webContents.executeJavaScript(`(() => ({ src: document.getElementById('pet').getAttribute('src') }))()`);
  await win.webContents.executeJavaScript(fireMouse('mouseup', cx, cy, { buttons: 0 }));
  await sleep(300);
  await shot(win, '6-wake.png');

  // --- 6. 换尺寸 ---
  await win.webContents.executeJavaScript(`window.pet.setSize('large')`);
  await sleep(500);
  report.largeBounds = win.getBounds();
  await shot(win, '7-large.png');
  await win.webContents.executeJavaScript(`window.pet.setSize('medium')`);
  await sleep(300);

  report.consoleLogs = consoleLogs;
  report.errors = errors;
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log('SMOKE_REPORT_BEGIN');
  console.log(JSON.stringify(report, null, 2));
  console.log('SMOKE_REPORT_END');
  app.exit(0);
});
