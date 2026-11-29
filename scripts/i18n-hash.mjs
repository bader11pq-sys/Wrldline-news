/* Must stay identical to hash()/norm() in wl-i18n.js. */
export const norm = s => String(s).replace(/[\s\u00a0\u200f\u200e]+/g, " ").trim();
export function hash(s) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a ^= c; a = Math.imul(a, 0x01000193);
    b ^= c; b = Math.imul(b, 0x5bd1e995); b ^= b >>> 15;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
