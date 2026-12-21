// Herramientas extra: mover archivos a otra unidad e informe de almacenamiento.
const fs = require('fs');
const path = require('path');
const { safetyCheck, dirSize } = require('./actions');

const APP_ZONES = /^[a-z]:\\(program files( \(x86\))?|programdata|windows)(\\|$)|\\appdata(\\|$)/i;
async function moveToDrive(paths, destDrive, freeBytes) {
  const out = { ok: 0, size: 0, errors: [], moved: [] };
  const destRoot = destDrive.toUpperCase().slice(0, 2) + '\\GlitterClean Movidos';
  let needed = 0;
  const items = [];
  for (const p of paths) {
    const reason = safetyCheck(p, { allowPersonal: true });
    if (reason) { out.errors.push(`${p}: ${reason}`); continue; }
    if (APP_ZONES.test(p)) { out.errors.push(`${p}: pertenece a un programa; muévelo desde su instalador o configuración`); continue; }
    if (p.slice(0, 2).toUpperCase() === destDrive.slice(0, 2).toUpperCase()) { out.errors.push(`${p}: ya está en ${destDrive}`); continue; }
    let size;
    try { size = dirSize(p); } catch (e) { out.errors.push(`${p}: ${e.message}`); continue; }
    needed += size;
    items.push({ p, size });
  }
  if (needed > freeBytes * 0.95) { out.errors.unshift(`No hay espacio suficiente en ${destDrive} (necesario ${(needed / 1e9).toFixed(1)} GB)`); return out; }
  for (const { p, size } of items) {
    const rel = p.slice(3); // sin "C:\"
    const dest = path.join(destRoot, p[0].toUpperCase(), rel);
    try {
      if (fs.existsSync(dest)) throw new Error('ya existe en el destino');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      await fs.promises.cp(p, dest, { recursive: true, preserveTimestamps: true, errorOnExist: true, force: false });
      const copied = dirSize(dest);
      if (copied !== size) { fs.rmSync(dest, { recursive: true, force: true }); throw new Error('la copia no coincide; no se eliminó el original'); }
      fs.rmSync(p, { recursive: true, force: true });
      out.ok++; out.size += size; out.moved.push({ from: p, to: dest, size });
    } catch (e) { out.errors.push(`${p}: ${e.message}`); }
  }
  return out;
}

// ---------- Informe ----------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function reportHtml({ dash, ops, fmt, user, scan }) {
  const date = new Date().toLocaleString('es');
  const drives = dash.drives.map((d) => `<tr><td>${esc(d.label)} (${d.letter})</td><td>${fmt(d.used)}</td><td>${fmt(d.free)}</td><td>${fmt(d.total)}</td><td><div class="bar"><i style="width:${Math.round((d.used / d.total) * 100)}%"></i></div>${Math.round((d.used / d.total) * 100)}%</td></tr>`).join('');
  const opsRows = ops.filter((o) => o.size > 0).slice(0, 40).map((o) => `<tr><td>${esc(o.name)}</td><td>${esc(o.app)}</td><td><span class="r ${o.risk}">${{ low: 'Bajo', medium: 'Revisar', high: 'Alto' }[o.risk] || o.risk}</span></td><td>${o.confidence}%</td><td style="text-align:right">${fmt(o.size)}</td></tr>`).join('');
  const recs = dash.recommendations.map((r) => `<li><b>${esc(r.title)}</b><br><span class="m">${esc(r.why)} · ${esc(r.action)}</span></li>`).join('');
  const apps = (scan && scan.appWaste || []).slice(0, 15).map((a) => `<tr><td>${esc(a.app)}</td><td>${fmt(a.total)}</td><td>${fmt(a.cache)}</td><td>${fmt(a.temp + a.logs + a.update)}</td></tr>`).join('');
  const giant = scan && scan.deep ? scan.deep.giantFolders.slice(0, 15).map((g) => `<tr><td>${esc(g.path)}</td><td style="text-align:right">${fmt(g.size)}</td></tr>`).join('') : '';
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Informe GlitterClean · ${esc(date)}</title><style>
  body{font-family:Segoe UI,system-ui,sans-serif;background:#f6f5fb;color:#1b1838;margin:0;padding:40px}
  .wrap{max-width:980px;margin:auto}h1{margin:0;font-size:28px}h2{font-size:18px;margin:34px 0 12px;color:#4c1d95}
  .sub{color:#6b6790;margin-top:6px}.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:24px}
  .k{background:#fff;border:1px solid #e5e1f5;border-radius:12px;padding:16px}.k .l{color:#6b6790;font-size:13px}.k .v{font-size:26px;font-weight:650;margin-top:4px}
  table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e5e1f5;border-radius:12px;overflow:hidden}
  th,td{padding:9px 12px;border-bottom:1px solid #eeebf8;text-align:left;font-size:13.5px}th{background:#f1eefb;color:#4b4672;font-weight:600}
  .bar{display:inline-block;width:90px;height:6px;background:#eeebf8;border-radius:6px;margin-right:8px;vertical-align:middle;overflow:hidden}.bar i{display:block;height:100%;background:#7c3aed}
  .r{padding:2px 8px;border-radius:10px;font-size:12px}.r.low{background:#dcfce7;color:#166534}.r.medium{background:#fef9c3;color:#854d0e}.r.high{background:#ffedd5;color:#9a3412}
  ul{background:#fff;border:1px solid #e5e1f5;border-radius:12px;padding:16px 16px 16px 34px;margin:0}li{margin:8px 0}.m{color:#6b6790;font-size:13px}
  footer{color:#8a86a8;font-size:12px;margin-top:40px;text-align:center}</style></head><body><div class="wrap">
  <h1>✦ Informe de almacenamiento GlitterClean</h1><div class="sub">${esc(user.host)} · ${esc(date)}${dash.scanMeta ? ' · último análisis ' + (dash.scanMeta.mode === 'deep' ? 'profundo' : 'rápido') : ''}</div>
  <div class="kpis"><div class="k"><div class="l">Recuperable estimado</div><div class="v" style="color:#059669">${fmt(dash.summary.total)}</div></div><div class="k"><div class="l">Riesgo bajo (regenerable)</div><div class="v">${fmt(dash.summary.safe)}</div></div><div class="k"><div class="l">Liberado con GlitterClean</div><div class="v" style="color:#7c3aed">${fmt(dash.totals.freed)}</div></div></div>
  <h2>Unidades</h2><table><tr><th>Unidad</th><th>Usado</th><th>Libre</th><th>Total</th><th>Uso</th></tr>${drives}</table>
  <h2>Recomendaciones</h2><ul>${recs || '<li>Sin recomendaciones.</li>'}</ul>
  <h2>Oportunidades de recuperación</h2><table><tr><th>Oportunidad</th><th>Aplicación</th><th>Riesgo</th><th>Confianza</th><th style="text-align:right">Espacio</th></tr>${opsRows || '<tr><td colspan="5">Ejecuta un análisis.</td></tr>'}</table>
  ${apps ? `<h2>Aplicaciones que más ocupan</h2><table><tr><th>Aplicación</th><th>Total</th><th>Caché</th><th>Temporales, logs y actualizaciones</th></tr>${apps}</table>` : ''}
  ${giant ? `<h2>Carpetas gigantes</h2><table><tr><th>Carpeta</th><th style="text-align:right">Tamaño</th></tr>${giant}</table>` : ''}
  <footer>Generado por GlitterClean · Maximum Safe Recovery</footer></div></body></html>`;
}

module.exports = { moveToDrive, reportHtml };
