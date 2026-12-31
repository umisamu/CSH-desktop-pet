// 极简 zip 打包器（deflate + UTF-8 文件名标志），不依赖系统 zip / PowerShell。
// 用法: node scripts/zip-dir.js <源目录> <输出.zip>
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function dosDateTime(d) {
  const time = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((Math.floor(d.getSeconds() / 2)) & 0x1f);
  const date = (((d.getFullYear() - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
  return { time, date };
}

function collect(rootDir) {
  const out = [];
  (function walk(dir, relBase) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        out.push({ rel: `${rel}/`, dir: true, full });
        walk(full, rel);
      } else if (ent.isFile()) {
        out.push({ rel, dir: false, full });
      }
    }
  })(rootDir, '');
  return out;
}

/**
 * @param {string} srcDir 要打包的目录（目录本身会成为 zip 内的顶层文件夹）
 * @param {string} outZip 输出 zip 路径
 */
function zipDirectory(srcDir, outZip) {
  srcDir = path.resolve(srcDir);
  const topName = path.basename(srcDir);
  const entries = collect(srcDir);

  const parts = [];
  const central = [];
  let offset = 0;
  // UTF-8 文件名标志 (general purpose bit 11)
  const FLAG_UTF8 = 0x0800;

  for (const e of entries) {
    const nameBuf = Buffer.from(`${topName}/${e.rel}`, 'utf8');
    const stat = fs.statSync(e.full);
    const { time, date } = dosDateTime(stat.mtime || new Date());

    let data = Buffer.alloc(0);
    let method = 0;
    let comp = data;
    if (!e.dir) {
      data = fs.readFileSync(e.full);
      const deflated = zlib.deflateRawSync(data, { level: 6 });
      if (deflated.length < data.length) { method = 8; comp = deflated; }
      else { method = 0; comp = data; }
    }
    const crc = e.dir ? 0 : crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);          // version needed
    local.writeUInt16LE(FLAG_UTF8, 6);   // flags
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    parts.push(local, nameBuf, comp);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);            // version made by
    cen.writeUInt16LE(20, 6);            // version needed
    cen.writeUInt16LE(FLAG_UTF8, 8);
    cen.writeUInt16LE(method, 10);
    cen.writeUInt16LE(time, 12);
    cen.writeUInt16LE(date, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt16LE(0, 30);            // extra
    cen.writeUInt16LE(0, 32);            // comment
    cen.writeUInt16LE(0, 34);            // disk
    cen.writeUInt16LE(0, 36);            // internal attrs
    cen.writeUInt32LE(e.dir ? 0x10 : 0, 38); // external attrs
    cen.writeUInt32LE(offset, 42);       // local header offset
    central.push(cen, nameBuf);

    offset += local.length + nameBuf.length + comp.length;
  }

  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.mkdirSync(path.dirname(outZip), { recursive: true });
  fs.writeFileSync(outZip, Buffer.concat([...parts, centralBuf, eocd]));
  return { entries: entries.length, size: fs.statSync(outZip).size };
}

module.exports = { zipDirectory };

if (require.main === module) {
  const [src, out] = process.argv.slice(2);
  if (!src || !out) {
    console.error('用法: node scripts/zip-dir.js <源目录> <输出.zip>');
    process.exit(1);
  }
  const r = zipDirectory(src, path.resolve(out));
  console.log(`[zip] ${path.resolve(out)}  ${r.entries} 个条目  ${(r.size / 1048576).toFixed(1)} MB`);
}
