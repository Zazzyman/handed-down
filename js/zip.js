// Reads and writes ordinary .zip files, so a backup can still be opened on any computer years from now.
const TABLE = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export class ZipWriter {
  constructor() { this.parts = []; this.dir = []; this.at = 0; const d = new Date(); this.time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); this.date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(); }
  add(name, data) {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
    const n = new TextEncoder().encode(name);
    const crc = crc32(bytes);
    const head = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, this.time, 2], [12, this.date, 2], [14, crc, 4], [18, bytes.length, 4], [22, bytes.length, 4], [26, n.length, 2], [28, 0, 2]]
      .forEach(([o, v, s]) => (s === 4 ? head.setUint32(o, v, true) : head.setUint16(o, v, true)));
    // Each piece becomes its own Blob, so a big book is never held in memory twice.
    this.parts.push(head.buffer, n, new Blob([bytes]));
    this.dir.push({ n, crc, size: bytes.length, at: this.at });
    this.at += 30 + n.length + bytes.length;
  }
  finish(type = 'application/zip') {
    const start = this.at;
    let size = 0;
    for (const e of this.dir) {
      const d = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, this.time, 2], [14, this.date, 2], [16, e.crc, 4], [20, e.size, 4], [24, e.size, 4], [28, e.n.length, 2], [42, e.at, 4]]
        .forEach(([o, v, s]) => (s === 4 ? d.setUint32(o, v, true) : d.setUint16(o, v, true)));
      this.parts.push(d.buffer, e.n);
      size += 46 + e.n.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [8, this.dir.length, 2], [10, this.dir.length, 2], [12, size, 4], [16, start, 4]]
      .forEach(([o, v, s]) => (s === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true)));
    this.parts.push(end.buffer);
    return new Blob(this.parts, { type });
  }
}

const bad = () => new Error('This file looks damaged or incomplete.');

/** Opens a zip and reads its files one at a time. Also copes with one that was unzipped and zipped again. */
export async function openZip(blob) {
  const tail = new DataView(await blob.slice(Math.max(0, blob.size - 66000)).arrayBuffer());
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw bad();
  const count = tail.getUint16(e + 10, true);
  const size = tail.getUint32(e + 12, true);
  const start = tail.getUint32(e + 16, true);
  if (start + size > blob.size) throw bad();
  const dir = new DataView(await blob.slice(start, start + size).arrayBuffer());
  const files = new Map();
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > dir.byteLength || dir.getUint32(p, true) !== 0x02014b50) throw bad();
    const nl = dir.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nl));
    files.set(name, { method: dir.getUint16(p + 10, true), crc: dir.getUint32(p + 16, true), packed: dir.getUint32(p + 20, true), size: dir.getUint32(p + 24, true), at: dir.getUint32(p + 42, true) });
    p += 46 + nl + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  const find = (name) => files.has(name) ? name : [...files.keys()].find((k) => k.endsWith(`/${name}`) && !k.startsWith('__MACOSX'));
  return {
    names: [...files.keys()],
    has: (name) => !!find(name),
    async read(name) {
      const f = files.get(find(name));
      if (!f) return null;
      const head = new DataView(await blob.slice(f.at, f.at + 30).arrayBuffer());
      if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) throw bad();
      const from = f.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      let data = blob.slice(from, from + f.packed);
      if (f.method === 8) data = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      else if (f.method !== 0) throw bad();
      const buf = await data.arrayBuffer();
      if (buf.byteLength !== f.size || crc32(new Uint8Array(buf)) !== f.crc) throw bad();
      return buf;
    },
  };
}
