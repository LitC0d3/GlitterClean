// Crea node_modules/electron/dist/GlitterClean.exe: una copia de electron.exe con el
// icono, nombre y descripción de GlitterClean. Así la barra de tareas, el Administrador
// de tareas y las notificaciones muestran "GlitterClean" en lugar de "Electron".
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'node_modules', 'electron', 'dist');
const src = path.join(dist, 'electron.exe');
const dst = path.join(dist, 'GlitterClean.exe');
const icon = path.join(root, 'assets', 'icon.ico');
const { version } = require('../package.json');

(async () => {
  if (process.platform !== 'win32' || !fs.existsSync(src)) return;
  let rcedit;
  try { rcedit = require('rcedit'); rcedit = rcedit.rcedit || rcedit; } catch { console.log('rcedit no disponible; se usará electron.exe'); return; }
  fs.copyFileSync(src, dst);
  await rcedit(dst, {
    icon,
    'file-version': version,
    'product-version': version,
    'version-string': { ProductName: 'GlitterClean', FileDescription: 'GlitterClean', CompanyName: 'GlitterClean', OriginalFilename: 'GlitterClean.exe', InternalName: 'GlitterClean', LegalCopyright: '' },
  });
  console.log('GlitterClean.exe listo');
})().catch((e) => { console.error('No se pudo crear GlitterClean.exe:', e.message); });
