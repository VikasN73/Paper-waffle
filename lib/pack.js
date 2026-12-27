// A saved paper is a "pack": "PWF1", the page count, then one full-size JPEG or WebP per page.
// Pages can be sent in any order, so a phone can show page 1 while the rest are still on their way.
export function head(count) { const b = Buffer.alloc(6); b.write('PWF1'); b.writeUInt16LE(count, 4); return b; }
export function frame(i, { w, h, jpg }) { const b = Buffer.alloc(10); b.writeUInt16LE(i, 0); b.writeUInt16LE(w, 2); b.writeUInt16LE(h, 4); b.writeUInt32LE(jpg.length, 6); return Buffer.concat([b, jpg]); }
export const pack = pages => Buffer.concat([head(pages.length), ...pages.map((p, i) => frame(i, p))]);
