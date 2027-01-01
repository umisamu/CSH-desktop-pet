// CSH娘桌宠 · 渲染进程
// 表情状态机 + 拖拽 + 逐像素命中（透明处鼠标穿透）+ 台词气泡 + 番茄钟胶囊 + 三套皮肤
// + 好感度 + 喂食 + 石头剪刀布 + 定时提醒 + 自由漫游 + 语音朗读(TTS) + 气泡主题 + Live2D
(function () {
  'use strict';

  // 三套皮肤：
  //  live2d —— CSH娘 Live2D 模型（pixi.js + pixi-live2d-display，assets/live2d/csh）
  //  full —— 新的全身动作十二宫格（assets/full/emote1..12.png）
  //  half —— 原来的半身九表情（assets/emote1..9.png）
  // roles 里是「语义角色 → 素材编号」；后面重复的别名让通用交互（点击/悬停/番茄钟）在各套皮肤都能用。
  const SKINS = {
    full: {
      count: 12,
      roles: {
        // 编号：1站立 2走路 3奔跑 4开心跳 5挥手 6坐姿 7趴睡 8加油 9委屈 10思考 11用电脑 12慌张
        stand: 1, walk: 2, run: 3, happy: 4, greet: 5, sit: 6, sleep: 7,
        excited: 8, sad: 9, thinking: 10, work: 11, panic: 12,
        shy: 5, surprised: 12, drink: 11, angry: 9, peek: 2,
      },
      path: (n) => 'assets/full/emote' + n + '.png',
      idle: ['stand', 'sit', 'happy', 'thinking', 'drink', 'peek'],
      show: ['happy', 'excited', 'shy', 'drink', 'thinking', 'peek', 'angry', 'surprised', 'stand', 'walk', 'sit'],
      lineKeys: { drink: 'work' },
      anims: { 1: null, 2: 'sway', 3: 'sway', 4: 'hop', 5: 'sway', 6: null, 7: null, 8: 'hop', 9: 'shake', 10: null, 11: null, 12: 'shake' },
    },
    half: {
      count: 9,
      roles: { happy: 1, thinking: 2, excited: 3, sleep: 4, angry: 5, shy: 6, surprised: 7, drink: 8, peek: 9 },
      path: (n) => 'assets/emote' + n + '.png',
      idle: ['happy', 'excited', 'shy', 'drink', 'thinking', 'peek'],
      show: ['happy', 'excited', 'shy', 'drink', 'thinking', 'peek', 'angry', 'surprised'],
      lineKeys: {},
      anims: { 1: 'hop', 2: null, 3: 'hop', 4: null, 5: 'shake', 6: 'sway', 7: 'shake', 8: 'sway', 9: 'sway' },
    },
    live2d: {
      count: 0,
      isLive2d: true,
      roles: {
        // 模型自带 4 个表情：开心 / 惊讶 / 俏皮眨眼 / 慵懒微闭，其余角色回到中性表情
        stand: 1, walk: 2, run: 3, happy: 4, greet: 5, sit: 6, sleep: 7,
        excited: 8, sad: 9, thinking: 10, work: 11, panic: 12,
        shy: 5, surprised: 12, drink: 11, angry: 9, peek: 2,
      },
      idle: ['stand', 'happy', 'thinking', 'sit', 'work', 'peek'],
      show: ['happy', 'excited', 'shy', 'surprised', 'peek', 'drink', 'angry', 'sleep', 'stand'],
      lineKeys: { drink: 'work' },
      anims: { 1: null, 2: 'sway', 3: 'sway', 4: 'hop', 5: 'sway', 6: null, 7: null, 8: 'hop', 9: 'shake', 10: null, 11: null, 12: 'shake' },
    },
  };

  const SLEEP_AFTER = 90 * 1000;          // 空闲多久睡着
  const EYE_REST_MS = 45 * 60 * 1000;     // 护眼提醒间隔

  const stage = document.getElementById('stage');
  const wrap = document.getElementById('pet-wrap');
  const petFlip = document.getElementById('pet-flip');
  const img = document.getElementById('pet');
  const l2dHost = document.getElementById('l2d-host');
  const bubble = document.getElementById('bubble');
  const bubbleText = document.getElementById('bubble-text');
  const timerEl = document.getElementById('timer');
  const timerMode = document.getElementById('timer-mode');
  const timerClock = document.getElementById('timer-clock');
  const hud = document.getElementById('hud');
  const btnTts = document.getElementById('btn-tts');
  const btnEye = document.getElementById('btn-eye');
  const affinityLv = document.getElementById('affinity-lv');
  const affinityFill = document.getElementById('affinity-fill');
  const panel = document.getElementById('panel');
  const panelTitle = document.getElementById('panel-title');
  const panelBody = document.getElementById('panel-body');
  const panelClose = document.getElementById('panel-close');
  const api = window.pet;

  let skinId = 'full';
  let SK = SKINS.full;

  const st = {
    role: null,           // 当前语义角色（如 'happy'）
    num: 0,               // 当前素材编号（用于 hitTest 的 alpha 缓存）
    busy: false,          // 正在展示临时表情
    dragging: false,
    roaming: false,       // 正在沿屏幕底边散步
    asleep: false,
    talk: true,
    chime: true,          // 整点报时
    eyeRest: false,       // 护眼提醒
    lastEyeRest: Date.now(),
    lastChimeHour: -1,
    down: null,           // { x, y, head }
    moved: false,
    clickPending: null,
    idleTimer: null,
    sleepTimer: null,
    bubbleTimer: null,
    ignore: false,
    idleCount: 0,
    hoverInside: false,
    hoverTimer: null,
    hoverCooldownUntil: 0,
    showToken: 0,
    tts: false,           // 语音朗读
    ttsRate: 1,
    theme: 'default',
    eyeTrack: true,       // Live2D 视线跟随鼠标
    affinity: null,       // 好感度快照
    reminders: [],        // 定时提醒列表
  };

  // ---------- 工具 ----------
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  function linesOf(key) {
    return (window.PET_LINES && window.PET_LINES[key]) || [];
  }
  /** 按当前好感度等级取台词：优先 key_等级，没有就回退 key */
  function linesOfLv(key) {
    const lv = st.affinity ? st.affinity.level : 1;
    const lvArr = linesOf(key + '_' + lv);
    return lvArr.length ? lvArr : linesOf(key);
  }
  function shuffle(arr) {
    const r = arr.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = r[i]; r[i] = r[j]; r[j] = t;
    }
    return r;
  }
  function animOf(role) {
    const a = SK.anims[SK.roles[role]];
    return a === undefined ? null : a;
  }
  function roleFromNum(num) {
    for (const k in SK.roles) if (SK.roles[k] === num) return k;
    return null;
  }

  // ---------- 语音朗读（TTS） ----------
  function applyTtsUi() {
    btnTts.classList.toggle('on', !!st.tts);
    btnTts.classList.toggle('off', !st.tts);
    btnTts.textContent = st.tts ? '🔊' : '🔇';
    btnTts.title = st.tts ? `语音朗读：开（语速 ${st.ttsRate}）` : '语音朗读：关';
    btnTts.setAttribute('aria-pressed', st.tts ? 'true' : 'false');
  }
  function applyEyeUi() {
    if (!btnEye) return;
    btnEye.classList.toggle('on', !!st.eyeTrack);
    btnEye.classList.toggle('off', !st.eyeTrack);
    btnEye.textContent = st.eyeTrack ? '👀' : '🙈';
    btnEye.title = st.eyeTrack ? '视线跟随鼠标：开（点击关闭）' : '视线跟随鼠标：关（点击开启）';
    btnEye.setAttribute('aria-pressed', st.eyeTrack ? 'true' : 'false');
  }
  function cancelSpeech() {
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (_) { /* ignore */ }
  }
  function speak(text) {
    if (!st.tts || !text) return;
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const clean = String(text).replace(/\(.*?\)|（.*?）|~~|～/g, '').slice(0, 120).trim();
      if (!clean) return;
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'zh-CN';
      u.rate = st.ttsRate || 1;
      u.pitch = 1.2;
      u.volume = 1;
      const voices = window.speechSynthesis.getVoices() || [];
      const v = voices.find((x) => /zh[-_]CN/i.test(x.lang)) || voices.find((x) => /^zh/i.test(x.lang));
      if (v) u.voice = v;
      window.speechSynthesis.speak(u);
    } catch (_) { /* 系统无语音服务时忽略 */ }
  }

  // ---------- 台词气泡 ----------
  function say(text, ms) {
    if (!st.talk || !text) return;
    // 面板打开时气泡让位给面板，但语音照常念
    if (panel.classList.contains('show')) { speak(text); return; }
    bubbleText.textContent = text;
    bubble.classList.add('show');
    bubble.setAttribute('aria-hidden', 'false');
    clearTimeout(st.bubbleTimer);
    const dur = ms || Math.min(6500, 1600 + text.length * 95);
    st.bubbleTimer = setTimeout(hideBubble, dur);
    speak(text);
  }
  function hideBubble() {
    bubble.classList.remove('show');
    bubble.setAttribute('aria-hidden', 'true');
  }
  function maybeSay(key, prob) {
    if (!st.talk) return;
    const arr = linesOfLv(key);
    if (!arr.length) return;
    if (Math.random() > (prob === undefined ? 0.65 : prob)) return;
    say(pick(arr));
  }

  // ---------- 好感度 ----------
  function renderAffinity(snap) {
    if (!snap) return;
    st.affinity = snap;
    affinityLv.textContent = 'Lv.' + snap.level;
    const span = snap.next ? (snap.next - snap.need) : 1;
    const got = snap.next ? Math.max(0, snap.points - snap.need) : 1;
    affinityFill.style.width = Math.min(100, Math.round(got / span * 100)) + '%';
    const box = affinityLv.parentElement;
    if (box) {
      box.title = '好感度 Lv.' + snap.level + ' ' + snap.name + ' · ' + snap.points +
        (snap.next ? ' / 下一级 ' + snap.next : ' · 已满级');
    }
  }
  function gain(reason) {
    if (!api || !api.affinityAdd) return;
    try {
      api.affinityAdd(reason).then((snap) => { if (snap) renderAffinity(snap); }).catch(() => {});
    } catch (_) { /* 非 Electron 环境预览时忽略 */ }
  }

  // ---------- Live2D 皮肤 ----------
  // 模型自带表情（CSH.model3.json Expressions）：开心 / 惊讶 / 俏皮眨眼 / 慵懒微闭
  // 语义角色 → 表情名；null 表示回到中性表情（模型自带的呼吸 + 眨眼 + 待机动作仍会播放）
  const L2D_ROLE_EXPR = {
    happy: '开心', excited: '开心', greet: '开心', drink: '开心',
    shy: '俏皮眨眼', peek: '俏皮眨眼',
    surprised: '惊讶', panic: '惊讶', angry: '惊讶',
    sleep: '慵懒微闭', sad: '慵懒微闭',
    stand: null, walk: null, run: null, sit: null, work: null, thinking: null,
  };
  const L2D_MODEL_URL = 'pet://app/assets/live2d/csh/csh.model3.json';

  const l2d = {
    app: null,
    model: null,
    canvas: null,
    sampler: null,     // 1x1 2D canvas，用于采样 WebGL 画布透明度
    ready: false,
    failed: false,
    loading: null,
    expIndex: {},      // 表情名 → 定义序号
    curExp: null,      // 当前表情名（null = 中性）
    fitKey: '',
    lastHit: { x: -1, y: -1, t: 0, v: false },
  };

  function ensureLive2d() {
    if (l2d.ready) return Promise.resolve();
    if (l2d.failed) return Promise.resolve();
    if (l2d.loading) return l2d.loading;
    l2d.loading = (async () => {
      const PIXI = window.PIXI;
      if (!PIXI || !PIXI.live2d || !window.Live2DCubismCore) throw new Error('Live2D 运行时未加载');
      const app = new PIXI.Application({
        resizeTo: l2dHost,
        backgroundAlpha: 0,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(2, window.devicePixelRatio || 1),
        preserveDrawingBuffer: true,   // 供鼠标穿透做透明度采样
        powerPreference: 'low-power',
      });
      l2dHost.appendChild(app.view);
      l2d.canvas = app.view;
      l2d.sampler = document.createElement('canvas');
      l2d.sampler.width = 1;
      l2d.sampler.height = 1;

      const model = await PIXI.live2d.Live2DModel.from(L2D_MODEL_URL, { autoInteract: false, autoUpdate: true });
      app.stage.addChild(model);
      const exps = (model.internalModel.settings && model.internalModel.settings.expressions) || [];
      exps.forEach((e, i) => { l2d.expIndex[e.Name] = i; });

      l2d.app = app;
      l2d.model = model;
      l2d.ready = true;
      fitLive2d();
      app.renderer.on('resize', fitLive2d);
      if (SK.isLive2d && st.role) l2dApplyExpression(st.role, true);
      document.documentElement.dataset.live2d = 'ready';
      if (SK.isLive2d) ensureLive2dRendered(1500);
      window.__cshL2d = {
        app: app,
        model: model,
        expressions: l2d.expIndex,
        get curExp() { return l2d.curExp; },
        get role() { return st.role; },
        lookAt: l2dLookAt,
        lookReset: l2dLookReset,
        get focus() {
          const fc = model.internalModel && model.internalModel.focusController;
          return fc ? { x: fc.targetX, y: fc.targetY } : null;
        },
      };
    })().catch((err) => {
      l2d.failed = true;
      l2d.loading = null;
      document.documentElement.dataset.live2d = 'error';
      try { console.error('[live2d] 加载失败：', err); } catch (_) { /* ignore */ }
      // 加载失败（如显卡驱动不支持 WebGL）：本次会话退回全身静态皮肤，避免变成“隐形桌宠”
      if (SK.isLive2d) applySkin('full');
    });
    return l2d.loading;
  }

  /** 把模型等比缩放并底边贴齐画布底部、水平居中 */
  function fitLive2d() {
    const app = l2d.app;
    const model = l2d.model;
    if (!app || !model) return;
    const W = app.renderer.screen.width;
    const H = app.renderer.screen.height;
    if (!W || !H) return;
    const key = W + 'x' + H;
    if (key === l2d.fitKey) return;
    model.scale.set(1);
    model.position.set(0, 0);
    const b = model.getBounds();
    if (!b.width || !b.height) return;
    const s = Math.min(W / b.width, H / b.height) * 0.98;
    model.scale.set(s);
    model.position.set(W / 2 - (b.x + b.width / 2) * s, H - (b.y + b.height) * s);
    l2d.fitKey = key;
  }

  /** 关闭「视线跟随鼠标」时视线立刻回到正前方 */
  function l2dLookReset() {
    if (!l2d.ready || !l2d.model) return;
    try {
      const fc = l2d.model.internalModel && l2d.model.internalModel.focusController;
      if (fc) fc.focus(0, 0, true);
    } catch (_) { /* ignore */ }
  }

  function l2dStart() {
    if (l2d.app) l2d.app.ticker.start();
  }
  function l2dStop() {
    if (l2d.app) l2d.app.ticker.stop();
  }

  /** Live2D 视线/头部跟随鼠标：用库自带的 focusController（内部带平滑），仅 Live2D 皮肤生效。
   *  x/y 为 PIXI stage 坐标（可为任意全局坐标，只取方向）；鼠标在窗口外也跟随。
   *  可在菜单「视线跟随鼠标」关闭（st.eyeTrack），睡着时不跟随。 */
  function l2dLookAt(x, y) {
    if (!l2d.ready || !l2d.model || !SK.isLive2d || !st.eyeTrack || st.asleep) return;
    try { l2d.model.focus(x, y); } catch (_) { /* ignore */ }
  }

  /** 鼠标移出窗口 / 窗口失焦时，视线回中 */
  function l2dLookCenter() {
    if (!l2d.ready || !l2d.model) return;
    try {
      const fc = l2d.model.internalModel && l2d.model.internalModel.focusController;
      if (fc) fc.focus(0, 0);
    } catch (_) { /* ignore */ }
  }

  /** 采样 Live2D 画布，判断是否真的画出了内容（全透明 = 渲染失败） */
  function l2dRenderBlank() {
    if (!l2d.canvas) return false;
    try {
      const c = document.createElement('canvas');
      c.width = 12; c.height = 12;
      const x = c.getContext('2d');
      x.drawImage(l2d.canvas, 0, 0, 12, 12);
      const d = x.getImageData(0, 0, 12, 12).data;
      let sum = 0;
      for (let i = 3; i < d.length; i += 4) sum += d[i];
      return sum === 0;
    } catch (_) { return false; }
  }

  /** Live2D 渲染失败（如无 GPU 的软件 WebGL 下顶点着色器编译失败）时，
   *  自动切回全身动作皮肤并提示，避免"切到 Live2D 后桌宠直接消失"。 */
  function ensureLive2dRendered(ms) {
    setTimeout(() => {
      if (!SK.isLive2d) return;
      if (!l2dRenderBlank()) return;
      console.warn('[pet] Live2D 画面为空（渲染失败），自动回退到全身动作皮肤');
      say('Live2D 渲染不出来，先换回全身动作啦～');
      try {
        if (api && api.setSkin) { api.setSkin('full'); return; }
      } catch (_) { /* ignore */ }
      applySkin('full');
    }, ms || 1500);
  }

  function l2dApplyExpression(role, force) {
    if (!l2d.ready || !l2d.model) return;
    const em = l2d.model.internalModel.motionManager.expressionManager;
    if (!em) return;
    const name = Object.prototype.hasOwnProperty.call(L2D_ROLE_EXPR, role) ? L2D_ROLE_EXPR[role] : null;
    try {
      if (!name) {
        if (l2d.curExp !== null) {
          em.resetExpression();
          // resetExpression 只启动中性表情动作，不会更新 currentExpression；
          // 手动同步一下，否则之后再次切到同一个表情时会被 setExpression 的去重逻辑跳过
          em.currentExpression = em.defaultExpression;
          l2d.curExp = null;
        }
        return;
      }
      const idx = l2d.expIndex[name];
      if (idx === undefined) return;
      if (!force && l2d.curExp === name) return;
      l2d.curExp = name;
      const p = l2d.model.expression(idx);
      if (p && p.catch) p.catch(() => {});
    } catch (_) { /* 表情切换失败不影响桌宠其余功能 */ }
  }

  /** Live2D 画布的逐像素命中：采样鼠标附近 5 个点的透明度 */
  function l2dHitTest(cx, cy) {
    const r = l2dHost.getBoundingClientRect();
    if (cx < r.left || cx >= r.right || cy < r.top || cy >= r.bottom) return false;
    const canvas = l2d.canvas;
    if (!l2d.ready || !canvas || !canvas.width || !canvas.height) return false;
    const now = performance.now();
    const last = l2d.lastHit;
    if (last.x === cx && last.y === cy && now - last.t < 40) return last.v;
    const sx = Math.floor((cx - r.left) / r.width * canvas.width);
    const sy = Math.floor((cy - r.top) / r.height * canvas.height);
    const k = canvas.width / r.width;
    const off = Math.round(6 * k);
    let hit = false;
    try {
      const g = l2d.sampler.getContext('2d', { willReadFrequently: true });
      const pts = [[0, 0], [0, -off], [0, off], [-off, 0], [off, 0]];
      for (let i = 0; i < pts.length; i++) {
        const px = sx + pts[i][0];
        const py = sy + pts[i][1];
        if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) continue;
        g.clearRect(0, 0, 1, 1);
        g.drawImage(canvas, px, py, 1, 1, 0, 0, 1, 1);
        if (g.getImageData(0, 0, 1, 1).data[3] > 20) { hit = true; break; }
      }
    } catch (_) {
      hit = true; // 采样失败时退化为整块可点
    }
    l2d.lastHit = { x: cx, y: cy, t: now, v: hit };
    return hit;
  }

  window.addEventListener('resize', () => {
    l2d.fitKey = '';
    setTimeout(fitLive2d, 60);
  });

  // ---------- 表情 ----------
  function setEmote(role, anim) {
    if (SK.roles[role] === undefined) role = SK.idle[0];
    if (SK.isLive2d) {
      if (st.role !== role) {
        st.role = role;
        st.num = 0;
        l2dApplyExpression(role);
      }
      wrap.classList.toggle('sleeping', role === 'sleep');
      wrap.classList.remove('hop', 'shake', 'sway');
      if (anim) wrap.classList.add(anim);
      return;
    }
    const num = SK.roles[role];
    if (st.role !== role) {
      st.role = role;
      st.num = num;
      img.src = SK.path(num);
      img.classList.remove('swap');
      void img.offsetWidth; // 强制重排以便重放 pop 动画
      img.classList.add('swap');
    }
    img.classList.toggle('sleeping', role === 'sleep');
    wrap.classList.remove('hop', 'shake', 'sway');
    if (anim) wrap.classList.add(anim);
  }
  img.addEventListener('animationend', (e) => {
    if (e.animationName === 'pop') img.classList.remove('swap');
  });

  /** 展示一个临时表情，holdMs 后回到 idle */
  function hold(role, holdMs, opts) {
    opts = opts || {};
    clearTimeout(st.idleTimer);
    st.busy = true;
    st.asleep = false;
    setEmote(role, opts.anim !== undefined ? opts.anim : animOf(role));
    if (opts.line !== false) {
      maybeSay(opts.lineKey || SK.lineKeys[role] || role, opts.prob === undefined ? 0.7 : opts.prob);
    }
    st.idleTimer = setTimeout(() => {
      st.busy = false;
      goIdle();
    }, holdMs);
  }

  function goIdle() {
    if (st.busy || st.dragging || st.roaming) return;
    setEmote(pick(SK.idle), null);
    scheduleIdleTick();
  }

  // ---------- 定时行为 ----------
  function scheduleIdleTick() {
    clearTimeout(st.idleTimer);
    st.idleTimer = setTimeout(() => {
      if (st.busy || st.dragging || st.asleep || st.roaming) return;
      st.idleCount += 1;
      setEmote(pick(SK.idle), null);
      if (Math.random() < 0.35) maybeSay('idle', 1);
      if (st.idleCount % 4 === 0) timeGreeting();
      scheduleIdleTick();
    }, 20000 + Math.random() * 15000);
  }

  function timeGreeting() {
    const h = new Date().getHours();
    if (h >= 0 && h < 5) maybeSay('night', 1);
    else if (h >= 7 && h < 9) maybeSay('morning', 1);
    else if (h >= 11 && h < 13) maybeSay('meal', 1);
    else if (h >= 19 && h < 23) maybeSay('evening', 1);
  }

  function armSleep() {
    clearTimeout(st.sleepTimer);
    const tick = () => {
      // 正在忙（演动画 / 被拖动 / 在散步）：过一会儿再检查
      if (st.busy || st.dragging || st.roaming) {
        st.sleepTimer = setTimeout(tick, 15000);
        return;
      }
      goSleep();
    };
    st.sleepTimer = setTimeout(tick, SLEEP_AFTER);
  }

  function goSleep() {
    if (st.dragging) return;
    st.asleep = true;
    st.busy = false;
    clearTimeout(st.idleTimer);
    setEmote('sleep', null);
    if (st.talk) say(pick(linesOf('sleepy')) || 'zzZ', 3200);
  }

  function wake() {
    if (!st.asleep) return;
    st.asleep = false;
    if (st.talk) say(pick(linesOf('wake')) || '唔……');
    hold('shy', 2000, { anim: 'sway', line: false });
    armSleep();
  }

  // ---------- 番茄钟胶囊 ----------
  function setTimer(snap) {
    if (!snap || !snap.mode || !(snap.remain > 0)) {
      timerEl.classList.remove('show');
      stage.classList.remove('pomo');
      return;
    }
    const m = Math.floor(snap.remain / 60);
    const s = snap.remain % 60;
    timerClock.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    timerMode.textContent = snap.mode === 'focus' ? '专注' : '休息';
    timerEl.classList.toggle('break', snap.mode === 'break');
    timerEl.classList.add('show');
    stage.classList.add('pomo');
  }

  // ---------- 随机表演 ----------
  function startShow() {
    if (st.roaming) return;
    st.showToken += 1;
    const token = st.showToken;
    cancelClick();
    st.asleep = false;
    clearTimeout(st.hoverTimer);
    const seq = shuffle(SK.show).slice(0, 5);
    const step = (i) => {
      if (token !== st.showToken) return; // 被新的表演或用户交互打断
      if (i >= seq.length) {
        st.busy = false;
        goIdle();
        return;
      }
      const role = seq[i];
      st.busy = true;
      clearTimeout(st.idleTimer);
      setEmote(role, animOf(role));
      maybeSay(SK.lineKeys[role] || role, 0.7);
      st.idleTimer = setTimeout(() => step(i + 1), 1150);
    };
    step(0);
  }

  // ---------- 皮肤切换 ----------
  function applySkin(id) {
    if (!SKINS[id] || id === skinId) return;
    // Live2D 加载失败过（例如环境没有 WebGL）：保持当前皮肤，不再切过去隐身
    if (id === 'live2d' && l2d.failed) return;
    // 运行中「首次」初始化 Live2D 时，部分无 GPU 环境（软件 WebGL）会顶点着色器编译失败，
    // 模型画不出来、桌宠直接消失；此时改为重载渲染页面，让 Live2D 走启动路径初始化。
    // 注：main.js 里 config.skin 已经保存为 live2d，重载后 init() 会直接按 live2d 启动。
    if (id === 'live2d' && !l2d.ready) {
      console.log('[pet] Live2D 首次切换到：重载页面以启动路径初始化');
      location.reload();
      return;
    }
    skinId = id;
    SK = SKINS[id];
    stage.classList.toggle('live2d', !!SK.isLive2d);
    if (SK.isLive2d) {
      ensureLive2d();
      l2dStart();
      if (l2d.ready) ensureLive2dRendered(1500);
    } else {
      l2dStop();
      preloadAlpha(id);
    }
    st.showToken += 1;
    cancelClick();
    clearTimeout(st.idleTimer);
    clearTimeout(st.hoverTimer);
    st.busy = false;
    st.asleep = false;
    st.hoverInside = false;
    st.role = null;
    st.num = 0;
    setEmote(pick(SK.idle), null);
    scheduleIdleTick();
    armSleep();
  }

  // ---------- 逐像素命中（透明区域鼠标穿透） ----------
  const alphaCache = { full: {}, half: {} }; // skin -> { n: { w, h, a: Uint8Array } }

  function preloadAlpha(id) {
    const S = SKINS[id];
    const cache = alphaCache[id];
    if (!S || !cache) return;
    for (let n = 1; n <= S.count; n++) {
      if (cache[n]) continue;
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas');
        c.width = im.naturalWidth;
        c.height = im.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(im, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        const a = new Uint8Array(c.width * c.height);
        for (let i = 0, j = 3; i < a.length; i++, j += 4) a[i] = d[j];
        cache[n] = { w: c.width, h: c.height, a };
      };
      im.src = S.path(n);
    }
  }

  function inRect(r, cx, cy, pad) {
    const p = pad || 0;
    return cx >= r.left - p && cx <= r.right + p && cy >= r.top - p && cy <= r.bottom + p;
  }

  function hitTest(cx, cy) {
    // 顶部 HUD（语音按钮 / 好感度）可点
    if (inRect(hud.getBoundingClientRect(), cx, cy, 2)) return true;
    // 互动面板可点
    if (panel.classList.contains('show') && inRect(panel.getBoundingClientRect(), cx, cy, 0)) return true;
    if (bubble.classList.contains('show')) {
      if (inRect(bubble.getBoundingClientRect(), cx, cy, 0)) return true;
    }
    if (timerEl.classList.contains('show')) {
      if (inRect(timerEl.getBoundingClientRect(), cx, cy, 2)) return true;
    }
    if (SK.isLive2d) return l2dHitTest(cx, cy);
    const r = img.getBoundingClientRect();
    if (cx < r.left || cx >= r.right || cy < r.top || cy >= r.bottom) return false;
    const c = alphaCache[skinId][st.num];
    if (!c || !r.width || !r.height) return true;
    const px = Math.min(c.w - 1, Math.max(0, Math.floor((cx - r.left) / r.width * c.w)));
    const py = Math.min(c.h - 1, Math.max(0, Math.floor((cy - r.top) / r.height * c.h)));
    return c.a[py * c.w + px] > 20;
  }

  function setIgnore(v) {
    if (v === st.ignore) return;
    st.ignore = v;
    api.setIgnoreMouse(v);
  }

  function isUiTarget(e) {
    const t = e.target;
    return !!(t && t.closest && t.closest('#hud, #panel'));
  }

  // ---------- 鼠标交互 ----------
  function cancelClick() {
    if (st.clickPending) {
      clearTimeout(st.clickPending);
      st.clickPending = null;
    }
  }

  // 鼠标在角色上停留一会儿 → 小概率探头/害羞看一眼
  function onHoverChange(hit) {
    if (hit && !st.hoverInside) {
      st.hoverInside = true;
      clearTimeout(st.hoverTimer);
      const retry = () => {
        if (!st.hoverInside || st.dragging || st.asleep || st.down || st.roaming) return; // 鼠标已离开 / 在拖动 / 睡着了
        if (st.busy) { st.hoverTimer = setTimeout(retry, 700); return; }    // 正在演别的动作，等一等
        if (Date.now() < st.hoverCooldownUntil) return;
        st.hoverCooldownUntil = Date.now() + 30000;
        if (Math.random() < 0.5) hold('peek', 1700, { anim: 'sway' });
        else hold('shy', 1500, { anim: 'sway' });
      };
      st.hoverTimer = setTimeout(retry, 1400);
    } else if (!hit && st.hoverInside) {
      st.hoverInside = false;
      clearTimeout(st.hoverTimer);
    }
  }

  window.addEventListener('mousemove', (e) => {
    l2dLookAt(e.clientX, e.clientY);   // Live2D 皮肤：视线/头部跟随鼠标
    const hit = hitTest(e.clientX, e.clientY);
    if (!st.dragging) setIgnore(!hit);
    onHoverChange(hit && !isUiTarget(e));

    // 鼠标已经在别处松开（按钮全抬起）却没收到 mouseup：清理现场，避免卡在拖动状态
    if (st.down && e.buttons === 0) {
      st.down = null;
      if (st.dragging) endDrag();
      return;
    }

    if (st.down && !st.dragging) {
      const dist = Math.hypot(e.clientX - st.down.x, e.clientY - st.down.y);
      if (dist > 5) startDrag();
    }
  });

  window.addEventListener('mousedown', (e) => {
    if (isUiTarget(e)) return; // 点在按钮/面板输入框上：交给它们自己的事件
    if (e.button !== 0) return;
    if (!hitTest(e.clientX, e.clientY)) return;
    if (st.asleep) { cancelClick(); wake(); return; }
    const r = (SK.isLive2d ? l2dHost : img).getBoundingClientRect();
    // 点在立绘上部 42% 算“摸头”，其余算“戳一戳”
    const head = (e.clientY - r.top) < r.height * 0.42;
    st.down = { x: e.clientX, y: e.clientY, head };
    st.moved = false;
    clearTimeout(st.hoverTimer);
  });

  function startDrag() {
    st.dragging = true;
    cancelClick();
    wrap.classList.remove('hop', 'shake', 'sway');
    wrap.classList.add('dragging');
    setEmote('surprised', null);
    api.dragStart();
    maybeSay('drag', 0.6);
  }

  function endDrag() {
    st.dragging = false;
    wrap.classList.remove('dragging');
    api.dragEnd();
    hold(pick(['happy', 'shy']), 1700, { anim: 'hop', lineKey: 'drop', prob: 0.75 });
    armSleep();
  }

  window.addEventListener('mouseup', (e) => {
    if (e.button !== 0) return;
    if (!st.down) return;
    const head = !!st.down.head;
    st.down = null;

    if (st.dragging) { endDrag(); return; }
    if (st.moved) return;

    // 单击 / 双击区分：先等一小会儿，看有没有第二击
    if (st.clickPending) {
      cancelClick();
      onDoubleClick();
    } else {
      st.clickPending = setTimeout(() => {
        st.clickPending = null;
        onClick(head);
      }, 280);
    }
  });

  // 浏览器原生 dblclick 兜底：两击间隔稍长（系统双击速度内）也能识别为双击
  window.addEventListener('dblclick', (e) => {
    if (isUiTarget(e)) return;
    if (!hitTest(e.clientX, e.clientY)) return;
    cancelClick();
    onDoubleClick();
  });

  window.addEventListener('blur', () => {
    // 鼠标移出窗口外松开时 mouseup 收不到：只清按下态，拖动由 mousemove(buttons===0) 兜底收尾
    if (!st.dragging) st.down = null;
    l2dLookCenter();
  });
  window.addEventListener('mouseleave', l2dLookCenter);

  function onClick(head) {
    armSleep();
    if (head) {
      // 摸头
      gain('pat');
      if (Math.random() < 0.7) hold('shy', 1900, { anim: 'sway', lineKey: 'pat', prob: 1 });
      else hold('happy', 1900, { anim: 'hop', lineKey: 'pat', prob: 1 });
      return;
    }
    gain('poke');
    const r = Math.random();
    if (r < 0.34) {
      hold('shy', 2200, { anim: 'sway', lineKey: Math.random() < 0.5 ? 'shy' : 'click' });
    } else if (r < 0.58) {
      hold('surprised', 1500, { anim: 'shake', lineKey: 'surprised' });
    } else if (r < 0.72) {
      hold('angry', 1800, { anim: 'shake', lineKey: 'angry', prob: 0.6 });
    } else if (r < 0.88) {
      hold('happy', 1800, { anim: 'hop', lineKey: 'click' });
    } else {
      hold('drink', 3200, { anim: 'sway' });
    }
  }

  let lastDblAt = 0;
  function onDoubleClick() {
    const now = Date.now();
    if (now - lastDblAt < 450) return; // 自判双击 + 原生 dblclick 可能先后各触发一次
    lastDblAt = now;
    armSleep();
    hold('excited', 2400, { anim: 'hop', lineKey: 'excited', prob: 0.85 });
  }

  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (isUiTarget(e)) return; // 面板/输入框上不弹桌宠菜单
    if (hitTest(e.clientX, e.clientY)) api.showMenu();
  });

  // ---------- 互动面板 ----------
  let panelType = null; // 'rps' | 'reminders' | null
  let panelRefresh = null;

  function openPanel(type, title) {
    panelType = type;
    panelTitle.textContent = title;
    panelBody.innerHTML = '';
    clearInterval(panelRefresh);
    panelRefresh = null;
    panel.classList.toggle('ai', type === 'ai');
    panel.classList.add('show');
    panel.setAttribute('aria-hidden', 'false');
    hideBubble();
    cancelClick();
    clearTimeout(st.hoverTimer);
    st.hoverInside = false;
  }

  function closePanel() {
    if (!panelType) return;
    panelType = null;
    panel.classList.remove('show');
    panel.classList.remove('ai');
    panel.setAttribute('aria-hidden', 'true');
    clearInterval(panelRefresh);
    panelRefresh = null;
  }

  // —— 石头剪刀布 ——
  const RPS = [
    { k: 'rock', emoji: '✊', label: '石头' },
    { k: 'paper', emoji: '✋', label: '布' },
    { k: 'scissors', emoji: '✌️', label: '剪刀' },
  ];
  function rpsBeats(a, b) {
    return (a === 'rock' && b === 'scissors') || (a === 'paper' && b === 'rock') || (a === 'scissors' && b === 'paper');
  }
  function openRps() {
    openPanel('rps', '石头剪刀布');
    panelBody.innerHTML = '';
    for (const o of RPS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rps-btn';
      b.innerHTML = o.emoji + '<span>' + o.label + '</span>';
      b.addEventListener('click', () => playRps(o.k));
      panelBody.appendChild(b);
    }
    const note = document.createElement('div');
    note.className = 'panel-note';
    note.id = 'rps-note';
    note.textContent = '你出哪个？点一下试试～';
    panelBody.appendChild(note);
    say(pick(linesOf('rps_start')) || '来玩石头剪刀布吧！');
    hold('excited', 1800, { anim: 'hop', line: false });
  }
  function playRps(playerK) {
    const me = RPS.find((x) => x.k === playerK) || RPS[0];
    const ai = pick(RPS);
    const note = document.getElementById('rps-note');
    let outcome; // 以“宠物视角”的结果
    let verdict;
    if (ai.k === playerK) { outcome = 'draw'; verdict = '平局！'; }
    else if (rpsBeats(playerK, ai.k)) { outcome = 'lose'; verdict = '你赢了……'; }
    else { outcome = 'win'; verdict = '我赢了！'; }
    if (note) note.textContent = `你出 ${me.emoji}，我出 ${ai.emoji} —— ${verdict}`;
    if (outcome === 'win') {
      say(pick(linesOf('rps_win')) || '我赢啦！');
      hold('happy', 1800, { anim: 'hop', line: false });
      gain('rps_win');
    } else if (outcome === 'lose') {
      say(pick(linesOf('rps_lose')) || '呜……输了。');
      hold('sad', 1900, { line: false });
      gain('rps_lose');
    } else {
      say(pick(linesOf('rps_draw')) || '平局！');
      hold('thinking', 1600, { line: false });
      gain('rps_draw');
    }
  }

  // —— 定时提醒面板 ——
  function fmtRemain(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const ss = s % 60;
    if (h > 0) return h + '小时' + m + '分';
    if (m > 0) return m + '分' + String(ss).padStart(2, '0') + '秒';
    return ss + '秒';
  }
  function openReminders() {
    openPanel('reminders', '定时提醒');
    const form = document.createElement('div');
    form.className = 'rem-form';

    const textIn = document.createElement('input');
    textIn.type = 'text';
    textIn.placeholder = '提醒内容，例如：喝水 / 开会';
    textIn.maxLength = 60;

    const minIn = document.createElement('input');
    minIn.type = 'number';
    minIn.min = '1';
    minIn.max = '1440';
    minIn.value = '10';

    const unit = document.createElement('span');
    unit.className = 'panel-note';
    unit.style.width = 'auto';
    unit.textContent = '分钟后';

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'hud-btn on';
    addBtn.textContent = '添加';

    form.appendChild(textIn);
    form.appendChild(minIn);
    form.appendChild(unit);
    form.appendChild(addBtn);
    panelBody.appendChild(form);

    const list = document.createElement('div');
    list.className = 'rem-list';
    list.id = 'rem-list';
    panelBody.appendChild(list);
    renderRemList();

    const submit = () => {
      const text = textIn.value.trim() || '该休息一下啦';
      const mins = Math.max(1, Math.min(1440, Number(minIn.value) || 10));
      if (api && api.reminderAdd) {
        api.reminderAdd(text, mins).then((r) => {
          if (r && Array.isArray(r.reminders)) { st.reminders = r.reminders; renderRemList(); }
        }).catch(() => {});
      }
      textIn.value = '';
      textIn.focus();
    };
    addBtn.addEventListener('click', submit);
    textIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    minIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });

    if (panelRefresh) clearInterval(panelRefresh);
    panelRefresh = setInterval(tickRemList, 1000);
  }
  function renderRemList() {
    const list = document.getElementById('rem-list');
    if (!list) return;
    list.innerHTML = '';
    const items = (st.reminders || []).slice().sort((a, b) => a.at - b.at);
    if (!items.length) {
      const d = document.createElement('div');
      d.className = 'panel-note';
      d.textContent = '还没有提醒，添加一个吧～';
      list.appendChild(d);
      return;
    }
    const now = Date.now();
    for (const r of items) {
      const row = document.createElement('div');
      row.className = 'rem-item';
      const text = document.createElement('span');
      text.className = 'rem-text';
      text.textContent = r.text;
      text.title = r.text;
      const time = document.createElement('span');
      time.className = 'rem-time';
      time.dataset.at = String(r.at);
      time.textContent = fmtRemain(r.at - now);
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'hud-btn';
      del.textContent = '✕';
      del.title = '取消提醒';
      del.addEventListener('click', () => {
        if (api && api.reminderRemove) {
          api.reminderRemove(r.id).then((list2) => {
            st.reminders = Array.isArray(list2) ? list2 : [];
            renderRemList();
          }).catch(() => {});
        }
      });
      row.appendChild(text);
      row.appendChild(time);
      row.appendChild(del);
      list.appendChild(row);
    }
  }
  function tickRemList() {
    if (panelType !== 'reminders') return;
    const list = document.getElementById('rem-list');
    if (!list) return;
    const now = Date.now();
    let expired = false;
    list.querySelectorAll('.rem-time').forEach((el) => {
      const at = Number(el.dataset.at);
      if (at <= now) expired = true;
      el.textContent = fmtRemain(at - now);
    });
    if (expired) renderRemList();
  }

  // —— AI 对话（用户自己的 OpenAI 兼容接口 / API Key） ——
  let aiHistory = [];          // [{ role: 'user' | 'assistant', content }]，仅在本次会话内保存
  let aiSending = false;
  let aiCfg = { baseUrl: '', model: '', hasKey: false, keyMask: '' };
  const AI_INTRO = '点「⚙ 接口设置」填上你自己的 API Key 和接口地址，就可以和我聊天啦～';

  function openAi() {
    openPanel('ai', 'AI 对话');

    const wrapEl = document.createElement('div');
    wrapEl.className = 'ai-wrap';

    const msgsEl = document.createElement('div');
    msgsEl.className = 'ai-msgs';
    msgsEl.id = 'ai-msgs';

    const formEl = document.createElement('div');
    formEl.className = 'ai-form';
    const inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.id = 'ai-input';
    inputEl.maxLength = 500;
    inputEl.placeholder = '和我说点什么吧…';
    inputEl.autocomplete = 'off';
    const sendBtn = document.createElement('button');
    sendBtn.type = 'button';
    sendBtn.id = 'ai-send';
    sendBtn.className = 'hud-btn on';
    sendBtn.textContent = '发送';
    formEl.appendChild(inputEl);
    formEl.appendChild(sendBtn);

    const toolsEl = document.createElement('div');
    toolsEl.className = 'ai-tools';
    const setBtn = document.createElement('button');
    setBtn.type = 'button';
    setBtn.id = 'ai-toggle-settings';
    setBtn.className = 'hud-btn';
    setBtn.textContent = '⚙ 接口设置';
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.id = 'ai-clear-history';
    clearBtn.className = 'hud-btn';
    clearBtn.textContent = '清空对话';
    toolsEl.appendChild(setBtn);
    toolsEl.appendChild(clearBtn);

    const settingsEl = document.createElement('div');
    settingsEl.className = 'ai-settings';
    settingsEl.id = 'ai-settings';
    settingsEl.hidden = true;

    const baseIn = document.createElement('input');
    baseIn.type = 'text';
    baseIn.id = 'ai-base';
    baseIn.placeholder = '接口地址，如 https://api.openai.com/v1';
    const modelIn = document.createElement('input');
    modelIn.type = 'text';
    modelIn.id = 'ai-model';
    modelIn.placeholder = '模型名，如 gpt-4o-mini';
    const keyIn = document.createElement('input');
    keyIn.type = 'password';
    keyIn.id = 'ai-key';
    keyIn.placeholder = 'API Key（sk-…）';
    keyIn.autocomplete = 'off';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.id = 'ai-save';
    saveBtn.className = 'hud-btn on';
    saveBtn.textContent = '保存';
    const clearKeyBtn = document.createElement('button');
    clearKeyBtn.type = 'button';
    clearKeyBtn.id = 'ai-clear-key';
    clearKeyBtn.className = 'hud-btn';
    clearKeyBtn.textContent = '清除 Key';

    const note = document.createElement('div');
    note.className = 'ai-note';
    note.textContent = 'Key 只保存在本机，只有你点「发送」时才会请求你填写的接口；请勿把 Key 泄露给他人。';

    [baseIn, modelIn, keyIn, saveBtn, clearKeyBtn, note].forEach((el) => settingsEl.appendChild(el));

    wrapEl.appendChild(msgsEl);
    wrapEl.appendChild(formEl);
    wrapEl.appendChild(toolsEl);
    wrapEl.appendChild(settingsEl);
    panelBody.appendChild(wrapEl);

    const scrollBottom = () => { msgsEl.scrollTop = msgsEl.scrollHeight; };
    const addMsg = (cls, text) => {
      const d = document.createElement('div');
      d.className = 'ai-msg ' + cls;
      d.textContent = text;
      msgsEl.appendChild(d);
      scrollBottom();
      return d;
    };
    const showIntro = () => addMsg('note ai-intro', AI_INTRO);

    // 先显示当前会话记录（重开面板不丢）
    if (!aiHistory.length) showIntro();
    else aiHistory.forEach((m) => addMsg(m.role === 'user' ? 'user' : 'pet', m.content));

    const applyCfg = () => {
      baseIn.value = aiCfg.baseUrl || '';
      modelIn.value = aiCfg.model || '';
      keyIn.value = '';
      keyIn.placeholder = aiCfg.hasKey ? ('已保存 ' + (aiCfg.keyMask || '') + '，留空不修改') : 'API Key（sk-…）';
    };
    const apiReady = !!(api && api.aiConfig);
    applyCfg();
    if (apiReady) {
      Promise.resolve(api.aiConfig()).then((c) => {
        if (c) { aiCfg = c; applyCfg(); }
      }).catch(() => {});
    }

    setBtn.addEventListener('click', () => { settingsEl.hidden = !settingsEl.hidden; });
    settingsEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveBtn.click(); });

    saveBtn.addEventListener('click', () => {
      if (!apiReady) return;
      api.aiSetConfig({
        baseUrl: baseIn.value.trim(),
        model: modelIn.value.trim(),
        apiKey: keyIn.value,
      }).then((res) => {
        if (!res || !res.ok) {
          addMsg('note ai-status', (res && res.error) || '保存失败');
          return;
        }
        aiCfg = res.config || aiCfg;
        applyCfg();
        addMsg('note ai-status', '已保存，可以开始对话啦～');
      }).catch(() => addMsg('note ai-status', '保存失败'));
    });

    clearKeyBtn.addEventListener('click', () => {
      if (!apiReady) return;
      api.aiSetConfig({ baseUrl: baseIn.value.trim(), model: modelIn.value.trim(), clearKey: true }).then((res) => {
        if (res && res.ok) {
          aiCfg = res.config || aiCfg;
          applyCfg();
          addMsg('note ai-status', '已清除保存的 Key');
        } else {
          addMsg('note ai-status', (res && res.error) || '清除失败');
        }
      }).catch(() => addMsg('note ai-status', '清除失败'));
    });

    clearBtn.addEventListener('click', () => {
      aiHistory = [];
      msgsEl.innerHTML = '';
      showIntro();
    });

    const doSend = async () => {
      if (aiSending) return;
      const text = inputEl.value.trim();
      if (!text) return;
      if (!apiReady) { addMsg('note ai-status', '当前环境不支持 AI 对话'); return; }
      let cfg = aiCfg;
      try { cfg = (await api.aiConfig()) || aiCfg; aiCfg = cfg; } catch (_) { /* 用缓存 */ }
      if (!cfg || !cfg.hasKey) {
        settingsEl.hidden = false;
        addMsg('note ai-status', '还没有配置 API Key，请先在「⚙ 接口设置」里填写并保存。');
        keyIn.focus();
        return;
      }
      inputEl.value = '';
      addMsg('user', text);
      aiHistory.push({ role: 'user', content: text });
      if (aiHistory.length > 12) aiHistory = aiHistory.slice(-12);
      aiSending = true;
      sendBtn.disabled = true;
      sendBtn.textContent = '…';
      const typing = addMsg('note ai-status', '正在思考…');
      let res = null;
      try {
        res = await api.aiChat(aiHistory.slice());
      } catch (_) {
        res = { ok: false, error: '调用失败' };
      }
      aiSending = false;
      sendBtn.disabled = false;
      sendBtn.textContent = '发送';
      if (typing && typing.parentNode) typing.parentNode.removeChild(typing);
      if (!res || !res.ok || !res.reply) {
        aiHistory.pop(); // 失败的这轮不留在上下文里，方便重发
        addMsg('note ai-status', '发送失败：' + ((res && res.error) || '未知错误'));
        return;
      }
      aiHistory.push({ role: 'assistant', content: res.reply });
      addMsg('pet', res.reply);
      say(res.reply);
      if (!st.busy) hold('happy', 1600, { anim: 'hop', line: false });
    };
    sendBtn.addEventListener('click', doSend);
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) doSend();
      e.stopPropagation();
    });
  }

  panelClose.addEventListener('click', closePanel);

  // ---------- 顶部语音开关按钮 ----------
  btnTts.addEventListener('click', () => {
    st.tts = !st.tts;
    applyTtsUi();
    if (api && api.setTts) api.setTts(st.tts);
    if (st.tts) say('语音朗读开启啦，我会把台词念出来哦！');
    else cancelSpeech();
  });

  // ---------- 顶部视线跟随开关按钮 ----------
  if (btnEye) {
    btnEye.addEventListener('click', () => {
      st.eyeTrack = !st.eyeTrack;
      applyEyeUi();
      if (!st.eyeTrack) l2dLookReset();
      if (api && api.setEyeTrack) api.setEyeTrack(st.eyeTrack);
    });
  }

  // ---------- 整点报时 / 护眼提醒 / 提醒倒计时 ----------
  function startTimers() {
    setInterval(() => {
      if (!st.chime) return;
      const d = new Date();
      if (d.getMinutes() !== 0) return;
      if (st.lastChimeHour === d.getHours()) return;
      st.lastChimeHour = d.getHours();
      if (st.asleep) return;
      const line = pick(linesOf('chime')) || '{hour} 点整。';
      say(line.replace('{hour}', String(d.getHours())));
    }, 10000);

    setInterval(() => {
      if (!st.eyeRest) return;
      if (Date.now() - st.lastEyeRest < EYE_REST_MS) return;
      st.lastEyeRest = Date.now();
      if (st.asleep) return;
      say(pick(linesOf('eye_rest')) || '让眼睛休息一下吧~');
      if (api) api.notify('护眼提醒', '看看远处，眨眨眼睛~');
    }, 30000);

    setInterval(tickRemList, 1000);
  }

  // ---------- 启动 ----------
  async function init() {
    let cfg = {
      talk: true, fade: false, chime: true, eyeRest: false, pomodoro: null, skin: 'live2d',
      tts: false, ttsRate: 1, theme: 'default', roam: true, eyeTrack: true, affinity: null, reminders: [],
    };
    try { cfg = await api.init(); } catch (_) { /* 非 Electron 环境预览时忽略 */ }

    skinId = SKINS[cfg.skin] ? cfg.skin : 'live2d';
    SK = SKINS[skinId];
    stage.classList.toggle('live2d', !!SK.isLive2d);
    if (SK.isLive2d) ensureLive2d(); else preloadAlpha(skinId);

    st.talk = cfg.talk !== false;
    st.chime = cfg.chime !== false;
    st.eyeRest = !!cfg.eyeRest;
    st.lastEyeRest = Date.now();
    st.tts = !!cfg.tts;
    st.ttsRate = Number(cfg.ttsRate) || 1;
    applyTtsUi();
    st.theme = cfg.theme;
    stage.dataset.theme = cfg.theme || 'default';
    st.eyeTrack = cfg.eyeTrack !== false;
    applyEyeUi();
    st.reminders = Array.isArray(cfg.reminders) ? cfg.reminders : [];
    if (cfg.affinity) renderAffinity(cfg.affinity);
    stage.classList.toggle('float', !!cfg.fade);
    setTimer(cfg.pomodoro);

    if (api) {
      api.on('pet:state', (s) => {
        if (!s) return;
        if (typeof s.talk === 'boolean') {
          st.talk = s.talk;
          if (!st.talk) hideBubble();
        }
        if (typeof s.chime === 'boolean') st.chime = s.chime;
        if (typeof s.eyeRest === 'boolean') {
          if (s.eyeRest && !st.eyeRest) st.lastEyeRest = Date.now();
          st.eyeRest = s.eyeRest;
        }
        if (s.skin && s.skin !== skinId) applySkin(s.skin);
        if (s.theme) stage.dataset.theme = s.theme;
        if (typeof s.tts === 'boolean') {
          st.tts = s.tts;
          if (!st.tts) cancelSpeech();
          applyTtsUi();
        }
        if (typeof s.ttsRate === 'number') { st.ttsRate = s.ttsRate; applyTtsUi(); }
        if (typeof s.eyeTrack === 'boolean') {
          st.eyeTrack = s.eyeTrack;
          applyEyeUi();
          if (!s.eyeTrack) l2dLookReset();
        }
        if (s.affinity) renderAffinity(s.affinity);
        stage.classList.toggle('float', !!s.fade);
      });

      api.on('pet:talk', () => {
        if (st.asleep) { wake(); return; }
        if (st.talk) say(pick(linesOf('idle')) || '嗯？');
      });

      api.on('pet:emote', (arg) => {
        armSleep();
        const role = typeof arg === 'number' ? roleFromNum(arg) : arg;
        if (!role || SK.roles[role] === undefined) return;
        if (role === 'sleep') { goSleep(); return; }
        hold(role, 4200, { prob: 1 });
      });

      api.on('pet:show', startShow);

      api.on('pet:pomodoro', (snap) => setTimer(snap));

      api.on('pet:pomodoro-done', (kind) => {
        if (kind === 'focus') {
          say(pick(linesOf('pomo_focus_done')) || '专注完成！');
          hold('excited', 2600, { anim: 'hop', line: false });
        } else {
          say(pick(linesOf('pomo_break_done')) || '休息结束，继续加油！');
          hold('happy', 2200, { anim: 'hop', line: false });
        }
        armSleep();
      });

      // —— 好感度 ——
      api.on('pet:affinity', (snap) => renderAffinity(snap));
      api.on('pet:affinity-levelup', (snap) => {
        renderAffinity(snap);
        hold('excited', 2600, { anim: 'hop', lineKey: 'levelup', prob: 1 });
      });

      // —— 喂奶茶 ——
      api.on('pet:feed', (res) => {
        if (res && res.ok === false) {
          say(pick(linesOf('feed_full')) || '刚喝过啦，肚子好饱……');
          hold('shy', 1600, { anim: 'sway', line: false });
        } else {
          hold('drink', 3200, { anim: 'sway', lineKey: 'feed', prob: 1 });
        }
      });

      // —— 自由漫游 ——
      api.on('pet:roam-start', (info) => {
        if (st.dragging) return;
        cancelClick();
        clearTimeout(st.idleTimer);
        clearTimeout(st.hoverTimer);
        st.roaming = true;
        st.busy = true;
        st.asleep = false;
        petFlip.classList.toggle('flipped', !!(info && info.dir < 0));
        setEmote('walk', 'sway');
        maybeSay('wander', 0.45);
      });
      api.on('pet:roam-end', () => {
        st.roaming = false;
        st.busy = false;
        petFlip.classList.remove('flipped');
        goIdle();
        armSleep();
      });

      // —— 互动面板入口 ——
      api.on('pet:rps-panel', () => openRps());
      api.on('pet:reminder-panel', () => openReminders());
      api.on('pet:ai-panel', () => openAi());

      // —— Live2D 视线跟随鼠标：主进程发来窗口内坐标 ——
      api.on('pet:cursor', (p) => {
        if (!p || !st.eyeTrack || !SK.isLive2d || !l2d.ready || st.asleep) return;
        const r = l2dHost.getBoundingClientRect();
        l2dLookAt(p.x - r.left, p.y - r.top);
      });

      // —— 定时提醒 ——
      api.on('pet:reminders', (list) => {
        st.reminders = Array.isArray(list) ? list : [];
        if (panelType === 'reminders') renderRemList();
      });
      api.on('pet:reminder', (r) => {
        const text = (r && r.text) || '该休息一下啦';
        const line = (pick(linesOf('reminder')) || '{text}').replace('{text}', text);
        st.asleep = false;
        say(line, 5200);
        hold('excited', 2200, { anim: 'hop', line: false });
        armSleep();
      });

      // —— 今日战绩播报 ——
      api.on('pet:stats-say', (snap) => {
        const count = (snap && snap.count) || 0;
        const line = (pick(linesOf('today_stats')) || '今天已经完成 {count} 个番茄啦！').replace('{count}', String(count));
        say(line);
        hold('happy', 2000, { anim: 'hop', line: false });
      });
    }

    // 初始让窗口不挡路，指针移到角色上时自动恢复可点击
    st.ignore = true;
    if (api) api.setIgnoreMouse(true);

    // 登场
    setEmote('happy', 'hop');
    setTimeout(() => maybeSay('start', 1), 500);
    scheduleIdleTick();
    armSleep();
    startTimers();
  }

  window.addEventListener('DOMContentLoaded', init);
})();
