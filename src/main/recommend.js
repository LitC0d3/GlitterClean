// Massive Space Recovery + Smart Recommendations: convierte el resultado del análisis en oportunidades
// ordenadas, sin contar dos veces los mismos archivos.
const path = require('path');

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const RISK_ORDER = { low: 0, medium: 1, high: 2 };
const fmt = (b) => (b >= GB ? (b / GB).toFixed(1) + ' GB' : b >= MB ? Math.round(b / MB) + ' MB' : Math.round(b / 1024) + ' KB');

const CATEGORY_LABEL = {
  temp: 'Archivos temporales', cache: 'Cachés de aplicaciones', update: 'Actualizaciones de Windows', logs: 'Registros y volcados',
  dev: 'Archivos de desarrollo', installer: 'Instaladores antiguos', downloads: 'Descargas antiguas', duplicate: 'Archivos duplicados',
  residue: 'Residuos de programas', backup: 'Copias de seguridad olvidadas', old: 'Archivos antiguos grandes', recycle: 'Papelera de reciclaje',
};

function buildOpportunities(scan, extras = {}) {
  const ops = [];
  for (const f of scan.findings) {
    ops.push({ ...f, key: 'rule:' + f.id, source: 'rule' });
  }
  const dl = scan.downloads || {};
  if (dl.installers && dl.installers.length) {
    ops.push(mk('installers-downloads', 'Instaladores antiguos en Descargas', 'Descargas', 'installer', 'medium', 80, 'quarantine', dl.installers,
      'Instaladores (.exe, .msi, .iso) con más de 30 días en tu carpeta Descargas. Normalmente ya no se necesitan una vez instalado el programa.'));
  }
  if (dl.oldDownloads && dl.oldDownloads.length) {
    ops.push(mk('old-downloads', 'Descargas antiguas', 'Descargas', 'downloads', 'medium', 55, 'quarantine', dl.oldDownloads,
      'Archivos y carpetas en Descargas sin modificar desde hace más de 30 días. Revisa la lista: pueden contener documentos que quieras conservar.'));
  }
  if (scan.residues && scan.residues.length) {
    ops.push(mk('residues', 'Posibles residuos de programas desinstalados', 'Varias', 'residue', 'medium', 60, 'quarantine', scan.residues,
      'Carpetas en AppData, ProgramData o Program Files que no coinciden con ningún programa instalado y no se han modificado en 90+ días. Se mueven a cuarentena para poder restaurarlas.'));
  }
  const d = scan.deep;
  if (d) {
    if (d.devDirs.length) ops.push(mk('dev-dirs', 'Carpetas de desarrollo regenerables', 'Proyectos de desarrollo', 'dev', 'medium', 75, 'quarantine', d.devDirs,
      'node_modules, __pycache__, .next y similares. Se regeneran con el gestor de paquetes del proyecto (npm install, pip, etc.).'));
    if (d.strayInstallers.length) ops.push(mk('installers-other', 'Instaladores antiguos en otras carpetas', 'Varias', 'installer', 'medium', 70, 'quarantine', d.strayInstallers,
      'Instaladores guardados en carpetas de descargas o instaladores de otras unidades, con más de 30 días.'));
    if (d.backups.length) ops.push(mk('backups', 'Copias de seguridad y archivos .bak olvidados', 'Varias', 'backup', 'medium', 50, 'quarantine', d.backups,
      'Archivos .bak, .old, .tmp o volcados grandes fuera de carpetas del sistema. Verifica que no sean tu única copia antes de eliminarlos.'));
    if (d.duplicates.length) {
      const items = [];
      for (const g of d.duplicates) for (const f of g.files.slice(1)) items.push({ path: f.path, type: 'file', size: g.size, files: 1, mtime: f.mtime, dupOf: g.files[0].path });
      ops.push(mk('duplicates', 'Archivos duplicados', 'Varias', 'duplicate', 'medium', 90, 'quarantine', items,
        'Copias idénticas (verificadas por contenido con hash MD5). Se conserva la copia más antigua de cada grupo; las demás pasan a cuarentena.'));
    }
    if (d.oldFiles.length) ops.push(mk('old-files', 'Archivos grandes sin modificar en mucho tiempo', 'Varias', 'old', 'high', 35, 'review', d.oldFiles.map((f) => ({ ...f, type: 'file', files: 1 })),
      'Archivos grandes sin cambios en meses. Que sea antiguo NO significa que sea inútil: GlitterClean nunca los elimina automáticamente, solo te ayuda a revisarlos.'));
  }
  if (extras.recycle && extras.recycle.size > 50 * MB) {
    ops.push({ key: 'recycle', id: 'recycle', name: 'Papelera de reciclaje', app: 'Windows', category: 'recycle', risk: 'low', confidence: 95, action: 'recycle',
      why: `La papelera contiene ${extras.recycle.count} elementos que siguen ocupando espacio hasta vaciarla.`, items: [], size: extras.recycle.size, files: extras.recycle.count, process: [] });
  }
  // Puntuación: seguridad primero, luego tamaño.
  for (const o of ops) {
    o.label = CATEGORY_LABEL[o.category] || o.category;
    o.drive = o.items[0] ? o.items[0].path.slice(0, 2).toUpperCase() : 'C:';
    o.score = (2 - RISK_ORDER[o.risk]) * 1000 + o.confidence * 2 + Math.min(500, o.size / GB * 20);
    o.items.sort((a, b) => b.size - a.size);
  }
  ops.sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || b.size - a.size);
  return ops;
}

function mk(id, name, app, category, risk, confidence, action, items, why) {
  return { key: 'gen:' + id, id, name, app, category, risk, confidence, action, why, items, size: items.reduce((a, b) => a + b.size, 0),
    files: items.reduce((a, b) => a + (b.files || 1), 0), process: [], source: 'generated' };
}

// Suma de espacio recuperable sin contar dos veces: si una ruta ya está cubierta por una carpeta incluida, se omite.
function uniqueTotal(ops, filterFn = () => true) {
  const included = new Set();
  const all = [];
  let total = 0;
  for (const o of ops) {
    if (!filterFn(o)) continue;
    if (o.category === 'recycle') { total += o.size; continue; }
    for (const it of o.items) all.push(it);
  }
  all.sort((a, b) => a.path.length - b.path.length);
  for (const it of all) {
    const lp = it.path.toLowerCase();
    if (included.has(lp)) continue;
    let p = lp, covered = false;
    while (true) {
      const parent = path.dirname(p);
      if (parent === p) break;
      if (included.has(parent)) { covered = true; break; }
      p = parent;
    }
    if (covered) continue;
    included.add(lp);
    total += it.size;
  }
  return total;
}

const actionable = (o) => o.action !== 'review' && o.action !== 'info';

function summarize(ops) {
  const byCat = {};
  for (const o of ops) {
    if (!actionable(o)) continue;
    byCat[o.category] = (byCat[o.category] || 0) + o.size;
  }
  return {
    total: uniqueTotal(ops, actionable),
    safe: uniqueTotal(ops, (o) => actionable(o) && o.risk === 'low'),
    review: uniqueTotal(ops, (o) => o.action === 'review'),
    byCategory: Object.entries(byCat).map(([k, v]) => ({ category: k, label: CATEGORY_LABEL[k] || k, size: v })).sort((a, b) => b.size - a.size),
  };
}

// Smart Recommendations: textos comprensibles con justificación, confianza, riesgo y acción.
function recommendations(ops, drives, scan, history) {
  const recs = [];
  for (const d of drives) {
    const pct = Math.round((d.used / d.total) * 100);
    if (pct >= 90) recs.push({ level: 'danger', title: `Tu disco ${d.letter} está utilizando el ${pct}% de su capacidad.`, why: `Quedan solo ${fmt(d.free)} libres. Windows necesita espacio libre para actualizaciones, memoria virtual y archivos temporales.`, confidence: 100, risk: 'none', action: 'Revisa primero las oportunidades seguras de esta unidad.', target: d.letter });
    else if (pct >= 80) recs.push({ level: 'warn', title: `El disco ${d.letter} está al ${pct}% de su capacidad.`, why: `Tienes ${fmt(d.free)} libres. Por encima del 85-90% el rendimiento y las actualizaciones pueden verse afectados.`, confidence: 100, risk: 'none', action: 'Planifica una limpieza o mueve archivos grandes a otra unidad.', target: d.letter });
  }
  const s = summarize(ops);
  if (s.total > 0) recs.push({ level: 'info', title: `Detectamos ${fmt(s.total)} de archivos que puedes revisar.`, why: `De ellos, ${fmt(s.safe)} son de riesgo bajo (cachés y temporales que se regeneran solos).`, confidence: 90, risk: 'low', action: 'Empieza por "Limpieza Inteligente" para liberar lo más seguro.', target: 'clean' });
  const caches = ops.filter((o) => o.category === 'cache').reduce((a, b) => a + b.size, 0);
  if (caches > 500 * MB) recs.push({ level: 'info', title: `Detectamos ${fmt(caches)} de cachés que puedes revisar.`, why: 'Navegadores y aplicaciones guardan copias temporales que crecen durante meses.', confidence: 90, risk: 'low', action: 'Limpiar cachés (cierra las aplicaciones antes).', target: 'clean' });
  for (const o of ops.filter((o) => o.category === 'cache' && o.size > 2 * GB).slice(0, 3)) {
    recs.push({ level: 'info', title: `${o.app} mantiene ${fmt(o.size)} de caché.`, why: o.why, confidence: o.confidence, risk: o.risk, action: 'Eliminar caché', target: o.key });
  }
  const inst = ops.filter((o) => o.category === 'installer').reduce((a, b) => a + b.size, 0);
  if (inst > 500 * MB) recs.push({ level: 'info', title: `Se encontraron ${fmt(inst)} de instaladores antiguos.`, why: 'Programas que ya instalaste siguen guardando su instalador.', confidence: 80, risk: 'medium', action: 'Revisar y mover a cuarentena.', target: 'clean' });
  const dl = ops.find((o) => o.id === 'old-downloads');
  if (dl && dl.size > GB) recs.push({ level: 'info', title: `Tu carpeta Descargas contiene ${fmt(dl.size + inst)} de archivos antiguos.`, why: 'Archivos con más de 30 días sin modificar.', confidence: 55, risk: 'medium', action: 'Revisa la lista: pueden incluir documentos importantes.', target: dl.key });
  const res = ops.find((o) => o.id === 'residues');
  if (res && res.size > 200 * MB) recs.push({ level: 'info', title: `Hay ${fmt(res.size)} de posibles residuos de programas desinstalados.`, why: `${res.items.length} carpetas no coinciden con ningún programa instalado y no se usan desde hace 90+ días.`, confidence: 60, risk: 'medium', action: 'Revisar y mover a cuarentena (reversible).', target: res.key });
  const dup = ops.find((o) => o.id === 'duplicates');
  if (dup && dup.size > 200 * MB) recs.push({ level: 'info', title: `Detectamos ${fmt(dup.size)} de archivos duplicados.`, why: 'Copias idénticas verificadas por contenido.', confidence: 90, risk: 'medium', action: 'Revisar duplicados.', target: 'duplicates' });
  const dev = ops.find((o) => o.id === 'dev-dirs');
  if (dev && dev.size > GB) recs.push({ level: 'info', title: `Tus proyectos de desarrollo ocupan ${fmt(dev.size)} en dependencias regenerables.`, why: 'node_modules y cachés de compilación de proyectos.', confidence: 75, risk: 'medium', action: 'Revisar proyectos inactivos.', target: dev.key });
  const winold = ops.find((o) => o.id === 'win-old');
  if (winold) recs.push({ level: 'info', title: `Windows.old ocupa ${fmt(winold.size)}.`, why: winold.why, confidence: 80, risk: 'medium', action: 'Abrir Liberador de espacio de Windows (Herramientas).', target: 'tools' });
  if (scan && scan.deep && scan.deep.giantFolders.length) {
    const g = scan.deep.giantFolders.find((f) => !/\\windows(\\|$)|\\program files/i.test(f.path));
    if (g) recs.push({ level: 'info', title: `La carpeta "${path.basename(g.path)}" ocupa ${fmt(g.size)}.`, why: `Ubicación: ${g.path}. Es una de las carpetas más grandes de tus discos.`, confidence: 100, risk: 'none', action: 'Revisar en el Analizador de Almacenamiento.', target: 'analyzer' });
  }
  for (const a of (history && history.growthAlerts) || []) recs.push({ level: 'warn', title: a.title, why: a.why, confidence: 85, risk: 'none', action: 'Revisa la carpeta en el Historial.', target: 'history' });
  return recs;
}

// Storage Optimization Goals: oportunidades más seguras primero hasta alcanzar el objetivo.
function planGoal(ops, targetBytes) {
  const candidates = ops.filter((o) => actionable(o) && o.size > 0)
    .sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || b.confidence - a.confidence || b.size - a.size);
  const chosen = [];
  for (const o of candidates) {
    const before = uniqueTotal(chosen);
    if (targetBytes && before >= targetBytes) break;
    const after = uniqueTotal([...chosen, o]);
    if (after > before) chosen.push(o);
  }
  return { steps: chosen.map((o) => ({ key: o.key, name: o.name, risk: o.risk, size: o.size, category: o.category })), total: uniqueTotal(chosen) };
}

module.exports = { buildOpportunities, summarize, recommendations, planGoal, uniqueTotal, fmt, CATEGORY_LABEL };
