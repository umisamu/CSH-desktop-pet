// 新功能测试：好感度 / 喂奶茶 / 石头剪刀布 / 定时提醒 / 漫游 / TTS 按钮 / 气泡主题
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/newfeatures.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cfgPath = path.join(app.getPath('userData'), 'pet-config.json');
try {
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify({
    size: 'medium', alwaysOnTop: true, autoLaunch: false, talk: true,
    chime: false, eyeRest: false, hotkeys: false, focusMin: 25, breakMin: 5, skin: 'full',
    tts: false, ttsRate: 1, theme: 'default', roam: false, affinity: 0,
    stats: { date: '', count: 0, minutes: 0 }, reminders: [], x: null, y: null,
  }), 'utf8');
} catch (e) { console.error('[newfeatures] config prep failed', e); }

require('../main.js');

app.whenReady().then(async () => {
  await sleep(3200);
  const win = BrowserWindow.getAllWindows()[0];
  const js = (code) => win.webContents.executeJavaScript(code);
  const report = { errors: [] };
  win.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) report.errors.push(msg); });

  // 1) HUD 初始状态
  report.hud = await js(`(() => ({
    ttsIcon: document.getElementById('btn-tts').textContent,
    ttsOn: document.getElementById('btn-tts').classList.contains('on'),
    lv: document.getElementById('affinity-lv').textContent,
    theme: document.getElementById('stage').dataset.theme,
  }))()`);

  // 2) TTS 开关按钮：点一次开，再点一次关
  await js(`document.getElementById('btn-tts').click()`);
  await sleep(250);
  report.ttsOn = await js(`({
    on: document.getElementById('btn-tts').classList.contains('on'),
    icon: document.getElementById('btn-tts').textContent,
    bubble: document.getElementById('bubble-text').textContent,
  })`);
  report.ttsOn.configTts = (await js(`window.pet.init()`)).tts;
  await js(`document.getElementById('btn-tts').click()`);
  await sleep(200);
  report.ttsOff = await js(`document.getElementById('btn-tts').classList.contains('on')`);
  report.ttsOffConfig = (await js(`window.pet.init()`)).tts;

  // 3) 好感度：摸头加点 + HUD 同步
  const a1 = await js(`window.pet.affinityAdd('pat')`);
  await sleep(250);
  report.affinity = {
    points: a1.points, level: a1.level, next: a1.next,
    hudLv: await js(`document.getElementById('affinity-lv').textContent`),
  };

  // 4) 喂奶茶：第一次 ok，冷却内第二次 false
  const f1 = await js(`window.pet.feed()`);
  await sleep(300);
  report.feed = {
    ok1: f1.ok,
    src: await js(`document.getElementById('pet').getAttribute('src')`),
    bubble: await js(`document.getElementById('bubble-text').textContent`),
  };
  const f2 = await js(`window.pet.feed()`);
  report.feed.ok2 = f2.ok;

  // 5) 石头剪刀布面板
  win.webContents.send('pet:rps-panel');
  await sleep(400);
  report.rps = await js(`({
    show: document.getElementById('panel').classList.contains('show'),
    title: document.getElementById('panel-title').textContent,
    btns: document.querySelectorAll('.rps-btn').length,
  })`);
  await js(`document.querySelector('.rps-btn').click()`);
  await sleep(300);
  report.rps.note = await js(`document.getElementById('rps-note').textContent`);
  report.rps.bubbleHidden = !(await js(`document.getElementById('bubble').classList.contains('show')`));
  await js(`document.getElementById('panel-close').click()`);
  await sleep(200);
  report.rps.closed = !(await js(`document.getElementById('panel').classList.contains('show')`));

  // 6) 定时提醒面板：打开、添加、删除
  win.webContents.send('pet:reminder-panel');
  await sleep(400);
  report.reminder = {
    show: await js(`document.getElementById('panel').classList.contains('show')`),
    hasForm: await js(`!!document.querySelector('.rem-form')`),
  };
  await js(`(() => {
    document.querySelector('.rem-form input[type=text]').value = '测试提醒';
    document.querySelector('.rem-form input[type=number]').value = '5';
    document.querySelector('.rem-form .hud-btn').click();
  })()`);
  await sleep(400);
  report.reminder.items = await js(`document.querySelectorAll('.rem-item').length`);
  report.reminder.itemText = await js(`document.querySelector('.rem-item .rem-text').textContent`);
  report.reminder.cfgCount = (await js(`window.pet.reminderList()`)).length;
  await js(`document.querySelector('.rem-item .hud-btn').click()`);
  await sleep(350);
  report.reminder.itemsAfterDel = await js(`document.querySelectorAll('.rem-item').length`);
  await js(`document.getElementById('panel-close').click()`);

  // 7) 气泡主题切换
  await js(`window.pet.setTheme('dark')`);
  await sleep(300);
  report.theme = await js(`({
    attr: document.getElementById('stage').dataset.theme,
    bubbleBg: getComputedStyle(document.getElementById('bubble')).backgroundColor,
  })`);
  await js(`window.pet.setTheme('default')`);

  // 8) 漫游动作（直接模拟主进程事件）
  win.webContents.send('pet:roam-start', { dir: -1 });
  await sleep(300);
  report.roam = await js(`({
    flipped: document.getElementById('pet-flip').classList.contains('flipped'),
    src: document.getElementById('pet').getAttribute('src'),
  })`);
  win.webContents.send('pet:roam-end');
  await sleep(300);
  report.roam.after = await js(`document.getElementById('pet-flip').classList.contains('flipped')`);

  // 9) 提醒到点：6 秒后应触发气泡
  await js(`window.pet.reminderAdd('喝水测试', 0.1)`);
  await sleep(8000);
  report.reminderFire = {
    bubble: await js(`document.getElementById('bubble-text').textContent`),
    shown: await js(`document.getElementById('bubble').classList.contains('show')`),
    remaining: (await js(`window.pet.reminderList()`)).length,
  };

  // 10) 好感度升级事件
  win.webContents.send('pet:affinity-levelup', { points: 60, level: 2, name: '熟悉', need: 60, next: 180 });
  await sleep(400);
  report.levelup = await js(`({
    lv: document.getElementById('affinity-lv').textContent,
    bubble: document.getElementById('bubble-text').textContent,
    src: document.getElementById('pet').getAttribute('src'),
  })`);

  console.log('NEWFEATURES_REPORT_BEGIN');
  console.log(JSON.stringify(report, null, 2));
  console.log('NEWFEATURES_REPORT_END');
  app.exit(0);
});
