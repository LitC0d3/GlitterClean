// Absolute Safety: cuarentena reversible, eliminación segura de contenido regenerable y restauración.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PROTECTED, PROTECTED_EXACT, PERSONAL_HINT, SAVEGAME_HINT, paths: P } = require('./rules');

const DAY = 86400000;
const lower = (s) => s.toLowerCase().replace(/\\+$/, '');

function quarantineRootFor(p, appData) {
  const drive = p.slice(0, 2).toUpperCase();
  const appDrive = appData.slice(0, 2).toUpperCase();
  return drive === appDrive ? path.join(appData, 'Quarantine') : drive + '\\GlitterClean.Quarantine';
}

// Verifica si una ruta puede tocarse. Devuelve null si es seguro o un motivo si no.
function safetyCheck(p, { allowPersonal = false } = {}) {
  const lp = lower(p);
  if (!/^[a-z]:\\/.test(lp)) return 'Ruta no válida';
  if (PROTECTED_EXACT.some((x) => lower(x) === lp)) return 'Carpeta protegida del sistema o del usuario';
  if (PROTECTED.some((x) => lp === lower(x) || lp.startsWith(lower(x) + '\\'))) return 'Ubicación protegida de Windows';
  if (/^[a-z]:\\$/.test(lp + '\\') || lp.length <= 3) return 'Raíz de unidad';
  if (/\\(pagefile|hiberfil|swapfile)\.sys$/.test(lp)) return 'Archivo del sistema';
  if (!allowPersonal && SAVEGAME_HINT.test(p)) return 'Posibles partidas guardadas';
  if (!allowPersonal && PERSONAL_HINT.test(p) && !/\\appdata\\/i.test(p)) return 'Documento o carpeta personal (requiere confirmación manual)';
  return null;
}

function rmrf(p) { fs.rmSync(p, { recursive: true, force: true, maxRetries: 2 }); }

// Elimina el CONTENIDO de una carpeta regenerable (caché/temporal), respetando filtros de antigüedad y nombre.
function cleanContents(dir, filter, hooks = {}) {
  let freed = 0, failed = 0, files = 0;
  const now = Date.now();
  const re = filter && filter.fileMatch ? new RegExp(filter.fileMatch, 'i') : null;
  const minAge = filter && filter.minAgeDays ? filter.minAgeDays * DAY : 0;
  const visit = (d) => {
    if (hooks.cancelled && hooks.cancelled()) return;
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { failed++; return; }
    for (const e of ents) {
      const full = path.join(d, e.name);
      if (e.isSymbolicLink()) { try { if (!filter) { fs.unlinkSync(full); } } catch { failed++; } continue; }
      if (e.isDirectory()) {
        visit(full);
        try { fs.rmdirSync(full); } catch { /* no vacía o en uso */ }
      } else {
        let st;
        try { st = fs.lstatSync(full); } catch { continue; }
        if (minAge && now - st.mtimeMs < minAge) continue;
        if (re && !re.test(e.name)) continue;
        try { fs.unlinkSync(full); freed += st.size; files++; if (hooks.onFile) hooks.onFile(st.size, full); } catch { failed++; }
      }
    }
  };
  visit(dir);
  return { freed, failed, files };
}

function dirSize(p) {
  let size = 0;
  const st = fs.lstatSync(p);
  if (!st.isDirectory()) return st.size;
  const stack = [p];
  while (stack.length) {
    const d = stack.pop();
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const f = path.join(d, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) stack.push(f);
      else { try { size += fs.lstatSync(f).size; } catch { /* */ } }
    }
  }
  return size;
}

class Quarantine {
  constructor(appData) {
    this.appData = appData;
    this.indexFile = path.join(appData, 'quarantine-index.json');
    try { this.entries = JSON.parse(fs.readFileSync(this.indexFile, 'utf8')); } catch { this.entries = []; }
  }
  save() { fs.writeFileSync(this.indexFile, JSON.stringify(this.entries, null, 1)); }
  roots() { return [...new Set(this.entries.map((e) => path.dirname(path.dirname(e.stored))))].concat(path.join(this.appData, 'Quarantine')); }

  // Mueve una ruta a cuarentena (mismo disco = movimiento instantáneo, sin copiar).
  move(p, meta = {}) {
    const reason = safetyCheck(p, { allowPersonal: meta.allowPersonal });
    if (reason) throw new Error(reason);
    const st = fs.lstatSync(p);
    const size = meta.size != null ? meta.size : dirSize(p);
    const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
    const root = quarantineRootFor(p, this.appData);
    const bucket = path.join(root, id);
    fs.mkdirSync(bucket, { recursive: true });
    if (root.endsWith('GlitterClean.Quarantine')) { try { require('child_process').execFile('attrib', ['+h', root], { windowsHide: true }); } catch { /* */ } }
    const stored = path.join(bucket, path.basename(p));
    try {
      fs.renameSync(p, stored);
    } catch (err) {
      try { fs.rmdirSync(bucket); } catch { /* */ }
      if (err.code === 'EBUSY' || err.code === 'EPERM') throw new Error('En uso o sin permisos (cierra la aplicación que lo usa)');
      throw err;
    }
    const entry = { id, original: p, stored, size, isDir: st.isDirectory(), date: Date.now(), label: meta.label || '', category: meta.category || '' };
    this.entries.push(entry);
    this.save();
    return entry;
  }
  restore(id) {
    const e = this.entries.find((x) => x.id === id);
    if (!e) throw new Error('No encontrado');
    if (fs.existsSync(e.original)) throw new Error('Ya existe un archivo en la ubicación original');
    fs.mkdirSync(path.dirname(e.original), { recursive: true });
    fs.renameSync(e.stored, e.original);
    try { fs.rmdirSync(path.dirname(e.stored)); } catch { /* */ }
    this.entries = this.entries.filter((x) => x.id !== id);
    this.save();
    return e;
  }
  purge(id) {
    const e = this.entries.find((x) => x.id === id);
    if (!e) return 0;
    rmrf(path.dirname(e.stored));
    this.entries = this.entries.filter((x) => x.id !== id);
    this.save();
    return e.size;
  }
  purgeOlderThan(days) {
    let freed = 0;
    for (const e of [...this.entries]) if (Date.now() - e.date > days * DAY) { try { freed += this.purge(e.id); } catch { /* */ } }
    return freed;
  }
  total() { return this.entries.reduce((a, b) => a + b.size, 0); }
}

module.exports = { Quarantine, safetyCheck, cleanContents, rmrf, dirSize, quarantineRootFor, PATHS: P };
