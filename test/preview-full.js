// 新皮肤（全身动作 12 格）的效果预览素材 → .preview-full/
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/preview-full.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const cfgPath = path.join(app.getPath('userData'), 'pet-config.json');
try {
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify({
    size: 'medium', alwaysOnTop: true, autoLaunch: false, talk: true,
    chime: false, eyeRest: false, hotkeys: false, skin: 'full', x: null, y: null,
  }), 'utf8');
} catch (_) { /* ignore */ }

require('../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.join(__dirname, '..', '.preview-full');
const ROLES = ['stand', 'walk', 'run', 'happy', 'greet', 'sit', 'sleep', 'excited', 'sad', 'thinking', 'work', 'panic'];

app.whenReady().then(async () => {
  await sleep(3200);
  const win = BrowserWindow.getAllWindows()[0];
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  async function shot(name) {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, name), img.toPNG());
  }

  await win.webContents.executeJavaScript(`window.pet.setSkin('full')`);
  await win.webContents.executeJavaScript(`window.pet.setSize('medium')`);
  await sleep(600);

  for (let i = 0; i < ROLES.length; i++) {
    win.webContents.send('pet:emote', ROLES[i]);
    await sleep(700);
    await shot(`act${i + 1}.png`);
  }

  // 悬浮态（底部渐隐）
  win.webContents.send('pet:state', { fade: true, talk: true, size: 'medium' });
  await sleep(200);
  win.webContents.send('pet:emote', 'work');
  await sleep(700);
  await shot('float-work.png');
  win.webContents.send('pet:emote', 'happy');
  await sleep(700);
  await shot('float-happy.png');

  // 贴底 + 气泡
  win.webContents.send('pet:state', { fade: false, talk: true, size: 'medium' });
  await sleep(200);
  win.webContents.send('pet:emote', 'stand');
  await sleep(500);
  win.webContents.send('pet:talk');
  await sleep(500);
  await shot('dock-talk.png');

  console.log('PREVIEW_FULL_OK');
  app.exit(0);
});
