// Eliminación de contenido regenerable en un hilo aparte para no congelar la interfaz.
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const { cleanContents } = require('./actions');

let cancelled = false;
parentPort.on('message', (m) => { if (m === 'cancel') cancelled = true; });

const { items, filter } = workerData;
let freed = 0, files = 0, failed = 0, last = 0, current = '';
const post = (force) => { const t = Date.now(); if (!force && t - last < 120) return; last = t; parentPort.postMessage({ type: 'progress', freed, files, current }); };

// Borrado recursivo con progreso (para elementos que no son "solo contenido").
function removeTree(p) {
  let st; try { st = fs.lstatSync(p); } catch { return; }
  if (!st.isDirectory() || st.isSymbolicLink()) {
    try { fs.unlinkSync(p); freed += st.size; files++; current = p; post(); } catch { failed++; }
    return;
  }
  let ents = []; try { ents = fs.readdirSync(p); } catch { failed++; }
  for (const e of ents) { if (cancelled) return; removeTree(path.join(p, e)); }
  try { fs.rmdirSync(p); } catch { /* en uso */ }
}

const errors = [];
for (const it of items) {
  if (cancelled) break;
  current = it.path; post(true);
  const before = freed;
  if (it.contentsOnly) {
    const r = cleanContents(it.path, filter, { cancelled: () => cancelled, onFile: (size, f) => { freed += size; files++; current = f; post(); } });
    failed += r.failed;
    if (r.failed) errors.push(`${it.path}: ${r.failed} archivos en uso u omitidos`);
  } else {
    removeTree(it.path);
  }
  parentPort.postMessage({ type: 'item', path: it.path, freed: freed - before, done: !fs.existsSync(it.path) || it.contentsOnly });
}
post(true);
parentPort.postMessage({ type: 'done', freed, files, failed, errors, cancelled });
