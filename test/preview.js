// 生成效果预览素材：用真实 Electron 渲染 9 个表情 + 气泡 + 悬浮态截图到 .preview/
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/preview.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

require('../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.join(__dirname, '..', '.preview');

app.whenReady().then(async () => {
  await sleep(3200);
  const win = BrowserWindow.getAllWindows()[0];
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  async function shot(name) {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, name), img.toPNG());
  }

  // 固定为 medium 尺寸并贴底；预览图用的是「半身表情（原）」皮肤
  await win.webContents.executeJavaScript(`window.pet.setSkin('half')`);
  await win.webContents.executeJavaScript(`window.pet.setSize('medium')`);
  await sleep(500);

  // 9 个表情（每个都会带对应台词气泡）
  for (let n = 1; n <= 9; n++) {
    win.webContents.send('pet:emote', n);
    await sleep(700);
    await shot(`emote${n}.png`);
  }

  // 悬浮态（底部渐隐）：告诉渲染层当前未贴底
  win.webContents.send('pet:state', { fade: true, talk: true, size: 'medium' });
  await sleep(200);
  win.webContents.send('pet:emote', 8);
  await sleep(700);
  await shot('float-drink.png');
  win.webContents.send('pet:emote', 6);
  await sleep(700);
  await shot('float-shy.png');

  // 贴底 + 气泡（回到贴底视觉）
  win.webContents.send('pet:state', { fade: false, talk: true, size: 'medium' });
  await sleep(200);
  win.webContents.send('pet:talk');
  await sleep(500);
  await shot('dock-talk.png');

  console.log('PREVIEW_OK');
  app.exit(0);
});
