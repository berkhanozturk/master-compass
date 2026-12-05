/* A minimal .zip writer: files are stored without compression. Enough to hand the extension folder
 * to the browser as one download, with no library.
 *
 * MC_ZIP.build([{ name: "folder/file.txt", data: Uint8Array }]) -> Uint8Array
 */
(function (root) {
  "use strict";
  const TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    TABLE[n] = c >>> 0;
  }
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function build(files, when) {
    const enc = new TextEncoder();
    const d = when || new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const chunks = [], central = [];
    let offset = 0;
    const header = (size, fill) => { const b = new Uint8Array(size); fill(new DataView(b.buffer)); return b; };
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const common = (v, at) => {
        v.setUint16(at, 20, true);          // version needed
        v.setUint16(at + 2, 0x0800, true);  // names are UTF-8
        v.setUint16(at + 4, 0, true);       // stored
        v.setUint16(at + 6, time, true); v.setUint16(at + 8, date, true);
        v.setUint32(at + 10, crc, true); v.setUint32(at + 14, size, true); v.setUint32(at + 18, size, true);
        v.setUint16(at + 22, name.length, true);
      };
      const local = header(30, (v) => { v.setUint32(0, 0x04034b50, true); common(v, 4); });
      const at = offset;
      central.push(header(46, (v) => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, at, true); }), name);
      chunks.push(local, name, f.data);
      offset += 30 + name.length + size;
    }
    const centralSize = central.reduce((n, c) => n + c.length, 0);
    const end = header(22, (v) => {
      v.setUint32(0, 0x06054b50, true);
      v.setUint16(8, files.length, true); v.setUint16(10, files.length, true);
      v.setUint32(12, centralSize, true); v.setUint32(16, offset, true);
    });
    const all = [...chunks, ...central, end];
    const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
    let p = 0;
    for (const c of all) { out.set(c, p); p += c.length; }
    return out;
  }

  const api = { build, crc32 };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MC_ZIP = api;
})(typeof window !== "undefined" ? window : globalThis);
