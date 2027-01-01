// 用 Inno Setup 把「免安装目录」打成 Windows 安装包（setup.exe）
// 用法: npm run pack:win（免安装目录 + Inno 安装包）；或 node scripts/build-inno.js
//   - 输入：dist/CSH娘桌宠-win32-x64/（先运行 `npm run pack:win:portable` 或 `node scripts/build-win.js`）
//   - 输出：dist-inno/CSH-desktop-pet-setup-<版本>.exe
//   - 需要：Windows + Inno Setup 6.5+（提供 ISCC.exe；脚本会自动找默认安装路径/注册表）
//           或环境变量 INNO_SETUP_ISCC 指向 ISCC.exe；
//           Linux/macOS 下自动用 wine 调 ISCC.exe（会探测 ~/.wine/drive_c/InnoSetup 等常见位置）
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const APP_NAME = pkg.productName || 'CSH娘桌宠';
const VERSION = pkg.version;
const PORTABLE_DIR = path.join(ROOT, 'dist', `${APP_NAME}-win32-x64`);
const ISS = path.join(ROOT, 'build', 'installer.iss');
const OUT_DIR = path.join(ROOT, 'dist-inno');
const OUT_FILE = path.join(OUT_DIR, `CSH-desktop-pet-setup-${VERSION}.exe`);

function log(...a) { console.log('[inno]', ...a); }

function whichCmd(name) {
  const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' });
  if (which.status === 0 && which.stdout) {
    const p = which.stdout.split(/\r?\n/)[0].trim();
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function findIscc() {
  const check = (p) => (p && fs.existsSync(p) ? p : null);
  // 1) 显式指定
  if (process.env.INNO_SETUP_ISCC) {
    const p = check(process.env.INNO_SETUP_ISCC);
    if (p) return p;
    log('环境变量 INNO_SETUP_ISCC 指向的文件不存在：', process.env.INNO_SETUP_ISCC);
  }
  // 2) Windows：默认安装路径 + 注册表登记路径
  if (process.platform === 'win32') {
    const bases = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramW6432].filter(Boolean);
    for (const base of bases) {
      const p = check(path.join(base, 'Inno Setup 6', 'ISCC.exe'));
      if (p) return p;
    }
    const q = spawnSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Inno Setup 6_is1', '/v', 'InstallLocation'], { encoding: 'utf8' });
    const m = /InstallLocation\s+REG_SZ\s+(.+)/.exec((q.stdout || '').trim());
    if (m) {
      const p = check(path.join(m[1].trim(), 'ISCC.exe'));
      if (p) return p;
    }
  } else {
    // 3) Linux/macOS：wine 前缀里的 Inno Setup（默认 / 常见目录 / 7.x 目录名）
    const prefixes = [process.env.WINEPREFIX, path.join(os.homedir(), '.wine'), '/root/.wine'].filter(Boolean);
    for (const prefix of prefixes) {
      for (const dir of ['InnoSetup', 'Inno Setup 6', path.join('Program Files (x86)', 'Inno Setup 6'), path.join('Program Files', 'Inno Setup 6')]) {
        const p = check(path.join(prefix, 'drive_c', dir, 'ISCC.exe'));
        if (p) return p;
      }
    }
  }
  // 4) PATH 里的 iscc / ISCC.exe
  for (const name of ['ISCC.exe', 'iscc']) {
    const p = check(whichCmd(name));
    if (p) return p;
  }
  return null;
}

/** 在 Linux/macOS 上用 wine 跑 ISCC.exe 时，把 POSIX 路径换成 wine 能识别的 Z:\... 路径 */
function winePath(p) {
  if (process.platform === 'win32') return p;
  return 'Z:' + p.replace(/\//g, '\\');
}

function main() {
  if (!fs.existsSync(PORTABLE_DIR)) {
    console.error(`[inno] 未找到免安装版目录：${PORTABLE_DIR}`);
    console.error('[inno] 请先执行：npm run pack:win:portable（即 node scripts/build-win.js）');
    process.exit(1);
  }
  if (!fs.existsSync(ISS)) {
    console.error(`[inno] 未找到 Inno 脚本：${ISS}`);
    process.exit(1);
  }
  const iscc = findIscc();
  if (!iscc) {
    console.error('[inno] 未找到 ISCC.exe。请先安装 Inno Setup 6.5+（https://jrsoftware.org/isinfo.php），');
    console.error('       或设置环境变量 INNO_SETUP_ISCC 指向 ISCC.exe 的完整路径。');
    console.error('       Linux/macOS 下可用 wine 把 Inno Setup 装到 wine 前缀（如 C:\\InnoSetup），脚本会自动探测。');
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const useWine = process.platform !== 'win32' && /\.exe$/i.test(iscc);
  const cmd = useWine ? (whichCmd('wine') || 'wine') : iscc;
  const args = useWine
    ? [iscc, `/DMyAppVersion=${VERSION}`, winePath(ISS)]
    : [`/DMyAppVersion=${VERSION}`, ISS];
  log((useWine ? 'wine ' : '') + iscc, `/DMyAppVersion=${VERSION}`, ISS);
  const env = Object.assign({}, process.env);
  if (useWine) env.WINEDEBUG = env.WINEDEBUG || '-all';
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: ROOT, env });
  if (r.error) {
    console.error('[inno] 调用 ISCC 失败：', r.error.message);
    if (useWine) console.error('[inno] 请确认已安装 wine（Debian/Ubuntu: apt-get install -y wine wine32）。');
    process.exit(1);
  }
  if (r.status !== 0) {
    console.error(`[inno] ISCC 编译失败（exit ${r.status}）`);
    process.exit(r.status || 1);
  }
  if (!fs.existsSync(OUT_FILE)) {
    console.error(`[inno] 编译命令无报错，但没找到产物 ${OUT_FILE}（检查 build/installer.iss 的 OutputDir/OutputBaseFilename）`);
    process.exit(1);
  }
  const mb = (fs.statSync(OUT_FILE).size / 1048576).toFixed(1);
  log(`完成：${OUT_FILE}（${mb} MB）`);
}

main();
