// Live2D 视线跟随测试：鼠标移动 → 眼球/头部参数跟随；移出窗口 → 视线回中
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader test/eye.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cfgPath = path.join(app.getPath('userData'), 'pet-config.json');
const savedCfg = fs.existsSync(cfgPath) ? fs.readFileSync(cfgPath, 'utf8') : null;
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

  let ready = false;
  for (let i = 0; i < 60; i++) {
    const state = await js(`document.documentElement.dataset.live2d || ''`).catch(() => '');
    if (state === 'ready') { ready = true; break; }
    if (state === 'error') break;
    await sleep(500);
  }
  report.ready = ready;
  report.state = await js(`document.documentElement.dataset.live2d || ''`);

  if (ready) {
    await sleep(800);
    // 说明：每帧 update 结束时框架会 loadParameters() 把参数值还原，直接 getParameterValueById 读不到
    // 本帧写入值；这里读 focusController（驱动 ParamEyeBallX/Y、ParamAngleX/Y 的源头），
    // 再用截图差异确认画面（眼睛/头部朝向）确实变了。
    const read = () => js(`(() => {
      const m = window.__cshL2d.model;
      const fc = m.internalModel.focusController;
      return {
        tx: +fc.targetX.toFixed(3), ty: +fc.targetY.toFixed(3),
        x: +fc.x.toFixed(3), y: +fc.y.toFixed(3),
      };
    })()`);
    const shot = async (name) => {
      const img = await win.webContents.capturePage();
      const bmp = img.toBitmap();
      try {
        fs.mkdirSync(path.join(__dirname, '..', '.smoke'), { recursive: true });
        fs.writeFileSync(path.join(__dirname, '..', '.smoke', name), img.toPNG());
      } catch (_) { /* ignore */ }
      return bmp;
    };
    const diffPixels = (a, b) => {
      let n = 0;
      const len = Math.min(a.length, b.length);
      for (let i = 0; i < len; i += 4) {
        const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        if (d > 24) n++;
      }
      return n;
    };
    const move = (x, y) => js(`window.dispatchEvent(new MouseEvent('mousemove', { clientX: ${x}, clientY: ${y}, bubbles: true }))`);

    report.idle = await read();
    const shotIdle = await shot('eye-idle.png');

    // 鼠标移到窗口右下角：眼睛往右、往下看
    await move(320, 400);
    await sleep(1300);
    report.rightBottom = await read();
    const shotRight = await shot('eye-right-bottom.png');

    // 鼠标移到窗口左上角：眼睛往左、往上看
    await move(20, 30);
    await sleep(1300);
    report.leftTop = await read();
    const shotLeft = await shot('eye-left-top.png');

    // 鼠标离开窗口：视线回中
    await js(`window.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }))`);
    await sleep(1600);
    report.afterLeave = await read();
    const shotAfterLeave = await shot('eye-after-leave.png');

    report.visualDiff = {
      rightVsLeft: diffPixels(shotRight, shotLeft),
      idleVsRight: diffPixels(shotIdle, shotRight),
      afterLeaveVsIdle: diffPixels(shotAfterLeave, shotIdle),
    };

    report.checks = {
      right: report.rightBottom.x > 0.2,
      left: report.leftTop.x < -0.2,
      down: report.rightBottom.y < -0.2,
      up: report.leftTop.y > 0.2,
      recentered: Math.abs(report.afterLeave.x) < 0.15 && Math.abs(report.afterLeave.y) < 0.15,
      visualMoved: report.visualDiff.rightVsLeft > 300,
      visualBackToIdle: report.visualDiff.afterLeaveVsIdle < report.visualDiff.rightVsLeft,
    };
  }

  // 恢复测试前的配置
  try {
    if (savedCfg != null) fs.writeFileSync(cfgPath, savedCfg, 'utf8');
    else fs.rmSync(cfgPath, { force: true });
  } catch (_) { /* ignore */ }

  const ok = !!(ready && report.checks && Object.values(report.checks).every(Boolean));
  console.log('EYE_REPORT_BEGIN');
  console.log(JSON.stringify(report, null, 2));
  console.log('EYE_REPORT_END');
  console.log(ok ? 'EYE_OK' : 'EYE_FAIL');
  app.exit(ok ? 0 : 1);
});
