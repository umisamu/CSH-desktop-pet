// 双皮肤测试：默认用新的全身动作（full），可切回原来的半身表情（half）
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/skin.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cfgPath = path.join(app.getPath('userData'), 'pet-config.json');
try {
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify({
    size: 'medium', alwaysOnTop: true, autoLaunch: false, talk: true,
    chime: false, eyeRest: false, hotkeys: false, skin: 'full', x: null, y: null,
  }), 'utf8');
} catch (_) { /* ignore */ }

require('../main.js');

app.whenReady().then(async () => {
  await sleep(3400);
  const win = BrowserWindow.getAllWindows()[0];
  const js = (c) => win.webContents.executeJavaScript(c);
  const state = () => js(`(() => {
    const i = document.getElementById('pet');
    const r = i.getBoundingClientRect();
    return { src: i.getAttribute('src'), h: Math.round(r.height), natural: [i.naturalWidth, i.naturalHeight],
             sleeping: i.classList.contains('sleeping') };
  })()`);

  const report = {};

  // 1) 启动默认 = full（新全身动作）
  report.startFull = await state();

  // 2) 切到 half（原半身表情）
  await js(`window.pet.setSkin('half')`);
  await sleep(600);
  report.afterHalf = await state();
  win.webContents.send('pet:emote', 'happy');
  await sleep(600);
  report.halfHappy = await state();

  // 3) 切回 full，并按角色名驱动
  await js(`window.pet.setSkin('full')`);
  await sleep(600);
  win.webContents.send('pet:emote', 'happy');
  await sleep(600);
  report.fullHappy = await state();
  win.webContents.send('pet:emote', 'sleep');
  await sleep(600);
  report.fullSleep = await state();
  win.webContents.send('pet:emote', 1); // 数字兼容：full 皮肤下 1 = stand
  await sleep(600);
  report.fullNum1 = await state();

  report.initSkin = (await js(`window.pet.init()`)).skin;

  console.log('SKIN_REPORT_BEGIN');
  console.log(JSON.stringify(report, null, 2));
  console.log('SKIN_REPORT_END');
  app.exit(0);
});
