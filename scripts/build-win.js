// 打包 Windows 免安装版（不需要 electron-builder / wine）
// 做法：下载官方 Electron win32-x64 运行时 → 把本应用文件塞进 resources/app → 改图标/版本信息 → 产出 dist/CSH娘桌宠-win32-x64/
//
// 用法: node scripts/build-win.js      （可选环境变量 ELECTRON_MIRROR 指定下载源）
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const ELECTRON_VERSION = (pkg.devDependencies && pkg.devDependencies.electron) || '31.7.7';
const APP_NAME = pkg.productName || 'CSH娘桌宠';
const ZIP_NAME = `electron-v${ELECTRON_VERSION}-win32-x64.zip`;
const MIRROR = process.env.ELECTRON_MIRROR || 'https://cdn.npmmirror.com/binaries/electron/';
const CACHE_DIR = path.join(ROOT, '.cache');
const DIST_DIR = path.join(ROOT, 'dist');
const TARGET_DIR = path.join(DIST_DIR, `${APP_NAME}-win32-x64`);

function log(...a) { console.log('[pack]', ...a); }

function download(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirects > 5) return reject(new Error('too many redirects'));
        return resolve(download(new URL(res.headers.location, url).toString(), dest, redirects + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode} for ${url}`)); }
      const total = Number(res.headers['content-length'] || 0);
      let got = 0, last = Date.now();
      const out = fs.createWriteStream(dest);
      res.on('data', (c) => {
        got += c.length;
        if (Date.now() - last > 3000) {
          last = Date.now();
          const pct = total ? ((got / total) * 100).toFixed(0) + '%' : '';
          process.stdout.write(`\r[pack] 下载中 ${(got / 1048576).toFixed(1)}MB ${pct}   `);
        }
      });
      res.pipe(out);
      out.on('finish', () => out.close(() => resolve()));
      out.on('error', reject);
    }).on('error', reject);
  });
}

async function ensureRuntime() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const dest = path.join(CACHE_DIR, ZIP_NAME);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 60 * 1024 * 1024) {
    log('使用缓存运行时', dest);
    return dest;
  }
  const url = new URL(`${ELECTRON_VERSION}/${ZIP_NAME}`, MIRROR.endsWith('/') ? MIRROR : MIRROR + '/').toString();
  log('下载运行时', url);
  await download(url, dest + '.part');
  fs.renameSync(dest + '.part', dest);
  return dest;
}

function copyApp() {
  const appDir = path.join(TARGET_DIR, 'resources', 'app');
  fs.rmSync(appDir, { recursive: true, force: true });
  fs.mkdirSync(appDir, { recursive: true });

  // 精简版 package.json（不带脚本/开发依赖）
  const appPkg = {
    name: pkg.name,
    productName: pkg.productName,
    version: pkg.version,
    description: pkg.description,
    main: pkg.main,
  };
  fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify(appPkg, null, 2), 'utf8');

  for (const f of ['main.js', 'preload.js']) {
    fs.copyFileSync(path.join(ROOT, f), path.join(appDir, f));
  }
  fs.cpSync(path.join(ROOT, 'src'), path.join(appDir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(appDir, 'build'), { recursive: true });
  for (const f of ['icon.ico', 'tray.ico', 'tray.png']) {
    fs.copyFileSync(path.join(ROOT, 'build', f), path.join(appDir, 'build', f));
  }
  // 去掉官方默认示例应用
  fs.rmSync(path.join(TARGET_DIR, 'resources', 'default_app.asar'), { force: true });
}

function patchExe(exePath) {
  let ResEdit;
  try {
    ResEdit = require('resedit');
  } catch (_) {
    log('未安装 resedit，跳过图标改写（exe 仍可正常运行）');
    return;
  }
  try {
    const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
    const res = ResEdit.NtExecutableResource.from(exe);

    // 1) 版本信息
    const viList = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
    if (viList.length) {
      const vi = viList[0];
      const langs = vi.getAllLanguagesForStringValues();
      const lang = (langs && langs[0]) || { lang: 1033, codepage: 1200 };
      vi.setStringValues(lang, {
        ProductName: APP_NAME,
        FileDescription: APP_NAME,
        OriginalFilename: `${APP_NAME}.exe`,
        InternalName: pkg.name,
        CompanyName: APP_NAME,
        LegalCopyright: `© ${new Date().getFullYear()} ${APP_NAME}`,
        FileVersion: pkg.version,
        ProductVersion: pkg.version,
      });
      const nums = (pkg.version || '1.0.0').split('.').map((n) => parseInt(n, 10) || 0);
      while (nums.length < 4) nums.push(0);
      try {
        const v = nums.join('.');
        vi.setFileVersion(v);
        vi.setProductVersion(v);
      } catch (_) { /* 版本字段写入失败不影响其它改写 */ }
      vi.outputToResourceEntries(res.entries);
    }

    // 2) 图标
    const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
    const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(ROOT, 'build', 'icon.ico')));
    const iconData = iconFile.icons.map((i) => i.data);
    for (const g of groups) {
      ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, iconData);
    }

    res.outputResource(exe);
    fs.writeFileSync(exePath, Buffer.from(exe.generate()));
    log(`已改写 exe 图标与版本信息（${groups.length} 个图标组）`);
  } catch (err) {
    log('改写 exe 资源失败，保留官方原版 exe：', err.message);
  }
}

function makeZip() {
  const zipPath = path.join(DIST_DIR, `${APP_NAME}-win32-x64.zip`);
  try {
    fs.rmSync(zipPath, { force: true });
    // 自带 zip 实现：保证中文文件名带 UTF-8 标志，Windows 解压不乱码
    const { zipDirectory } = require('./zip-dir.js');
    const r = zipDirectory(TARGET_DIR, zipPath);
    log(`已生成压缩包 ${zipPath}（${r.entries} 个条目，${(r.size / 1048576).toFixed(1)} MB）`);
  } catch (err) {
    log('压缩失败（可手动压缩 dist 目录）：', err.message);
  }
}

(async () => {
  const zip = await ensureRuntime();
  log('解压运行时 →', TARGET_DIR);
  fs.rmSync(TARGET_DIR, { recursive: true, force: true });
  fs.mkdirSync(TARGET_DIR, { recursive: true });
  const extract = require('extract-zip');
  await extract(zip, { dir: path.resolve(TARGET_DIR) });

  copyApp();

  const srcExe = path.join(TARGET_DIR, 'electron.exe');
  const dstExe = path.join(TARGET_DIR, `${APP_NAME}.exe`);
  fs.renameSync(srcExe, dstExe);
  patchExe(dstExe);

  makeZip();
  log('完成：', dstExe);
  log('直接双击运行；删掉整个文件夹即可卸载。');
})().catch((err) => {
  console.error('[pack] 失败:', err);
  process.exit(1);
});
