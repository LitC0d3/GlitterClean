// Fotos similares: hash perceptual (dHash 9x8) calculado con nativeImage de Electron.
const fs = require('fs');
const path = require('path');
const { nativeImage } = require('electron');

const IMG = /\.(jpe?g|png|bmp|gif|webp)$/i;

function listImages(root, limit = 4000) {
  const out = [];
  const stack = [root];
  while (stack.length && out.length < limit) {
    const d = stack.pop();
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const f = path.join(d, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (!/^(\.|node_modules$|appdata$)/i.test(e.name)) stack.push(f); }
      else if (IMG.test(e.name)) {
        try { const st = fs.statSync(f); if (st.size > 30 * 1024) out.push({ path: f, size: st.size, mtime: st.mtimeMs }); } catch { /* */ }
      }
    }
  }
  return out;
}

function dHash(img) {
  const small = img.resize({ width: 9, height: 8, quality: 'good' });
  const bmp = small.toBitmap(); // BGRA
  const gray = [];
  for (let i = 0; i < 72; i++) gray.push(bmp[i * 4] * 0.114 + bmp[i * 4 + 1] * 0.587 + bmp[i * 4 + 2] * 0.299);
  let bits = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits = (bits << 1n) | (gray[y * 9 + x] > gray[y * 9 + x + 1] ? 1n : 0n);
  return bits;
}
function hamming(a, b) { let x = a ^ b, c = 0; while (x) { c += Number(x & 1n); x >>= 1n; } return c; }

async function findSimilar(root, onProgress, threshold = 6) {
  const files = listImages(root);
  const hashed = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    try {
      const img = nativeImage.createFromPath(f.path);
      if (img.isEmpty()) continue;
      const { width, height } = img.getSize();
      f.hash = dHash(img);
      f.dims = width + '×' + height;
      f.pixels = width * height;
      f.thumb = img.resize({ height: 96, quality: 'good' }).toDataURL();
      hashed.push(f);
    } catch { /* imagen dañada */ }
    if (i % 15 === 0) { onProgress({ done: i, total: files.length }); await new Promise((r) => setImmediate(r)); }
  }
  // Agrupación por cercanía (unión simple)
  const parent = hashed.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < hashed.length; i++) for (let j = i + 1; j < hashed.length; j++) {
    if (hamming(hashed[i].hash, hashed[j].hash) <= threshold) parent[find(j)] = find(i);
  }
  const groups = new Map();
  hashed.forEach((f, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(f); });
  const result = [...groups.values()].filter((g) => g.length > 1).map((g) => {
    g.sort((a, b) => b.pixels - a.pixels || b.size - a.size); // la mejor calidad primero
    return { files: g.map(({ hash, ...rest }) => rest), wasted: g.slice(1).reduce((a, b) => a + b.size, 0) };
  }).sort((a, b) => b.wasted - a.wasted);
  return { scanned: hashed.length, groups: result };
}

module.exports = { findSimilar };
