// Motor de Investigación Profunda del Almacenamiento (se ejecuta en un worker thread).
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { rules, DEV_DIR_NAMES, WASTE_SUBDIR, paths: P } = require('./rules');
const { walk, setHelper } = require('./walker');

const { mode, drives, settings, installedApps, quarantineDirs, helper } = workerData;
setHelper(helper);
const DAY = 86400000;
const NOW = Date.now();
const MB = 1024 * 1024;
const GB = 1024 * MB;
let cancelled = false;
parentPort.on('message', (m) => { if (m === 'cancel') cancelled = true; });

const lower = (s) => s.toLowerCase();
const exclusions = (settings.exclusions || []).map(lower);
const quarantine = (quarantineDirs || []).map(lower);
const excludeList = [...(settings.exclusions || []), ...(quarantineDirs || [])];
const isExcluded = (p) => { const l = lower(p); return exclusions.some((e) => l === e || l.startsWith(e + '\\')) || quarantine.some((q) => l === q || l.startsWith(q + '\\')); };

// ---------- Progreso ----------
const progress = { phase: 'Preparando', files: 0, dirs: 0, bytes: 0, current: '', percent: 0 };
let lastPost = 0;
function post(force) {
  const t = Date.now();
  if (!force && t - lastPost < 200) return;
  lastPost = t;
  parentPort.postMessage({ type: 'progress', progress });
}
function phase(name, percent) { progress.phase = name; if (percent != null) progress.percent = percent; post(true); }

// ---------- Utilidades ----------
function safeReaddir(dir) { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; } }
function safeLstat(p) { try { return fs.lstatSync(p); } catch { return null; } }

function expandGlob(pattern) {
  const parts = pattern.split('\\');
  let bases = [parts[0] + '\\'];
  if (!parts[0].endsWith(':')) return fs.existsSync(pattern) ? [pattern] : [];
  for (let i = 1; i < parts.length; i++) {
    const seg = parts[i];
    if (!seg) continue;
    const next = [];
    if (seg.includes('*')) {
      const re = new RegExp('^' + seg.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
      for (const b of bases) {
        const ents = safeReaddir(b);
        if (!ents) continue;
        for (const e of ents) if (re.test(e.name) && !e.isSymbolicLink()) next.push(path.join(b, e.name));
      }
    } else {
      for (const b of bases) { const p = path.join(b, seg); if (fs.existsSync(p)) next.push(p); }
    }
    bases = next;
    if (!bases.length) break;
  }
  return bases;
}

// Mide una carpeta. filter(size, mtime, name) decide si el archivo cuenta. Devuelve tamaño, archivos, fechas y desglose de residuos.
async function measure(dir, opts = {}) {
  const res = { size: 0, files: 0, newest: 0, oldest: Infinity, hasSaves: false, waste: { cache: 0, temp: 0, logs: 0, update: 0 } };
  const wasteStack = [null];
  await walk(dir, excludeList, {
    enter(name, full) {
      if (isExcluded(full)) return false;
      if (/^(saves|savegames|saved games|savedata|worlds)$/i.test(name)) res.hasSaves = true;
      let wc = wasteStack[wasteStack.length - 1];
      if (!wc && opts.waste) for (const [re, cls] of WASTE_SUBDIR) if (re.test(name)) { wc = cls; break; }
      wasteStack.push(wc);
      progress.dirs++;
      progress.current = full;
      post();
    },
    leave() { wasteStack.pop(); },
    file(name, size, mt) {
      if (opts.filter && !opts.filter(size, mt, name)) return;
      res.size += size; res.files++;
      if (mt > res.newest) res.newest = mt;
      if (mt < res.oldest) res.oldest = mt;
      const wc = wasteStack[wasteStack.length - 1];
      if (wc) res.waste[wc] += size;
      progress.files++; progress.bytes += size;
    },
  }, () => cancelled);
  if (res.oldest === Infinity) res.oldest = 0;
  return res;
}

// ---------- 1. Reglas conocidas ----------
async function runRules() {
  const findings = [];
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];
    if (cancelled) break;
    progress.percent = Math.round(5 + (i / rules.length) * (mode === 'deep' ? 15 : 45));
    progress.phase = 'Analizando: ' + rule.name;
    const items = [];
    const seen = new Set();
    const filter = (rule.minAgeDays || rule.fileMatch)
      ? (size, mt, name) => (!rule.minAgeDays || NOW - mt > rule.minAgeDays * DAY) && (!rule.fileMatch || rule.fileMatch.test(name))
      : null;
    for (const pat of rule.paths) {
      for (const p of expandGlob(pat)) {
        const key = lower(p);
        if (seen.has(key) || isExcluded(p)) continue;
        seen.add(key);
        const st = safeLstat(p);
        if (!st) continue;
        if (st.isFile()) {
          if (filter && !filter(st.size, st.mtimeMs, path.basename(p))) continue;
          items.push({ path: p, type: 'file', size: st.size, files: 1, mtime: st.mtimeMs });
        } else if (st.isDirectory()) {
          const m = await measure(p, { filter });
          if (m.size > 0) items.push({ path: p, type: 'dir', size: m.size, files: m.files, mtime: m.newest, contentsOnly: true });
        }
      }
    }
    const size = items.reduce((a, b) => a + b.size, 0);
    if (size < 1 * MB) continue;
    findings.push({
      id: rule.id, name: rule.name, app: rule.app, category: rule.category, risk: rule.risk, confidence: rule.confidence,
      action: rule.action, why: rule.why, process: rule.process || [], admin: !!rule.admin,
      filter: rule.minAgeDays || rule.fileMatch ? { minAgeDays: rule.minAgeDays || 0, fileMatch: rule.fileMatch ? rule.fileMatch.source : null } : null,
      items, size, files: items.reduce((a, b) => a + b.files, 0),
    });
  }
  post(true);
  return findings;
}

// ---------- 2. Aplicaciones: desperdicio y residuos ----------
const norm = (s) => lower(s || '').replace(/[^a-z0-9]/g, '');
const GENERIC = new Set(['microsoft', 'packages', 'temp', 'programs', 'common files', 'commonfiles', 'windows', 'publishers', 'virtualstore', 'connecteddevicesplatform', 'comms', 'd3dscache', 'crashdumps', 'microsoftedge', 'package cache', 'packagecache', 'ssh', 'regid19912microsoft', 'usoshared', 'usoprivate', 'softwaredistribution', 'system', 'desktop', 'documents', 'start menu', 'startmenu', 'templates', 'history', 'identities', 'peerdistrepub', 'placeholdertilelogofolder', 'iconcache', 'nvidia', 'nvidiacorporation', 'intel', 'amd', 'realtek', 'dell', 'hp', 'lenovo', 'asus', 'acer', 'msi', 'mozilla', 'google', 'apple', 'adobe', 'oracle', 'java', 'python', 'node', 'nodejs', 'npm', 'npmcache', 'pip', 'gitHub', 'github', 'jetbrains', 'docker', 'wsl', 'electron', 'squirreltemp', 'deliveryoptimization', 'regid', 'ssl', 'flutter', 'pub', 'sdk', 'android', 'gradle', 'cmake', 'llvm', 'msys64', 'cygwin', 'gnupg', 'sentry', 'webex', 'fontcache', 'mstore', 'windowsapps', 'windowspowershell', 'windowsmail', 'windowsmediaplayer', 'windowsnt', 'windowsphotoviewer', 'windowssidebar', 'windowsdefender', 'windowsdefenderadvancedthreatprotection', 'internetexplorer', 'modifiablewindowsapps', 'referenceassemblies', 'msbuild', 'dotnet', 'uninstallinformation', 'mspas', 'pkg', 'claude', 'anthropic', 'claudecode', 'glitterclean', 'git', 'code', 'cursor', 'vscode', 'powershell', 'openssl', 'ollama', 'steam', 'epicgames', 'riotgames', 'battlenet', 'ubisoft', 'ea', 'eagames', 'origin', 'gog', 'goggalaxy', 'kinggames']);

const appIndex = installedApps.map((a) => ({
  name: a.name, n: norm(a.name), pub: norm(a.publisher), loc: a.location ? lower(a.location) : '',
  words: lower(a.name).split(/[^a-z0-9]+/).filter((w) => w.length >= 4),
}));

function matchApp(folderName, folderPath) {
  const f = norm(folderName);
  if (!f) return null;
  const fp = lower(folderPath);
  for (const a of appIndex) {
    if (a.loc && a.loc.length > 3 && (a.loc === fp || a.loc.startsWith(fp + '\\'))) return a.name;
  }
  if (f.length < 3) return null;
  for (const a of appIndex) {
    if (a.n && (a.n.includes(f) || (f.length >= 5 && f.includes(a.n)))) return a.name;
    if (a.pub && f.length >= 4 && (a.pub.includes(f) || f.includes(a.pub))) return a.name;
    if (a.words.some((w) => w === f || (w.length >= 5 && f.includes(w)))) return a.name;
  }
  return null;
}

async function analyzeApps(running) {
  const roots = [
    [path.join(P.R), 'AppData\\Roaming'], [path.join(P.L), 'AppData\\Local'], [path.join(P.U, 'AppData', 'LocalLow'), 'AppData\\LocalLow'],
    [P.PD, 'ProgramData'], ['C:\\Program Files', 'Program Files'], ['C:\\Program Files (x86)', 'Program Files (x86)'],
  ];
  const perApp = new Map();
  const residues = [];
  const all = [];
  let idx = 0;
  for (const [root, label] of roots) {
    const ents = safeReaddir(root);
    if (!ents) continue;
    for (const e of ents) {
      if (cancelled) return { perApp: [], residues: [], all: [] };
      if (!e.isDirectory() || e.isSymbolicLink()) continue;
      const full = path.join(root, e.name);
      if (isExcluded(full)) continue;
      progress.phase = 'Investigando aplicaciones: ' + e.name;
      progress.percent = Math.min(mode === 'deep' ? 30 : 90, (mode === 'deep' ? 20 : 50) + Math.round(idx++ / 8));
      const m = await measure(full, { waste: true });
      if (m.size < 5 * MB) continue;
      const app = matchApp(e.name, full);
      const isProgram = label.startsWith('Program Files');
      const entry = { path: full, folder: e.name, root: label, size: m.size, files: m.files, newest: m.newest, waste: m.waste, app };
      all.push(entry);
      const key = app || (GENERIC.has(norm(e.name)) ? null : e.name);
      if (key) {
        if (!perApp.has(key)) perApp.set(key, { app: key, installed: !!app, install: 0, cache: 0, temp: 0, logs: 0, update: 0, data: 0, total: 0, folders: [] });
        const a = perApp.get(key);
        const wasteSum = m.waste.cache + m.waste.temp + m.waste.logs + m.waste.update;
        if (isProgram) a.install += m.size - wasteSum; else a.data += m.size - wasteSum;
        a.cache += m.waste.cache; a.temp += m.waste.temp; a.logs += m.waste.logs; a.update += m.waste.update;
        a.total += m.size;
        a.folders.push({ path: full, size: m.size, root: label });
      }
      // Residuo: no coincide con ninguna app instalada, no es genérica, sin uso en 90+ días, >= 50 MB.
      const daysIdle = m.newest ? (NOW - m.newest) / DAY : 9999;
      if (!app && !m.hasSaves && !GENERIC.has(norm(e.name)) && !/^(microsoft|windows|\{|\.)/i.test(e.name) && m.size >= 50 * MB && daysIdle >= 90) {
        const procHit = running.some((p) => p.replace(/\.exe$/, '').includes(norm(e.name)) && norm(e.name).length >= 4);
        if (!procHit) {
          residues.push({ path: full, type: 'dir', size: m.size, files: m.files, mtime: m.newest, root: label, daysIdle: Math.round(daysIdle) });
        }
      }
    }
  }
  return { perApp: [...perApp.values()].sort((a, b) => b.total - a.total), residues, all };
}

// ---------- 3. Descargas antiguas ----------
const INSTALLER_EXT = /\.(exe|msi|msix|msixbundle|appx|appxbundle|iso|img|dmg|apk)$/i;
const ARCHIVE_EXT = /\.(zip|rar|7z|tar|gz|bz2|xz|tgz)$/i;
const BINARY_EXT = /\.(dll|sys|pak|node|so|lib|jar|bin|dat|pdb|obj|a|exe|msi|ocx|cab|asar)$/i;
const BACKUP_EXT = /\.(bak|old|backup|bkp|tmp|dmp|wbcat)$/i;

async function scanDownloads() {
  const dirs = [path.join(P.U, 'Downloads')];
  const installers = [];
  const oldDownloads = [];
  for (const dir of dirs) {
    const ents = safeReaddir(dir);
    if (!ents) continue;
    phase('Revisando Descargas');
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isSymbolicLink() || isExcluded(full)) continue;
      const st = safeLstat(full);
      if (!st) continue;
      const age = (NOW - st.mtimeMs) / DAY;
      if (age < 30) continue;
      let size = st.size, files = 1;
      if (st.isDirectory()) { const m = await measure(full); size = m.size; files = m.files; }
      if (size < 5 * MB) continue;
      const item = { path: full, type: st.isDirectory() ? 'dir' : 'file', size, files, mtime: st.mtimeMs, ageDays: Math.round(age) };
      if (st.isFile() && INSTALLER_EXT.test(e.name)) installers.push(item); else oldDownloads.push(item);
    }
  }
  return { installers, oldDownloads };
}

// ---------- 4. Análisis profundo de unidades ----------
async function deepScan(driveRoots) {
  const bigFiles = [];
  const oldFiles = [];
  const backups = [];
  const strayInstallers = [];
  const devDirs = [];
  const gameDirs = [];
  const sizeGroups = new Map();
  const trees = {};
  const bigDirs = [];
  const categoryUsage = {};
  const minLarge = settings.minLargeFileMB * MB;
  const minOld = settings.minOldFileMB * MB;
  const oldMs = settings.oldFileDays * DAY;
  const minDup = Math.max(settings.minDuplicateMB, 0.1) * MB;
  const userRoot = lower(P.U);
  const winRoot = lower(P.W);

  const classify = (lp) => {
    if (/\\(steamapps|steamlibrary|epic games|xboxgames|gog games|riot games|ubisoft game launcher\\games|ea games|battle\.net)(\\|$)/.test(lp)) return 'games';
    if (lp.startsWith(winRoot)) return 'system';
    if (/^[a-z]:\\program files( \(x86\))?(\\|$)/.test(lp) || /^[a-z]:\\programdata(\\|$)/.test(lp) || /\\appdata(\\|$)/.test(lp)) return 'apps';
    if (/^[a-z]:\\users\\[^\\]+\\(documents|desktop|pictures|videos|music|downloads|onedrive[^\\]*|saved games)(\\|$)/.test(lp)) return 'personal';
    return 'other';
  };

  for (let di = 0; di < driveRoots.length; di++) {
    if (cancelled) break;
    const drv = driveRoots[di];
    const root = drv.root;
    const usage = { apps: 0, games: 0, system: 0, personal: 0, other: 0 };
    const mkFrame = (name, full, depth, parent) => {
      const lp = lower(full);
      const devHit = !!(parent && !parent.inDev && DEV_DIR_NAMES[name] && !lp.startsWith(winRoot) && !/\\appdata\\|\\program files/.test(lp));
      return { name, path: full, lp, depth, size: 0, files: 0, newest: 0, children: depth < 5 ? [] : null, cat: classify(lp + '\\'),
        inDev: !!(parent && parent.inDev) || devHit, devHit, gameLibChild: !!(parent && parent.isGameLib),
        isGameLib: /\\steamapps\\common$|\\epic games$|\\xboxgames$|\\gog games$|\\riot games$/i.test(full) };
    };
    const stack = [mkFrame(drv.letter, root, 0, null)];
    stack[0].lp = lower(root).replace(/\\$/, '');
    const systemEx = [P.W + '\\WinSxS', P.W + '\\Installer', root + 'System Volume Information', root + '$Recycle.Bin', root + 'Recovery', root + 'Config.Msi']
      .filter((x) => x.slice(0, 2).toUpperCase() === drv.letter);

    phase('Análisis profundo de ' + drv.letter, Math.round(30 + (di / driveRoots.length) * 50));
    await walk(root, [...excludeList, ...systemEx], {
      enter(name, full) {
        if (isExcluded(full)) return false;
        const parent = stack[stack.length - 1];
        stack.push(mkFrame(name, full, parent.depth + 1, parent));
        progress.dirs++;
        progress.current = full;
        post();
      },
      leave() {
        const f = stack.pop();
        const parent = stack[stack.length - 1];
        parent.size += f.size; parent.files += f.files;
        if (f.newest > parent.newest) parent.newest = f.newest;
        if (parent.children && f.size > 0) parent.children.push({ name: f.name, path: f.path, size: f.size, files: f.files, newest: f.newest, children: f.children });
        if (f.devHit && f.size >= 20 * MB) devDirs.push({ path: f.path, type: 'dir', size: f.size, files: f.files, mtime: f.newest, kind: f.name, label: DEV_DIR_NAMES[f.name] });
        if (f.gameLibChild && f.size >= 200 * MB) gameDirs.push({ path: f.path, name: f.name, size: f.size, files: f.files, mtime: f.newest });
        if (f.size >= GB && f.depth >= 2) bigDirs.push({ path: f.path, size: f.size, files: f.files, mtime: f.newest, depth: f.depth });
      },
      file(name, size, mt) {
        const fr = stack[stack.length - 1];
        fr.size += size; fr.files++;
        if (mt > fr.newest) fr.newest = mt;
        progress.files++; progress.bytes += size;
        const cat = fr.cat;
        usage[cat] += size;
        if (cat === 'system' || size < 1024) return;
        const full = fr.path.endsWith('\\') ? fr.path + name : fr.path + '\\' + name;
        const isUserSpace = cat !== 'apps';
        if (size >= minLarge) bigFiles.push({ path: full, size, mtime: mt, category: cat });
        if (!isUserSpace || cat === 'games') return;
        if (size >= minOld && NOW - mt > oldMs && !BINARY_EXT.test(name) && !/\\\.[^\\]+(\\|$)/.test(fr.lp)) oldFiles.push({ path: full, size, mtime: mt, category: cat });
        if (size >= 10 * MB && BACKUP_EXT.test(name)) backups.push({ path: full, type: 'file', size, files: 1, mtime: mt });
        if (size >= 20 * MB && INSTALLER_EXT.test(name) && /\\(downloads|descargas|installers?|instaladores|setup)(\\|$)/.test(fr.lp + '\\') && !fr.lp.startsWith(userRoot + '\\downloads') && NOW - mt > 30 * DAY)
          strayInstallers.push({ path: full, type: 'file', size, files: 1, mtime: mt });
        if (size >= minDup && !fr.inDev) {
          let g = sizeGroups.get(size);
          if (!g) sizeGroups.set(size, (g = []));
          g.push({ path: full, mtime: mt });
        }
      },
    }, () => cancelled);
    const tree = stack[0];
    // Lo no leído (WinSxS con enlaces duros, paginación, hibernación, archivos bloqueados) se atribuye a Sistema.
    const unreadable = Math.max(0, drv.used - tree.size);
    usage.system += unreadable;
    trees[drv.letter] = pruneTree({ name: drv.letter, path: root, size: tree.size, files: tree.files, children: tree.children }, drv.used);
    trees[drv.letter].unreadable = unreadable;
    categoryUsage[drv.letter] = usage;
    progress.percent = Math.round(30 + ((di + 1) / driveRoots.length) * 50);
  }

  // Carpetas gigantes: nos quedamos con la carpeta más específica (si un hijo concentra >=80% se reporta el hijo).
  bigDirs.sort((a, b) => a.depth - b.depth);
  const KNOWN = /^[a-z]:\\(users(\\[^\\]+(\\appdata(\\(local|roaming|locallow))?|\\documents|\\downloads|\\desktop|\\videos|\\pictures|\\music)?)?|program files( \(x86\))?|programdata|windows(\\system32|\\syswow64)?)$/i;
  const giant = bigDirs.filter((d) => {
    if (KNOWN.test(d.path)) return false;
    const pre = lower(d.path) + '\\';
    const kids = bigDirs.filter((c) => c.depth === d.depth + 1 && lower(c.path).startsWith(pre));
    // Si sus subcarpetas gigantes explican la mayor parte, se reportan ellas (más específicas).
    return kids.reduce((a, c) => a + c.size, 0) < d.size * 0.6;
  })
    .sort((a, b) => b.size - a.size).slice(0, 60);

  // Duplicados
  const duplicates = findDuplicates(sizeGroups);

  bigFiles.sort((a, b) => b.size - a.size);
  oldFiles.sort((a, b) => b.size - a.size);
  devDirs.sort((a, b) => b.size - a.size);
  gameDirs.sort((a, b) => b.size - a.size);
  return {
    trees, categoryUsage, bigFiles: bigFiles.slice(0, 400), oldFiles: oldFiles.slice(0, 600), backups: backups.slice(0, 300),
    strayInstallers: strayInstallers.slice(0, 300), devDirs: devDirs.slice(0, 300), gameDirs, giantFolders: giant, duplicates,
  };
}

function pruneTree(node, total) {
  const minSize = Math.max(total * 0.002, 50 * MB);
  if (!node.children) return { name: node.name, path: node.path, size: node.size, files: node.files, newest: node.newest };
  const kids = node.children.filter((c) => c.size >= minSize).sort((a, b) => b.size - a.size).slice(0, 40);
  const rest = node.size - kids.reduce((a, b) => a + b.size, 0);
  const out = { name: node.name, path: node.path, size: node.size, files: node.files, newest: node.newest, children: kids.map((k) => pruneTree(k, total)) };
  if (rest > minSize) out.children.push({ name: 'Otros archivos', path: node.path, size: rest, other: true });
  return out;
}

// ---------- 5. Duplicados ----------
function hashPartial(p, size) {
  const fd = fs.openSync(p, 'r');
  try {
    const h = crypto.createHash('md5');
    const chunk = Buffer.alloc(Math.min(65536, size));
    const offsets = size <= 196608 ? [0] : [0, Math.floor(size / 2) - 32768, size - 65536];
    for (const off of offsets) {
      const n = fs.readSync(fd, chunk, 0, chunk.length, Math.max(0, off));
      h.update(chunk.subarray(0, n));
      if (size <= 196608) { let pos = n; while (pos < size) { const k = fs.readSync(fd, chunk, 0, chunk.length, pos); if (!k) break; h.update(chunk.subarray(0, k)); pos += k; } }
    }
    return h.digest('hex');
  } finally { fs.closeSync(fd); }
}
function hashFull(p, size) {
  const fd = fs.openSync(p, 'r');
  try {
    const h = crypto.createHash('md5');
    const buf = Buffer.alloc(4 * MB);
    // Archivos enormes (>2 GB): muestreo de 32 bloques distribuidos para no tardar horas.
    if (size > 2 * GB) {
      for (let i = 0; i < 32; i++) { const off = Math.floor((size - MB) * i / 31); const n = fs.readSync(fd, buf, 0, MB, off); h.update(buf.subarray(0, n)); }
      return { hash: h.digest('hex'), sampled: true };
    }
    let pos = 0;
    while (pos < size) { if (cancelled) break; const n = fs.readSync(fd, buf, 0, buf.length, pos); if (!n) break; h.update(buf.subarray(0, n)); pos += n; progress.bytes += 0; }
    return { hash: h.digest('hex'), sampled: false };
  } finally { fs.closeSync(fd); }
}

function findDuplicates(sizeGroups) {
  const candidates = [...sizeGroups.entries()].filter(([, g]) => g.length > 1);
  const total = candidates.length;
  const groups = [];
  let i = 0;
  for (const [size, files] of candidates) {
    if (cancelled) break;
    if (i++ % 20 === 0) { progress.phase = 'Buscando duplicados'; progress.percent = Math.round(80 + (i / Math.max(total, 1)) * 18); progress.current = files[0].path; post(); }
    const byPartial = new Map();
    for (const f of files) {
      try { const h = hashPartial(f.path, size); if (!byPartial.has(h)) byPartial.set(h, []); byPartial.get(h).push(f); } catch { /* bloqueado */ }
    }
    for (const g of byPartial.values()) {
      if (g.length < 2) continue;
      if (size <= 196608) { groups.push({ size, files: g, sampled: false }); continue; }
      const byFull = new Map();
      let sampled = false;
      for (const f of g) {
        try { const r = hashFull(f.path, size); sampled = r.sampled; if (!byFull.has(r.hash)) byFull.set(r.hash, []); byFull.get(r.hash).push(f); } catch { /* */ }
      }
      for (const gg of byFull.values()) if (gg.length > 1) groups.push({ size, files: gg, sampled });
    }
  }
  // El original sugerido es el más antiguo (normalmente el primero que existió).
  for (const g of groups) { g.files.sort((a, b) => a.mtime - b.mtime); g.wasted = g.size * (g.files.length - 1); }
  groups.sort((a, b) => b.wasted - a.wasted);
  return groups.slice(0, 2000);
}

// ---------- Principal ----------
(async () => { try {
  const t0 = Date.now();
  phase('Iniciando análisis', 2);
  const findings = await runRules();
  const running = workerData.running || [];
  const apps = await analyzeApps(running);
  const downloads = await scanDownloads();
  let deep = null;
  if (mode === 'deep' && !cancelled) deep = await deepScan(drives);
  phase('Generando recomendaciones', 99);
  parentPort.postMessage({
    type: 'done',
    result: {
      mode, startedAt: t0, finishedAt: Date.now(), cancelled,
      findings, appWaste: apps.perApp, appFolders: apps.all, residues: apps.residues, downloads, deep,
      stats: { files: progress.files, dirs: progress.dirs, bytes: progress.bytes },
    },
  });
} catch (err) {
  parentPort.postMessage({ type: 'error', error: String(err && err.stack || err) });
} finally { parentPort.removeAllListeners('message'); } })();
