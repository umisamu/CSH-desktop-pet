// Live2D 皮肤测试：模型加载 / 表情切换 / 画布逐像素命中 / 与静态皮肤互切
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader test/live2d.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cfgPath = path.join(app.getPath('userData'), 'pet-config.json');
try {
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify({
    size: 'medium', alwaysOnTop: true, autoLaunch: false, talk: true,
    chime: false, eyeRest: false, hotkeys: false, skin: 'live2d',
    tts: false, theme: 'default', roam: false, affinity: 0,
    stats: { date: '', count: 0, minutes: 0 }, reminders: [], x: null, y: null,
  }), 'utf8');
} catch (_) { /* ignore */ }

require('../main.js');

app.whenReady().then(async () => {
  await sleep(2500);
  const win = BrowserWindow.getAllWindows()[0];
  const js = (code) => win.webContents.executeJavaScript(code);
  const report = { errors: [] };
  win.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) report.errors.push(msg); });

  // 等待模型加载（给软件渲染多留时间）
  let ready = false;
  for (let i = 0; i < 60; i++) {
    const state = await js(`document.documentElement.dataset.live2d || ''`);
    if (state === 'ready') { ready = true; break; }
    if (state === 'error') break;
    await sleep(500);
  }
  report.ready = ready;
  report.state = await js(`document.documentElement.dataset.live2d || ''`);

  if (ready) {
    await sleep(800);
    report.loaded = await js(`(() => {
      const d = window.__cshL2d;
      const c = d.app.view;
      const m = d.model;
      const em = m.internalModel.motionManager.expressionManager;
      return {
        canvas: [c.width, c.height, Math.round(c.getBoundingClientRect().width), Math.round(c.getBoundingClientRect().height)],
        modelW: Math.round(m.width), modelH: Math.round(m.height),
        scale: Number(m.scale.x.toFixed(3)),
        expressions: Object.keys(d.expressions),
        defs: em.definitions.map((x) => x.Name),
        stageClass: document.getElementById('stage').classList.contains('live2d'),
        imgHidden: getComputedStyle(document.getElementById('pet')).display === 'none',
        hostShown: getComputedStyle(document.getElementById('l2d-host')).display !== 'none',
      };
    })()`);

    // 表情切换：开心 → 慵懒微闭 → 中性
    await win.webContents.executeJavaScript(`window.pet.init()`);
    win.webContents.send('pet:emote', 'happy');
    await sleep(900);
    const expState = `(() => {
      const d = window.__cshL2d;
      const em = d.model.internalModel.motionManager.expressionManager;
      const idx = em.expressions.indexOf(em.currentExpression);
      return { role: d.role, curExp: d.curExp, activeDef: idx >= 0 ? em.definitions[idx].Name : null };
    })()`;
    report.expHappy = await js(expState);
    win.webContents.send('pet:emote', 'sleep');
    await sleep(900);
    report.expSleep = await js(expState);
    win.webContents.send('pet:emote', 'stand');
    await sleep(900);
    report.expNeutral = await js(expState);
    // 中性之后再次切回同一个表情（验证 reset 后不会被去重逻辑跳过）
    win.webContents.send('pet:emote', 'happy');
    await sleep(900);
    report.expHappyAgain = await js(expState);

    // 画布逐像素命中：在页面里扫描模型不透明像素，再模拟点击，看好感度是否增加
    // （若命中失败，鼠标穿透会把点击放走，好感度不变）
    const pt = await js(`(() => {
      const c = window.__cshL2d.app.view;
      const r = c.getBoundingClientRect();
      const tmp = document.createElement('canvas');
      tmp.width = c.width; tmp.height = c.height;
      const g = tmp.getContext('2d');
      g.drawImage(c, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let hit = null, empty = null;
      for (let y = Math.floor(c.height * 0.15); y < c.height - 4; y += Math.max(4, Math.floor(c.height / 60))) {
        for (let x = 4; x < c.width - 4; x += Math.max(4, Math.floor(c.width / 60))) {
          const a = d[(y * c.width + x) * 4 + 3];
          const sx = r.left + (x + 0.5) / c.width * r.width;
          const sy = r.top + (y + 0.5) / c.height * r.height;
          if (a > 200 && !hit) hit = [Math.round(sx), Math.round(sy), a];
          if (a === 0 && sx > 8 && sx < innerWidth - 8 && sy > 60 && !empty) empty = [Math.round(sx), Math.round(sy), a];
          if (hit && empty) break;
        }
        if (hit && empty) break;
      }
      return { hit: hit, empty: empty, w: innerWidth, h: innerHeight };
    })()`);
    report.point = pt;

    if (pt && pt.hit) {
      const before = await js(`window.pet.affinityState()`);
      win.webContents.sendInputEvent({ type: 'mouseMove', x: pt.hit[0], y: pt.hit[1] });
      await sleep(120);
      win.webContents.sendInputEvent({ type: 'mouseDown', x: pt.hit[0], y: pt.hit[1], button: 'left', clickCount: 1 });
      await sleep(60);
      win.webContents.sendInputEvent({ type: 'mouseUp', x: pt.hit[0], y: pt.hit[1], button: 'left', clickCount: 1 });
      await sleep(700);
      const after = await js(`window.pet.affinityState()`);
      report.clickHit = { before: before.points, after: after.points, gained: after.points > before.points };
    }

    // 不透明区外（HUD 之外）的透明点不应命中：移动鼠标后窗口应保持穿透
    if (pt && pt.empty) {
      const before = await js(`window.pet.affinityState()`);
      win.webContents.sendInputEvent({ type: 'mouseMove', x: pt.empty[0], y: pt.empty[1] });
      await sleep(100);
      win.webContents.sendInputEvent({ type: 'mouseDown', x: pt.empty[0], y: pt.empty[1], button: 'left', clickCount: 1 });
      await sleep(60);
      win.webContents.sendInputEvent({ type: 'mouseUp', x: pt.empty[0], y: pt.empty[1], button: 'left', clickCount: 1 });
      await sleep(500);
      const after = await js(`window.pet.affinityState()`);
      report.clickEmpty = { before: before.points, after: after.points, unchanged: after.points === before.points };
    }

    // 互切静态皮肤：画布隐藏 / 立绘显示 / 切回 Live2D
    await js(`window.pet.setSkin('full')`);
    await sleep(700);
    report.toFull = await js(`(() => ({
      stageLive2d: document.getElementById('stage').classList.contains('live2d'),
      imgShown: getComputedStyle(document.getElementById('pet')).display !== 'none',
      hostHidden: getComputedStyle(document.getElementById('l2d-host')).display === 'none',
      ticker: window.__cshL2d.app.ticker.started,
    }))()`);
    await js(`window.pet.setSkin('live2d')`);
    await sleep(800);
    report.backLive2d = await js(`(() => {
      const c = window.__cshL2d.app.view;
      const tmp = document.createElement('canvas');
      tmp.width = c.width; tmp.height = c.height;
      const g = tmp.getContext('2d');
      g.drawImage(c, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let opaque = 0;
      for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 20) opaque++;
      return {
        stageLive2d: document.getElementById('stage').classList.contains('live2d'),
        hostShown: getComputedStyle(document.getElementById('l2d-host')).display !== 'none',
        ticker: window.__cshL2d.app.ticker.started,
        canvas: [c.width, c.height],
        opaqueSamples: opaque,
      };
    })()`);
    report.initSkin = (await js(`window.pet.init()`)).skin;
  }

  console.log('LIVE2D_REPORT_BEGIN');
  console.log(JSON.stringify(report, null, 2));
  console.log('LIVE2D_REPORT_END');
  app.exit(0);
});
