// v1.6 新功能测试：Live2D 视线跟随鼠标 + 自带 API Key 的 AI 对话
// 运行: xvfb-run -a -s "-screen 0 1440x900x24" ./node_modules/.bin/electron --no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader test/v16.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cfgPath = path.join(app.getPath('userData'), 'pet-config.json');
try {
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify({
    size: 'medium', alwaysOnTop: true, autoLaunch: false, talk: false,
    chime: false, eyeRest: false, hotkeys: false, skin: 'live2d',
    tts: false, ttsRate: 1, theme: 'default', roam: false, eyeTrack: true,
    affinity: 0, stats: { date: '', count: 0, minutes: 0 }, reminders: [],
    x: null, y: null,
  }), 'utf8');
} catch (e) { console.error('[v16] config prep failed', e); }

const mainExports = require('../main.js');

app.whenReady().then(async () => {
  await sleep(2500);
  const win = BrowserWindow.getAllWindows()[0];
  const js = (code) => win.webContents.executeJavaScript(code);
  const report = { errors: [] };
  win.webContents.on('console-message', (_e, level, msg) => { if (level >= 3) report.errors.push(msg); });

  // 1) 菜单项
  const template = mainExports.buildMenuTemplate();
  report.menu = {
    ai: template.some((i) => i.label === 'AI 对话…' && typeof i.click === 'function'),
    eyeTrack: template.some((i) => i.label === '视线跟随鼠标' && i.type === 'checkbox' && i.checked === true),
  };

  // 2) preload 暴露
  report.preload = await js(`({
    aiConfig: typeof window.pet.aiConfig,
    aiSetConfig: typeof window.pet.aiSetConfig,
    aiChat: typeof window.pet.aiChat,
  })`);

  // 3) 本地模拟 OpenAI 兼容接口
  let mode = 'ok';
  const seen = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      let parsed = null;
      try { parsed = JSON.parse(body); } catch (_) { /* ignore */ }
      seen.push({ url: req.url, method: req.method, auth: req.headers.authorization, body: parsed });
      if (mode === '401' || mode === '404') {
        const code = Number(mode);
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: code === 401 ? 'Incorrect API key provided' : 'model not found' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        model: 'mock-model',
        choices: [{ message: { role: 'assistant', content: '你好呀，我是 CSH娘～' } }],
      }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/v1`;

  // 4) 初始配置：无 Key
  report.aiInitial = await js(`window.pet.aiConfig()`);

  // 5) 非法地址校验
  report.aiInvalidUrl = await js(`window.pet.aiSetConfig({ baseUrl: 'ftp://bad', model: 'm', apiKey: 'sk-xxxx' })`);
  report.aiMissingModel = await js(`window.pet.aiSetConfig({ baseUrl: 'http://127.0.0.1:1/v1', model: '', apiKey: 'sk-xxxx' })`);

  // 6) 没配 Key 直接聊天 → 提示配置
  report.aiNoKeyChat = await js(`window.pet.aiChat([{ role: 'user', content: '在吗' }])`);

  // 7) 保存配置（API Key 不会回传渲染进程）
  report.aiSave = await js(`window.pet.aiSetConfig(${JSON.stringify({ baseUrl: base, model: 'mock-model', apiKey: 'sk-test-1234567890' })})`);
  report.aiPublic = await js(`window.pet.aiConfig()`);
  report.aiPublicLeaksKey = JSON.stringify(report.aiPublic).includes('sk-test-1234567890');

  // 8) 正常对话：校验请求头和请求体
  report.aiChat = await js(`window.pet.aiChat([{ role: 'user', content: '你好' }])`);
  const req1 = seen[seen.length - 1];
  report.aiRequest = {
    url: req1 && req1.url,
    method: req1 && req1.method,
    auth: req1 && req1.auth,
    model: req1 && req1.body && req1.body.model,
    roles: req1 && req1.body && req1.body.messages.map((m) => m.role),
    systemHasName: !!(req1 && req1.body && /CSH娘/.test(req1.body.messages[0].content)),
  };

  // 9) 多轮上下文
  report.aiMulti = await js(`window.pet.aiChat([
    { role: 'user', content: '你好' },
    { role: 'assistant', content: '你好呀' },
    { role: 'user', content: '今天吃什么' }
  ])`);
  const req2 = seen[seen.length - 1];
  report.aiMultiRoles = req2 && req2.body && req2.body.messages.map((m) => m.role);

  // 10) 空消息 / 401 / 404
  report.aiEmpty = await js(`window.pet.aiChat([])`);
  mode = '401';
  report.ai401 = await js(`window.pet.aiChat([{ role: 'user', content: '你好' }])`);
  mode = '404';
  report.ai404 = await js(`window.pet.aiChat([{ role: 'user', content: '你好' }])`);
  mode = 'ok';

  // 11) 面板 UI：打开 → 发送
  win.webContents.send('pet:ai-panel');
  await sleep(450);
  report.uiOpen = await js(`({
    show: document.getElementById('panel').classList.contains('show'),
    ai: document.getElementById('panel').classList.contains('ai'),
    title: document.getElementById('panel-title').textContent,
    input: !!document.getElementById('ai-input'),
    send: !!document.getElementById('ai-send'),
    intro: !!document.querySelector('.ai-msg.ai-intro'),
    settingsHidden: document.getElementById('ai-settings').hidden,
  })`);
  await js(`(() => { document.getElementById('ai-input').value = '在吗'; document.getElementById('ai-send').click(); })()`);
  await sleep(900);
  report.uiSend = await js(`({
    user: (document.querySelector('.ai-msg.user') || {}).textContent || '',
    pet: (document.querySelector('.ai-msg.pet') || {}).textContent || '',
    thinking: [...document.querySelectorAll('.ai-msg')].some((x) => x.textContent === '正在思考…'),
  })`);

  // 12) 面板里保存新设置 + 清除 Key
  await js(`document.getElementById('ai-toggle-settings').click()`);
  report.uiSettingsShown = await js(`document.getElementById('ai-settings').hidden === false`);
  await js(`(() => {
    document.getElementById('ai-base').value = ${JSON.stringify(base)};
    document.getElementById('ai-model').value = 'mock-model-2';
    document.getElementById('ai-key').value = 'sk-ui-abcdefgh';
    document.getElementById('ai-save').click();
  })()`);
  await sleep(400);
  report.uiSaved = {
    cfg: await js(`window.pet.aiConfig()`),
    status: [...await js(`[...document.querySelectorAll('.ai-msg.ai-status')].map((x) => x.textContent)`)].pop() || '',
  };
  await js(`document.getElementById('ai-clear-key').click()`);
  await sleep(400);
  report.uiCleared = await js(`window.pet.aiConfig()`);

  // 13) 网络错误（关掉模拟服务后再请求）
  await new Promise((r) => server.close(r));
  await js(`window.pet.aiSetConfig({ baseUrl: ${JSON.stringify(base)}, model: 'mock-model', apiKey: 'sk-net-12345678' })`);
  report.aiNetErr = await js(`window.pet.aiChat([{ role: 'user', content: '你好' }])`);

  // 14) Live2D 视线跟随
  let l2dOk = false;
  for (let i = 0; i < 40; i++) {
    l2dOk = await js(`!!window.__cshL2d`);
    if (l2dOk) break;
    await sleep(500);
  }
  report.l2dReady = l2dOk;
  report.eye = await js(`(() => {
    const L = window.__cshL2d;
    if (!L) return null;
    const w = L.app.screen.width;
    const h = L.app.screen.height;
    L.lookAt(w, 0);
    const a = Object.assign({}, L.focus);
    L.lookAt(0, h);
    const b = Object.assign({}, L.focus);
    return { w, h, a, b, changed: (Math.abs(a.x - b.x) > 0.05 || Math.abs(a.y - b.y) > 0.05), inRange: Math.abs(a.x) <= 1.001 && Math.abs(a.y) <= 1.001 };
  })()`);
  // 主进程发来的鼠标坐标：窗口内 (5,5)
  win.webContents.send('pet:cursor', { x: 5, y: 5 });
  await sleep(200);
  report.eyeCursorIpc = await js(`(() => { const f = window.__cshL2d.focus; return { x: f.x, y: f.y }; })()`);
  // 关闭视线跟随 → 立刻回正，之后不再随鼠标动
  win.webContents.send('pet:state', { eyeTrack: false });
  await sleep(200);
  report.eyeOff = await js(`(() => { const f = window.__cshL2d.focus; return { x: f.x, y: f.y }; })()`);
  win.webContents.send('pet:cursor', { x: 300, y: 50 });
  await sleep(200);
  report.eyeOffStill = await js(`(() => { const f = window.__cshL2d.focus; return { x: f.x, y: f.y }; })()`);

  // 15) HUD 视线跟随关闭按钮：点击关闭/开启，并同步配置
  report.btnEyeBefore = await js(`({
    exists: !!document.getElementById('btn-eye'),
    icon: document.getElementById('btn-eye').textContent,
    on: document.getElementById('btn-eye').classList.contains('on'),
  })`);
  await js(`document.getElementById('btn-eye').click()`);
  await sleep(300);
  report.btnEyeOn = await js(`({
    icon: document.getElementById('btn-eye').textContent,
    on: document.getElementById('btn-eye').classList.contains('on'),
    title: document.getElementById('btn-eye').title,
  })`);
  report.btnEyeOnCfg = (await js(`window.pet.init()`)).eyeTrack;
  win.webContents.send('pet:cursor', { x: 300, y: 50 });
  await sleep(200);
  report.btnEyeOnFocus = await js(`(() => { const f = window.__cshL2d.focus; return { x: f.x, y: f.y }; })()`);
  await js(`document.getElementById('btn-eye').click()`);
  await sleep(300);
  report.btnEyeOff = await js(`({
    icon: document.getElementById('btn-eye').textContent,
    on: document.getElementById('btn-eye').classList.contains('on'),
    title: document.getElementById('btn-eye').title,
  })`);
  report.btnEyeOffCfg = (await js(`window.pet.init()`)).eyeTrack;
  report.btnEyeOffFocus = await js(`(() => { const f = window.__cshL2d.focus; return { x: f.x, y: f.y }; })()`);

  console.log('V16_REPORT_BEGIN');
  console.log(JSON.stringify(report, null, 2));
  console.log('V16_REPORT_END');
  app.exit(0);
});
