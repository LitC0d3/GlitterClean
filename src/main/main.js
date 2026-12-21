const { app, BrowserWindow, ipcMain, shell, dialog, Notification, nativeImage, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { Worker } = require('worker_threads');
const { execFile } = require('child_process');

// Datos en %LOCALAPPDATA%\GlitterClean (no en Roaming): la cuarentena del disco C: vive aquí.
app.setPath('userData', process.env.GC_DATA_DIR || path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'GlitterClean'));
const AUMID = 'com.glitterclean.desktop';
app.setAppUserModelId(AUMID);
if (!app.requestSingleInstanceLock()) app.exit(0);
if (process.env.GC_DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.GC_DEBUG_PORT);
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
}

const { Store, DEFAULT_SETTINGS } = require('./store');
const sys = require('./system');
const rec = require('./recommend');
const { Quarantine, safetyCheck } = require('./actions');
const extras = require('./extras');
const ASSETS = path.join(__dirname, '..', '..', 'assets');
const ICON = path.join(ASSETS, 'icon.ico');
const START_HIDDEN = process.argv.includes('--hidden');
let tray = null;
let quitting = false;

const DATA = app.getPath('userData');
const settingsStore = new Store(DATA, 'settings', { ...DEFAULT_SETTINGS, autoClean: { enabled: false, intervalDays: 7, lastRun: 0 }, background: false, openAtLogin: false });
const state = new Store(DATA, 'state', { goal: null, history: [], driveSnapshots: [], folderSnapshots: [], appSnapshots: [], growthAlerts: [], totals: { freed: 0, quarantined: 0 } });
const quarantine = new Quarantine(DATA);
const LAST_SCAN = path.join(DATA, 'last-scan.json');

let win = null;
let worker = null;
let lastScan = null;
let ops = [];
let cachedDrives = [];
let recycle = { size: 0, count: 0 };

try { lastScan = JSON.parse(fs.readFileSync(LAST_SCAN, 'utf8')); } catch { lastScan = null; }

// Enumerador nativo: se usa el incluido en /bin o se compila con el csc.exe de .NET Framework (incluido en Windows).
let helperPath = null;
function ensureHelper() {
  const bundled = path.join(app.getAppPath(), 'bin', 'fastwalk.exe');
  const local = path.join(DATA, 'bin', 'fastwalk.exe');
  if (fs.existsSync(bundled)) { helperPath = bundled; return; }
  if (fs.existsSync(local)) { helperPath = local; return; }
  const csc = path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  const src = path.join(app.getAppPath(), 'src', 'native', 'fastwalk.cs');
  if (!fs.existsSync(csc) || !fs.existsSync(src)) return;
  fs.mkdirSync(path.dirname(local), { recursive: true });
  execFile(csc, ['/nologo', '/optimize+', '/platform:x64', '/out:' + local, src], { windowsHide: true }, () => { if (fs.existsSync(local)) helperPath = local; });
}

// Notificaciones con nombre e icono de GlitterClean: Windows toma el nombre del acceso directo del menú Inicio
// que tiene el mismo AppUserModelID. En desarrollo lo creamos/actualizamos nosotros.
function ensureShortcut() {
  // En la app instalada el acceso directo lo crea el instalador (con el mismo AppUserModelID).
  if (process.platform !== 'win32' || app.isPackaged) return;
  try {
    const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'GlitterClean.lnk');
    const opts = { target: process.execPath, args: app.isPackaged ? '' : `"${app.getAppPath()}"`, appUserModelId: AUMID, icon: ICON, iconIndex: 0, description: 'GlitterClean - Administrador inteligente de almacenamiento', cwd: app.getAppPath() };
    shell.writeShortcutLink(lnk, fs.existsSync(lnk) ? 'replace' : 'create', opts);
  } catch { /* sin acceso directo */ }
}
function notify(title, body) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: path.join(ASSETS, 'icon-256.png') });
  n.on('click', () => showWindow());
  n.show();
}
function showWindow() {
  if (!win || win.isDestroyed()) createWindow();
  else { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
}
app.on('second-instance', () => showWindow());

function send(ch, data) { if (win && !win.isDestroyed()) win.webContents.send(ch, data); }

function createWindow() {
  win = new BrowserWindow({
    width: 1480, height: 940, minWidth: 760, minHeight: 560, frame: false, backgroundColor: '#070a1a', show: false, icon: ICON, title: 'GlitterClean',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // Identidad de la ventana en la barra de tareas (icono y nombre propios, no los de Electron).
  if (process.platform === 'win32') win.setAppDetails({ appId: AUMID, appIconPath: ICON, appIconIndex: 0, relaunchCommand: `"${process.execPath}"${app.isPackaged ? '' : ` "${app.getAppPath()}"`}`, relaunchDisplayName: 'GlitterClean' });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => { if (!START_HIDDEN || !settingsStore.get('background')) win.show(); });
  win.on('close', (e) => {
    if (!quitting && settingsStore.get('background')) { e.preventDefault(); win.hide(); if (!state.get('trayHintShown')) { state.set('trayHintShown', true); notify('GlitterClean sigue activo', 'El monitoreo continúa en segundo plano. Ábrelo desde el icono junto al reloj.'); } }
  });
  win.on('maximize', () => send('win:state', { maximized: true }));
  win.on('unmaximize', () => send('win:state', { maximized: false }));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

// ---------- Monitoreo ----------
async function refreshDrives() {
  cachedDrives = await sys.getDrives();
  const snaps = state.get('driveSnapshots');
  const last = snaps[snaps.length - 1];
  if (!last || Date.now() - last.date > 3600 * 1000) {
    snaps.push({ date: Date.now(), drives: cachedDrives.map((d) => ({ letter: d.letter, used: d.used, total: d.total })) });
    while (snaps.length > 2000) snaps.shift();
    state.set('driveSnapshots', snaps);
  }
  const s = settingsStore.data;
  for (const d of cachedDrives) {
    if (d.type !== 'fixed') continue;
    const freePct = (d.free / d.total) * 100;
    const key = 'low-' + d.letter;
    if (freePct < s.lowSpacePercent && !notified.has(key) && Notification.isSupported()) {
      notified.add(key);
      notify('Espacio bajo en ' + d.letter, `Al disco ${d.letter} le queda ${rec.fmt(d.free)} libre (${freePct.toFixed(0)}%). Abre GlitterClean para recuperar espacio.`);
    }
  }
  return cachedDrives;
}
const notified = new Set();

function recordGrowth(scan) {
  const GB = 1024 ** 3;
  const threshold = settingsStore.get('growthAlertGB') * GB;
  const alerts = [];
  // Crecimiento por aplicación (funciona con análisis rápido y profundo)
  const appSnaps = state.get('appSnapshots');
  const prevApps = appSnaps[appSnaps.length - 1];
  const curApps = Object.fromEntries(scan.appWaste.map((a) => [a.app, a.total]));
  if (prevApps) {
    for (const [name, size] of Object.entries(curApps)) {
      const before = prevApps.apps[name];
      if (before != null && size - before >= threshold) {
        const days = Math.max(1, Math.round((Date.now() - prevApps.date) / 86400000));
        alerts.push({ date: Date.now(), title: `${name} creció ${rec.fmt(size - before)} en ${days} día(s).`, why: `Pasó de ${rec.fmt(before)} a ${rec.fmt(size)} desde el análisis anterior.`, app: name, delta: size - before });
      }
    }
  }
  appSnaps.push({ date: Date.now(), apps: curApps });
  while (appSnaps.length > 200) appSnaps.shift();
  state.set('appSnapshots', appSnaps);
  // Crecimiento por carpeta (solo análisis profundo)
  if (scan.deep) {
    const folders = {};
    for (const t of Object.values(scan.deep.trees)) for (const c of t.children || []) { if (!c.other) { folders[c.path] = c.size; for (const g of c.children || []) if (!g.other) folders[g.path] = g.size; } }
    for (const g of scan.deep.giantFolders) folders[g.path] = g.size;
    const fsnaps = state.get('folderSnapshots');
    const prev = fsnaps[fsnaps.length - 1];
    if (prev) {
      for (const [p, size] of Object.entries(folders)) {
        const before = prev.folders[p];
        if (before != null && size - before >= threshold && !alerts.some((a) => p.toLowerCase().includes((a.app || '').toLowerCase()))) {
          alerts.push({ date: Date.now(), title: `La carpeta ${p} creció ${rec.fmt(size - before)}.`, why: `Pasó de ${rec.fmt(before)} a ${rec.fmt(size)} desde el último análisis profundo.`, path: p, delta: size - before });
        }
      }
    }
    fsnaps.push({ date: Date.now(), folders });
    while (fsnaps.length > 60) fsnaps.shift();
    state.set('folderSnapshots', fsnaps);
  }
  alerts.sort((a, b) => b.delta - a.delta);
  state.set('growthAlerts', alerts.slice(0, 8));
  if (alerts.length) notify('Crecimiento detectado', alerts[0].title);
}

function rebuildOps() {
  ops = lastScan ? rec.buildOpportunities(lastScan, { recycle }) : [];
}

function addHistory(entry) {
  const h = state.get('history');
  h.unshift({ date: Date.now(), ...entry });
  while (h.length > 500) h.pop();
  state.set('history', h);
}

function dashboardPayload() {
  const summary = rec.summarize(ops);
  const recs = rec.recommendations(ops, cachedDrives, lastScan, { growthAlerts: state.get('growthAlerts') });
  const goal = state.get('goal');
  return {
    drives: cachedDrives, summary, recommendations: recs, goal, goalPlan: goal ? rec.planGoal(ops, goal.target === 'max' ? 0 : Math.max(0, goal.target - goal.recovered)) : null,
    hasScan: !!lastScan, scanMeta: lastScan ? { mode: lastScan.mode, finishedAt: lastScan.finishedAt, startedAt: lastScan.startedAt, stats: lastScan.stats, cancelled: lastScan.cancelled } : null,
    categoryUsage: lastScan && lastScan.deep ? lastScan.deep.categoryUsage : null,
    trees: lastScan && lastScan.deep ? lastScan.deep.trees : null,
    oldFiles: lastScan && lastScan.deep ? lastScan.deep.oldFiles.slice(0, 50) : null,
    quarantine: { total: quarantine.total(), count: quarantine.entries.length },
    totals: state.get('totals'), recycle, settings: settingsStore.data, autoClean: settingsStore.get('autoClean'),
  };
}

// ---------- Análisis ----------
// Ejecuta un análisis. Devuelve una promesa que se resuelve al terminar.
async function runScan(mode, letters, silent = false) {
  if (worker) return { error: 'Ya hay un análisis en curso' };
  await refreshDrives();
  const drives = cachedDrives.filter((d) => (!letters || letters.includes(d.letter)) && d.type !== 'optical' && d.type !== 'network');
  const [installedApps, running, rb] = await Promise.all([sys.getInstalledApps(), sys.getRunningProcesses(), sys.getRecycleBinSize()]);
  recycle = rb;
  let resolveDone;
  const done = new Promise((r) => (resolveDone = r));
  worker = new Worker(path.join(__dirname, 'scanWorker.js'), {
    workerData: { mode, drives, settings: settingsStore.data, installedApps, running: [...running], helper: helperPath, quarantineDirs: quarantine.roots().concat(cachedDrives.map((d) => d.letter + '\\GlitterClean.Quarantine')) },
  });
  const finish = (res) => { if (!silent) send('scan:done', res); else send('scan:background', res); resolveDone(res); };
  worker.on('message', (m) => {
    if (m.type === 'progress') { if (!silent) send('scan:progress', m.progress); }
    else if (m.type === 'done') {
      lastScan = m.result;
      try { fs.writeFileSync(LAST_SCAN, JSON.stringify(lastScan)); } catch { /* */ }
      if (!lastScan.cancelled) recordGrowth(lastScan);
      rebuildOps();
      addHistory({ type: 'scan', mode, label: (silent ? 'Análisis automático' : mode === 'deep' ? 'Análisis profundo' : 'Análisis rápido') + (lastScan.cancelled ? ' (cancelado)' : ''), size: rec.summarize(ops).total, detail: `${lastScan.stats.files.toLocaleString('es')} archivos revisados en ${Math.round((lastScan.finishedAt - lastScan.startedAt) / 1000)} s` });
      const w = worker; worker = null; w.terminate();
      finish({ ok: true });
    } else if (m.type === 'error') { worker.terminate(); worker = null; finish({ ok: false, error: m.error }); }
  });
  worker.on('error', (err) => { worker = null; finish({ ok: false, error: String(err) }); });
  return { ok: true, done };
}
ipcMain.handle('scan:start', async (_e, { mode, letters }) => { const r = await runScan(mode, letters); return r.error ? r : { ok: true }; });
ipcMain.handle('scan:cancel', () => { if (worker) worker.postMessage('cancel'); return true; });

ipcMain.handle('dashboard:get', async () => { await refreshDrives(); return dashboardPayload(); });
ipcMain.handle('ops:get', () => ops.map((o) => ({ ...o, items: o.items.slice(0, 500), itemCount: o.items.length })));
ipcMain.handle('scan:get', () => lastScan ? { deep: lastScan.deep, appWaste: lastScan.appWaste, appFolders: lastScan.appFolders, residues: lastScan.residues, mode: lastScan.mode, finishedAt: lastScan.finishedAt } : null);

// ---------- Limpieza ----------
// selection: [{ key, paths?: [ruta...] }]  (si no hay paths se toman todos los elementos de la oportunidad)
// Elimina contenido regenerable en un worker (la interfaz nunca se congela).
let cleanWorker = null;
function runDeleteWorker(items, filter, onProgress) {
  return new Promise((resolve) => {
    const w = new Worker(path.join(__dirname, 'cleanWorker.js'), { workerData: { items: items.map((i) => ({ path: i.path, contentsOnly: !!i.contentsOnly })), filter } });
    cleanWorker = w;
    const doneItems = new Set();
    w.on('message', (m) => {
      if (m.type === 'progress') onProgress(m);
      else if (m.type === 'item' && m.done) doneItems.add(m.path.toLowerCase());
      else if (m.type === 'done') { cleanWorker = null; w.terminate(); resolve({ ...m, doneItems }); }
    });
    w.on('error', (err) => { cleanWorker = null; resolve({ freed: 0, files: 0, errors: [String(err)], doneItems }); });
  });
}
let cleanCancelled = false;
ipcMain.handle('clean:cancel', () => { cleanCancelled = true; if (cleanWorker) cleanWorker.postMessage('cancel'); return true; });

async function doClean(selection, auto = false) {
  const running = await sys.getRunningProcesses();
  const results = [];
  let freedTotal = 0, quarantinedTotal = 0, filesTotal = 0;
  cleanCancelled = false;
  const plan = selection.map((sel) => ops.find((o) => o.key === sel.key)).filter(Boolean);
  const steps = plan.map((o) => ({ key: o.key, name: o.name, app: o.app, action: o.action, category: o.category, size: o.size, status: 'pending' }));
  const totalBytes = steps.reduce((a, b) => a + b.size, 0) || 1;
  let doneBytes = 0;
  const emit = (extra = {}) => { if (!auto) send('clean:progress', { steps, freed: freedTotal, quarantined: quarantinedTotal, files: filesTotal, percent: Math.min(99, Math.round((doneBytes / totalBytes) * 100)), ...extra }); };
  emit();
  for (const sel of selection) {
    const op = ops.find((o) => o.key === sel.key);
    if (!op) continue;
    const step = steps.find((x) => x.key === op.key);
    if (cleanCancelled) { step.status = 'cancelled'; continue; }
    step.status = 'active'; emit({ current: '' });
    const r = { key: op.key, name: op.name, app: op.app, freed: 0, quarantined: 0, errors: [], skipped: null };
    const busy = (op.process || []).filter((p) => running.has(p.toLowerCase()));
    if (busy.length && op.action === 'delete') { r.skipped = `Cierra ${op.app} antes de limpiar (${busy.join(', ')} está en ejecución).`; results.push(r); step.status = 'skipped'; doneBytes += op.size; emit(); continue; }
    if (op.action === 'recycle') {
      await sys.emptyRecycleBin(); r.freed = op.size; recycle = await sys.getRecycleBinSize();
    } else if (op.action === 'tool') {
      execFile('cleanmgr.exe', ['/d', 'C'], { windowsHide: false }); r.skipped = 'Se abrió el Liberador de espacio de Windows para completar esta tarea.';
    } else if (op.action === 'info' || op.action === 'review') {
      r.skipped = 'Solo informativo: revisa estos archivos manualmente.';
    } else {
      const wanted = sel.paths ? new Set(sel.paths.map((p) => p.toLowerCase())) : null;
      const items = op.items.filter((it) => !wanted || wanted.has(it.path.toLowerCase()));
      const opBytes = items.reduce((a, b) => a + b.size, 0) || 1;
      const base = doneBytes;
      if (op.action === 'delete') {
        const ok = [];
        for (const it of items) { const reason = safetyCheck(it.path, { allowPersonal: false }); if (reason && !it.contentsOnly) r.errors.push(`${it.path}: ${reason}`); else ok.push(it); }
        const f0 = freedTotal, files0 = filesTotal;
        const res = await runDeleteWorker(ok, op.filter, (m) => { freedTotal = f0 + m.freed; filesTotal = files0 + m.files; doneBytes = base + Math.min(op.size, m.freed); emit({ current: m.current }); });
        r.freed = res.freed; freedTotal = f0; filesTotal = files0 + (res.files || 0);
        r.errors.push(...(res.errors || []));
        for (const it of ok) if (it.contentsOnly || res.doneItems.has(it.path.toLowerCase())) it.done = true;
      } else {
        let i = 0;
        for (const it of items) {
          if (cleanCancelled) break;
          try {
            quarantine.move(it.path, { size: it.size, label: op.name, category: op.category, allowPersonal: op.category === 'duplicate' || !!sel.confirmedPersonal });
            r.quarantined += it.size; it.done = true;
          } catch (err) { r.errors.push(`${it.path}: ${err.message}`); }
          doneBytes = base + (opBytes * ++i) / items.length * (op.size / opBytes);
          if (i % 5 === 0 || i === items.length) { emit({ current: it.path, quarantined: quarantinedTotal + r.quarantined }); await new Promise((res) => setImmediate(res)); }
        }
      }
      doneBytes = base + op.size;
      op.items = op.items.filter((it) => !it.done);
      if (lastScan) {
        // Mantener el último análisis coherente: quitar elementos ya procesados.
        const done = new Set(items.filter((i) => i.done).map((i) => i.path.toLowerCase()));
        const strip = (arr) => arr && arr.filter((x) => !done.has(x.path.toLowerCase()));
        for (const f of lastScan.findings) if (f.id === op.id) { f.items = strip(f.items); f.size = f.items.reduce((a, b) => a + b.size, 0); }
        lastScan.residues = strip(lastScan.residues);
        if (lastScan.downloads) { lastScan.downloads.installers = strip(lastScan.downloads.installers); lastScan.downloads.oldDownloads = strip(lastScan.downloads.oldDownloads); }
        if (lastScan.deep) {
          for (const k of ['devDirs', 'strayInstallers', 'backups', 'oldFiles', 'bigFiles']) lastScan.deep[k] = strip(lastScan.deep[k]);
          lastScan.deep.duplicates = lastScan.deep.duplicates.map((g) => ({ ...g, files: g.files.filter((f) => !done.has(f.path.toLowerCase())) })).filter((g) => g.files.length > 1);
        }
      }
    }
    freedTotal += r.freed; quarantinedTotal += r.quarantined;
    step.status = r.skipped ? 'skipped' : cleanCancelled ? 'cancelled' : r.errors.length && !r.freed && !r.quarantined ? 'error' : 'done';
    step.freed = r.freed; step.quarantined = r.quarantined; step.errors = r.errors.length;
    emit();
    results.push(r);
    if (r.freed || r.quarantined) addHistory({ type: r.quarantined ? 'quarantine' : 'clean', label: op.name, size: r.freed + r.quarantined, detail: r.quarantined ? 'Movido a cuarentena (reversible)' : 'Eliminado (contenido regenerable)' });
  }
  if (lastScan) fs.promises.writeFile(LAST_SCAN, JSON.stringify(lastScan)).catch(() => {});
  rebuildOps();
  const totals = state.get('totals');
  totals.freed += freedTotal; totals.quarantined += quarantinedTotal;
  state.set('totals', totals);
  const goal = state.get('goal');
  if (goal) { goal.recovered += freedTotal + quarantinedTotal; state.set('goal', goal); }
  await refreshDrives();
  void auto;
  return { results, freed: freedTotal, quarantined: quarantinedTotal, files: filesTotal, cancelled: cleanCancelled };
}
ipcMain.handle('clean:run', (_e, { selection }) => doClean(selection));

// Acciones manuales sobre una ruta (Analizador, Archivos grandes, Fotos)
ipcMain.handle('path:quarantine', async (_e, { paths, confirmedPersonal }) => {
  const out = { ok: 0, size: 0, errors: [] };
  for (const p of paths) {
    try { const e = quarantine.move(p, { label: 'Selección manual', category: 'manual', allowPersonal: !!confirmedPersonal }); out.ok++; out.size += e.size; }
    catch (err) { out.errors.push(`${p}: ${err.message}`); }
  }
  if (out.size) {
    addHistory({ type: 'quarantine', label: `${out.ok} elemento(s) seleccionados manualmente`, size: out.size, detail: 'Movido a cuarentena (reversible)' });
    const goal = state.get('goal'); if (goal) { goal.recovered += out.size; state.set('goal', goal); }
    const t = state.get('totals'); t.quarantined += out.size; state.set('totals', t);
  }
  return out;
});
ipcMain.handle('path:trash', async (_e, { paths }) => {
  const out = { ok: 0, errors: [] };
  for (const p of paths) {
    const reason = safetyCheck(p, { allowPersonal: true });
    if (reason) { out.errors.push(`${p}: ${reason}`); continue; }
    try { await shell.trashItem(p); out.ok++; } catch (err) { out.errors.push(`${p}: ${err.message}`); }
  }
  if (out.ok) addHistory({ type: 'trash', label: `${out.ok} elemento(s) enviados a la Papelera`, size: 0, detail: 'Recuperable desde la Papelera de reciclaje' });
  return out;
});
ipcMain.handle('path:reveal', (_e, p) => { if (fs.existsSync(p)) shell.showItemInFolder(p); else shell.openPath(path.dirname(p)); return true; });
ipcMain.handle('path:open', (_e, p) => shell.openPath(p));

// ---------- Cuarentena ----------
ipcMain.handle('quarantine:list', () => quarantine.entries.slice().sort((a, b) => b.date - a.date));
ipcMain.handle('quarantine:restore', (_e, ids) => {
  const out = { ok: 0, errors: [] };
  for (const id of ids) { try { const e = quarantine.restore(id); out.ok++; addHistory({ type: 'restore', label: 'Restaurado: ' + path.basename(e.original), size: e.size, detail: e.original }); } catch (err) { out.errors.push(err.message); } }
  return out;
});
ipcMain.handle('quarantine:purge', (_e, ids) => {
  let freed = 0;
  for (const id of ids) { try { freed += quarantine.purge(id); } catch { /* */ } }
  if (freed) { addHistory({ type: 'purge', label: `Cuarentena vaciada (${ids.length} elementos)`, size: freed, detail: 'Eliminación definitiva' }); const t = state.get('totals'); t.freed += freed; t.quarantined = Math.max(0, t.quarantined - freed); state.set('totals', t); }
  return { freed };
});

// ---------- Objetivos ----------
ipcMain.handle('goal:set', (_e, target) => {
  state.set('goal', target == null ? null : { target, recovered: 0, createdAt: Date.now() });
  return dashboardPayload();
});

// ---------- Otros ----------
ipcMain.handle('apps:list', async () => {
  const apps = await sys.getInstalledApps();
  const waste = lastScan ? lastScan.appWaste : [];
  return { apps, waste };
});
// Iconos reales de los programas (DisplayIcon del registro o el .exe de su carpeta).
const iconCache = new Map();
function iconSource(a) {
  const ok = (p) => p && /\.(exe|ico|dll)$/i.test(p) && fs.existsSync(p);
  if (ok(a.icon)) return a.icon;
  if (a.location && fs.existsSync(a.location)) {
    try {
      const exes = fs.readdirSync(a.location).filter((f) => /\.exe$/i.test(f) && !/unins|setup|update|crash|helper|install/i.test(f));
      const words = (a.name || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
      const best = exes.find((f) => words.some((w) => f.toLowerCase().includes(w))) || exes[0];
      if (best) return path.join(a.location, best);
    } catch { /* sin acceso */ }
  }
  return null;
}
ipcMain.handle('apps:icons', async (_e, list) => {
  const out = {};
  for (const a of list) {
    const src = iconSource(a);
    if (!src) continue;
    if (!iconCache.has(src)) {
      try { const img = await app.getFileIcon(src, { size: 'large' }); iconCache.set(src, img.isEmpty() ? null : img.toDataURL()); } catch { iconCache.set(src, null); }
    }
    if (iconCache.get(src)) out[a.name] = iconCache.get(src);
  }
  return out;
});
ipcMain.handle('startup:list', () => sys.getStartupItems());
ipcMain.handle('history:get', () => ({ history: state.get('history'), driveSnapshots: state.get('driveSnapshots'), alerts: state.get('growthAlerts'), totals: state.get('totals'), appSnapshots: state.get('appSnapshots').slice(-30) }));
ipcMain.handle('settings:get', () => settingsStore.data);
ipcMain.handle('settings:set', (_e, data) => { Object.assign(settingsStore.data, data); settingsStore.save(); return settingsStore.data; });
ipcMain.handle('dialog:folder', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
ipcMain.handle('photos:scan', async (_e, root) => {
  const { findSimilar } = require('./photos');
  return findSimilar(root, (p) => send('photos:progress', p));
});
ipcMain.handle('tools:run', async (_e, tool) => {
  switch (tool) {
    case 'cleanmgr': execFile('cleanmgr.exe', [], { windowsHide: false }); return true;
    case 'storagesense': shell.openExternal('ms-settings:storagesense'); return true;
    case 'apps-settings': shell.openExternal('ms-settings:appsfeatures'); return true;
    case 'startup-settings': shell.openExternal('ms-settings:startupapps'); return true;
    case 'taskmgr': execFile('taskmgr.exe', ['/0', '/startup'], { windowsHide: false }); return true;
    case 'recycle-size': recycle = await sys.getRecycleBinSize(); rebuildOps(); return recycle;
    case 'empty-recycle': { const before = (await sys.getRecycleBinSize()).size; await sys.emptyRecycleBin(); recycle = await sys.getRecycleBinSize(); rebuildOps(); if (before) addHistory({ type: 'clean', label: 'Papelera de reciclaje vaciada', size: before, detail: 'Eliminación definitiva' }); return recycle; }
    case 'hibernation': return sys.hibernationInfo();
    case 'open-quarantine': fs.mkdirSync(path.join(DATA, 'Quarantine'), { recursive: true }); shell.openPath(path.join(DATA, 'Quarantine')); return true;
    case 'admin': {
      const exe = process.execPath;
      const args = app.isPackaged ? '' : `'${app.getAppPath()}'`;
      execFile('powershell.exe', ['-NoProfile', '-Command', `Start-Process -FilePath '${exe}' ${args ? '-ArgumentList ' + args : ''} -Verb RunAs`], { windowsHide: true }, (err) => { if (!err) app.quit(); });
      return true;
    }
    case 'is-admin': return new Promise((res) => execFile('net.exe', ['session'], { windowsHide: true }, (err) => res(!err)));
    default: return false;
  }
});
// ---------- Automatización ----------
ipcMain.handle('auto:info', () => ({ autoClean: settingsStore.get('autoClean'), background: settingsStore.get('background'), openAtLogin: settingsStore.get('openAtLogin') }));
ipcMain.handle('auto:settings', (_e, data) => {
  if (data.autoClean) settingsStore.data.autoClean = { ...settingsStore.data.autoClean, ...data.autoClean };
  if (data.background != null) { settingsStore.data.background = !!data.background; updateTray(); }
  if (data.openAtLogin != null) {
    settingsStore.data.openAtLogin = !!data.openAtLogin;
    app.setLoginItemSettings({ openAtLogin: !!data.openAtLogin, path: process.execPath, args: (app.isPackaged ? [] : [app.getAppPath()]).concat('--hidden') });
  }
  settingsStore.save();
  return { autoClean: settingsStore.get('autoClean'), background: settingsStore.get('background'), openAtLogin: settingsStore.get('openAtLogin') };
});
ipcMain.handle('auto:run', () => autoCleanNow(true));
ipcMain.handle('path:move', async (_e, { paths, drive }) => {
  await refreshDrives();
  const d = cachedDrives.find((x) => x.letter === drive);
  if (!d) return { ok: 0, size: 0, errors: ['Unidad no encontrada'] };
  const r = await extras.moveToDrive(paths, drive, d.free);
  if (r.ok) {
    addHistory({ type: 'move', label: `${r.ok} elemento(s) movidos a ${drive}`, size: r.size, detail: r.moved.slice(0, 3).map((m) => m.to).join(' · ') });
    const t = state.get('totals'); t.freed += r.size; state.set('totals', t);
    const goal = state.get('goal'); if (goal) { goal.recovered += r.size; state.set('goal', goal); }
    if (lastScan && lastScan.deep) { const done = new Set(r.moved.map((m) => m.from.toLowerCase())); for (const k of ['bigFiles', 'oldFiles', 'giantFolders', 'devDirs']) lastScan.deep[k] = lastScan.deep[k].filter((x) => !done.has(x.path.toLowerCase())); try { fs.writeFileSync(LAST_SCAN, JSON.stringify(lastScan)); } catch { /* */ } }
  }
  await refreshDrives();
  return r;
});
ipcMain.handle('report:export', async () => {
  requirePro();
  await refreshDrives();
  const html = extras.reportHtml({ dash: dashboardPayload(), ops, fmt: rec.fmt, user: sys.userInfo(), scan: lastScan });
  const def = path.join(app.getPath('documents'), `Informe GlitterClean ${new Date().toISOString().slice(0, 10)}.html`);
  const r = await dialog.showSaveDialog(win, { defaultPath: def, filters: [{ name: 'Página web', extensions: ['html'] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, html, 'utf8');
  shell.openPath(r.filePath);
  return r.filePath;
});

// Limpieza automática programada (solo riesgo bajo y contenido regenerable; nunca cuarentena ni archivos personales).
let autoRunning = false;
async function autoCleanNow(manual = false) {
  if (autoRunning || worker) return { error: 'Ya hay una tarea en curso' };
  autoRunning = true;
  try {
    const r = await runScan('quick', null, true);
    if (r.error) return r;
    await r.done;
    const selection = ops.filter((o) => o.risk === 'low' && o.action === 'delete' && o.size > 0).map((o) => ({ key: o.key }));
    const res = selection.length ? await doClean(selection, true) : { freed: 0, results: [] };
    const ac = settingsStore.get('autoClean'); ac.lastRun = Date.now(); settingsStore.save();
    addHistory({ type: 'clean', label: manual ? 'Limpieza automática (ejecutada manualmente)' : 'Limpieza automática programada', size: res.freed, detail: `${selection.length} categorías de riesgo bajo` });
    const skipped = res.results.filter((x) => x.skipped).length;
    notify('Limpieza automática completada', `Se liberaron ${rec.fmt(res.freed)}${skipped ? ` · ${skipped} omitidas (aplicaciones abiertas)` : ''}.`);
    send('scan:done', { ok: true, auto: true });
    return { ok: true, freed: res.freed };
  } finally { autoRunning = false; }
}
function checkSchedule() {
  const ac = settingsStore.get('autoClean');
  if (!ac || !ac.enabled) return;
  if (Date.now() - (ac.lastRun || 0) >= ac.intervalDays * 86400000) autoCleanNow().catch(() => {});
}
function updateTray() {
  const want = settingsStore.get('background');
  if (!want) { if (tray) { tray.destroy(); tray = null; } return; }
  if (tray) return;
  tray = new Tray(nativeImage.createFromPath(path.join(ASSETS, 'tray.png')));
  tray.setToolTip('GlitterClean · monitoreo activo');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir GlitterClean', click: showWindow },
    { label: 'Limpieza segura ahora', click: () => autoCleanNow(true) },
    { type: 'separator' },
    { label: 'Salir', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', showWindow);
}

ipcMain.handle('app:info', () => ({ version: app.getVersion(), user: sys.userInfo(), dataDir: DATA }));
ipcMain.on('win:min', () => win.minimize());
ipcMain.on('win:max', () => (win.isMaximized() ? win.unmaximize() : win.maximize()));
ipcMain.on('win:close', () => win.close());

app.whenReady().then(async () => {
  // Purga automática de la cuarentena según retención configurada.
  try {
    const freed = quarantine.purgeOlderThan(settingsStore.get('quarantineRetentionDays'));
    if (freed) addHistory({ type: 'purge', label: 'Purga automática de cuarentena', size: freed, detail: `Elementos con más de ${settingsStore.get('quarantineRetentionDays')} días` });
  } catch { /* */ }
  ensureHelper();
  ensureShortcut();
  rebuildOps();
  createWindow();
  updateTray();
  setTimeout(checkSchedule, 60 * 1000);
  setInterval(checkSchedule, 30 * 60 * 1000);
  refreshDrives();
  setInterval(refreshDrives, 30 * 60 * 1000);
  sys.getRecycleBinSize().then((r) => { recycle = r; rebuildOps(); });
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (settingsStore.get('background') && !quitting) return; if (worker) worker.terminate(); app.quit(); });
void nativeImage;
