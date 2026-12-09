import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = path.resolve(process.cwd());

const ALLOWLIST_FILES = [
  '.env.example',
  '.gitignore',
  'index.html',
  'metadata.json',
  'package.json',
  'server.ts',
  'tsconfig.json',
  'vite.config.ts',
];

const ALLOWLIST_DIRS = ['src', 'server'];

function crc32Buffer(buf: Buffer): number {
  if (typeof zlib.crc32 === 'function') {
    return zlib.crc32(buf) >>> 0;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function collectDirFiles(dirRel: string, out: Array<{ rel: string; abs: string }>): Promise<void> {
  const absDir = path.resolve(ROOT_DIR, dirRel);
  if (absDir !== ROOT_DIR && !absDir.startsWith(ROOT_DIR + path.sep)) {
    return;
  }
  const entries = await fs.readdir(absDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const rel = path.posix.join(dirRel.replace(/\\/g, '/'), entry.name);
    const abs = path.resolve(absDir, entry.name);
    if (!abs.startsWith(ROOT_DIR + path.sep)) continue;
    if (entry.isDirectory()) {
      await collectDirFiles(rel, out);
    } else if (entry.isFile()) {
      out.push({ rel, abs });
    }
  }
}

export async function buildProjectZipBuffer(): Promise<Buffer> {
  const files: Array<{ rel: string; abs: string }> = [];

  for (const file of ALLOWLIST_FILES) {
    const abs = path.resolve(ROOT_DIR, file);
    if (!abs.startsWith(ROOT_DIR + path.sep)) continue;
    try {
      const stat = await fs.stat(abs);
      if (stat.isFile()) {
        files.push({ rel: file, abs });
      }
    } catch {
      // skip missing optional file
    }
  }

  for (const dir of ALLOWLIST_DIRS) {
    try {
      await collectDirFiles(dir, files);
    } catch {
      // skip if absent
    }
  }

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const item of files) {
    const raw = await fs.readFile(item.abs);
    const compressed = zlib.deflateRawSync(raw);
    const crc = crc32Buffer(raw);
    const nameBuf = Buffer.from(`autoops-commander/${item.rel}`, 'utf-8');

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5421, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(files.length, 8);
  endRecord.writeUInt16LE(files.length, 10);
  endRecord.writeUInt32LE(centralDir.length, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, endRecord]);
}
