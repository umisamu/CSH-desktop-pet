// 拖动验证：用 xdotool 驱动真实的 X 指针，走到“按下-移动-松开”完整链路。
// 运行: xvfb-run -a -s "-screen 0 1600x1000x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/drag.js
const { app, BrowserWindow, screen } = require('electron');
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

require('../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const xdo = (args) => execSync(`xdotool ${args}`, { stdio: 'ignore' });

async function dragTo(win, from, to, steps = 25) {
  const wa = screen.getPrimaryDisplay().workArea;
  const clampPt = (p) => [Math.max(4, Math.min(wa.x + wa.width - 4, Math.round(p[0]))), Math.max(4, Math.min(wa.y + wa.height - 4, Math.round(p[1])))];
  from = clampPt(from);
  to = clampPt(to);
  xdo(`mousemove ${from[0]} ${from[1]}`);
  await sleep(120);
  xdo('mousedown 1');
  await sleep(120);
  for (let i = 1; i <= steps; i++) {
    const x = Math.round(from[0] + (to[0] - from[0]) * i / steps);
    const y = Math.round(from[1] + (to[1] - from[1]) * i / steps);
    xdo(`mousemove ${x} ${y}`);
    await sleep(22);
  }
  await sleep(160);
  xdo('mouseup 1');
  await sleep(500);
}

app.whenReady().then(async () => {
  await sleep(3000);
  const win = BrowserWindow.getAllWindows()[0];
  const out = path.join(__dirname, '..', '.smoke');
  fs.mkdirSync(out, { recursive: true });
  const report = {};
  await win.webContents.executeJavaScript(`window.pet.setSkin('half')`);
  await sleep(500);

  const start = win.getBounds();
  report.start = start;
  report.workArea = screen.getPrimaryDisplay().workArea;

  // 抓角色中心（窗口内 50%, 62% 处）
  const grabX = start.x + Math.round(start.width * 0.5);
  const grabY = start.y + Math.round(start.height * 0.62);

  // 1) 拖到屏幕中间 —— 应悬浮 + 底部渐隐
  await dragTo(win, [grabX, grabY], [grabX - 800, grabY - 380]);
  report.afterDragToMiddle = win.getBounds();
  report.floatAfterMiddle = await win.webContents.executeJavaScript(
    `document.getElementById('stage').classList.contains('float')`);
  await win.webContents.capturePage().then((img) => fs.writeFileSync(path.join(out, 'drag-middle.png'), img.toPNG()));

  // 2) 再拖回底部附近 —— 应吸附贴底 + 取消渐隐
  const mid = win.getBounds();
  const gx2 = mid.x + Math.round(mid.width * 0.5);
  const gy2 = mid.y + Math.round(mid.height * 0.62);
  await dragTo(win, [gx2, gy2], [gx2 + 320, gy2 + 420]);
  report.afterDragToBottom = win.getBounds();
  report.floatAfterBottom = await win.webContents.executeJavaScript(
    `document.getElementById('stage').classList.contains('float')`);
  await win.webContents.capturePage().then((img) => fs.writeFileSync(path.join(out, 'drag-bottom.png'), img.toPNG()));

  const wa = report.workArea;
  const b = report.afterDragToBottom;
  report.dockedExactly = Math.abs((b.y + b.height) - (wa.y + wa.height)) <= 1;
  report.insideScreen = b.x >= wa.x && b.y >= wa.y && b.x + b.width <= wa.x + wa.width && b.y + b.height <= wa.y + wa.height;

  // 3) 拖到左边缘 —— 应吸附到 x=0
  const gx3 = b.x + Math.round(b.width * 0.5);
  const gy3 = b.y + Math.round(b.height * 0.62);
  await dragTo(win, [gx3, gy3], [gx3 - b.x - 20, gy3]);
  report.afterDragToLeftEdge = win.getBounds();

  fs.writeFileSync(path.join(out, 'drag-report.json'), JSON.stringify(report, null, 2));
  console.log('DRAG_REPORT_BEGIN');
  console.log(JSON.stringify(report, null, 2));
  console.log('DRAG_REPORT_END');
  app.exit(0);
});
