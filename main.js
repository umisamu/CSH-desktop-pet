// CSH娘桌宠 · Electron 主进程
// 负责：透明置顶窗口、拖动吸附、鼠标穿透、右键菜单、托盘、开机自启、多显示器、
//       全局快捷键、番茄钟计时与统计、系统通知、好感度、定时提醒、自由漫游
const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, globalShortcut, Notification, dialog, protocol, shell, net, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = __dirname;
const SRC_DIR = path.join(ROOT, 'src');
const IS_DEV = process.argv.includes('--dev');

// 启动日志：写到 %APPDATA%\CSH娘桌宠\startup.log，Windows 上启动异常时用来排查
function logStartup(msg) {
  try {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'startup.log'), `[${new Date().toISOString()}] ${msg}\n`);
  } catch (_) { /* 写日志失败不影响启动 */ }
}
function fatalBox(title, err) {
  const text = String((err && err.stack) || err);
  logStartup(title + ': ' + text);
  try { dialog.showErrorBox(title, text); } catch (_) { /* ignore */ }
}
process.on('uncaughtException', (err) => fatalBox('CSH娘桌宠启动失败', err));
process.on('unhandledRejection', (err) => logStartup('unhandledRejection: ' + String((err && err.stack) || err)));

// 自定义协议 pet://：让渲染进程可以用 XHR/fetch 读取 Live2D 模型资源（file:// 不支持 XHR）
protocol.registerSchemesAsPrivileged([{
  scheme: 'pet',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
}]);

const PET_MIME = {
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.moc3': 'application/octet-stream',
  '.cdi3': 'application/json; charset=utf-8',
  '.exp3': 'application/json; charset=utf-8',
  '.motion3': 'application/json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

function registerPetProtocol() {
  protocol.handle('pet', async (request) => {
    try {
      const u = new URL(request.url);
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      const file = path.resolve(SRC_DIR, rel);
      if (file !== SRC_DIR && !file.startsWith(SRC_DIR + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      // 直接用 fs 读取（兼容 asar 打包），不走 net.fetch(file://)
      const buf = await fs.promises.readFile(file);
      const type = PET_MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      return new Response(buf, { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'no-cache' } });
    } catch (_) {
      return new Response('Not Found', { status: 404 });
    }
  });
}

// 窗口尺寸（宽, 高）。宽 = 立绘显示宽度，高 = 宽 + 顶部气泡区。
const SIZES = {
  small: { w: 250, h: 320 },
  medium: { w: 340, h: 430 },
  large: { w: 440, h: 540 },
};

// 皮肤：三套素材。roles 的顺序 = 素材编号 1..N（同时也是菜单里“换个表情”的顺序）
// live2d 使用 pixi.js + pixi-live2d-display（Cubism 4）实时渲染 CSH 娘模型
const SKINS = {
  full: {
    label: '全身动作（新）',
    roles: ['stand', 'walk', 'run', 'happy', 'greet', 'sit', 'sleep', 'excited', 'sad', 'thinking', 'work', 'panic'],
  },
  half: {
    label: '半身表情（原）',
    roles: ['happy', 'thinking', 'excited', 'sleep', 'angry', 'shy', 'surprised', 'drink', 'peek'],
  },
  live2d: {
    label: 'Live2D（CSH娘）',
    roles: ['happy', 'excited', 'shy', 'surprised', 'sleep', 'angry', 'thinking', 'peek', 'drink', 'sad'],
  },
};

const ACTION_NAMES = {
  full: ['站立', '走路', '奔跑', '开心跳', '挥手', '坐姿', '趴睡', '加油', '委屈', '思考', '用电脑', '慌张'],
  half: ['开心', '思考', '期待', '睡觉', '生气', '害羞', '惊讶', '奶茶', '偷看'],
  live2d: ['开心', '兴奋', '害羞', '惊讶', '睡觉', '生气', '思考', '偷看', '喝奶茶', '委屈'],
};

// 注意事项 / 版权声明（菜单「注意事项 / 关于」弹出）
const NOTICE = {
  message: '注意：本形象遵守CC BY-NC-SA 4.0协议，不允许商用，可以进行二次创作。',
  detail: '*最终解释权归ClassSoftwareHub所有（https://github.com/c1201y/ClassSoftwareHub）\n*形象设计by @林竹海寒\n\nCSH娘形象  © 2026 by 林竹海寒 is licensed under CC BY-NC-SA 4.0. To view a copy of this license, visit https://creativecommons.org/licenses/by-nc-sa/4.0/',
};

// 气泡主题
const THEMES = {
  default: '默认',
  dark: '深色',
  sakura: '樱花',
  mint: '薄荷',
};

// 好感度等级：need = 达到该等级所需的累计点数
const AFFINITY_LEVELS = [
  { lv: 1, name: '初识', need: 0 },
  { lv: 2, name: '熟悉', need: 60 },
  { lv: 3, name: '朋友', need: 180 },
  { lv: 4, name: '亲密', need: 400 },
  { lv: 5, name: '挚友', need: 750 },
];

// 各互动行为的好感度收益与冷却（毫秒）
const AFFINITY_GAINS = { pat: 2, poke: 1, feed: 3, rps_win: 5, rps_draw: 2, rps_lose: 1, pomo: 10 };
const AFFINITY_COOLDOWN = { pat: 2500, poke: 2500, rps_win: 1500, rps_draw: 1500, rps_lose: 1500 };
const FEED_COOLDOWN = 25000;

const DEFAULTS = {
  size: 'medium',
  skin: 'live2d',     // 'live2d' Live2D 模型 / 'full' 全身动作十二宫格 / 'half' 半身九表情
  alwaysOnTop: true,
  autoLaunch: false,
  talk: true,
  chime: true,        // 整点报时
  eyeRest: false,     // 每 45 分钟护眼提醒
  hotkeys: true,      // 全局快捷键
  focusMin: 25,       // 番茄钟：专注时长（分钟）
  breakMin: 5,        // 番茄钟：休息时长（分钟）
  tts: false,         // 语音朗读
  ttsRate: 1,         // 语速 0.5 ~ 2
  theme: 'default',   // 气泡主题
  roam: true,         // 自由漫游
  eyeTrack: true,     // Live2D 视线跟随鼠标
  ai: {               // 用户自己的 OpenAI 兼容接口（默认未配置，不联网）
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    apiKey: '',       // 未加密时的明文 Key（仅当系统安全存储不可用时使用）
    keyEnc: '',       // safeStorage 加密后的 Key（base64）
  },
  affinity: 0,        // 好感度累计点数
  stats: { date: '', count: 0, minutes: 0 }, // 今日番茄钟统计
  reminders: [],      // 定时提醒 [{ id, text, at }]
  x: null,
  y: null,
};

let config = { ...DEFAULTS };
let win = null;
let tray = null;
let drag = null;        // { dx, dy, timer }
let menu = null;
let pomo = { mode: null, endAt: 0, timer: null }; // mode: 'focus' | 'break'
let hotkeysOk = false;
let roam = null;        // { moveTimer, startAt, startX, targetX, duration, y }
let roamTimer = null;   // 下一次尝试漫游的定时器
let lastFeedAt = 0;
const affinityCooldown = {}; // reason -> 上次加分时间

// ---------- 配置读写 ----------
function configPath() {
  return path.join(app.getPath('userData'), 'pet-config.json');
}
function loadConfig() {
  try {
    const raw = fs.readFileSync(configPath(), 'utf8');
    config = { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    config = { ...DEFAULTS };
  }
  // 兼容旧配置：补齐/清洗新字段
  if (!THEMES[config.theme]) config.theme = 'default';
  config.affinity = Math.max(0, Number(config.affinity) || 0);
  config.ttsRate = Math.min(2, Math.max(0.5, Number(config.ttsRate) || 1));
  if (!config.stats || typeof config.stats !== 'object') config.stats = { date: '', count: 0, minutes: 0 };
  if (!Array.isArray(config.reminders)) config.reminders = [];
  // 重启后丢弃已经过期的提醒，保留还没到点的
  const now = Date.now();
  config.reminders = config.reminders.filter((r) => r && typeof r === 'object' && r.at > now);
  // AI 配置：老配置里没有 ai 字段，补齐并清洗
  if (typeof config.eyeTrack !== 'boolean') config.eyeTrack = true;
  const ai = config.ai && typeof config.ai === 'object' ? config.ai : {};
  config.ai = {
    baseUrl: String(ai.baseUrl || DEFAULTS.ai.baseUrl).trim().slice(0, 300) || DEFAULTS.ai.baseUrl,
    model: String(ai.model || DEFAULTS.ai.model).trim().slice(0, 100) || DEFAULTS.ai.model,
    apiKey: typeof ai.apiKey === 'string' ? ai.apiKey.trim().slice(0, 500) : '',
    keyEnc: typeof ai.keyEnc === 'string' ? ai.keyEnc.slice(0, 2000) : '',
  };
}
function saveConfig() {
  try {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(config, null, 2), 'utf8');
  } catch (err) {
    console.error('[pet] saveConfig failed', err);
  }
}

// ---------- 好感度 ----------
function affinitySnapshot() {
  const points = Math.max(0, Number(config.affinity) || 0);
  let cur = AFFINITY_LEVELS[0];
  for (const L of AFFINITY_LEVELS) if (points >= L.need) cur = L;
  const next = AFFINITY_LEVELS.find((L) => L.need > points) || null;
  return { points, level: cur.lv, name: cur.name, need: cur.need, next: next ? next.need : null };
}

function addAffinity(reason, amount) {
  const before = affinitySnapshot();
  config.affinity = Math.max(0, (Number(config.affinity) || 0) + (Number(amount) || 0));
  saveConfig();
  const after = affinitySnapshot();
  send('pet:affinity', after);
  if (after.level > before.level) send('pet:affinity-levelup', after);
  return after;
}

// ---------- 番茄钟统计 ----------
function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function ensureStats() {
  const today = todayStr();
  if (!config.stats || config.stats.date !== today) {
    config.stats = { date: today, count: 0, minutes: 0 };
    saveConfig();
    return true; // 跨天重置了
  }
  return false;
}
function statsSnapshot() {
  return { date: config.stats.date, count: Number(config.stats.count) || 0, minutes: Number(config.stats.minutes) || 0 };
}
function updateTrayTooltip() {
  if (!tray) return;
  const s = statsSnapshot();
  tray.setToolTip(`CSH娘桌宠 · 今日 🍅 ${s.count}`);
}

// ---------- 定时提醒 ----------
function reminderBroadcast() {
  send('pet:reminders', Array.isArray(config.reminders) ? config.reminders : []);
}
function addReminder(text, minutes) {
  const t = String(text || '').trim().slice(0, 60) || '该休息一下啦';
  const m = Math.max(0.1, Math.min(24 * 60, Number(minutes) || 5));
  if (!Array.isArray(config.reminders)) config.reminders = [];
  const rem = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    text: t,
    at: Date.now() + Math.round(m * 60000),
  };
  config.reminders.push(rem);
  saveConfig();
  reminderBroadcast();
  rebuildMenu();
  return rem;
}
function removeReminder(id) {
  config.reminders = (config.reminders || []).filter((r) => r.id !== id);
  saveConfig();
  reminderBroadcast();
  rebuildMenu();
}
function remTick() {
  if (!Array.isArray(config.reminders) || !config.reminders.length) return;
  const now = Date.now();
  const due = config.reminders.filter((r) => r.at <= now);
  if (!due.length) return;
  config.reminders = config.reminders.filter((r) => r.at > now);
  saveConfig();
  for (const r of due) {
    notify('定时提醒', r.text);
    send('pet:reminder', { text: r.text });
  }
  reminderBroadcast();
  rebuildMenu();
}

// ---------- 窗口定位 ----------
function winSize() {
  return SIZES[config.size] || SIZES.medium;
}

/** 窗口是否“贴底”（底边贴着工作区底边）——贴底时立绘底部被屏幕边缘自然裁掉，不做渐隐 */
function isDocked(bounds) {
  const b = bounds || win.getBounds();
  const disp = screen.getDisplayMatching(b);
  const wa = disp.workArea;
  return Math.abs(b.y + b.height - (wa.y + wa.height)) <= 6;
}

function notifyState() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('pet:state', {
    fade: !isDocked(),
    talk: config.talk,
    size: config.size,
    chime: config.chime,
    eyeRest: config.eyeRest,
    skin: config.skin,
    tts: config.tts,
    ttsRate: config.ttsRate,
    theme: config.theme,
    roam: config.roam,
    eyeTrack: config.eyeTrack !== false,
    affinity: affinitySnapshot(),
    stats: statsSnapshot(),
  });
}

/** 切换皮肤（Live2D / 新全身动作 / 原半身表情） */
function applySkin(skin) {
  if (!SKINS[skin]) return;
  if (config.skin === skin) { notifyState(); return; }
  config.skin = skin;
  saveConfig();
  rebuildMenu();
  notifyState();
}

// ---------- 注意事项 / 关于 ----------
function showNotice() {
  try {
    dialog.showMessageBox({
      type: 'info',
      title: '注意事项',
      message: NOTICE.message,
      detail: NOTICE.detail,
      buttons: ['知道了'],
      noLink: false,
    });
  } catch (err) {
    notify('注意事项', NOTICE.message + '\n' + NOTICE.detail);
  }
}

// ---------- 系统通知 ----------
function notify(title, body) {
  try {
    if (!Notification.isSupported()) return;
    const opts = { title: title || 'CSH娘桌宠', body: body || '', silent: false };
    // Linux 通知不认 .ico，显式给 PNG 图标；Windows / macOS 沿用应用自身图标
    if (process.platform === 'linux') opts.icon = path.join(ROOT, 'build', 'tray.png');
    const n = new Notification(opts);
    // 点击通知时把桌宠唤到前台（Linux 下通知点击不会自动激活窗口）
    n.on('click', () => {
      if (win && !win.isDestroyed()) { win.show(); win.focus(); }
    });
    n.show();
  } catch (err) {
    console.error('[pet] notify failed', err);
  }
}

// ---------- 番茄钟 ----------
function pomoRemain() {
  return pomo.mode ? Math.max(0, Math.ceil((pomo.endAt - Date.now()) / 1000)) : 0;
}

function pomoSnapshot() {
  return { mode: pomo.mode, remain: pomoRemain() };
}

function pomoBroadcast() {
  send('pet:pomodoro', pomoSnapshot());
}

function pomoStart(mode) {
  if (mode !== 'focus' && mode !== 'break') return;
  const mins = Number(mode === 'focus' ? config.focusMin : config.breakMin) || 0;
  clearInterval(pomo.timer);
  pomo.mode = mode;
  pomo.endAt = Date.now() + Math.max(1, mins * 60 * 1000);
  pomo.timer = setInterval(pomoTick, 1000);
  pomoBroadcast();
  rebuildMenu();
}

function pomoStop(silent) {
  clearInterval(pomo.timer);
  pomo.timer = null;
  pomo.mode = null;
  pomo.endAt = 0;
  if (!silent) {
    pomoBroadcast();
    rebuildMenu();
  }
}

function pomoToggle() {
  if (pomo.mode) pomoStop(); else pomoStart('focus');
}

function pomoTick() {
  if (!pomo.mode) return;
  if (pomoRemain() <= 0) { pomoFinish(); return; }
  pomoBroadcast();
}

function pomoFinish() {
  const finished = pomo.mode;
  clearInterval(pomo.timer);
  pomo.timer = null;
  if (finished === 'focus') {
    // 记录今日统计 + 好感度
    ensureStats();
    config.stats.count = (Number(config.stats.count) || 0) + 1;
    config.stats.minutes = (Number(config.stats.minutes) || 0) + (Number(config.focusMin) || 0);
    saveConfig();
    updateTrayTooltip();
    addAffinity('pomo', AFFINITY_GAINS.pomo);
    send('pet:stats', statsSnapshot());

    notify('专注完成 🍅', '休息一下吧，已自动开始 ' + config.breakMin + ' 分钟休息。');
    send('pet:pomodoro-done', 'focus');
    pomoStart('break');
  } else {
    notify('休息结束 ☕', '回来啦，准备开始下一轮专注。');
    send('pet:pomodoro-done', 'break');
    pomoStop(true);
    pomoBroadcast();
    rebuildMenu();
  }
}

// ---------- 全局快捷键 ----------
function toggleVisible() {
  if (!win || win.isDestroyed()) return;
  if (win.isVisible()) win.hide(); else { win.show(); notifyState(); }
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  hotkeysOk = false;
  if (!config.hotkeys) return;
  try {
    hotkeysOk = true;
    if (!globalShortcut.register('CommandOrControl+Shift+H', toggleVisible)) hotkeysOk = false;
    if (!globalShortcut.register('CommandOrControl+Shift+T', () => send('pet:talk'))) hotkeysOk = false;
    if (!globalShortcut.register('CommandOrControl+Shift+P', pomoToggle)) hotkeysOk = false;
  } catch (err) {
    hotkeysOk = false;
    console.error('[pet] hotkey register failed', err);
  }
}

/** 把窗口放到主屏右下角并贴底 */
function placeDefault() {
  cancelRoam();
  const wa = screen.getPrimaryDisplay().workArea;
  const { w, h } = winSize();
  win.setBounds({ x: wa.x + wa.width - w - 48, y: wa.y + wa.height - h, width: w, height: h }, false);
  rememberPosition();
}

/** 上次保存的位置如果还在某块屏幕里就用它，否则回默认位置 */
function restorePosition() {
  const { w, h } = winSize();
  if (typeof config.x === 'number' && typeof config.y === 'number') {
    const rect = { x: config.x, y: config.y, width: w, height: h };
    const shown = screen.getAllDisplays().some((d) => {
      const wa = d.workArea;
      // 只要窗口有足够部分落在某块屏幕的工作区里，就认为有效
      return rect.x + rect.width > wa.x + 40 && rect.x < wa.x + wa.width - 40 &&
             rect.y + rect.height > wa.y + 20 && rect.y < wa.y + wa.height - 20;
    });
    if (shown) {
      win.setBounds({ ...rect, width: w, height: h }, false);
      // 上次的位置可能只“露了一角”或者换了分辨率后落到屏幕外：统一拉回工作区并重新贴底
      settle();
      return;
    }
  }
  placeDefault();
}

function rememberPosition() {
  const [x, y] = win.getPosition();
  config.x = x;
  config.y = y;
  saveConfig();
}

/** 松手后的吸附：贴底 / 贴左右边缘 / 限制在当前屏幕工作区内 */
function settle() {
  if (!win || win.isDestroyed()) return;
  const b = win.getBounds();
  const disp = screen.getDisplayNearestPoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const wa = disp.workArea;
  let { x, y } = b;

  // 靠近工作区底边 90px 内 → 贴底站立
  if (Math.abs(b.y + b.height - (wa.y + wa.height)) <= 90) {
    y = wa.y + wa.height - b.height;
  }
  // 靠近左右边缘 40px 内 → 靠边
  if (x < wa.x + 40) x = wa.x;
  if (x + b.width > wa.x + wa.width - 40) x = wa.x + wa.width - b.width;

  // 不能跑出工作区
  x = Math.min(Math.max(x, wa.x), wa.x + wa.width - b.width);
  y = Math.min(Math.max(y, wa.y), wa.y + wa.height - b.height);

  win.setPosition(Math.round(x), Math.round(y), true);
  rememberPosition();
  notifyState();
}

/** 放大/缩小窗口时保持“底边不动、水平居中” */
function applySize(size) {
  if (!SIZES[size]) return;
  cancelRoam();
  const b = win.getBounds();
  const { w, h } = SIZES[size];
  const disp = screen.getDisplayMatching(b);
  const wa = disp.workArea;
  let x = Math.round(b.x + (b.width - w) / 2);
  let y = b.y + b.height - h;
  x = Math.min(Math.max(x, wa.x), wa.x + wa.width - w);
  y = Math.min(Math.max(y, wa.y), wa.y + wa.height - h);
  config.size = size;
  win.setBounds({ x, y, width: w, height: h }, true);
  rememberPosition();
  notifyState();
  rebuildMenu();
}

// ---------- 自由漫游 ----------
/** 沿屏幕底边左右散步。主进程负责移动窗口，渲染进程只负责换走路动作/朝向。 */
function cancelRoam(silent) {
  if (!roam) return;
  clearInterval(roam.moveTimer);
  roam = null;
  if (!silent) send('pet:roam-end');
  rememberPosition();
}

function scheduleRoam() {
  clearTimeout(roamTimer);
  roamTimer = setTimeout(tryRoam, 18000 + Math.random() * 25000);
}

function tryRoam() {
  scheduleRoam(); // 排下一轮
  if (!config.roam) return;
  if (!win || win.isDestroyed() || !win.isVisible()) return;
  if (drag || roam || pomo.mode === 'focus') return; // 拖动中 / 正在走 / 专注中不散步
  const b = win.getBounds();
  if (!isDocked(b)) return;                          // 只有贴底站立时才沿着底边走
  if (Math.random() > 0.6) return;
  startRoam();
}

function startRoam() {
  if (roam || !win || win.isDestroyed()) return;
  const b = win.getBounds();
  const disp = screen.getDisplayMatching(b);
  const wa = disp.workArea;
  const minX = wa.x;
  const maxX = wa.x + wa.width - b.width;
  if (maxX - minX <= 24) return;

  let dir = Math.random() < 0.5 ? -1 : 1;
  if (b.x + dir * 70 > maxX || b.x + dir * 70 < minX) dir = -dir;
  const dist = 70 + Math.floor(Math.random() * 190);
  const targetX = Math.min(maxX, Math.max(minX, b.x + dir * dist));
  if (Math.abs(targetX - b.x) < 24) return;

  const speed = 46; // px / 秒
  const duration = Math.max(500, Math.abs(targetX - b.x) / speed * 1000);
  roam = { moveTimer: null, startAt: Date.now(), startX: b.x, targetX, duration, y: b.y };
  send('pet:roam-start', { dir });

  const tick = () => {
    if (!roam || !win || win.isDestroyed()) return;
    const t = Math.min(1, (Date.now() - roam.startAt) / roam.duration);
    // 缓入缓出，起步/停下更自然
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const x = Math.round(roam.startX + (roam.targetX - roam.startX) * e);
    win.setPosition(x, roam.y, false);
    if (t >= 1) {
      clearInterval(roam.moveTimer);
      roam = null;
      send('pet:roam-end');
      rememberPosition();
    }
  };
  roam.moveTimer = setInterval(tick, 40);
}

function setRoam(on) {
  config.roam = !!on;
  saveConfig();
  rebuildMenu();
  if (!config.roam) cancelRoam();
  else scheduleRoam();
  notifyState();
}

// ---------- 喂食 / 语音 / 主题 ----------
function feedPet() {
  const now = Date.now();
  if (now - lastFeedAt < FEED_COOLDOWN) {
    send('pet:feed', { ok: false });
    return false;
  }
  lastFeedAt = now;
  addAffinity('feed', AFFINITY_GAINS.feed);
  send('pet:feed', { ok: true });
  return true;
}

function setTts(on) {
  config.tts = !!on;
  saveConfig();
  rebuildMenu();
  notifyState();
}

function setEyeTrack(on) {
  config.eyeTrack = !!on;
  saveConfig();
  rebuildMenu();
  notifyState();
}

function setTtsRate(rate) {
  config.ttsRate = Math.min(2, Math.max(0.5, Number(rate) || 1));
  saveConfig();
  rebuildMenu();
  notifyState();
}

function setTheme(theme) {
  if (!THEMES[theme]) return;
  config.theme = theme;
  saveConfig();
  rebuildMenu();
  notifyState();
}

// ---------- 窗口创建 ----------
function createWindow() {
  const { w, h } = winSize();
  win = new BrowserWindow({
    width: w,
    height: h,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: config.alwaysOnTop,
    show: false,
    icon: path.join(ROOT, 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  win.setAlwaysOnTop(config.alwaysOnTop, 'screen-saver');
  win.webContents.on('did-fail-load', (_e, code, desc, url) => logStartup(`did-fail-load ${code} ${desc} ${url}`));
  win.webContents.on('render-process-gone', (_e, d) => logStartup('render-process-gone ' + JSON.stringify(d)));
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 3) logStartup('renderer error: ' + message);
  });
  win.loadFile(path.join(ROOT, 'src', 'index.html'));

  win.once('ready-to-show', () => {
    restorePosition();
    win.show();
    notifyState();
    if (IS_DEV) win.webContents.openDevTools({ mode: 'detach' });
  });

  // 屏幕变化（插拔显示器、任务栏移动、分辨率变化）时重新吸附
  const onDisplayChange = () => {
    if (!win || win.isDestroyed()) return;
    cancelRoam();
    const b = win.getBounds();
    const disp = screen.getDisplayMatching(b);
    const wa = disp.workArea;
    const out = b.x + 80 < wa.x || b.x > wa.x + wa.width - 80 || b.y + 80 < wa.y || b.y > wa.y + wa.height - 80;
    if (out) placeDefault(); else settle();
  };
  screen.on('display-added', onDisplayChange);
  screen.on('display-removed', onDisplayChange);
  screen.on('display-metrics-changed', onDisplayChange);

  win.on('closed', () => { win = null; });

  // Alt+F4 / 任务栏关闭：只隐藏到托盘，托盘单击或双击可重新唤出
  win.on('close', (e) => {
    if (app.isQuiting) return;
    e.preventDefault();
    win.hide();
  });
}

// ---------- 托盘 & 菜单 ----------
function send(channel, ...args) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
}

function setAlwaysOnTop(on) {
  config.alwaysOnTop = on;
  if (win) win.setAlwaysOnTop(on, 'screen-saver');
  saveConfig();
  rebuildMenu();
}

function applyAutoLaunch(on) {
  config.autoLaunch = on;
  try {
    app.setLoginItemSettings({
      openAtLogin: on,
      path: process.execPath,
      args: app.isPackaged ? [] : [path.resolve(ROOT)],
    });
  } catch (err) {
    console.error('[pet] setLoginItemSettings failed', err);
  }
  saveConfig();
  rebuildMenu();
}

// ---------- 检查更新（读取 GitHub 仓库文件比对版本） ----------
// 主源：读取 main 分支 package.json 里的 version（raw.githubusercontent.com）
// 备用源：GitHub Releases 最新一版的 tag_name
const REPO_RELEASES_URL = 'https://github.com/umisamu/CSH-desktop-pet/releases';
const GITHUB_VERSION_URL = 'https://raw.githubusercontent.com/umisamu/CSH-desktop-pet/main/package.json';
const GITHUB_LATEST_API = 'https://api.github.com/repos/umisamu/CSH-desktop-pet/releases/latest';

/** 比较语义化版本号：a > b 返回 1，相等 0，a < b 返回 -1 */
function compareVersions(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '0').replace(/^v/i, '').split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

async function fetchJsonWithTimeout(fetchFn, url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 15000);
  try {
    const res = await fetchFn(url, { signal: ctrl.signal, headers: { 'User-Agent': 'CSH-desktop-pet-updater' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** 检查更新；默认读 GitHub 上的 package.json，测试可传 url / fetchImpl / showDialog:false */
async function checkUpdates(opts) {
  opts = opts || {};
  const showDialog = opts.showDialog !== false;
  const current = app.getVersion();
  const fetchFn = opts.fetchImpl || ((u, o) => net.fetch(u, Object.assign({}, o, { redirect: 'follow' })));
  let latest = null;
  let lastErr = null;
  try {
    if (opts.url) {
      const data = await fetchJsonWithTimeout(fetchFn, opts.url, opts.timeoutMs);
      latest = data.version || (data.tag_name ? String(data.tag_name).replace(/^v/i, '') : null);
      if (!latest) throw new Error('远端文件中没有 version 字段');
    } else {
      try {
        const data = await fetchJsonWithTimeout(fetchFn, GITHUB_VERSION_URL, opts.timeoutMs);
        if (!data.version) throw new Error('package.json 中缺少 version');
        latest = String(data.version).replace(/^v/i, '');
      } catch (e1) {
        lastErr = e1;
        // 回退：读取 GitHub Releases 最新版本
        const data2 = await fetchJsonWithTimeout(fetchFn, GITHUB_LATEST_API, opts.timeoutMs);
        if (!data2.tag_name) throw new Error('无法从 GitHub 获取版本号');
        latest = String(data2.tag_name).replace(/^v/i, '');
      }
    }
    const hasUpdate = compareVersions(latest, current) > 0;
    const releaseUrl = opts.releaseUrl || (REPO_RELEASES_URL + '/latest');
    logStartup(`检查更新: current=${current} latest=${latest} hasUpdate=${hasUpdate}`);
    if (showDialog) {
      try {
        if (hasUpdate) {
          const r = await dialog.showMessageBox(win || undefined, {
            type: 'info',
            title: '发现新版本',
            message: `发现新版本 v${latest}（当前 v${current}）`,
            detail: '是否打开 GitHub Release 页面下载安装器？',
            buttons: ['前往下载', '稍后再说'],
            defaultId: 0,
            cancelId: 1,
          });
          if (r.response === 0) await shell.openExternal(releaseUrl);
        } else {
          await dialog.showMessageBox(win || undefined, {
            type: 'info',
            title: '检查更新',
            message: '当前已是最新版本',
            detail: `当前版本：v${current}　远端版本：v${latest}`,
            buttons: ['知道了'],
            defaultId: 0,
          });
        }
      } catch (_) { /* 弹窗不可用时忽略 */ }
    }
    return { ok: true, current, latest, hasUpdate, releaseUrl };
  } catch (err) {
    const msg = String((err && err.message) || err);
    logStartup('检查更新失败: ' + msg + (lastErr ? (' (主源: ' + lastErr.message + ')') : ''));
    if (showDialog) {
      try {
        const r = await dialog.showMessageBox(win || undefined, {
          type: 'warning',
          title: '检查更新失败',
          message: '暂时无法连接到 GitHub 检查更新',
          detail: msg + '\n\n可能是网络问题或 GitHub 被网络策略限制，也可以手动打开 Release 页查看最新版本。',
          buttons: ['打开 Release 页', '关闭'],
          defaultId: 1,
          cancelId: 1,
        });
        if (r.response === 0) await shell.openExternal(REPO_RELEASES_URL + '/latest');
      } catch (_) { /* ignore */ }
    }
    return { ok: false, current, error: msg };
  }
}

// ---------- AI 对话（用户自己的 OpenAI 兼容接口） ----------
// Key 只存在本机配置里：优先用系统安全存储（Windows DPAPI）加密，存不了才退回明文。
// 只有点「发送」时才会联网请求用户填写的接口地址。
const AI_SYSTEM_PROMPT = '你是「CSH娘」，一位住在用户桌面右下角的可爱蓝发桌宠少女。请用简体中文、自然口语、简短地回应（一般不超过 80 字、最多 3 句），可以偶尔加颜文字或句尾「～」。不要自称 AI 助手，不要输出 Markdown 代码块。遇到不确定的事要坦诚说明。';
const AI_MAX_HISTORY = 12;       // 最多带最近 12 条消息做上下文
const AI_MAX_CONTENT = 4000;     // 单条消息最大长度
const AI_MAX_TOTAL = 12000;      // 上下文总长度上限

function aiKeyAvailable() {
  try { return !!safeStorage.isEncryptionAvailable(); } catch (_) { return false; }
}

/** 读取已保存的 API Key（明文或解密后的） */
function getAiKey() {
  const ai = config.ai || {};
  if (ai.keyEnc && aiKeyAvailable()) {
    try {
      return safeStorage.decryptString(Buffer.from(ai.keyEnc, 'base64'));
    } catch (err) {
      logStartup('AI Key 解密失败: ' + String((err && err.message) || err));
    }
  }
  return ai.apiKey || '';
}

function maskKey(key) {
  if (!key) return '';
  if (key.length <= 8) return '••••';
  return key.slice(0, 3) + '••••' + key.slice(-4);
}

/** 给渲染进程看的配置（绝不返回完整 Key） */
function aiPublicConfig() {
  const ai = config.ai || DEFAULTS.ai;
  const key = getAiKey();
  return { baseUrl: ai.baseUrl, model: ai.model, hasKey: !!key, keyMask: maskKey(key) };
}

/** 保存 AI 设置：apiKey 留空表示不修改已保存的 Key；clearKey=true 清空 Key */
function setAiConfig(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const ai = config.ai || (config.ai = { ...DEFAULTS.ai });
  const baseUrl = String(p.baseUrl === undefined ? ai.baseUrl : p.baseUrl).trim().slice(0, 300).replace(/\/+$/, '');
  const model = String(p.model === undefined ? ai.model : p.model).trim().slice(0, 100);
  if (!baseUrl) return { ok: false, error: '请填写接口地址，例如 https://api.openai.com/v1' };
  try {
    const u = new URL(baseUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('bad protocol');
  } catch (_) {
    return { ok: false, error: '接口地址格式不对，需要以 http:// 或 https:// 开头' };
  }
  if (!model) return { ok: false, error: '请填写模型名称，例如 gpt-4o-mini' };

  ai.baseUrl = baseUrl;
  ai.model = model;
  if (p.clearKey) {
    ai.apiKey = '';
    ai.keyEnc = '';
  } else if (typeof p.apiKey === 'string' && p.apiKey.trim()) {
    const key = p.apiKey.trim().slice(0, 500);
    if (aiKeyAvailable()) {
      try {
        ai.keyEnc = safeStorage.encryptString(key).toString('base64');
        ai.apiKey = '';
      } catch (_) {
        ai.keyEnc = '';
        ai.apiKey = key;
      }
    } else {
      ai.keyEnc = '';
      ai.apiKey = key;
    }
  }
  config.ai = ai;
  saveConfig();
  rebuildMenu();
  return { ok: true, config: aiPublicConfig() };
}

function aiHttpError(res, bodyText) {
  let detail = '';
  try {
    const j = JSON.parse(bodyText);
    detail = (j && j.error && (j.error.message || j.error.code || j.error.type)) || '';
  } catch (_) { /* 非 JSON 响应 */ }
  const msg = String(detail || bodyText || '').replace(/\s+/g, ' ').slice(0, 160);
  if (res.status === 401) return 'API Key 无效或已过期（401）' + (msg ? '：' + msg : '');
  if (res.status === 403) return '没有权限访问该接口（403）' + (msg ? '：' + msg : '');
  if (res.status === 404) return '接口地址或模型名不对（404）' + (msg ? '：' + msg : '');
  if (res.status === 429) return '请求太频繁或余额/额度不足（429）' + (msg ? '：' + msg : '');
  return '接口返回错误（HTTP ' + res.status + '）' + (msg ? '：' + msg : '');
}

/** 调用 OpenAI 兼容的 /chat/completions 接口；测试可传 fetchImpl / timeoutMs */
async function aiChatRequest(history, opts) {
  opts = opts || {};
  const ai = config.ai || DEFAULTS.ai;
  const key = getAiKey();
  if (!key) return { ok: false, error: '还没有配置 API Key，请点「⚙ 接口设置」填写并保存' };
  const base = String(ai.baseUrl || '').replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(base)) return { ok: false, error: '接口地址格式不对，请检查 AI 设置' };
  const model = String(ai.model || '').trim();
  if (!model) return { ok: false, error: '请先在 AI 设置里填写模型名称' };

  const msgs = [{ role: 'system', content: AI_SYSTEM_PROMPT }];
  const list = Array.isArray(history) ? history.slice(-AI_MAX_HISTORY) : [];
  let total = 0;
  for (const m of list) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) continue;
    const content = String(m.content || '').trim().slice(0, AI_MAX_CONTENT);
    if (!content) continue;
    if (total + content.length > AI_MAX_TOTAL) break;
    total += content.length;
    msgs.push({ role: m.role, content });
  }
  if (!msgs.some((m) => m.role === 'user')) return { ok: false, error: '请输入想说的话' };

  const fetchFn = opts.fetchImpl || ((u, o) => net.fetch(u, Object.assign({}, o, { redirect: 'follow' })));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 45000);
  try {
    const res = await fetchFn(base + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + key,
      },
      body: JSON.stringify({ model, messages: msgs }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      const error = aiHttpError(res, text);
      logStartup('AI 对话失败: ' + error);
      return { ok: false, error };
    }
    let data = null;
    try { data = JSON.parse(text); } catch (_) { /* ignore */ }
    let reply = data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content : '';
    if (Array.isArray(reply)) {
      reply = reply.map((x) => (x && typeof x === 'object' ? (x.text || '') : String(x || ''))).join('');
    }
    reply = String(reply || '').trim();
    if (!reply) return { ok: false, error: '接口返回了空内容，请检查模型名是否正确' };
    return { ok: true, reply: reply.slice(0, AI_MAX_CONTENT), model: (data && data.model) || model };
  } catch (err) {
    if (err && err.name === 'AbortError') return { ok: false, error: '请求超时，请检查网络或接口地址' };
    const msg = String((err && err.message) || err);
    logStartup('AI 对话请求异常: ' + msg);
    return { ok: false, error: '无法连接到 AI 接口：' + msg };
  } finally {
    clearTimeout(timer);
  }
}

// ---------- 视线跟随：定时把鼠标屏幕坐标换算成窗口内坐标发给渲染进程 ----------
let cursorTimer = null;
let lastCursorKey = '';
function startCursorTracking() {
  clearInterval(cursorTimer);
  cursorTimer = setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    if (!config.eyeTrack || config.skin !== 'live2d') return;
    let c = null;
    try { c = screen.getCursorScreenPoint(); } catch (_) { return; }
    if (!c) return;
    const b = win.getContentBounds();
    const x = Math.round(c.x - b.x);
    const y = Math.round(c.y - b.y);
    const key = x + ',' + y;
    if (key === lastCursorKey) return;
    lastCursorKey = key;
    send('pet:cursor', { x, y });
  }, 50);
}

function buildMenuTemplate() {
  const remain = pomoRemain();
  const mm = String(Math.floor(remain / 60)).padStart(2, '0');
  const ss = String(remain % 60).padStart(2, '0');
  const stats = statsSnapshot();
  const aff = affinitySnapshot();

  const template = [];
  if (pomo.mode) {
    template.push(
      { label: `${pomo.mode === 'focus' ? '🍅 专注中' : '☕ 休息中'} · 剩余 ${mm}:${ss}`, enabled: false },
    );
  }
  template.push(
    { label: `💙 ${aff.name} · 好感度 ${aff.points}`, enabled: false },
    { label: `📊 今日专注：${stats.count} 个 · ${stats.minutes} 分钟`, enabled: false },
    { type: 'separator' },
  );

  template.push(
    { label: '说句话', click: () => send('pet:talk') },
    { label: 'AI 对话…', click: () => send('pet:ai-panel') },
    {
      label: '换个表情',
      submenu: (SKINS[config.skin] || SKINS.full).roles.map((role, i) => ({
        label: `${i + 1}. ${(ACTION_NAMES[config.skin] || ACTION_NAMES.full)[i]}`,
        click: () => send('pet:emote', role),
      })),
    },
    { label: '随机表演', click: () => send('pet:show') },
    { type: 'separator' },
    { label: '喂奶茶 🧋', click: () => feedPet() },
    { label: '玩石头剪刀布 ✊✋✌️', click: () => send('pet:rps-panel') },
    { type: 'separator' },
    {
      label: '皮肤',
      submenu: Object.keys(SKINS).map((id) => ({
        label: SKINS[id].label,
        type: 'radio',
        checked: config.skin === id,
        click: () => applySkin(id),
      })),
    },
    {
      label: '大小',
      submenu: [
        { key: 'small', label: '小' },
        { key: 'medium', label: '中' },
        { key: 'large', label: '大' },
      ].map((s) => ({
        label: s.label,
        type: 'radio',
        checked: config.size === s.key,
        click: () => applySize(s.key),
      })),
    },
    {
      label: '气泡主题',
      submenu: Object.keys(THEMES).map((id) => ({
        label: THEMES[id],
        type: 'radio',
        checked: config.theme === id,
        click: () => setTheme(id),
      })),
    },
    {
      label: '番茄钟',
      submenu: [
        { label: `开始专注（${config.focusMin} 分钟）`, click: () => pomoStart('focus') },
        { label: `开始休息（${config.breakMin} 分钟）`, click: () => pomoStart('break') },
        { type: 'separator' },
        pomo.mode
          ? { label: '停止番茄钟', click: () => pomoStop() }
          : { label: '未在计时', enabled: false },
        { type: 'separator' },
        { label: '播报今日战绩', click: () => send('pet:stats-say', statsSnapshot()) },
      ],
    },
    {
      label: '定时提醒',
      submenu: [
        { label: '添加提醒…', click: () => send('pet:reminder-panel') },
        { type: 'separator' },
        { label: '5 分钟后 · 喝口水', click: () => addReminder('喝口水休息一下', 5) },
        { label: '15 分钟后 · 起身活动', click: () => addReminder('起来活动活动肩膀', 15) },
        { label: '30 分钟后 · 休息眼睛', click: () => addReminder('休息一下眼睛，看看远处', 30) },
        { type: 'separator' },
        {
          label: `清除全部提醒（${(config.reminders || []).length}）`,
          enabled: (config.reminders || []).length > 0,
          click: () => { config.reminders = []; saveConfig(); reminderBroadcast(); rebuildMenu(); },
        },
        { type: 'separator' },
        {
          label: '整点报时',
          type: 'checkbox',
          checked: config.chime,
          click: (item) => { config.chime = item.checked; saveConfig(); notifyState(); },
        },
        {
          label: '护眼提醒（每 45 分钟）',
          type: 'checkbox',
          checked: config.eyeRest,
          click: (item) => { config.eyeRest = item.checked; saveConfig(); notifyState(); },
        },
      ],
    },
    {
      label: '视线跟随鼠标',
      type: 'checkbox',
      checked: config.eyeTrack !== false,
      click: (item) => {
        config.eyeTrack = item.checked;
        saveConfig();
        notifyState();
      },
    },
    {
      label: '自由漫游',
      type: 'checkbox',
      checked: config.roam,
      click: (item) => setRoam(item.checked),
    },
    {
      label: '语音朗读',
      type: 'checkbox',
      checked: config.tts,
      click: (item) => setTts(item.checked),
    },
    {
      label: '语音语速',
      submenu: [
        { label: '慢', rate: 0.75 },
        { label: '正常', rate: 1 },
        { label: '快', rate: 1.25 },
      ].map((s) => ({
        label: s.label,
        type: 'radio',
        checked: Math.abs(config.ttsRate - s.rate) < 0.01,
        click: () => setTtsRate(s.rate),
      })),
    },
    { label: '回到屏幕底部', click: () => { placeDefault(); notifyState(); } },
    { type: 'separator' },
    {
      label: '始终置顶',
      type: 'checkbox',
      checked: config.alwaysOnTop,
      click: (item) => setAlwaysOnTop(item.checked),
    },
    {
      label: '开机自启',
      type: 'checkbox',
      checked: config.autoLaunch,
      click: (item) => applyAutoLaunch(item.checked),
    },
    {
      label: '说话气泡',
      type: 'checkbox',
      checked: config.talk,
      click: (item) => {
        config.talk = item.checked;
        saveConfig();
        notifyState();
      },
    },
    {
      label: '全局快捷键（Ctrl+Shift+H）',
      type: 'checkbox',
      checked: config.hotkeys,
      click: (item) => {
        config.hotkeys = item.checked;
        saveConfig();
        registerHotkeys();
        rebuildMenu();
      },
    },
    { type: 'separator' },
    { label: '检查更新', click: () => { checkUpdates({ manual: true }); } },
    { label: '注意事项 / 关于', click: () => showNotice() },
    { type: 'separator' },
    { label: '退出桌宠', click: () => { app.isQuiting = true; app.quit(); } },
  );

  return template;
}

function rebuildMenu() {
  menu = Menu.buildFromTemplate(buildMenuTemplate());
  if (tray) tray.setContextMenu(menu);
}

function createTray() {
  try {
    const iconPath = path.join(ROOT, 'build', process.platform === 'win32' ? 'tray.ico' : 'tray.png');
    let icon = nativeImage.createFromPath(iconPath);
    if (icon.isEmpty()) icon = nativeImage.createFromPath(path.join(ROOT, 'build', 'tray.png'));
    tray = new Tray(icon);
    tray.setToolTip('CSH娘桌宠');
    rebuildMenu();
    updateTrayTooltip();
    tray.on('click', () => {
      if (!win) return;
      if (win.isVisible()) win.hide(); else { win.show(); notifyState(); }
    });
    tray.on('double-click', () => {
      if (!win) return;
      win.show();
      placeDefault();
      notifyState();
    });
  } catch (err) {
    // 某些精简桌面环境没有系统托盘：仅记录，不影响桌宠本体
    console.error('[pet] tray unavailable', err);
  }
}

// ---------- IPC ----------
function setupIPC() {
  ipcMain.handle('pet:init', () => ({
    fade: !isDocked(),
    talk: config.talk,
    size: config.size,
    alwaysOnTop: config.alwaysOnTop,
    chime: config.chime,
    eyeRest: config.eyeRest,
    pomodoro: pomoSnapshot(),
    skin: config.skin,
    tts: config.tts,
    ttsRate: config.ttsRate,
    theme: config.theme,
    roam: config.roam,
    eyeTrack: config.eyeTrack !== false,
    affinity: affinitySnapshot(),
    stats: statsSnapshot(),
    reminders: config.reminders || [],
  }));

  // 拖动：开始后主进程以 16ms 轮询鼠标屏幕坐标跟随，比在渲染层转发更顺滑
  ipcMain.on('drag:start', () => {
    if (!win || drag) return;
    cancelRoam();
    const p = screen.getCursorScreenPoint();
    const [wx, wy] = win.getPosition();
    drag = { dx: p.x - wx, dy: p.y - wy, timer: null };
    drag.timer = setInterval(() => {
      if (!win || win.isDestroyed()) return;
      const c = screen.getCursorScreenPoint();
      win.setPosition(Math.round(c.x - drag.dx), Math.round(c.y - drag.dy), false);
    }, 16);
  });

  ipcMain.on('drag:end', () => {
    if (drag) {
      clearInterval(drag.timer);
      drag = null;
    }
    settle();
  });

  // 鼠标穿透：透明区域不挡住下面的窗口。
  // 注意：forward 只在 Windows / macOS 生效；Linux 上忽略后收不到 mousemove 就恢复不回来，
  // 所以 Linux 直接不做穿透（不影响目标平台 Windows）。
  const canForward = process.platform === 'win32' || process.platform === 'darwin';
  ipcMain.on('pet:ignore-mouse', (_e, ignore) => {
    if (!win) return;
    if (process.env.PET_DISABLE_IGNORE === '1' || (!canForward && ignore)) {
      win.setIgnoreMouseEvents(false);
      return;
    }
    win.setIgnoreMouseEvents(!!ignore, { forward: true });
  });

  // 右键菜单
  ipcMain.on('pet:menu', () => {
    if (!menu) rebuildMenu();
    menu.popup({ window: win });
  });

  ipcMain.handle('pet:set-size', (_e, size) => { applySize(size); return true; });
  ipcMain.handle('pet:set-skin', (_e, skin) => { applySkin(skin); return true; });

  ipcMain.handle('pet:set-always-on-top', (_e, on) => { setAlwaysOnTop(!!on); return true; });
  ipcMain.handle('pet:set-talk', (_e, on) => { config.talk = !!on; saveConfig(); notifyState(); return true; });
  ipcMain.handle('pet:reset-position', () => { placeDefault(); notifyState(); return true; });
  ipcMain.handle('pet:quit', () => { app.isQuiting = true; app.quit(); });

  // 番茄钟 / 通知（渲染层与菜单共用）
  ipcMain.handle('pet:pomodoro-start', (_e, mode) => { pomoStart(mode); return pomoSnapshot(); });
  ipcMain.handle('pet:pomodoro-stop', () => { pomoStop(); return pomoSnapshot(); });
  ipcMain.handle('pet:pomodoro-state', () => pomoSnapshot());
  ipcMain.on('pet:notify', (_e, payload) => {
    const p = payload && typeof payload === 'object' ? payload : {};
    notify(String(p.title || 'CSH娘桌宠'), String(p.body || ''));
  });
  ipcMain.handle('pet:hotkeys-state', () => ({ enabled: !!config.hotkeys, ok: hotkeysOk }));

  // 好感度
  ipcMain.handle('pet:affinity-state', () => affinitySnapshot());
  ipcMain.handle('pet:affinity-add', (_e, reason) => {
    const gain = AFFINITY_GAINS[reason];
    if (!gain) return affinitySnapshot();
    const cd = AFFINITY_COOLDOWN[reason] || 0;
    const now = Date.now();
    if (cd && now - (affinityCooldown[reason] || 0) < cd) return affinitySnapshot();
    affinityCooldown[reason] = now;
    return addAffinity(reason, gain);
  });

  // 喂食
  ipcMain.handle('pet:feed', () => ({ ok: feedPet() }));

  // 语音 / 主题 / 漫游
  ipcMain.handle('pet:set-tts', (_e, on) => { setTts(on); return true; });
  ipcMain.handle('pet:set-eye-track', (_e, on) => { setEyeTrack(on); return true; });
  ipcMain.handle('pet:set-tts-rate', (_e, rate) => { setTtsRate(rate); return true; });
  ipcMain.handle('pet:set-theme', (_e, theme) => { setTheme(theme); return true; });
  ipcMain.handle('pet:set-roam', (_e, on) => { setRoam(on); return true; });

  // 定时提醒
  ipcMain.handle('pet:reminder-add', (_e, payload) => {
    const p = payload && typeof payload === 'object' ? payload : {};
    const rem = addReminder(p.text, p.minutes);
    return { ok: true, reminder: rem, reminders: config.reminders || [] };
  });
  ipcMain.handle('pet:reminder-remove', (_e, id) => { removeReminder(id); return config.reminders || []; });
  ipcMain.handle('pet:reminder-list', () => config.reminders || []);

  // 今日统计
  ipcMain.handle('pet:stats', () => statsSnapshot());
  ipcMain.handle('pet:check-update', () => checkUpdates({ manual: true }));

  // AI 对话（用户自己的 API Key，Key 不回传渲染进程）
  ipcMain.handle('pet:ai-config', () => aiPublicConfig());
  ipcMain.handle('pet:ai-set-config', (_e, payload) => setAiConfig(payload));
  ipcMain.handle('pet:ai-chat', (_e, messages) => aiChatRequest(messages));
}

// ---------- 生命周期 ----------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win && !win.isDestroyed()) { win.show(); placeDefault(); }
  });

  app.whenReady().then(() => {
    logStartup(`app ready: pet ${app.getVersion()} / electron ${process.versions.electron} / ${process.platform}-${process.arch}`);
    try {
      loadConfig();
      ensureStats();
      if (process.platform === 'win32') app.setAppUserModelId('com.lan.desktop.pet'); // Windows 通知需要
      applyAutoLaunch(config.autoLaunch); // 同步系统里的自启状态
      try { registerPetProtocol(); } catch (err) { logStartup('registerPetProtocol 失败: ' + ((err && err.stack) || err)); }
      setupIPC();
      createWindow();
      startCursorTracking();
      createTray();
      registerHotkeys();
      scheduleRoam();
      setInterval(() => {
        remTick();
        if (ensureStats()) { // 跨天：重置今日统计并刷新托盘
          updateTrayTooltip();
          send('pet:stats', statsSnapshot());
          rebuildMenu();
        }
      }, 1000);
      app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
      logStartup('startup done');
    } catch (err) {
      fatalBox('CSH娘桌宠启动失败', err);
    }
  });

  app.on('will-quit', () => { globalShortcut.unregisterAll(); clearTimeout(roamTimer); clearInterval(cursorTimer); cancelRoam(true); });

  // 托盘常驻，不随窗口关闭而退出
  app.on('window-all-closed', (e) => { e.preventDefault && e.preventDefault(); });
}

module.exports = { compareVersions, checkUpdates, buildMenuTemplate, aiChatRequest, setAiConfig, aiPublicConfig };
