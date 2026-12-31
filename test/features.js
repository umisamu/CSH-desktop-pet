// 新功能冒烟测试：悬停反应 / 摸头 vs 戳 / 随机表演 / 番茄钟 / 全局快捷键
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/features.js
const { app, BrowserWindow, globalShortcut } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 用一份超短番茄钟配置启动（0.03 分钟 = 1.8 秒），方便测试
const cfgPath = path.join(app.getPath('userData'), 'pet-config.json');
try {
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify({
    size: 'medium', alwaysOnTop: true, autoLaunch: false, talk: true,
    chime: true, eyeRest: false, hotkeys: true, focusMin: 0.03, breakMin: 0.03, skin: 'half',
    x: null, y: null,
  }), 'utf8');
} catch (e) { console.error('[features] config prep failed', e); }

require('../main.js');

app.whenReady().then(async () => {
  await sleep(3400);
  const win = BrowserWindow.getAllWindows()[0];
  const js = (code) => win.webContents.executeJavaScript(code);
  const report = { errors: [] };
  win.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) report.errors.push(msg); });

  const getState = () => js(`(() => ({
    src: (document.getElementById('pet').getAttribute('src') || '').replace('assets/emote', '').replace('.png', ''),
    bubble: document.getElementById('bubble').classList.contains('show') ? document.getElementById('bubble-text').textContent : '',
    timer: document.getElementById('timer').classList.contains('show'),
    timerMode: document.getElementById('timer-mode').textContent,
    timerClock: document.getElementById('timer-clock').textContent,
    pomoClass: document.getElementById('stage').classList.contains('pomo'),
  }))()`);

  const rectOf = () => js(`(() => { const r = document.getElementById('pet').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })()`);

  const fire = (type, x, y, extra) => js(`window.dispatchEvent(new MouseEvent('${type}', Object.assign({clientX:${x},clientY:${y},bubbles:true,cancelable:true,button:0}, ${JSON.stringify(extra || {})})))`);
  const clickAt = async (x, y) => {
    await fire('mousemove', x, y);
    await sleep(30);
    await fire('mousedown', x, y, { buttons: 1 });
    await sleep(40);
    await fire('mouseup', x, y, { buttons: 0 });
  };

  // 0) init 字段
  report.init = await js(`window.pet.init()`);
  report.hotkeys = {
    enabled: await js(`window.pet.hotkeysState()`),
    hide: globalShortcut.isRegistered('CommandOrControl+Shift+H'),
    talk: globalShortcut.isRegistered('CommandOrControl+Shift+T'),
    pomo: globalShortcut.isRegistered('CommandOrControl+Shift+P'),
  };

  // 1) 悬停反应：鼠标停在角色身上 1.4s 不点击 → 应探头或害羞
  win.webContents.send('pet:emote', 1);
  await sleep(4700); // 先等这次临时表情结束，回到 idle
  let r = await rectOf();
  const bodyX = Math.round(r.x + r.w * 0.5);
  const bodyY = Math.round(r.y + r.h * 0.55);
  await fire('mousemove', bodyX, bodyY);
  await sleep(1800);
  report.hover = await getState();
  await sleep(2200); // 等 hover 反应结束

  // 2) 摸头：点立绘上部
  win.webContents.send('pet:emote', 1);
  await sleep(600);
  r = await rectOf();
  await clickAt(Math.round(r.x + r.w * 0.5), Math.round(r.y + r.h * 0.179));
  await sleep(650);
  report.pat = await getState();
  await sleep(2200);

  // 3) 戳身体：点立绘下部
  win.webContents.send('pet:emote', 1);
  await sleep(600);
  await clickAt(Math.round(r.x + r.w * 0.5), Math.round(r.y + r.h * 0.55));
  await sleep(650);
  report.poke = await getState();
  await sleep(3400);

  // 4) 随机表演：6 秒内表情应切换多次
  win.webContents.send('pet:show');
  const seen = [];
  for (let i = 0; i < 16; i++) {
    await sleep(400);
    const s = await getState();
    if (!seen.includes(s.src)) seen.push(s.src);
  }
  report.show = { distinct: seen };
  await sleep(1600);

  // 5) 番茄钟：0.03 分钟 / 0.03 分钟
  await js(`window.pet.pomodoroStart('focus')`);
  await sleep(400);
  report.pomoStart = await getState();
  await sleep(2300); // focus 完成 → 自动开始 break
  report.pomoAfterFocus = await getState();
  await sleep(2200); // break 完成 → 停止
  report.pomoAfterBreak = await getState();

  // 6) 停止番茄钟
  await js(`window.pet.pomodoroStart('focus')`);
  await sleep(300);
  const before = await getState();
  await js(`window.pet.pomodoroStop()`);
  await sleep(300);
  report.pomoStop = { before: before.timer, after: (await getState()).timer };

  console.log('FEATURES_REPORT_BEGIN');
  console.log(JSON.stringify(report, null, 2));
  console.log('FEATURES_REPORT_END');
  app.exit(0);
});
