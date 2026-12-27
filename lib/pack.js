// A saved paper is a "pack": "PWF1", the page count, then one full-size JPEG or WebP per page.
// Pages can be sent in any order, so a phone can show page 1 while the rest are still on their way.
export function head(count) { const b = Buffer.alloc(6); b.write('PWF1'); b.writeUInt16LE(count, 4); return b; }
export function frame(i, { w, h, jpg }) { const b = Buffer.alloc(10); b.writeUInt16LE(i, 0); b.writeUInt16LE(w, 2); b.writeUInt16LE(h, 4); b.writeUInt32LE(jpg.length, 6); return Buffer.concat([b, jpg]); }
export const pack = pages => Buffer.concat([head(pages.length), ...pages.map((p, i) => frame(i, p))]);
// The first few pages of a saved pack, without reading the rest
export async function peek(stream, n) {
  const out = []; let b = Buffer.alloc(0), at = 6;
  for await (const c of stream) {
    b = Buffer.concat([b, c]);
    while (out.length < n && b.length >= at + 10 && b.length >= at + 10 + b.readUInt32LE(at + 6)) { const len = b.readUInt32LE(at + 6); out.push(b.subarray(at + 10, at + 10 + len)); at += 10 + len; }
    if (out.length >= n) break;
  }
  return out;
}
