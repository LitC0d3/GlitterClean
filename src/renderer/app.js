// GlitterClean — interfaz
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const GB = 1024 ** 3, MB = 1024 ** 2;
function fmt(b) { if (b == null || isNaN(b)) return '—'; if (b >= 1024 * GB) return (b / 1024 / GB).toFixed(2) + ' TB'; if (b >= GB) return (b / GB).toFixed(1) + ' GB'; if (b >= MB) return Math.round(b / MB) + ' MB'; return Math.max(0, Math.round(b / 1024)) + ' KB'; }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function ago(ms) {
  if (!ms) return '—';
  const d = (Date.now() - ms) / 86400000;
  if (d < 1) return 'Hoy'; if (d < 2) return 'Ayer'; if (d < 30) return `Hace ${Math.floor(d)} días`;
  if (d < 365) { const m = Math.floor(d / 30); return `Hace ${m} ${m === 1 ? 'mes' : 'meses'}`; }
  const y = Math.floor(d / 365); return `Hace ${y} ${y === 1 ? 'año' : 'años'}`;
}
const dateTime = (ms) => new Date(ms).toLocaleString('es', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const RISK = { low: 'Riesgo bajo', medium: 'Revisar', high: 'Riesgo alto', none: 'Informativo' };
const ACTION = { delete: 'Eliminar contenido regenerable', quarantine: 'Mover a cuarentena', review: 'Revisión manual', info: 'Solo informativo', tool: 'Herramienta de Windows', recycle: 'Vaciar papelera' };
const CAT_ICON = { temp: ['clock', '#facc15'], cache: ['box', '#a78bfa'], update: ['download', '#38bdf8'], logs: ['file', '#94a3b8'], dev: ['code', '#34d399'], installer: ['download', '#38bdf8'], downloads: ['download', '#34d399'], duplicate: ['duplicates', '#f472b6'], residue: ['trash', '#fb923c'], backup: ['restore', '#facc15'], old: ['history', '#94a3b8'], recycle: ['trash', '#f43f5e'] };

const S = {
  appIcons: {}, view: 'dashboard', dash: null, ops: null, scan: null, info: null, cleanSel: new Map(), cleanFilter: 'all', cleanSort: 'risk', open: new Set(), analyzerDrive: null, analyzerPath: [], largeTab: 'files', dupKeep: new Map(), dupSel: new Set(), photoRoot: null, photos: null, qSel: new Set(), scanning: false };

const NAV = [
  ['dashboard', 'Dashboard', 'dashboard'],
  ['analyzer', 'Analizador de Almacenamiento', 'analyzer'],
  ['clean', 'Limpieza Inteligente', 'clean'],
  ['goals', 'Objetivos de Espacio', 'goal', 'Nuevo'],
  ['duplicates', 'Archivos Duplicados', 'duplicates'],
  ['apps', 'Aplicaciones', 'apps'],
  ['large', 'Archivos Grandes', 'large'],
  ['photos', 'Fotos Similares', 'photos'],
  ['tools', 'Herramientas', 'tools'],
  ['startup', 'Administrar Inicio', 'startup'],
  ['quarantine', 'Cuarentena', 'quarantine'],
  ['auto', 'Automatización', 'bolt'],
  ['history', 'Historial y Monitoreo', 'history'],
  ['settings', 'Configuración', 'settings'],
];

// ---------- Utilidades de UI ----------
function toast(msg, ms = 4200) {
  const t = document.createElement('div');
  t.className = 'toast'; t.innerHTML = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
function modal(html, buttons = [{ label: 'Cerrar', value: null }]) {
  return new Promise((resolve) => {
    const o = document.createElement('div');
    o.className = 'overlay';
    o.innerHTML = `<div class="modal">${html}<div class="foot">${buttons.map((b, i) => `<button class="btn ${b.cls || 'ghost'}" data-i="${i}">${b.label}</button>`).join('')}</div></div>`;
    $('#layer').appendChild(o);
    o.addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (b) { o.remove(); resolve(buttons[+b.dataset.i].value); }
      else if (e.target === o && buttons.length === 1) { o.remove(); resolve(null); }
    });
  });
}
const confirmBox = (title, body, okLabel = 'Continuar', cls = 'primary') => modal(`<h2>${title}</h2><div class="muted" style="line-height:1.55">${body}</div>`, [{ label: 'Cancelar', value: false }, { label: okLabel, value: true, cls }]);
function riskTag(r) { return `<span class="risk ${r}">${RISK[r] || r}</span>`; }
function emptyState(title, text, withScan = true, deep = false) {
  return `<div class="card empty">${icon('scan')}<h3>${title}</h3><p>${text}</p>${withScan ? `<div class="row" style="justify-content:center;margin-top:16px;gap:10px"><button class="btn primary" data-scan="${deep ? 'deep' : 'quick'}">${icon('scan')} ${deep ? 'Iniciar análisis profundo' : 'Iniciar análisis'}</button></div>` : ''}</div>`;
}
function initials(name) { const w = String(name || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); }

function resultsHtml(res) {
  const done = res.results.filter((r) => r.freed || r.quarantined);
  const skipped = res.results.filter((r) => r.skipped);
  const none = res.results.filter((r) => !r.freed && !r.quarantined && !r.skipped);
  const row = (r) => {
    const st = r.skipped ? ['warn', 'orange'] : r.freed || r.quarantined ? ['check', 'green'] : ['info', 'dim'];
    return `<div class="res-row"><span class="res-ic ${st[1]}">${icon(st[0])}</span><div class="res-main"><div class="res-name">${esc(r.name)}</div>
      ${r.skipped ? `<div class="res-note orange">${esc(r.skipped)}</div>` : ''}
      ${r.errors.length ? `<details class="res-note"><summary class="dim">${r.errors.length} elemento(s) omitidos: en uso por otro programa o sin permisos</summary><div class="res-errs">${r.errors.slice(0, 20).map((e) => `<div>${esc(e)}</div>`).join('')}</div></details>` : ''}
      ${!r.freed && !r.quarantined && !r.skipped && !r.errors.length ? '<div class="res-note dim">Sin cambios</div>' : ''}</div>
      <div class="res-val">${r.freed ? `<b class="green">${fmt(r.freed)}</b><span class="dim small">liberados</span>` : ''}${r.quarantined ? `<b class="violet">${fmt(r.quarantined)}</b><span class="dim small">en cuarentena</span>` : ''}</div></div>`;
  };
  const group = (title, list) => list.length ? `<div class="res-group">${title} <span class="dim">${list.length}</span></div>${list.map(row).join('')}` : '';
  return `<div class="res-head"><span class="res-badge">${icon('check')}</span><div><h2 style="margin:0">${res.cancelled ? 'Limpieza cancelada' : 'Limpieza completada'}</h2><div class="muted small">${(res.files || 0).toLocaleString('es')} archivos procesados${res.elapsed ? ' en ' + res.elapsed : ''}</div></div></div>
    <div class="stats res-stats"><div class="stat"><div class="l">Espacio liberado</div><div class="v green">${fmt(res.freed)}</div></div><div class="stat"><div class="l">En cuarentena (reversible)</div><div class="v violet">${fmt(res.quarantined)}</div></div><div class="stat"><div class="l">Omitidas</div><div class="v ${skipped.length ? 'orange' : ''}">${skipped.length}</div></div></div>
    ${skipped.some((r) => /Cierra/.test(r.skipped)) ? `<div class="hint warn small">${icon('info')}<div>Algunas cachés se omitieron porque su aplicación estaba abierta. Ciérrala y vuelve a limpiar para liberar ese espacio.</div></div>` : ''}
    ${res.quarantined ? `<div class="hint small" style="margin-top:10px">${icon('shield')}<div>Lo que está en cuarentena se puede restaurar. El espacio se libera al vaciar la cuarentena o automáticamente tras el período de retención.</div></div>` : ''}
    <div class="res-list">${group('Completadas', done)}${group('Omitidas', skipped)}${group('Sin cambios', none)}</div>`;
}

// Recuadro de progreso de limpieza en vivo; al terminar se convierte en el resumen.
async function cleanWithProgress(selection, api = gc) {
  const o = document.createElement('div');
  o.className = 'overlay';
  o.innerHTML = `<div class="modal clean-modal"><div id="cp-body"><div class="cp-head"><div class="cp-ring">${Charts.ring(0, { size: 84, stroke: 7 })}<span id="cp-pct">0%</span></div><div class="grow" style="min-width:0"><h2 style="margin:0">Recuperando espacio</h2><div class="muted small ellipsis" id="cp-step">Preparando…</div></div><span class="dim small" id="cp-time">0:00</span></div>
    <div class="progress" style="margin:18px 0 16px"><i id="cp-bar" style="width:1%"></i></div>
    <div class="stats res-stats"><div class="stat"><div class="l">Liberado</div><div class="v green" id="cp-freed">0 KB</div></div><div class="stat"><div class="l">Archivos eliminados</div><div class="v" id="cp-files">0</div></div><div class="stat"><div class="l">En cuarentena</div><div class="v violet" id="cp-q">0 KB</div></div></div>
    <div class="cp-cur mono ellipsis" id="cp-cur">&nbsp;</div>
    <div class="cp-steps" id="cp-steps"></div>
    <div class="foot" style="justify-content:space-between"><span class="dim small">${icon('shield')} Puedes seguir usando GlitterClean mientras tanto</span><button class="btn ghost" id="cp-cancel">Cancelar</button></div></div></div>`;
  $('#layer').appendChild(o);
  const t0 = Date.now();
  const clock = () => { const s2 = Math.floor((Date.now() - t0) / 1000); return `${Math.floor(s2 / 60)}:${String(s2 % 60).padStart(2, '0')}`; };
  const tick = setInterval(() => { const t = $('#cp-time', o); if (t) t.textContent = clock(); }, 1000);
  const ST = { pending: ['dot', ''], active: ['spin', ''], done: ['check', 'green'], skipped: ['warn', 'orange'], error: ['warn', 'red'], cancelled: ['info', 'dim'] };
  const off = api.onCleanProgress((p) => {
    if (!$('#cp-pct', o)) return;
    const idx = p.steps.findIndex((x) => x.status === 'active');
    const doneN = p.steps.filter((x) => !['pending', 'active'].includes(x.status)).length;
    $('#cp-pct', o).textContent = p.percent + '%';
    $('.cp-ring svg', o).outerHTML = Charts.ring(p.percent / 100, { size: 84, stroke: 7 });
    $('#cp-bar', o).style.width = Math.max(1, p.percent) + '%';
    $('#cp-step', o).textContent = idx >= 0 ? `Paso ${idx + 1} de ${p.steps.length} · ${p.steps[idx].name}` : `${doneN} de ${p.steps.length} completados`;
    $('#cp-freed', o).textContent = fmt(p.freed);
    $('#cp-files', o).textContent = (p.files || 0).toLocaleString('es');
    $('#cp-q', o).textContent = fmt(p.quarantined);
    if (p.current != null) $('#cp-cur', o).textContent = p.current || ' ';
    $('#cp-steps', o).innerHTML = p.steps.map((x) => { const [ic, cls] = ST[x.status] || ST.pending; return `<div class="cp-step ${x.status}"><span class="cp-ic ${cls}">${ic === 'dot' ? '<i class="cp-dot"></i>' : ic === 'spin' ? '<i class="cp-spin"></i>' : icon(ic)}</span><span class="grow ellipsis">${esc(x.name)}</span><span class="dim small">${x.status === 'done' ? fmt((x.freed || 0) + (x.quarantined || 0)) : x.status === 'skipped' ? 'Omitida' : x.status === 'active' ? 'En curso…' : x.status === 'cancelled' ? 'Cancelada' : fmt(x.size)}</span></div>`; }).join('');
    const act = $('.cp-step.active', o); if (act) act.scrollIntoView({ block: 'nearest' });
  });
  $("#cp-cancel", o).onclick = () => { api.cancelClean(); $('#cp-cancel', o).disabled = true; $('#cp-cancel', o).textContent = 'Cancelando…'; };
  let res;
  try { res = await api.clean({ selection }); } finally { off(); clearInterval(tick); }
  res.elapsed = clock();
  $('.modal', o).innerHTML = resultsHtml(res) + '<div class="foot"><button class="btn primary" id="cp-close">Listo</button></div>';
  await new Promise((r) => { $('#cp-close', o).onclick = r; o.addEventListener('click', (e) => { if (e.target === o) r(); }); });
  o.remove();
  return res;
}
async function refreshData() { S.dash = await gc.dashboard(); S.ops = null; S.scan = null; renderSideCard(); }
async function getOps() { if (!S.ops) S.ops = await gc.ops(); return S.ops; }
async function getScan() { if (!S.scan) S.scan = await gc.scanData(); return S.scan; }

// ---------- Tarjeta lateral: piloto automático ----------
function renderSideCard() {
  const el = $('#pro'); if (!el) return;
  const ac = (S.dash && S.dash.autoClean) || { enabled: false, intervalDays: 7 };
  el.innerHTML = ac.enabled
    ? `<h4>${icon('bolt')} <span>Piloto automático</span></h4><p>Limpieza segura cada <b>${ac.intervalDays === 1 ? 'día' : ac.intervalDays + ' días'}</b>${ac.lastRun ? ` · última ${ago(ac.lastRun)}` : ''}.</p><button class="btn block" data-nav="auto">Ajustar</button>`
    : `<h4>${icon('bolt')} <span>Piloto automático</span></h4><p>Deja que GlitterClean limpie cachés y temporales por ti, de forma segura.</p><button class="btn primary block" data-nav="auto">Activar</button>`;
}

// ---------- Shell ----------
function renderShell() {
  $('#brand').innerHTML = icon('logo') + '<span>GlitterClean</span>';
  $('#nav').innerHTML = NAV.map(([id, label, ic, badge]) => `<button data-nav="${id}" title="${label}" class="${S.view === id ? 'active' : ''}">${icon(ic)}<span>${label}</span>${badge ? `<span class="badge ${id === 'goals' ? 'v' : ''}">${badge}</span>` : ''}</button>`).join('');
  renderSideCard();
  $('#version').innerHTML = icon('info') + ' GlitterClean v' + (S.info ? S.info.version : '1.0.0');
  $('#top-actions').innerHTML = `<button class="btn" id="btn-scan">${icon('scan')} Iniciar Análisis</button><button class="btn icon ghost" id="btn-refresh" title="Actualizar">${icon('refresh')}</button><button class="btn icon ghost" id="btn-goal" title="Objetivos de espacio">${icon('pie')}</button>`;
}
document.addEventListener('click', async (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { go(nav.dataset.nav); return; }
  const sc = e.target.closest('[data-scan]');
  if (sc) { startScan(sc.dataset.scan); return; }
  const rv = e.target.closest('[data-reveal]');
  if (rv) { gc.reveal(rv.dataset.reveal); return; }
});
$('#w-min').onclick = () => gc.win.min();
$('#w-max').onclick = () => gc.win.max();
$('#w-close').onclick = () => gc.win.close();

async function go(view) {
  S.view = view;
  $$('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.nav === view));
  const v = VIEWS[view];
  $('#title').textContent = v.title;
  $('#subtitle').textContent = v.sub;
  const el = $('#view');
  el.classList.remove('fade'); void el.offsetWidth; el.classList.add('fade');
  el.scrollTop = 0;
  try { await v.render(el); } catch (err) { el.innerHTML = `<div class="card"><h3 class="red">Error</h3><pre class="mono">${esc(err.stack || err)}</pre></div>`; }
}

// ---------- Análisis ----------
async function scanDialog() {
  const drives = (S.dash && S.dash.drives) || [];
  const html = `<h2>Iniciar análisis</h2><p class="muted">Elige el tipo de investigación y las unidades.</p>
    <div class="grid g2 mt">
      <label class="card" style="cursor:pointer"><div class="row"><input type="radio" name="mode" value="quick" checked> <b>Análisis rápido</b></div><p class="muted small mt" style="margin-top:8px">Cachés, temporales, residuos de aplicaciones, instaladores y descargas. ~1 minuto.</p></label>
      <label class="card" style="cursor:pointer"><div class="row"><input type="radio" name="mode" value="deep"> <b>Investigación profunda</b></div><p class="muted small" style="margin-top:8px">Todo lo anterior + recorrido completo de las unidades: duplicados, carpetas gigantes, archivos antiguos y mapa visual.</p></label>
    </div>
    <div class="mt"><div class="muted small" style="margin-bottom:8px">Unidades para la investigación profunda</div><div class="row wrap">${drives.filter((d) => d.type !== 'optical').map((d) => `<label class="tag row" style="gap:6px;padding:6px 10px;cursor:pointer"><input type="checkbox" name="drv" value="${d.letter}" checked> ${esc(d.label)} (${d.letter}) · ${fmt(d.used)}</label>`).join('')}</div></div>`;
  const o = document.createElement('div');
  return new Promise((resolve) => {
    o.className = 'overlay';
    o.innerHTML = `<div class="modal">${html}<div class="foot"><button class="btn ghost" data-a="cancel">Cancelar</button><button class="btn primary" data-a="go">${icon('scan')} Comenzar</button></div></div>`;
    $('#layer').appendChild(o);
    o.onclick = (e) => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      const mode = $('input[name=mode]:checked', o).value;
      const letters = $$('input[name=drv]:checked', o).map((x) => x.value);
      o.remove();
      resolve(a.dataset.a === 'go' ? { mode, letters } : null);
    };
  });
}
async function startScan(mode, letters) {
  if (S.scanning) return;
  if (!mode) { const r = await scanDialog(); if (!r) return; mode = r.mode; letters = r.letters; }
  const res = await gc.startScan({ mode, letters });
  if (res && res.error) { toast(res.error); return; }
  S.scanning = true;
  const o = document.createElement('div');
  o.className = 'overlay'; o.id = 'scan-ov';
  o.innerHTML = `<div class="modal" style="text-align:center;width:min(560px,92vw)"><div class="scan-anim"></div><h2>${mode === 'deep' ? 'Investigación profunda en curso' : 'Analizando tu almacenamiento'}</h2>
    <p class="muted" id="sp-phase">Preparando…</p><div class="progress mt"><i id="sp-bar" style="width:2%"></i></div>
    <div class="stats mt" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><div class="l">Archivos</div><div class="v" id="sp-files">0</div></div><div class="stat"><div class="l">Carpetas</div><div class="v" id="sp-dirs">0</div></div><div class="stat"><div class="l">Datos revisados</div><div class="v" id="sp-bytes">0</div></div></div>
    <p class="dim small mono ellipsis mt" id="sp-cur"></p><div class="foot" style="justify-content:center"><button class="btn ghost" id="sp-cancel">Cancelar</button></div></div>`;
  $('#layer').appendChild(o);
  $('#sp-cancel').onclick = () => { gc.cancelScan(); $('#sp-phase').textContent = 'Cancelando…'; };
}
gc.onScanProgress((p) => {
  if (!$('#scan-ov')) return;
  $('#sp-phase').textContent = p.phase;
  $('#sp-bar').style.width = Math.max(2, p.percent) + '%';
  $('#sp-files').textContent = p.files.toLocaleString('es');
  $('#sp-dirs').textContent = p.dirs.toLocaleString('es');
  $('#sp-bytes').textContent = fmt(p.bytes);
  $('#sp-cur').textContent = p.current || '';
});
gc.onBackgroundScan(async () => { await refreshData(); if (!S.scanning) go(S.view); });
gc.onScanDone(async (r) => {
  S.scanning = false;
  const o = $('#scan-ov'); if (o) o.remove();
  if (r.auto) { await refreshData(); go(S.view); return; }
  if (!r.ok) { modal(`<h2 class="red">El análisis falló</h2><pre class="mono small">${esc(r.error)}</pre>`); return; }
  S.cleanSel.clear();
  await refreshData();
  toast(`${icon('check')} Análisis completado: <b class="green">${fmt(S.dash.summary.total)}</b> recuperables detectados.`);
  go(S.view);
});

// ---------- Salud ----------
function health(d) {
  const sysd = d.drives.find((x) => x.system) || d.drives[0];
  if (!sysd) return { score: 0, label: '—', text: '' };
  let s = 100;
  const pct = (sysd.used / sysd.total) * 100;
  if (pct > 70) s -= Math.min(55, (pct - 70) * 2.2);
  for (const x of d.drives) if (!x.system && x.type === 'fixed' && x.used / x.total > 0.9) s -= 5;
  if (d.summary.total) s -= Math.min(20, (d.summary.total / sysd.total) * 100 * 1.2);
  s -= Math.min(10, (d.recommendations.filter((r) => r.level === 'warn').length) * 3);
  s = Math.max(5, Math.round(s));
  const label = s >= 80 ? 'Excelente' : s >= 60 ? 'Buen estado' : s >= 40 ? 'Necesita atención' : 'Crítico';
  const color = s >= 60 ? 'var(--green)' : s >= 40 ? 'var(--yellow)' : 'var(--red)';
  const text = s >= 80 ? 'Tu almacenamiento está en excelente estado.' : s >= 60 ? 'Tu almacenamiento está en buen estado, pero puedes optimizar más.' : s >= 40 ? 'Tu disco principal se está quedando sin espacio. Revisa las recomendaciones.' : 'Espacio crítico: libera espacio cuanto antes para evitar problemas con Windows.';
  return { score: s, label, text, color };
}

// ---------- Vistas ----------
const VIEWS = {
  dashboard: {
    title: 'Dashboard', sub: 'Resumen del estado de tus discos y recomendaciones',
    async render(el) {
      if (!S.dash) await refreshData();
      const d = S.dash;
      const c = d.drives.find((x) => x.system) || d.drives[0];
      const pct = c ? c.used / c.total : 0;
      const h = health(d);
      const cats = d.summary.byCategory.slice(0, 4);
      const usage = d.categoryUsage && c ? d.categoryUsage[c.letter] : null;
      const tree = d.trees && c ? d.trees[c.letter] : null;
      el.innerHTML = `
      <div class="grid g3">
        <div class="card"><h3>Resumen del Disco Principal (${c ? c.letter : '—'})</h3>
          <div class="disk-summary"><div>${Charts.donut(pct, { label: Math.round(pct * 100) + '%', sub: 'Usado' })}</div>
            <div class="legend">
              <div class="li"><i class="sw" style="background:#c026d3"></i>Espacio usado:<span class="val">${fmt(c && c.used)}</span></div>
              <div class="li"><i class="sw" style="background:#3b82f6"></i>Espacio disponible:<span class="val">${fmt(c && c.free)}</span></div>
              <div class="li"><i class="sw" style="background:#475080"></i>Capacidad total:<span class="val">${fmt(c && c.total)}</span></div>
            </div></div>
          ${pct > 0.85 ? `<div class="warnline"><span class="orange">${icon('warn')}</span><div><b>Tu disco está casi lleno.</b><div class="muted" style="margin-top:4px">Recomendamos liberar espacio pronto.</div></div></div>` : `<div class="warnline"><span class="green">${icon('shield')}</span><div><b style="color:var(--green)">Espacio suficiente.</b><div class="muted" style="margin-top:4px">GlitterClean vigila el crecimiento de tus discos.</div></div></div>`}
        </div>
        <div class="card"><h3>Recuperable Estimado</h3>
          ${d.hasScan ? `<div class="big-num">${fmt(d.summary.total).replace(/ (\w+)$/, ' <small>$1</small>')}</div><div class="muted">de espacio que puedes liberar <span class="dim">· ${fmt(d.summary.safe)} de riesgo bajo</span></div>
          <div class="mini-list">${cats.map((x) => { const [ic, col] = CAT_ICON[x.category] || ['file', '#a78bfa']; return `<div class="it"><span class="ic" style="color:${col};background:${col}22">${icon(ic)}</span>${esc(x.label)}<span class="v">${fmt(x.size)}</span></div>`; }).join('') || '<div class="it dim">Nada importante que limpiar</div>'}</div>
          <button class="btn block" data-nav="clean">Ver detalles</button>` : `<div class="big-num" style="color:var(--muted)">— <small>GB</small></div><p class="muted" style="margin:10px 0 18px">Ejecuta tu primer análisis para descubrir cuánto espacio puedes recuperar.</p><button class="btn primary block" data-scan="quick">${icon('scan')} Análisis rápido</button><button class="btn block" style="margin-top:8px" data-scan="deep">Investigación profunda</button>`}
          ${d.scanMeta ? `<div class="dim small" style="margin-top:10px">Último análisis (${d.scanMeta.mode === 'deep' ? 'profundo' : 'rápido'}): ${ago(d.scanMeta.finishedAt)} · ${new Date(d.scanMeta.finishedAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</div>` : ''}
        </div>
        <div class="card"><h3>Salud del Almacenamiento</h3>
          <div class="gauge-wrap">${Charts.gauge(h.score)}<div class="gauge-label"><div class="n">${h.score}<small> /100</small></div><div class="s" style="color:${h.color}">${h.label}</div></div></div>
          <p class="muted" style="margin:10px 0 14px;line-height:1.5">${h.text}</p>
          <button class="btn block" id="go-recs">Ver recomendaciones</button>
        </div>
      </div>
      <div class="grid g3b mt">
        <div class="card"><h3>Uso por Categoría</h3>${usage ? catBars(usage, c) : `<div class="muted small" style="line-height:1.5">Disponible tras una investigación profunda.</div><button class="btn small mt" data-scan="deep">Investigar a fondo</button>`}
          ${usage ? '<div class="mt"><span class="link" data-nav="analyzer">Ver análisis completo</span></div>' : ''}</div>
        <div class="card"><h3>Distribución Visual (${c ? c.letter : ''})</h3><div class="muted small" style="margin:-6px 0 10px">Tamaño de carpeta</div>${tree ? '<div class="treemap" id="dash-tm"></div>' : '<div class="treemap" style="display:grid;place-items:center;border:1px dashed var(--line2)"><span class="muted small">Ejecuta una investigación profunda para ver el mapa</span></div>'}</div>
        <div class="card"><h3>Archivos Antiguos Detectados</h3>${d.oldFiles && d.oldFiles.length ? `<div class="table-box"><table style="table-layout:fixed"><colgroup><col><col style="width:110px"><col style="width:80px"></colgroup><thead><tr><th>Archivo</th><th>Último uso</th><th>Tamaño</th></tr></thead><tbody>${d.oldFiles.slice(0, 5).map((f) => `<tr><td class="path" title="${esc(f.path)}">${esc(f.path.split('\\').pop())}<div class="dim small ellipsis">${esc(f.path.split('\\').slice(0, -1).join('\\'))}</div></td><td class="muted">${ago(f.mtime)}</td><td>${fmt(f.size)}</td></tr>`).join('')}</tbody></table></div><div class="mt" style="text-align:right"><span class="link" id="more-old">Ver más archivos antiguos</span></div>` : '<div class="muted small" style="line-height:1.5">Aquí aparecerán archivos grandes sin modificar en meses (tras una investigación profunda). GlitterClean nunca asume que un archivo antiguo es inútil.</div>'}</div>
      </div>
      <div class="card mt"><h3>Discos y Unidades</h3><div class="drives">${d.drives.map(driveCard).join('')}</div></div>
      <div class="grid g21 mt">
        <div class="card" id="recs"><h3>Recomendaciones Inteligentes ${d.recommendations.length ? `<span class="right muted">${d.recommendations.length}</span>` : ''}</h3>${d.recommendations.length ? d.recommendations.slice(0, 6).map(recCard).join('') : '<div class="muted">Sin recomendaciones por ahora.</div>'}</div>
        <div class="card"><h3>${icon('goal')} Objetivo de Espacio</h3>${goalMini(d)}</div>
      </div>
      <div class="foot-features"><span>${icon('shield')} Análisis profundo y seguro</span><span>${icon('bolt')} Limpieza inteligente</span><span>${icon('gem')} Recupera espacio valioso</span><span>${icon('lock')} Protege tu privacidad</span></div>`;
      if (tree) Charts.treemap($('#dash-tm'), tree.children || [], { parentSize: tree.size, onClick: (n, chain) => { S.analyzerDrive = c.letter; S.analyzerPath = chain || (n.children ? [n.path] : []); go('analyzer'); } });
      $('#go-recs').onclick = () => $('#recs').scrollIntoView({ behavior: 'smooth' });
      const mo = $('#more-old'); if (mo) mo.onclick = () => { S.largeTab = 'old'; go('large'); };
      bindRecs(el);
    },
  },

  clean: {
    title: 'Limpieza Inteligente', sub: 'Massive Space Recovery · oportunidades ordenadas por seguridad y tamaño',
    async render(el) {
      if (!S.dash) await refreshData();
      if (!S.dash.hasScan) { el.innerHTML = emptyState('Aún no hay análisis', 'Inicia un análisis para encontrar cachés, temporales, residuos, duplicados e instaladores antiguos.'); return; }
      const ops = await getOps();
      if (!S.cleanSel.size && !S.cleanSelInit) { S.cleanSelInit = true; for (const o of ops) if (o.risk === 'low' && o.action === 'delete') S.cleanSel.set(o.key, null); }
      const filters = [['all', 'Todas'], ['low', 'Seguras'], ['medium', 'Revisar'], ['cache', 'Cachés'], ['temp', 'Temporales'], ['residue', 'Residuos'], ['duplicate', 'Duplicados'], ['installer', 'Instaladores'], ['dev', 'Desarrollo'], ['old', 'Antiguos']];
      const f = S.cleanFilter;
      let list = ops.filter((o) => f === 'all' || o.risk === f || o.category === f || (f === 'installer' && o.category === 'downloads'));
      const sorters = { risk: () => 0, size: (a, b) => b.size - a.size, age: (a, b) => (oldest(a) - oldest(b)), app: (a, b) => a.app.localeCompare(b.app), drive: (a, b) => a.drive.localeCompare(b.drive) || b.size - a.size, confidence: (a, b) => b.confidence - a.confidence };
      list = [...list].sort(sorters[S.cleanSort]);
      const sum = S.dash.summary;
      el.innerHTML = `
        <div class="stats"><div class="stat"><div class="l">Recuperable total (sin duplicar)</div><div class="v green">${fmt(sum.total)}</div></div><div class="stat"><div class="l">Riesgo bajo (regenerable)</div><div class="v">${fmt(sum.safe)}</div></div><div class="stat"><div class="l">Para revisión manual</div><div class="v">${fmt(sum.review)}</div></div><div class="stat"><div class="l">En cuarentena</div><div class="v violet">${fmt(S.dash.quarantine.total)}</div></div></div>
        <div class="row between mt wrap"><div class="tabs" style="margin:0">${filters.map(([k, l]) => `<button data-f="${k}" class="${f === k ? 'active' : ''}">${l}</button>`).join('')}</div>
          <div class="row"><span class="muted small">Ordenar por</span><select class="input" id="sort">${[['risk', 'Seguridad'], ['size', 'Gigabytes recuperables'], ['confidence', 'Confianza'], ['age', 'Antigüedad'], ['app', 'Aplicación'], ['drive', 'Ubicación']].map(([k, l]) => `<option value="${k}" ${S.cleanSort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
        <div class="mt" id="ops">${list.map(opCard).join('') || '<div class="empty">Nada en esta categoría.</div>'}</div>
        <div class="sticky-bar"><div class="grow"><div class="muted small">Seleccionado</div><div style="font-size:20px;font-weight:600" id="sel-total">—</div></div>
          <div class="hint small" style="max-width:460px;padding:8px 12px">${icon('shield')}<div>Las cachés y temporales se eliminan (se regeneran solos). Todo lo demás va a <b>cuarentena reversible</b>.</div></div>
          <button class="btn ghost" id="sel-none">Quitar selección</button><button class="btn primary" id="run-clean">${icon('clean')} Limpiar seleccionado</button></div>`;
      $$('[data-f]', el).forEach((b) => (b.onclick = () => { S.cleanFilter = b.dataset.f; go('clean'); }));
      $('#sort').onchange = (e) => { S.cleanSort = e.target.value; go('clean'); };
      bindOps(el, ops);
      $('#sel-none').onclick = () => { S.cleanSel.clear(); go('clean'); };
      $('#run-clean').onclick = () => runClean(ops);
      updateSelTotal(ops);
    },
  },

  goals: {
    title: 'Objetivos de Espacio', sub: 'GlitterClean Storage Goals · Maximum Safe Recovery',
    async render(el) {
      if (!S.dash) await refreshData();
      const d = S.dash;
      const g = d.goal;
      const presets = [[10, '10 GB'], [25, '25 GB'], [50, '50 GB'], [100, '100 GB'], ['max', 'Máximo posible']];
      const target = g ? (g.target === 'max' ? d.summary.total + g.recovered : g.target) : 0;
      const pct = g && target ? Math.min(1, g.recovered / target) : 0;
      const remaining = g ? Math.max(0, target - g.recovered) : 0;
      const plan = d.goalPlan;
      const ops = d.hasScan ? await getOps() : [];
      const byCat = d.summary.byCategory;
      el.innerHTML = `
        <div class="card"><h3>¿Cuánto espacio quieres recuperar?</h3>
          <div class="row wrap between"><div class="goal-chips">${presets.map(([v, l]) => `<button data-goal="${v}" class="${g && String(g.target === 'max' ? 'max' : Math.round(g.target / GB)) === String(v) ? 'active' : ''}">${l}</button>`).join('')}</div>
          <div class="row"><input class="input" id="goal-custom" type="number" min="1" placeholder="Personalizado (GB)" style="width:180px"><button class="btn" id="goal-set">Fijar</button>${g ? '<button class="btn ghost" id="goal-clear">Quitar objetivo</button>' : ''}</div></div>
        </div>
        ${g ? `<div class="grid g21 mt">
          <div class="card"><h3>Progreso del objetivo</h3>
            <div class="row" style="gap:40px;align-items:center"><div class="goal-ring">${Charts.ring(pct)}<div class="center"><div class="n">${fmt(target).replace(/\.0 /, ' ')}</div><div class="muted small">Objetivo</div></div></div>
            <div class="grow"><div class="stats" style="grid-template-columns:1fr 1fr"><div class="stat"><div class="l">Recuperado</div><div class="v green">${fmt(g.recovered)}</div></div><div class="stat"><div class="l">Restante</div><div class="v ${remaining ? 'orange' : 'green'}">${remaining ? fmt(remaining) : '¡Logrado!'}</div></div></div>
              <div class="progress mt"><i style="width:${Math.round(pct * 100)}%"></i></div><div class="muted small" style="margin-top:8px">${Math.round(pct * 100)}% completado · objetivo creado ${ago(g.createdAt).toLowerCase()}</div>
              ${plan && remaining ? `<div class="hint mt small">${icon('info')}<div>Con las oportunidades más seguras detectadas puedes recuperar <b>${fmt(plan.total)}</b>${plan.total < remaining ? `. Faltarían <b>${fmt(remaining - plan.total)}</b>: ejecuta una investigación profunda o revisa archivos grandes manualmente.` : ', suficiente para alcanzar tu objetivo.'}</div></div>` : ''}
            </div></div></div>
          <div class="card"><h3>Oportunidades detectadas</h3><div class="table-box"><table><thead><tr><th>Categoría</th><th style="text-align:right">Espacio</th></tr></thead><tbody>${byCat.map((c) => `<tr><td>${esc(c.label)}</td><td style="text-align:right">${fmt(c.size)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Ejecuta un análisis</td></tr>'}</tbody></table></div></div>
        </div>
        <div class="card mt"><h3>Plan recomendado (primero lo más seguro) <span class="right">${plan && plan.steps.length && remaining ? `<button class="btn primary small" id="run-plan">${icon('bolt')} Ejecutar plan</button>` : ''}</span></h3>
          ${!d.hasScan ? emptyState('Sin análisis', 'Analiza tus discos para generar el plan.') : plan && plan.steps.length && remaining ? plan.steps.map((s, i) => `<div class="step"><span class="num">${i + 1}</span><div><div>${esc(s.name)}</div><div class="dim small">${esc((ops.find((o) => o.key === s.key) || {}).app || '')}</div></div>${riskTag(s.risk)}<b>${fmt(s.size)}</b></div>`).join('') : `<div class="muted">${remaining ? 'No quedan oportunidades seguras. Revisa Archivos Grandes y Duplicados manualmente.' : 'Objetivo alcanzado. ¡Buen trabajo!'}</div>`}
        </div>` : `<div class="card mt empty">${icon('goal')}<h3>Define un objetivo</h3><p>GlitterClean buscará primero las oportunidades más seguras y te mostrará cuánto falta para alcanzarlo.</p></div>`}`;
      $$('[data-goal]', el).forEach((b) => (b.onclick = async () => { const v = b.dataset.goal; S.dash = await gc.setGoal(v === 'max' ? 'max' : +v * GB); go('goals'); }));
      $('#goal-set').onclick = async () => { const v = +$('#goal-custom').value; if (v > 0) { S.dash = await gc.setGoal(v * GB); go('goals'); } };
      const gcb = $('#goal-clear'); if (gcb) gcb.onclick = async () => { S.dash = await gc.setGoal(null); go('goals'); };
      const rp = $('#run-plan');
      if (rp) rp.onclick = async () => {
        const steps = plan.steps;
        const ok = await confirmBox('Ejecutar plan de recuperación', `Se procesarán ${steps.length} oportunidades (${fmt(plan.total)}):<ul style="margin:10px 0 0 18px">${steps.map((s) => `<li>${esc(s.name)} — ${fmt(s.size)} ${riskTag(s.risk)}</li>`).join('')}</ul><p class="mt">Cachés y temporales se eliminan; lo demás va a cuarentena reversible.</p>`, 'Ejecutar');
        if (!ok) return;
        await cleanWithProgress(steps.map((s) => ({ key: s.key })));
        await refreshData(); go('goals');
      };
    },
  },

  analyzer: {
    title: 'Analizador de Almacenamiento', sub: 'Deep Storage Investigation · explora qué ocupa cada carpeta',
    async render(el) {
      if (!S.dash) await refreshData();
      const trees = S.dash.trees;
      if (!trees) { el.innerHTML = emptyState('Se necesita una investigación profunda', 'El analizador recorre todas las carpetas de tus unidades para construir el mapa visual y encontrar carpetas gigantes.', true, true); return; }
      const letters = Object.keys(trees);
      if (!S.analyzerDrive || !trees[S.analyzerDrive]) S.analyzerDrive = letters[0];
      if (!S.azMode) S.azMode = 'radial';
      const root = trees[S.analyzerDrive];
      const drive = S.dash.drives.find((d) => d.letter === S.analyzerDrive);
      // Resolver la ruta y saltar cadenas de una sola carpeta (p. ej. Users › nombre) para no mostrar bloques gigantes vacíos.
      let node = root;
      const crumbs = [root];
      for (const p of S.analyzerPath) { const n = (node.children || []).find((c) => c.path === p && !c.other); if (!n) break; node = n; crumbs.push(n); }
      const skip = !S.azNoSkip; S.azNoSkip = false;
      while (skip && node.children) {
        const sig = node.children.filter((c) => !c.other && c.size >= node.size * 0.02);
        if (sig.length === 1 && sig[0].children && sig[0].children.length && sig[0].size >= node.size * 0.85) { node = sig[0]; crumbs.push(node); } else break;
      }
      S.analyzerPath = crumbs.slice(1).map((c) => c.path);
      // Índice al que "subir": el ancestro más cercano con varias carpetas significativas.
      let upIdx = crumbs.length - 2;
      while (upIdx > 0 && (crumbs[upIdx].children || []).filter((c) => !c.other && c.size >= crumbs[upIdx].size * 0.02).length < 2) upIdx--;
      const kids = Charts.visibleKids(node, 0.012, 14);
      const scan = await getScan();
      const giant = scan && scan.deep ? scan.deep.giantFolders : [];
      const ref = drive ? drive.used : root.size;
      const biggest = kids.find((k) => !k.other);
      let ci = 0;
      const rows = kids.map((k) => ({ ...k, ci: k.other ? -1 : ci++ }));
      el.innerHTML = `
        <div class="row between wrap" style="margin-bottom:16px;gap:12px">
          <div class="tabs" style="margin:0">${letters.map((l) => { const d = S.dash.drives.find((x) => x.letter === l); return `<button data-drv="${l}" class="${l === S.analyzerDrive ? 'active' : ''}">${icon('hdd').replace('class="hdd"', 'class="hdd" style="width:22px;height:16px;vertical-align:-3px;margin-right:6px"')}${esc(d ? d.label : '')} (${l})</button>`; }).join('')}</div>
          <div class="seg-toggle"><button data-mode="radial" class="${S.azMode === 'radial' ? 'active' : ''}">${icon('pie')} Radial</button><button data-mode="map" class="${S.azMode === 'map' ? 'active' : ''}">${icon('apps')} Mapa</button></div>
        </div>
        <div class="az-head">
          <div class="stat"><div class="l">Carpeta actual</div><div class="v ellipsis" style="font-size:20px" title="${esc(node.path)}">${esc(node.name)}</div></div>
          <div class="stat"><div class="l">Tamaño</div><div class="v">${fmt(node.size)} <span class="muted small" style="font-weight:400">${Math.round((node.size / ref) * 100)}% del disco</span></div></div>
          <div class="stat"><div class="l">Archivos</div><div class="v">${(node.files || 0).toLocaleString('es')}</div></div>
          <div class="stat"><div class="l">Lo más grande aquí</div><div class="v ellipsis" style="font-size:18px">${biggest ? esc(biggest.name) + ` <span class="muted small" style="font-weight:400">${fmt(biggest.size)}</span>` : '—'}</div></div>
        </div>
        <div class="az-main">
          <div class="card"><div class="crumbs">${crumbs.map((c, i) => `<span data-crumb="${i}" class="${i === crumbs.length - 1 ? 'cur' : ''}">${esc(i === 0 ? c.name + '\\' : c.name)}</span>`).join(' <span class="dim">›</span> ')}${crumbs.length > 1 ? `<span class="link" data-up="1" style="margin-left:auto">${icon('restore')} Subir</span>` : ''}</div>
            ${S.azMode === 'radial' ? `<div class="az-chart">${Charts.sunburst(node, { size: 460 })}</div><div class="dim small" style="text-align:center">Pasa el cursor para ver detalles · clic en un segmento para entrar · clic en el centro para subir</div>` : '<div class="treemap big" id="tm"></div>'}
            ${root.unreadable && crumbs.length === 1 ? `<div class="hint small mt">${icon('lock')}<div>${fmt(root.unreadable)} corresponden a archivos protegidos del sistema (memoria virtual, hibernación, WinSxS y puntos de restauración). No se muestran en el gráfico.</div></div>` : ''}
          </div>
          <div class="card"><h3>Contenido <span class="right muted">${rows.length} elementos</span></h3><div class="az-list">${rows.map((k) => `<div class="az-row" data-row="${esc(k.path)}" data-into="${k.children && k.children.length && !k.other ? esc(k.path) : ''}"><i class="dot" style="background:${Charts.color(k.ci, 0)}"></i><div style="min-width:0"><div class="nm"><b title="${esc(k.path)}">${esc(k.name)}</b><span>${fmt(k.size)}</span></div><div class="bar"><i style="width:${(k.size / node.size) * 100}%;background:${Charts.color(k.ci, 0)}"></i></div><div class="meta">${k.other ? 'Archivos y carpetas pequeñas' : `${(k.files || 0).toLocaleString('es')} archivos · modificado ${ago(k.newest).toLowerCase()}`}</div></div><span class="pct">${((k.size / node.size) * 100).toFixed(1)}%</span>${k.other ? '<span></span>' : `<button class="btn small ghost" data-reveal="${esc(k.path)}" title="Abrir en el Explorador">${icon('eye')}</button>`}</div>`).join('') || '<div class="muted small">Sin subcarpetas significativas.</div>'}</div></div>
        </div>
        <div class="card mt"><h3>${icon('warn')} Carpetas gigantes que quizás desconoces <span class="right muted">${giant.length}</span></h3><div class="table-box"><table><thead><tr><th>Carpeta</th><th>Archivos</th><th>Última modificación</th><th style="text-align:right">Tamaño</th><th></th></tr></thead><tbody>${giant.slice(0, 30).map((g) => `<tr><td class="path" title="${esc(g.path)}" style="max-width:520px">${icon('folder')} ${esc(g.path)}</td><td class="muted">${g.files.toLocaleString('es')}</td><td class="muted">${ago(g.mtime)}</td><td style="text-align:right"><b>${fmt(g.size)}</b></td><td><button class="btn small ghost" data-reveal="${esc(g.path)}">Abrir</button></td></tr>`).join('')}</tbody></table></div></div>`;
      const goUp = () => { S.analyzerPath = crumbs.slice(1, Math.max(0, upIdx) + 1).map((c) => c.path); S.azNoSkip = true; go('analyzer'); };
      const into = (p) => { S.analyzerPath = crumbs.slice(1).map((c) => c.path).concat(p); go('analyzer'); };
      if (S.azMode === 'map') Charts.treemap($('#tm'), node.children || [], { parentSize: node.size, onClick: (n, chain) => { if (chain) { S.analyzerPath = crumbs.slice(1).map((c) => c.path).concat(chain); go('analyzer'); } else if (n.children && n.children.length) into(n.path); else if (!n.other) gc.reveal(n.path); } });
      else {
        const svg = $('.sunburst', el);
        const t1 = $('.sb-t1', svg), t2 = $('.sb-t2', svg), t3 = $('.sb-t3', svg);
        const reset = () => { t1.textContent = fmt(node.size); t2.textContent = node.name.slice(0, 22); t3.textContent = (node.files || 0).toLocaleString('es') + ' archivos'; };
        $$('.sb-seg', svg).forEach((p) => {
          p.onmouseenter = () => { t1.textContent = fmt(+p.dataset.size); t2.textContent = p.dataset.name.slice(0, 22); t3.textContent = ((+p.dataset.size / node.size) * 100).toFixed(1) + '% de esta carpeta'; $$('.az-row', el).forEach((r) => r.classList.toggle('hl', p.dataset.path.toLowerCase().startsWith(r.dataset.row.toLowerCase()) && !p.dataset.other)); };
          p.onmouseleave = () => { reset(); $$('.az-row.hl', el).forEach((r) => r.classList.remove('hl')); };
          p.onclick = () => {
            if (!p.dataset.drill) { if (!p.dataset.other) gc.reveal(p.dataset.path); return; }
            // construir la ruta desde el nodo actual hasta el segmento
            const chain = []; let cur = node; const target = p.dataset.path.toLowerCase();
            while (cur && cur.path.toLowerCase() !== target) { const nx = (cur.children || []).find((c) => !c.other && (target === c.path.toLowerCase() || target.startsWith(c.path.toLowerCase() + '\\'))); if (!nx) break; chain.push(nx.path); cur = nx; }
            S.analyzerPath = crumbs.slice(1).map((c) => c.path).concat(chain); go('analyzer');
          };
        });
        $('.sb-center', svg).onclick = () => { if (crumbs.length > 1) goUp(); };
      }
      $$('[data-drv]', el).forEach((b) => (b.onclick = () => { S.analyzerDrive = b.dataset.drv; S.analyzerPath = []; go('analyzer'); }));
      $$('[data-mode]', el).forEach((b) => (b.onclick = () => { S.azMode = b.dataset.mode; go('analyzer'); }));
      $$('[data-up]', el).forEach((b) => (b.onclick = goUp));
      $$('[data-crumb]', el).forEach((b) => (b.onclick = () => { S.analyzerPath = crumbs.slice(1, +b.dataset.crumb + 1).map((c) => c.path); S.azNoSkip = true; go('analyzer'); }));
      $$('.az-row', el).forEach((r) => {
        r.onclick = (e) => { if (e.target.closest('button')) return; if (r.dataset.into) into(r.dataset.into); };
        r.onmouseenter = () => { const svg = $('.sunburst', el); if (!svg) return; $$('.sb-seg', svg).forEach((p) => p.classList.toggle('hl', p.dataset.path.toLowerCase().startsWith(r.dataset.row.toLowerCase()) && !p.dataset.other)); svg.classList.add('focus'); };
        r.onmouseleave = () => { const svg = $('.sunburst', el); if (svg) { $$('.sb-seg.hl', svg).forEach((p) => p.classList.remove('hl')); svg.classList.remove('focus'); } };
      });
    },
  },

  duplicates: {
    title: 'Archivos Duplicados', sub: 'Copias idénticas verificadas por contenido (hash MD5)',
    async render(el) {
      const scan = await getScan();
      if (!scan || !scan.deep) { el.innerHTML = emptyState('Se necesita una investigación profunda', 'La búsqueda de duplicados compara el contenido real de los archivos en tus unidades.', true, true); return; }
      const groups = scan.deep.duplicates;
      const wasted = groups.reduce((a, g) => a + g.wasted, 0);
      const shown = groups.slice(0, 150);
      el.innerHTML = `
        <div class="stats" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><div class="l">Grupos de duplicados</div><div class="v">${groups.length.toLocaleString('es')}</div></div><div class="stat"><div class="l">Espacio desperdiciado</div><div class="v green">${fmt(wasted)}</div></div><div class="stat"><div class="l">Seleccionado</div><div class="v violet" id="dup-sel">0 KB</div></div></div>
        <div class="hint mt small">${icon('shield')}<div>Siempre se conserva una copia de cada grupo (marcada con <b class="green">Conservar</b>). Por defecto se conserva la más antigua. Las copias eliminadas van a cuarentena reversible.</div></div>
        <div class="row mt"><button class="btn ghost small" id="dup-all">Seleccionar todos</button><button class="btn ghost small" id="dup-none">Ninguno</button></div>
        <div class="mt">${shown.map((g, gi) => { const keep = S.dupKeep.get(gi) ?? 0; return `<div class="op ${S.dupSel.has(gi) ? 'sel' : ''}"><div class="op-head" style="grid-template-columns:26px 1fr auto auto" data-gi="${gi}"><input type="checkbox" data-dsel="${gi}" ${S.dupSel.has(gi) ? 'checked' : ''}><div><div class="t ellipsis">${esc(g.files[0].path.split('\\').pop())}</div><div class="a">${g.files.length} copias de ${fmt(g.size)}${g.sampled ? ' · verificación por muestreo (archivo muy grande)' : ''}</div></div><span class="tag">Desperdicio</span><div class="sz">${fmt(g.wasted)}</div></div>
          <div class="op-body" style="display:block">${g.files.map((f, fi) => `<div class="row small" style="padding:4px 0"><input type="radio" name="keep${gi}" data-keep="${gi}:${fi}" ${fi === keep ? 'checked' : ''}><span class="${fi === keep ? 'green' : 'muted'}" style="width:70px">${fi === keep ? 'Conservar' : 'Copia'}</span><span class="ellipsis grow mono" title="${esc(f.path)}">${esc(f.path)}</span><span class="dim">${ago(f.mtime)}</span><button class="btn small ghost" data-reveal="${esc(f.path)}">${icon('eye')}</button></div>`).join('')}</div></div>`; }).join('')}
        ${groups.length > shown.length ? `<div class="muted small">Mostrando los ${shown.length} grupos con más desperdicio de ${groups.length}.</div>` : ''}</div>
        <div class="sticky-bar"><div class="grow muted">Selecciona grupos para mover sus copias a cuarentena.</div><button class="btn primary" id="dup-run">${icon('duplicates')} Mover copias a cuarentena</button></div>`;
      const upd = () => { let s = 0; for (const gi of S.dupSel) s += shown[gi].wasted; $('#dup-sel').textContent = fmt(s); };
      $$('[data-dsel]', el).forEach((c) => (c.onchange = () => { const gi = +c.dataset.dsel; c.checked ? S.dupSel.add(gi) : S.dupSel.delete(gi); c.closest('.op').classList.toggle('sel', c.checked); upd(); }));
      $$('[data-keep]', el).forEach((r) => (r.onchange = () => { const [gi, fi] = r.dataset.keep.split(':').map(Number); S.dupKeep.set(gi, fi); go('duplicates'); }));
      $('#dup-all').onclick = () => { shown.forEach((_, i) => S.dupSel.add(i)); go('duplicates'); };
      $('#dup-none').onclick = () => { S.dupSel.clear(); go('duplicates'); };
      upd();
      $('#dup-run').onclick = async () => {
        if (!S.dupSel.size) { toast('Selecciona al menos un grupo.'); return; }
        const paths = [];
        for (const gi of S.dupSel) { const keep = S.dupKeep.get(gi) ?? 0; shown[gi].files.forEach((f, fi) => { if (fi !== keep) paths.push(f.path); }); }
        if (!(await confirmBox('Mover copias a cuarentena', `Se moverán <b>${paths.length}</b> copias a cuarentena. Se conserva una copia de cada archivo y podrás restaurarlas en cualquier momento.`, 'Mover a cuarentena'))) return;
        const r = await withBusy('Moviendo a cuarentena…', () => gc.quarantinePaths({ paths, confirmedPersonal: true }));
        S.dupSel.clear(); S.dupKeep.clear();
        await afterManual(r);
      };
    },
  },

  apps: {
    title: 'Aplicaciones', sub: 'Application Waste Detector · cuánto consume cada programa y en qué',
    async render(el) {
      el.innerHTML = '<div class="empty">Cargando aplicaciones…</div>';
      const { apps, waste } = await gc.apps();
      const wmap = new Map(waste.map((w) => [w.app, w]));
      const rows = apps.map((a) => { const w = wmap.get(a.name); return { ...a, w, total: w ? w.total : a.estimatedSize || 0 }; }).sort((a, b) => b.total - a.total);
      const orphan = waste.filter((w) => !w.installed).sort((a, b) => b.total - a.total).slice(0, 20);
      const wasteTop = waste.filter((w) => w.installed).map((w) => ({ ...w, junk: w.cache + w.temp + w.logs + w.update })).filter((w) => w.junk > 20 * MB).sort((a, b) => b.junk - a.junk).slice(0, 8);
      const seg = (w) => { const t = w.total || 1; return `<div class="bar" style="display:flex;height:7px">${[['install', '#6366f1'], ['data', '#3b82f6'], ['cache', '#a855f7'], ['temp', '#facc15'], ['logs', '#94a3b8'], ['update', '#38bdf8']].map(([k, c]) => `<i style="width:${(w[k] / t) * 100}%;background:${c};border-radius:0"></i>`).join('')}</div>`; };
      el.innerHTML = `
        ${!waste.length ? '<div class="hint warn small">' + icon('info') + '<div>Ejecuta un análisis para ver cachés, temporales y residuos de cada aplicación. Mientras tanto se muestran los tamaños declarados por los instaladores.</div></div>' : ''}
        ${wasteTop.length ? `<div class="card"><h3>Aplicaciones que más archivos innecesarios acumulan</h3><div class="grid g2">${wasteTop.map((w) => `<div class="drive" style="cursor:default;display:block"><div class="row between"><span class="row" style="gap:10px;min-width:0"><span class="app-ic" data-ic="${esc(w.app)}">${esc(initials(w.app))}</span><b class="ellipsis">${esc(w.app)}</b></span><span class="orange">${fmt(w.junk)} innecesarios</span></div><div class="dim small" style="margin:4px 0 8px">Total ${fmt(w.total)} · caché ${fmt(w.cache)} · temporales ${fmt(w.temp)} · logs ${fmt(w.logs)} · actualizaciones ${fmt(w.update)}</div>${seg(w)}</div>`).join('')}</div>
          <div class="row wrap small muted mt" style="gap:16px">${[['Esenciales (instalación)', '#6366f1'], ['Datos / proyectos', '#3b82f6'], ['Cachés', '#a855f7'], ['Temporales', '#facc15'], ['Registros', '#94a3b8'], ['Actualizaciones', '#38bdf8']].map(([l, c]) => `<span class="row" style="gap:6px"><i style="width:10px;height:10px;border-radius:3px;background:${c}"></i>${l}</span>`).join('')}</div>
          <div class="mt"><button class="btn small" data-nav="clean">Limpiar cachés de aplicaciones</button></div></div>` : ''}
        <div class="card mt"><h3>Programas instalados <span class="right muted">${rows.length}</span></h3><div class="table-box"><table><thead><tr><th>Aplicación</th><th>Editor</th><th>Versión</th><th>Desglose</th><th style="text-align:right">Tamaño</th><th></th></tr></thead><tbody>
          ${rows.map((a) => `<tr><td><div class="row" style="gap:12px"><span class="app-ic" data-ic="${esc(a.name)}">${esc(initials(a.name))}</span><b>${esc(a.name)}</b></div></td><td class="muted ellipsis" style="max-width:180px">${esc(a.publisher || '')}</td><td class="muted">${esc(a.version || '')}</td><td style="width:180px">${a.w ? seg(a.w) : '<span class="dim small">—</span>'}</td><td style="text-align:right">${a.total ? fmt(a.total) : '<span class="dim">—</span>'}${a.w ? '' : a.estimatedSize ? ' <span class="dim small">(declarado)</span>' : ''}</td><td>${a.location ? `<button class="btn small ghost" data-reveal="${esc(a.location)}">${icon('folder')}</button>` : ''}</td></tr>`).join('')}
        </tbody></table></div><div class="row mt"><button class="btn small" id="open-apps">Desinstalar programas (Configuración de Windows)</button></div></div>
        ${orphan.length ? `<div class="card mt"><h3>Datos sin programa instalado asociado</h3><p class="muted small" style="margin:-6px 0 12px">Carpetas de datos que no coinciden con ningún programa registrado. Algunas son de juegos o herramientas portables; las inactivas aparecen como residuos en Limpieza Inteligente.</p><div class="table-box"><table><tbody>${orphan.map((w) => `<tr><td><b>${esc(w.app)}</b></td><td class="path">${esc(w.folders.map((f) => f.path).join(' · '))}</td><td style="text-align:right">${fmt(w.total)}</td><td><button class="btn small ghost" data-reveal="${esc(w.folders[0].path)}">${icon('folder')}</button></td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
      $('#open-apps').onclick = () => gc.tool('apps-settings');
      // Cargar los iconos reales en segundo plano, por lotes.
      const need = rows.filter((a) => !S.appIcons[a.name]);
      const paint = () => $$('.app-ic[data-ic]', el).forEach((n) => { const u = S.appIcons[n.dataset.ic]; if (u && !n.classList.contains('img')) { n.classList.add('img'); n.innerHTML = `<img src="${u}" alt="">`; } });
      paint();
      for (let i = 0; i < need.length; i += 25) {
        const got = await gc.appIcons(need.slice(i, i + 25).map((a) => ({ name: a.name, icon: a.icon, location: a.location })));
        Object.assign(S.appIcons, got);
        if (!el.isConnected) return;
        paint();
      }
    },
  },

  large: {
    title: 'Archivos Grandes', sub: 'Archivos y carpetas que más ocupan, antiguos y bibliotecas de juegos',
    async render(el) {
      const scan = await getScan();
      if (!scan || !scan.deep) { el.innerHTML = emptyState('Se necesita una investigación profunda', 'Recorre tus unidades para encontrar los archivos más grandes, los más antiguos y tus bibliotecas de juegos.', true, true); return; }
      const d = scan.deep;
      const tabs = [['files', 'Archivos grandes', d.bigFiles], ['folders', 'Carpetas gigantes', d.giantFolders], ['old', 'Archivos antiguos', d.oldFiles], ['games', 'Juegos instalados', d.gameDirs], ['dev', 'Proyectos de desarrollo', d.devDirs]];
      const cur = tabs.find((t) => t[0] === S.largeTab) || tabs[0];
      const list = cur[2].slice(0, 300);
      const CATN = { personal: 'Personal', apps: 'Aplicaciones', games: 'Juegos', other: 'Otros', system: 'Sistema' };
      el.innerHTML = `<div class="tabs">${tabs.map(([k, l, arr]) => `<button data-lt="${k}" class="${k === cur[0] ? 'active' : ''}">${l} <span class="dim">${arr.length}</span></button>`).join('')}</div>
        ${cur[0] === 'old' ? `<div class="hint warn small" style="margin-bottom:14px">${icon('warn')}<div>Que un archivo sea antiguo <b>no significa que sea inútil</b>. GlitterClean nunca los elimina automáticamente: revísalos y decide tú.</div></div>` : ''}
        ${cur[0] === 'games' ? `<div class="hint small" style="margin-bottom:14px">${icon('game')}<div>Para liberar espacio de un juego, desinstálalo desde su plataforma (Steam, Epic, Xbox…) para conservar tus partidas guardadas en la nube. La fecha indica la última actualización de archivos.</div></div>` : ''}
        <div class="card" style="padding:0"><div class="table-box" style="border:0"><table><thead><tr>${cur[0] === 'files' || cur[0] === 'old' ? '<th style="width:30px"></th>' : ''}<th>${cur[0] === 'games' ? 'Juego' : 'Ruta'}</th>${cur[0] === 'dev' ? '<th>Tipo</th>' : ''}<th>Categoría</th><th>Modificado</th><th style="text-align:right">Tamaño</th><th></th></tr></thead><tbody>
          ${list.map((f, i) => `<tr>${cur[0] === 'files' || cur[0] === 'old' ? `<td><input type="checkbox" data-lsel="${i}"></td>` : ''}<td class="path" title="${esc(f.path)}" style="max-width:560px">${cur[0] === 'games' ? '<b>' + esc(f.name) + '</b> <span class="dim small">' + esc(f.path) + '</span>' : esc(f.path)}</td>${cur[0] === 'dev' ? `<td><span class="tag">${esc(f.kind)}</span></td>` : ''}<td class="muted">${esc(CATN[f.category] || (cur[0] === 'games' ? 'Juegos' : cur[0] === 'dev' ? 'Desarrollo' : '—'))}</td><td class="muted">${ago(f.mtime)}</td><td style="text-align:right"><b>${fmt(f.size)}</b></td><td><button class="btn small ghost" data-reveal="${esc(f.path)}" title="Abrir ubicación">${icon('eye')}</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nada encontrado.</td></tr>'}
        </tbody></table></div></div>
        ${cur[0] === 'files' || cur[0] === 'old' ? `<div class="sticky-bar"><div class="grow"><span class="muted small">Seleccionado: </span><b id="lsel">0 KB</b></div><button class="btn ghost" id="l-trash">${icon('trash')} Enviar a la Papelera</button><button class="btn" id="l-move">${icon('download')} Mover a otra unidad</button><button class="btn primary" id="l-q">${icon('quarantine')} Mover a cuarentena</button></div>` : ''}`;
      $$('[data-lt]', el).forEach((b) => (b.onclick = () => { S.largeTab = b.dataset.lt; go('large'); }));
      const sel = () => $$('[data-lsel]:checked', el).map((c) => list[+c.dataset.lsel]);
      if (cur[0] === 'folders' || cur[0] === 'games' || cur[0] === 'dev') { /* sin selección múltiple */ }
      $$('[data-lsel]', el).forEach((c) => (c.onchange = () => { $('#lsel').textContent = fmt(sel().reduce((a, b) => a + b.size, 0)); }));
      const q = $('#l-q');
      if (q) {
        q.onclick = async () => {
          const items = sel(); if (!items.length) return toast('Selecciona archivos primero.');
          if (!(await confirmBox('Mover a cuarentena', `Vas a mover <b>${items.length}</b> archivo(s) (${fmt(items.reduce((a, b) => a + b.size, 0))}) a la cuarentena. Confirmas que revisaste que no son documentos, proyectos o partidas que necesites. Podrás restaurarlos desde Cuarentena.`, 'Sí, mover'))) return;
          const r = await withBusy('Moviendo…', () => gc.quarantinePaths({ paths: items.map((i) => i.path), confirmedPersonal: true }));
          await afterManual(r);
        };
        $('#l-move').onclick = async () => {
          const items = sel(); if (!items.length) return toast('Selecciona archivos primero.');
                    const total = items.reduce((a, b) => a + b.size, 0);
          const targets = S.dash.drives.filter((d) => d.type === 'fixed' || d.type === 'removable').filter((d) => !items.every((i) => i.path.slice(0, 2).toUpperCase() === d.letter));
          if (!targets.length) return toast('No hay otra unidad disponible.');
          const drive = await modal(`<h2>Mover a otra unidad</h2><p class="muted" style="line-height:1.55">Se copiarán <b>${items.length}</b> elemento(s) (${fmt(total)}) a la unidad elegida, se verificará la copia y luego se liberará el espacio original. Quedarán en <span class="mono">X:\\GlitterClean Movidos</span> conservando su ruta.</p><div class="drives mt">${targets.map((d) => `<div class="drive" style="cursor:default">${icon('hdd')}<div class="grow"><div class="t"><b style="font-weight:500">${esc(d.label)} (${d.letter})</b></div><div class="muted small">${fmt(d.free)} libres</div></div></div>`).join('')}</div>`, [{ label: 'Cancelar', value: null }, ...targets.map((d) => ({ label: 'Mover a ' + d.letter, value: d.letter, cls: d.free > total ? 'primary' : 'ghost' }))]);
          if (!drive) return;
          const r = await withBusy('Moviendo y verificando…', () => gc.movePaths({ paths: items.map((i) => i.path), drive }));
          if (r.errors.length) modal(`<h2>Resultado</h2><p>${r.ok} movidos (${fmt(r.size)} liberados en el disco de origen).</p><div class="items mt small" style="padding:8px">${r.errors.slice(0, 40).map((e) => `<div class="dim">${esc(e)}</div>`).join('')}</div>`);
          else toast(`${icon('check')} ${r.ok} movidos a ${drive}: <b class="green">${fmt(r.size)}</b> liberados`);
          await refreshData(); go('large');
        };
        $('#l-trash').onclick = async () => {
          const items = sel(); if (!items.length) return toast('Selecciona archivos primero.');
          if (!(await confirmBox('Enviar a la Papelera', `Se enviarán <b>${items.length}</b> archivo(s) a la Papelera de reciclaje de Windows. El espacio se libera al vaciarla.`, 'Enviar'))) return;
          const r = await withBusy('Enviando a la Papelera…', () => gc.trashPaths({ paths: items.map((i) => i.path) }));
          toast(`${r.ok} enviados a la Papelera${r.errors.length ? ` · ${r.errors.length} errores` : ''}`);
        };
      }
    },
  },

  photos: {
    title: 'Fotos Similares', sub: 'Detecta fotos casi idénticas (ráfagas, ediciones, copias redimensionadas)',
    async render(el) {
      if (!S.info) S.info = await gc.info();
      if (!S.photoRoot) S.photoRoot = S.info.user.home + '\\Pictures';
      const p = S.photos;
      el.innerHTML = `<div class="card"><div class="row wrap"><div class="grow"><div class="muted small">Carpeta a analizar</div><div class="mono" style="margin-top:4px">${esc(S.photoRoot)}</div></div><button class="btn ghost" id="ph-pick">${icon('folder')} Cambiar carpeta</button><button class="btn primary" id="ph-scan">${icon('scan')} Buscar fotos similares</button></div><div id="ph-prog" class="mt" style="display:none"><div class="progress"><i id="ph-bar" style="width:0"></i></div><div class="muted small" id="ph-txt" style="margin-top:6px"></div></div></div>
        ${p ? `<div class="stats mt" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><div class="l">Imágenes analizadas</div><div class="v">${p.scanned.toLocaleString('es')}</div></div><div class="stat"><div class="l">Grupos similares</div><div class="v">${p.groups.length}</div></div><div class="stat"><div class="l">Recuperable</div><div class="v green">${fmt(p.groups.reduce((a, g) => a + g.wasted, 0))}</div></div></div>
          <div class="hint small mt">${icon('info')}<div>En cada grupo se conserva la foto de mayor resolución (borde verde). Marca las que quieras mover a cuarentena.</div></div>
          ${p.groups.slice(0, 100).map((g, gi) => `<div class="card mt"><div class="photo-grid">${g.files.map((f, fi) => `<label class="photo ${fi === 0 ? 'keep' : ''}"><img src="${f.thumb}" alt=""><div class="m"><div class="row between">${fi === 0 ? '<span class="green">Mejor</span>' : `<input type="checkbox" data-ph="${gi}:${fi}" checked>`}<span>${fmt(f.size)}</span></div><div class="dim ellipsis" title="${esc(f.path)}">${esc(f.path.split('\\').pop())}</div><div class="dim">${f.dims}</div></div></label>`).join('')}</div></div>`).join('')}
          ${p.groups.length ? `<div class="sticky-bar"><div class="grow muted">Las fotos marcadas irán a cuarentena reversible.</div><button class="btn primary" id="ph-run">${icon('quarantine')} Mover seleccionadas a cuarentena</button></div>` : '<div class="card mt empty">' + icon('check') + '<h3>No se encontraron fotos similares</h3></div>'}` : ''}`;
      $('#ph-pick').onclick = async () => { const f = await gc.pickFolder(); if (f) { S.photoRoot = f; S.photos = null; go('photos'); } };
      $('#ph-scan').onclick = async () => {
        $('#ph-prog').style.display = 'block'; $('#ph-scan').disabled = true;
        const off = gc.onPhotosProgress((pr) => { $('#ph-bar').style.width = (pr.done / Math.max(1, pr.total)) * 100 + '%'; $('#ph-txt').textContent = `${pr.done} de ${pr.total} imágenes`; });
        S.photos = await gc.scanPhotos(S.photoRoot); off(); go('photos');
      };
      const run = $('#ph-run');
      if (run) run.onclick = async () => {
        const paths = $$('[data-ph]:checked', el).map((c) => { const [gi, fi] = c.dataset.ph.split(':').map(Number); return p.groups[gi].files[fi].path; });
        if (!paths.length) return;
        if (!(await confirmBox('Mover fotos a cuarentena', `Se moverán <b>${paths.length}</b> fotos a cuarentena. Siempre se conserva la mejor de cada grupo.`, 'Mover'))) return;
        const r = await withBusy('Moviendo fotos…', () => gc.quarantinePaths({ paths, confirmedPersonal: true }));
        S.photos = null; await afterManual(r);
      };
    },
  },

  tools: {
    title: 'Herramientas', sub: 'Utilidades del sistema para recuperar espacio de forma segura',
    async render(el) {
      el.innerHTML = '<div class="empty">Cargando…</div>';
      const [rb, hib, admin] = await Promise.all([gc.tool('recycle-size'), gc.tool('hibernation'), gc.tool('is-admin')]);
      const card = (ic, t, d, btn, id, cls = '') => `<div class="card"><h3>${icon(ic)} ${t}</h3><p class="muted" style="line-height:1.5;min-height:58px">${d}</p><button class="btn ${cls} mt" id="${id}">${btn}</button></div>`;
      el.innerHTML = `${admin ? '' : `<div class="hint warn" style="margin-bottom:18px">${icon('lock')}<div class="grow">GlitterClean no se está ejecutando como administrador. Algunas limpiezas del sistema (Windows Update, temporales de Windows) requieren permisos elevados.</div><button class="btn small" id="t-admin">Reiniciar como administrador</button></div>`}
        <div class="grid" style="grid-template-columns:repeat(3,1fr)">
          ${card('trash', 'Papelera de reciclaje', `Contiene <b>${rb.count}</b> elementos que ocupan <b>${fmt(rb.size)}</b>. Vaciarla es definitivo.`, 'Vaciar papelera', 't-rb', 'danger')}
          ${card('windows', 'Liberador de espacio de Windows', 'Herramienta oficial para eliminar Windows.old, archivos de actualizaciones y paquetes de controladores antiguos.', 'Abrir Liberador', 't-cm')}
          ${card('refresh', 'Sensor de almacenamiento', 'Configura Windows para limpiar automáticamente temporales y la papelera de forma periódica.', 'Abrir configuración', 't-ss')}
          ${card('bolt', 'Archivo de hibernación', hib ? `El archivo hiberfil.sys ${hib.size ? 'ocupa <b>' + fmt(hib.size) + '</b>' : 'está activo'}. Si no usas la hibernación puedes desactivarla ejecutando como administrador: <span class="mono">powercfg /h off</span>` : 'La hibernación está desactivada o no se detectó hiberfil.sys.', 'Más información', 't-hib', 'ghost')}
          ${card('quarantine', 'Carpeta de cuarentena', 'Abre la carpeta donde GlitterClean guarda los archivos en cuarentena del disco del sistema.', 'Abrir carpeta', 't-q', 'ghost')}
          ${card('apps', 'Aplicaciones de Windows', 'Desinstala programas que ya no usas desde la configuración oficial de Windows.', 'Abrir Aplicaciones', 't-apps', 'ghost')}
        </div>`;
      const a = $('#t-admin'); if (a) a.onclick = () => gc.tool('admin');
      $('#t-rb').onclick = async () => { if (!rb.size) return toast('La papelera ya está vacía.'); if (!(await confirmBox('Vaciar papelera', `Se eliminarán definitivamente ${rb.count} elementos (${fmt(rb.size)}). Esta acción no se puede deshacer.`, 'Vaciar', 'danger'))) return; await withBusy('Vaciando papelera…', () => gc.tool('empty-recycle')); toast('Papelera vaciada.'); await refreshData(); go('tools'); };
      $('#t-cm').onclick = () => gc.tool('cleanmgr');
      $('#t-ss').onclick = () => gc.tool('storagesense');
      $('#t-hib').onclick = () => modal('<h2>Archivo de hibernación</h2><p class="muted" style="line-height:1.6">hiberfil.sys guarda el contenido de la memoria RAM cuando el equipo hiberna y también se usa para el "Inicio rápido". Suele ocupar el 40–75% de tu RAM. Desactivarlo libera ese espacio, pero perderás la hibernación y el inicio rápido.<br><br>Para desactivarlo abre una terminal como administrador y ejecuta:<br><span class="mono">powercfg /h off</span><br>Para volver a activarlo: <span class="mono">powercfg /h on</span></p>');
      $('#t-q').onclick = () => gc.tool('open-quarantine');
      $('#t-apps').onclick = () => gc.tool('apps-settings');
    },
  },

  startup: {
    title: 'Administrar Inicio', sub: 'Programas que se ejecutan al iniciar Windows',
    async render(el) {
      el.innerHTML = '<div class="empty">Cargando…</div>';
      const items = await gc.startup();
      el.innerHTML = `<div class="hint small">${icon('info')}<div class="grow">Los programas de inicio no ocupan espacio por sí mismos, pero muchos generan cachés y registros constantemente. Para activarlos o desactivarlos de forma segura usa las herramientas oficiales de Windows.</div><button class="btn small" id="s-tm">Administrador de tareas</button><button class="btn small" id="s-set">Configuración</button></div>
        <div class="card mt" style="padding:0"><div class="table-box" style="border:0"><table><thead><tr><th>Programa</th><th>Estado</th><th>Ámbito</th><th>Origen</th><th>Comando</th></tr></thead><tbody>${items.map((i) => `<tr><td><b>${esc(i.name)}</b></td><td>${i.enabled ? '<span class="risk low">Habilitado</span>' : '<span class="risk none">Deshabilitado</span>'}</td><td class="muted">${esc(i.scope)}</td><td class="muted">${esc(i.source)}</td><td class="path mono" title="${esc(i.command)}">${esc(i.command)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No hay programas de inicio.</td></tr>'}</tbody></table></div></div>`;
      $('#s-tm').onclick = () => gc.tool('taskmgr');
      $('#s-set').onclick = () => gc.tool('startup-settings');
    },
  },

  quarantine: {
    title: 'Cuarentena', sub: 'Archivos retirados de forma reversible · puedes restaurarlos cuando quieras',
    async render(el) {
      const list = await gc.quarantineList();
      const settings = await gc.getSettings();
      const total = list.reduce((a, b) => a + b.size, 0);
      el.innerHTML = `<div class="stats" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><div class="l">Elementos</div><div class="v">${list.length}</div></div><div class="stat"><div class="l">Espacio en cuarentena</div><div class="v violet">${fmt(total)}</div></div><div class="stat"><div class="l">Purga automática</div><div class="v">${settings.quarantineRetentionDays} días</div></div></div>
        <div class="hint small mt">${icon('info')}<div>Mover a cuarentena es instantáneo y reversible (el archivo se traslada dentro del mismo disco). El espacio se libera al vaciar la cuarentena o automáticamente después de ${settings.quarantineRetentionDays} días.</div></div>
        <div class="row mt"><button class="btn ghost small" id="q-all">Seleccionar todo</button><div class="grow"></div><button class="btn" id="q-restore">${icon('restore')} Restaurar</button><button class="btn danger" id="q-purge">${icon('trash')} Eliminar definitivamente</button></div>
        <div class="card mt" style="padding:0"><div class="table-box" style="border:0"><table><thead><tr><th style="width:30px"></th><th>Ubicación original</th><th>Motivo</th><th>Fecha</th><th style="text-align:right">Tamaño</th></tr></thead><tbody>${list.map((q) => `<tr><td><input type="checkbox" data-q="${q.id}" ${S.qSel.has(q.id) ? 'checked' : ''}></td><td class="path" title="${esc(q.original)}">${icon(q.isDir ? 'folder' : 'file')} ${esc(q.original)}</td><td class="muted">${esc(q.label)}</td><td class="muted">${dateTime(q.date)}</td><td style="text-align:right">${fmt(q.size)}</td></tr>`).join('') || '<tr><td colspan="5"><div class="empty">' + icon('shield') + '<h3>La cuarentena está vacía</h3></div></td></tr>'}</tbody></table></div></div>`;
      $$('[data-q]', el).forEach((c) => (c.onchange = () => (c.checked ? S.qSel.add(c.dataset.q) : S.qSel.delete(c.dataset.q))));
      $('#q-all').onclick = () => { list.forEach((q) => S.qSel.add(q.id)); go('quarantine'); };
      $('#q-restore').onclick = async () => { const ids = [...S.qSel]; if (!ids.length) return toast('Selecciona elementos.'); const r = await gc.quarantineRestore(ids); S.qSel.clear(); toast(`${r.ok} restaurados${r.errors.length ? ' · ' + esc(r.errors[0]) : ''}`); await refreshData(); go('quarantine'); };
      $('#q-purge').onclick = async () => { const ids = [...S.qSel]; if (!ids.length) return toast('Selecciona elementos.'); const sz = list.filter((q) => S.qSel.has(q.id)).reduce((a, b) => a + b.size, 0); if (!(await confirmBox('Eliminar definitivamente', `Se eliminarán ${ids.length} elementos (${fmt(sz)}). <b>Esta acción no se puede deshacer.</b>`, 'Eliminar', 'danger'))) return; const r = await withBusy('Eliminando…', () => gc.quarantinePurge(ids)); S.qSel.clear(); toast(`${fmt(r.freed)} liberados definitivamente.`); await refreshData(); go('quarantine'); };
    },
  },

  history: {
    title: 'Historial y Monitoreo', sub: 'Storage Monitoring · cómo crece tu almacenamiento con el tiempo',
    async render(el) {
      const h = await gc.history();
      const letters = [...new Set(h.driveSnapshots.flatMap((s) => s.drives.map((d) => d.letter)))];
      const series = letters.map((l) => ({ name: 'Usado en ' + l, points: h.driveSnapshots.map((s) => { const d = s.drives.find((x) => x.letter === l); return d ? { x: s.date, y: d.used } : null; }).filter(Boolean) }));
      const TYPE = { scan: ['scan', 'Análisis'], clean: ['clean', 'Limpieza'], quarantine: ['quarantine', 'Cuarentena'], restore: ['restore', 'Restauración'], purge: ['trash', 'Purga'], trash: ['trash', 'Papelera'] };
      // Crecimiento de apps entre el primer y último snapshot
      const snaps = h.appSnapshots;
      let growth = [];
      if (snaps.length >= 2) { const a = snaps[0], b = snaps[snaps.length - 1]; growth = Object.entries(b.apps).map(([k, v]) => ({ app: k, delta: v - (a.apps[k] ?? v), now: v })).filter((x) => Math.abs(x.delta) > 50 * MB).sort((x, y) => y.delta - x.delta).slice(0, 8); }
      el.innerHTML = `<div class="row" style="justify-content:flex-end;margin-bottom:14px"><button class="btn" id="h-report">${icon('file')} Exportar informe</button></div><div class="stats"><div class="stat"><div class="l">Liberado en total</div><div class="v green">${fmt(h.totals.freed)}</div></div><div class="stat"><div class="l">En cuarentena</div><div class="v violet">${fmt(h.totals.quarantined)}</div></div><div class="stat"><div class="l">Análisis realizados</div><div class="v">${h.history.filter((x) => x.type === 'scan').length}</div></div><div class="stat"><div class="l">Registros de uso</div><div class="v">${h.driveSnapshots.length}</div></div></div>
        <div class="card mt"><h3>Espacio usado a lo largo del tiempo</h3>${Charts.line(series)}</div>
        <div class="grid g2 mt"><div class="card"><h3>${icon('warn')} Alertas de crecimiento</h3>${h.alerts.length ? h.alerts.map((a) => `<div class="rec" style="grid-template-columns:34px 1fr"><span class="ic warn">${icon('warn')}</span><div><div class="t">${esc(a.title)}</div><div class="muted small">${esc(a.why)}</div></div></div>`).join('') : '<div class="muted small">Sin crecimientos anómalos. GlitterClean compara cada análisis con el anterior y te avisa cuando una aplicación o carpeta crece más de lo normal.</div>'}</div>
          <div class="card"><h3>Crecimiento por aplicación</h3>${growth.length ? growth.map((g) => `<div class="cat-row" style="grid-template-columns:1fr auto"><div><div class="name"><span>${esc(g.app)}</span><span>${fmt(g.now)}</span></div></div><b class="${g.delta > 0 ? 'orange' : 'green'}">${g.delta > 0 ? '+' : '−'}${fmt(Math.abs(g.delta))}</b></div>`).join('') : '<div class="muted small">Se necesitan al menos dos análisis para comparar.</div>'}</div></div>
        <div class="card mt"><h3>Actividad</h3><div class="table-box"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th style="text-align:right">Espacio</th></tr></thead><tbody>${h.history.slice(0, 150).map((x) => `<tr><td class="muted">${dateTime(x.date)}</td><td><span class="row small" style="gap:6px">${icon((TYPE[x.type] || ['info'])[0])} ${(TYPE[x.type] || [0, x.type])[1]}</span></td><td>${esc(x.label)}<div class="dim small">${esc(x.detail || '')}</div></td><td style="text-align:right">${x.size ? fmt(x.size) : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Sin actividad todavía.</td></tr>'}</tbody></table></div></div>`;
      $('#h-report').onclick = async () => { const f = await gc.exportReport(); if (f) toast(`${icon('check')} Informe guardado: ${esc(f)}`); };
    },
  },

  auto: {
    title: 'Automatización', sub: 'Mantén tus discos limpios en piloto automático',
    async render(el) {
      const info = await gc.autoInfo();
      const ac = info.autoClean || { enabled: false, intervalDays: 7, lastRun: 0 };
      const sw = (id, on) => `<div class="switch ${on ? 'on' : ''}" id="${id}" role="switch" aria-checked="${on}"></div>`;
      el.innerHTML = `
        <div class="card"><h3>${icon('bolt')} Limpieza y monitoreo automáticos</h3>
          <div class="grid g2">
            <div class="drive" style="cursor:default;align-items:flex-start"><div class="grow"><div class="row between"><b style="font-weight:550">Limpieza automática programada</b>${sw('sw-auto', ac.enabled)}</div>
              <p class="muted small" style="margin:6px 0 10px;line-height:1.5">Analiza y elimina solo cachés y temporales de riesgo bajo (regenerables). Nunca toca archivos personales ni usa la cuarentena. Omite las apps abiertas.</p>
              <div class="row wrap"><span class="muted small">Cada</span><select class="input" id="auto-int">${[1, 3, 7, 14, 30].map((d) => `<option value="${d}" ${ac.intervalDays === d ? 'selected' : ''}>${d === 1 ? 'día' : d + ' días'}</option>`).join('')}</select><button class="btn small" id="auto-now">Ejecutar ahora</button></div>
              <div class="dim small" style="margin-top:8px">Última ejecución: ${ac.lastRun ? dateTime(ac.lastRun) : 'nunca'}</div></div></div>
            <div class="drive" style="cursor:default;align-items:flex-start;flex-direction:column;gap:14px">
              <div class="row between" style="width:100%;gap:14px"><div><b style="font-weight:550">Monitoreo en segundo plano</b><div class="muted small" style="margin-top:4px;line-height:1.45">Al cerrar la ventana, GlitterClean sigue junto al reloj vigilando el espacio y el crecimiento de apps.</div></div>${sw('sw-bg', info.background)}</div>
              <div class="row between" style="width:100%;gap:14px"><div><b style="font-weight:550">Iniciar con Windows</b><div class="muted small" style="margin-top:4px;line-height:1.45">Arranca minimizado para que la limpieza programada y las alertas funcionen siempre.</div></div>${sw('sw-login', info.openAtLogin)}</div>
            </div>
          </div>
        </div>
        <div class="card mt"><h3>${icon('tools')} Herramientas avanzadas</h3>
          <div class="grid g2">
            <div class="drive" style="cursor:default;align-items:flex-start;flex-direction:column;gap:10px"><b style="font-weight:550">${icon('file')} Informe de almacenamiento</b><div class="muted small" style="line-height:1.5">Exporta un informe HTML con el estado de tus discos, las recomendaciones y las aplicaciones que más ocupan.</div><button class="btn small" id="auto-report">Exportar informe</button></div>
            <div class="drive" style="cursor:default;align-items:flex-start;flex-direction:column;gap:10px"><b style="font-weight:550">${icon('download')} Mover a otra unidad</b><div class="muted small" style="line-height:1.5">Libera tu disco principal moviendo archivos grandes a otro disco. Se copian, se verifican y solo entonces se borra el original.</div><button class="btn small" data-nav="large">Elegir archivos grandes</button></div>
          </div>
        </div>`;
      const save = async (data) => { try { await gc.autoSettings(data); toast('Preferencia guardada.'); } catch (e) { toast(esc(e.message)); } await refreshData(); go('auto'); };
      $('#sw-auto').onclick = () => save({ autoClean: { enabled: !ac.enabled } });
      $('#auto-int').onchange = (e) => save({ autoClean: { intervalDays: +e.target.value } });
      $('#sw-bg').onclick = () => save({ background: !info.background });
      $('#sw-login').onclick = () => save({ openAtLogin: !info.openAtLogin });
      $('#auto-now').onclick = async () => { const r = await withBusy('Analizando y limpiando lo más seguro…', () => gc.autoRun()); if (r && r.error) toast(esc(r.error)); await refreshData(); go('auto'); };
      $('#auto-report').onclick = async () => { const f = await gc.exportReport(); if (f) toast(`${icon('check')} Informe guardado`); };
    },
  },

  settings: {
    title: 'Configuración', sub: 'Ajusta cómo investiga y protege GlitterClean',
    async render(el) {
      const s = await gc.getSettings();
      if (!S.info) S.info = await gc.info();
      const num = (k, l, unit, min = 1) => `<div class="field"><label>${l}</label><div class="row"><input class="input" type="number" min="${min}" data-k="${k}" value="${s[k]}" style="width:120px"><span class="muted">${unit}</span></div></div>`;
      el.innerHTML = `<div class="grid g2"><div class="card"><h3>Análisis</h3><div class="grid" style="gap:16px">${num('minLargeFileMB', 'Tamaño mínimo de "archivo grande"', 'MB')}${num('oldFileDays', 'Considerar antiguo tras', 'días')}${num('minOldFileMB', 'Tamaño mínimo de archivo antiguo', 'MB')}${num('minDuplicateMB', 'Tamaño mínimo para buscar duplicados', 'MB')}</div></div>
        <div class="card"><h3>Seguridad y monitoreo</h3><div class="grid" style="gap:16px">${num('quarantineRetentionDays', 'Purga automática de la cuarentena', 'días')}${num('growthAlertGB', 'Alertar si una app o carpeta crece más de', 'GB')}${num('lowSpacePercent', 'Avisar cuando el espacio libre baje de', '%')}</div></div></div>
        <div class="card mt"><h3>Exclusiones <span class="right"><button class="btn small" id="ex-add">${icon('folder')} Añadir carpeta</button></span></h3><p class="muted small" style="margin:-6px 0 12px">GlitterClean nunca analizará ni tocará estas carpetas.</p>${s.exclusions.length ? s.exclusions.map((x, i) => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="mono grow">${esc(x)}</span><button class="btn small ghost" data-exdel="${i}">Quitar</button></div>`).join('') : '<div class="dim small">Sin exclusiones.</div>'}</div>
        <div class="card mt"><h3>Protecciones permanentes</h3><div class="muted" style="line-height:1.7">${icon('shield')} Nunca se eliminan automáticamente documentos, escritorio, imágenes, videos, música, partidas guardadas ni bibliotecas.<br>${icon('shield')} Las carpetas del sistema (System32, WinSxS, Program Files, controladores) están bloqueadas.<br>${icon('shield')} Antes de limpiar la caché de una aplicación se verifica que no esté en ejecución.<br>${icon('shield')} Todo lo que no es regenerable pasa por cuarentena reversible.</div>
          <div class="dim small mt">Datos de la aplicación: <span class="mono">${esc(S.info.dataDir)}</span></div></div>
        <div class="row mt"><button class="btn primary" id="save">Guardar cambios</button></div>`;
      $('#save').onclick = async () => { const data = {}; $$('[data-k]', el).forEach((i) => (data[i.dataset.k] = Math.max(+i.min || 0, +i.value))); await gc.setSettings(data); toast('Configuración guardada.'); };
      $('#ex-add').onclick = async () => { const f = await gc.pickFolder(); if (f) { await gc.setSettings({ exclusions: [...s.exclusions, f] }); go('settings'); } };
      $$('[data-exdel]', el).forEach((b) => (b.onclick = async () => { const ex = s.exclusions.filter((_, i) => i !== +b.dataset.exdel); await gc.setSettings({ exclusions: ex }); go('settings'); }));
    },
  },
};

// ---------- Piezas del dashboard ----------
function catBars(u, drive) {
  const rows = [['apps', 'Aplicaciones', 'apps'], ['games', 'Juegos', 'game'], ['system', 'Sistema y Windows', 'windows'], ['personal', 'Archivos Personales', 'user'], ['other', 'Otros', 'dots']];
  const total = drive.used || Object.values(u).reduce((a, b) => a + b, 0);
  return rows.map(([k, l, ic]) => `<div class="cat-row"><span class="ic" style="color:#a5b4fc">${icon(ic)}</span><div><div class="name"><span>${l}</span><span>${fmt(u[k])}&nbsp;&nbsp;${Math.round((u[k] / total) * 100)}%</span></div><div class="bar"><i style="width:${(u[k] / total) * 100}%"></i></div></div><span></span></div>`).join('');
}
function driveCard(d) {
  const p = d.used / d.total;
  const col = p > 0.9 ? 'linear-gradient(90deg,#f43f5e,#fb7185)' : p > 0.75 ? 'linear-gradient(90deg,#f97316,#facc15)' : 'linear-gradient(90deg,#22c55e,#34d399)';
  const tcol = p > 0.9 ? 'var(--red)' : p > 0.75 ? 'var(--orange)' : 'var(--green)';
  return `<div class="drive" data-drive="${d.letter}">${icon('hdd')}<div class="grow"><div class="t"><b style="font-weight:500">${esc(d.label)} (${d.letter})</b><span style="color:${tcol}">${Math.round(p * 100)}%</span></div><div class="bar"><i style="width:${p * 100}%;background:${col}"></i></div><div class="muted small" style="margin-top:7px">${fmt(d.used)} / ${fmt(d.total)}${d.type === 'removable' ? ' · extraíble' : ''}</div></div></div>`;
}
function recCard(r) {
  return `<div class="rec"><span class="ic ${r.level}">${icon(r.level === 'info' ? 'info' : 'warn')}</span><div><div class="t">${esc(r.title)}</div><div class="muted small" style="line-height:1.45">${esc(r.why)}</div><div class="meta">${riskTag(r.risk)}<span class="tag">Confianza ${r.confidence}%</span><span class="tag">${esc(r.action)}</span></div></div><button class="btn small" data-rec="${esc(r.target)}">Ver</button></div>`;
}
function bindRecs(el) {
  $$('[data-rec]', el).forEach((b) => (b.onclick = () => {
    const t = b.dataset.rec;
    if (VIEWS[t]) return go(t);
    if (t === 'duplicates' || t === 'analyzer' || t === 'tools' || t === 'history') return go(t);
    if (t.startsWith('rule:') || t.startsWith('gen:')) { S.open.add(t); S.cleanFilter = 'all'; return go('clean'); }
    go('clean');
  }));
  $$('[data-drive]', el).forEach((b) => (b.onclick = () => { if (S.dash.trees && S.dash.trees[b.dataset.drive]) { S.analyzerDrive = b.dataset.drive; S.analyzerPath = []; go('analyzer'); } else startScan('deep', [b.dataset.drive]); }));
}
function goalMini(d) {
  const g = d.goal;
  if (!g) return `<p class="muted" style="line-height:1.5">Define cuánto espacio quieres recuperar y GlitterClean buscará primero las oportunidades más seguras.</p><div class="goal-chips mt">${[10, 25, 50, 100].map((v) => `<button data-nav="goals">${v} GB</button>`).join('')}</div>`;
  const target = g.target === 'max' ? d.summary.total + g.recovered : g.target;
  const pct = target ? Math.min(1, g.recovered / target) : 0;
  return `<div class="row" style="gap:18px"><div class="goal-ring" style="width:120px;height:120px">${Charts.ring(pct, { size: 120, stroke: 11 })}<div class="center"><div style="font-size:18px;font-weight:600">${Math.round(pct * 100)}%</div></div></div><div><div class="muted small">Objetivo</div><div style="font-size:20px;font-weight:600">${fmt(target)}</div><div class="green small" style="margin-top:6px">${fmt(g.recovered)} recuperados</div><div class="orange small">${fmt(Math.max(0, target - g.recovered))} restantes</div></div></div><button class="btn block mt" data-nav="goals">Ver plan</button>`;
}

// ---------- Limpieza: tarjetas ----------
function oldest(o) { return Math.min(...o.items.map((i) => i.mtime || Date.now())); }
function opCard(o) {
  const sel = S.cleanSel.has(o.key);
  const paths = S.cleanSel.get(o.key);
  const [ic, col] = CAT_ICON[o.category] || ['file', '#a78bfa'];
  const selectable = o.action !== 'review' && o.action !== 'info';
  return `<div class="op ${sel ? 'sel' : ''} ${S.open.has(o.key) ? 'open' : ''}" data-op="${esc(o.key)}">
    <div class="op-head">${selectable ? `<input type="checkbox" data-opsel="${esc(o.key)}" ${sel ? 'checked' : ''}>` : `<span style="color:${col}">${icon(ic)}</span>`}
      <div class="grow"><div class="t">${esc(o.name)}</div><div class="a">${esc(o.app)} · ${o.itemCount.toLocaleString('es')} ${o.itemCount === 1 ? 'ubicación' : 'elementos'} · ${o.files.toLocaleString('es')} archivos${o.admin ? ' · requiere administrador' : ''}</div></div>
      ${riskTag(o.risk)}<span class="tag">Confianza ${o.confidence}%</span><div class="sz">${sel && paths ? `<span class="small muted">${fmt(o.items.filter((i) => paths.has(i.path)).reduce((a, b) => a + b.size, 0))} de </span>` : ''}${fmt(o.size)}</div><span class="chev">${icon('chevron')}</span></div>
    <div class="op-body"><div class="why">${esc(o.why)}</div><div class="row small" style="margin-bottom:10px;gap:14px"><span class="muted">Acción recomendada:</span><b>${ACTION[o.action] || o.action}</b>${o.process && o.process.length ? `<span class="dim">· Se verifica que ${esc(o.process.join(', '))} no esté abierto</span>` : ''}</div>
      ${o.items.length ? `<div class="items">${o.items.map((it) => `<div class="ir">${selectable ? `<input type="checkbox" data-it="${esc(o.key)}" data-path="${esc(it.path)}" ${sel && (!paths || paths.has(it.path)) ? 'checked' : ''}>` : '<span></span>'}<span class="ellipsis mono" title="${esc(it.path)}">${esc(it.path)}${it.dupOf ? ` <span class="dim">(copia de ${esc(it.dupOf.split('\\').pop())})</span>` : ''}${it.daysIdle ? ` <span class="dim">· sin uso hace ${it.daysIdle} días</span>` : ''}</span><span class="dim">${it.mtime ? ago(it.mtime) : ''}</span><b>${fmt(it.size)}</b><button class="btn small ghost" data-reveal="${esc(it.path)}" title="Abrir ubicación">${icon('eye')}</button></div>`).join('')}${o.itemCount > o.items.length ? `<div class="ir dim">… y ${o.itemCount - o.items.length} elementos más</div>` : ''}</div>` : ''}
    </div></div>`;
}
function bindOps(el, ops) {
  $$('.op-head', el).forEach((h) => (h.onclick = (e) => {
    if (e.target.closest('input,button')) return;
    const op = h.parentElement; const k = op.dataset.op;
    op.classList.toggle('open'); op.classList.contains('open') ? S.open.add(k) : S.open.delete(k);
  }));
  $$('[data-opsel]', el).forEach((c) => (c.onchange = () => {
    const k = c.dataset.opsel;
    if (c.checked) S.cleanSel.set(k, null); else S.cleanSel.delete(k);
    const card = c.closest('.op'); card.classList.toggle('sel', c.checked);
    $$('[data-it]', card).forEach((i) => (i.checked = c.checked));
    updateSelTotal(ops);
  }));
  $$('[data-it]', el).forEach((c) => (c.onchange = () => {
    const k = c.dataset.it; const op = ops.find((o) => o.key === k);
    const card = c.closest('.op');
    const checked = $$('[data-it]:checked', card).map((i) => i.dataset.path);
    if (!checked.length) S.cleanSel.delete(k);
    else if (checked.length === op.items.length && op.itemCount === op.items.length) S.cleanSel.set(k, null);
    else S.cleanSel.set(k, new Set(checked));
    $('[data-opsel]', card).checked = checked.length > 0;
    card.classList.toggle('sel', checked.length > 0);
    updateSelTotal(ops);
  }));
}
function selectedSize(ops) {
  let s = 0;
  for (const [k, paths] of S.cleanSel) { const o = ops.find((x) => x.key === k); if (!o) continue; s += paths ? o.items.filter((i) => paths.has(i.path)).reduce((a, b) => a + b.size, 0) : o.size; }
  return s;
}
function updateSelTotal(ops) { const e = $('#sel-total'); if (e) e.textContent = fmt(selectedSize(ops)) + (S.cleanSel.size ? ` · ${S.cleanSel.size} grupos` : ''); }
async function runClean(ops) {
  const sel = [...S.cleanSel].map(([key, paths]) => ({ key, paths: paths ? [...paths] : undefined })).filter((s) => ops.find((o) => o.key === s.key));
  if (!sel.length) { toast('Selecciona al menos una oportunidad.'); return; }
  const del = sel.filter((s) => ops.find((o) => o.key === s.key).action === 'delete');
  const q = sel.filter((s) => ops.find((o) => o.key === s.key).action === 'quarantine');
  const other = sel.filter((s) => !['delete', 'quarantine'].includes(ops.find((o) => o.key === s.key).action));
  const name = (s) => esc(ops.find((o) => o.key === s.key).name);
  const body = `${del.length ? `<p><b class="green">Se eliminará (regenerable):</b></p><ul style="margin:6px 0 12px 18px">${del.map((s) => `<li>${name(s)}</li>`).join('')}</ul>` : ''}${q.length ? `<p><b class="violet">Se moverá a cuarentena (reversible):</b></p><ul style="margin:6px 0 12px 18px">${q.map((s) => `<li>${name(s)}</li>`).join('')}</ul>` : ''}${other.length ? `<p><b>Otras acciones:</b></p><ul style="margin:6px 0 12px 18px">${other.map((s) => `<li>${name(s)} — ${ACTION[ops.find((o) => o.key === s.key).action]}</li>`).join('')}</ul>` : ''}<p>Total aproximado: <b>${fmt(selectedSize(ops))}</b>. Cierra los navegadores y aplicaciones afectadas para un mejor resultado.</p>`;
  if (!(await confirmBox('Confirmar limpieza', body, 'Limpiar ahora'))) return;
  await cleanWithProgress(sel);
  S.cleanSel.clear();
  await refreshData();
  go('clean');
}
async function withBusy(text, fn) {
  const o = document.createElement('div');
  o.className = 'overlay';
  o.innerHTML = `<div class="modal" style="text-align:center;width:360px"><div class="scan-anim"></div><h2>${text}</h2><p class="muted small">No cierres GlitterClean.</p></div>`;
  $('#layer').appendChild(o);
  try { return await fn(); } finally { o.remove(); }
}
async function afterManual(r) {
  const msg = `${r.ok} elemento(s) en cuarentena (${fmt(r.size)})${r.errors.length ? ` · ${r.errors.length} omitidos` : ''}`;
  if (r.errors.length) modal(`<h2>Resultado</h2><p>${msg}</p><div class="items mt small" style="padding:8px">${r.errors.slice(0, 50).map((e) => `<div class="dim">${esc(e)}</div>`).join('')}</div>`);
  else toast(icon('check') + ' ' + msg);
  await refreshData();
  go(S.view);
}

// ---------- Inicio ----------
(async () => {
  S.info = await gc.info();
  renderShell();
  $('#btn-scan').onclick = () => startScan();
  $('#btn-refresh').onclick = async () => { await refreshData(); go(S.view); toast('Datos actualizados.'); };
  $('#btn-goal').onclick = () => go('goals');
  await refreshData();
  go('dashboard');
})();
