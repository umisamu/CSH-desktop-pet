// 用 Inno Setup 把「免安装目录」打成 Windows 安装包（setup.exe）
// 用法: node scripts/build-inno.js
//   - 输入：dist/CSH娘桌宠-win32-x64/（先运行 `npm run pack:win:portable` 或 `node scripts/build-win.js`）
//   - 输出：dist-inno/CSH-desktop-pet-setup-<版本>.exe
//   - 需要：Windows + Inno Setup 6.5+（提供 ISCC.exe；脚本会自动找默认安装路径）
//           或环境变量 INNO_SETUP_ISCC 指向 ISCC.exe
const fs = require('node:fs');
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

function findIscc() {
  // 1) 显式指定
  if (process.env.INNO_SETUP_ISCC) {
    if (fs.existsSync(process.env.INNO_SETUP_ISCC)) return process.env.INNO_SETUP_ISCC;
    log('环境变量 INNO_SETUP_ISCC 指向的文件不存在：', process.env.INNO_SETUP_ISCC);
  }
  // 2) Windows 默认安装路径
  if (process.platform === 'win32') {
    const bases = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramW6432].filter(Boolean);
    for (const base of bases) {
      const p = path.join(base, 'Inno Setup 6', 'ISCC.exe');
      if (fs.existsSync(p)) return p;
    }
    // 3) 注册表里登记的安装路径（防止装到非默认目录）
    const q = spawnSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Inno Setup 6_is1', '/v', 'InstallLocation'], { encoding: 'utf8' });
    const m = /InstallLocation\s+REG_SZ\s+(.+)/.exec((q.stdout || '').trim());
    if (m) {
      const p = path.join(m[1].trim(), 'ISCC.exe');
      if (fs.existsSync(p)) return p;
    }
  }
  // 4) PATH 里的 iscc / ISCC.exe
  for (const name of ['ISCC.exe', 'iscc']) {
    const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' });
    if (which.status === 0 && which.stdout) {
      const p = which.stdout.split(/\r?\n/)[0].trim();
      if (p && fs.existsSync(p)) return p;
    }
  }
  return null;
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
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const args = [`/DMyAppVersion=${VERSION}`, ISS];
  log(iscc, args.join(' '));
  const r = spawnSync(iscc, args, { stdio: 'inherit', cwd: ROOT });
  if (r.error) {
    console.error('[inno] 调用 ISCC 失败：', r.error.message);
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
