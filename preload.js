// 预加载脚本：只暴露白名单通道给页面
const { contextBridge, ipcRenderer } = require('electron');

const IN_CHANNELS = [
  'pet:state', 'pet:talk', 'pet:emote', 'pet:show', 'pet:pomodoro', 'pet:pomodoro-done',
  'pet:affinity', 'pet:affinity-levelup', 'pet:feed', 'pet:roam-start', 'pet:roam-end',
  'pet:reminder', 'pet:reminders', 'pet:reminder-panel', 'pet:rps-panel',
  'pet:stats', 'pet:stats-say', 'pet:ai-panel', 'pet:cursor',
];

contextBridge.exposeInMainWorld('pet', {
  init: () => ipcRenderer.invoke('pet:init'),
  dragStart: () => ipcRenderer.send('drag:start'),
  dragEnd: () => ipcRenderer.send('drag:end'),
  setIgnoreMouse: (v) => ipcRenderer.send('pet:ignore-mouse', v),
  showMenu: () => ipcRenderer.send('pet:menu'),
  setSize: (s) => ipcRenderer.invoke('pet:set-size', s),
  resetPosition: () => ipcRenderer.invoke('pet:reset-position'),
  setAlwaysOnTop: (v) => ipcRenderer.invoke('pet:set-always-on-top', v),
  setTalk: (v) => ipcRenderer.invoke('pet:set-talk', v),
  setSkin: (s) => ipcRenderer.invoke('pet:set-skin', s),
  quit: () => ipcRenderer.invoke('pet:quit'),
  checkUpdate: () => ipcRenderer.invoke('pet:check-update'),

  // 番茄钟 / 通知 / 快捷键状态
  pomodoroStart: (mode) => ipcRenderer.invoke('pet:pomodoro-start', mode),
  pomodoroStop: () => ipcRenderer.invoke('pet:pomodoro-stop'),
  pomodoroState: () => ipcRenderer.invoke('pet:pomodoro-state'),
  notify: (title, body) => ipcRenderer.send('pet:notify', { title, body }),
  hotkeysState: () => ipcRenderer.invoke('pet:hotkeys-state'),

  // 好感度 / 喂食
  affinityState: () => ipcRenderer.invoke('pet:affinity-state'),
  affinityAdd: (reason) => ipcRenderer.invoke('pet:affinity-add', reason),
  feed: () => ipcRenderer.invoke('pet:feed'),

  // 语音 / 主题 / 漫游
  setTts: (v) => ipcRenderer.invoke('pet:set-tts', v),
  setEyeTrack: (v) => ipcRenderer.invoke('pet:set-eye-track', v),
  setTtsRate: (r) => ipcRenderer.invoke('pet:set-tts-rate', r),
  setTheme: (t) => ipcRenderer.invoke('pet:set-theme', t),
  setRoam: (v) => ipcRenderer.invoke('pet:set-roam', v),

  // 定时提醒
  reminderAdd: (text, minutes) => ipcRenderer.invoke('pet:reminder-add', { text, minutes }),
  reminderRemove: (id) => ipcRenderer.invoke('pet:reminder-remove', id),
  reminderList: () => ipcRenderer.invoke('pet:reminder-list'),

  // 统计
  stats: () => ipcRenderer.invoke('pet:stats'),

  // AI 对话（用户自己的 API Key）
  aiConfig: () => ipcRenderer.invoke('pet:ai-config'),
  aiSetConfig: (cfg) => ipcRenderer.invoke('pet:ai-set-config', cfg),
  aiChat: (messages) => ipcRenderer.invoke('pet:ai-chat', messages),

  on: (channel, cb) => {
    if (!IN_CHANNELS.includes(channel)) return () => {};
    const handler = (_e, ...args) => cb(...args);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  },
});
