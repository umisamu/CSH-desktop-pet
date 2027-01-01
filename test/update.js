// 检查更新测试：版本比较 + 菜单项存在 + 用本地模拟服务测试新版/已是最新/旧版/异常返回
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --disable-gpu test/update.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cfgPath = path.join(app.getPath('userData'), 'pet-config.json');
try {
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify({
    size: 'medium', talk: false, chime: false, skin: 'full', roam: false, x: null, y: null,
  }), 'utf8');
} catch (_) { /* ignore */ }

const mainExports = require('../main.js');

app.whenReady().then(async () => {
  await sleep(2500);
  const win = BrowserWindow.getAllWindows()[0];
  const report = { errors: [] };
  win.webContents.on('console-message', (_e, level, msg) => { if (level >= 3) report.errors.push(msg); });

  // 版本号比较
  report.compare = {
    vNewer: mainExports.compareVersions('1.6.0', '1.5.0') > 0,
    vPatch: mainExports.compareVersions('1.5.1', '1.5.0') > 0,
    vEqual: mainExports.compareVersions('v1.5.0', '1.5') === 0,
    vOlder: mainExports.compareVersions('1.4.4', '1.5.0') < 0,
    vDouble: mainExports.compareVersions('1.10.0', '1.9.9') > 0,
  };

  // 菜单里存在「检查更新」
  const template = mainExports.buildMenuTemplate();
  report.menuHasItem = template.some((i) => i.label === '检查更新' && typeof i.click === 'function');

  // 本地模拟 GitHub 文件接口
  let payloadVersion = '99.0.0';
  let failMode = false;
  const server = http.createServer((req, res) => {
    if (failMode) { res.writeHead(500); res.end('boom'); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ version: payloadVersion }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/package.json`;

  report.newer = await mainExports.checkUpdates({ url, showDialog: false });
  payloadVersion = app.getVersion();
  report.equal = await mainExports.checkUpdates({ url, showDialog: false });
  payloadVersion = '0.0.1';
  report.older = await mainExports.checkUpdates({ url, showDialog: false });
  failMode = true;
  report.httpError = await mainExports.checkUpdates({ url, showDialog: false });

  // 不可达地址（关掉 server 后端口不可用）
  await new Promise((r) => server.close(r));
  report.networkError = await mainExports.checkUpdates({ url, showDialog: false, timeoutMs: 3000 });

  // 预加载是否暴露 checkUpdate（不调用，避免真实联网弹窗）
  report.preloadExposed = await win.webContents.executeJavaScript(`typeof window.pet.checkUpdate === 'function'`);

  console.log('UPDATE_REPORT_BEGIN');
  console.log(JSON.stringify(report, null, 2));
  console.log('UPDATE_REPORT_END');
  app.exit(0);
});
