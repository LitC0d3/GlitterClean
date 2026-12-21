// Verificación rápida de sintaxis de todos los archivos JavaScript del proyecto.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
walk(path.join(__dirname, '..', 'src')); walk(__dirname);
let bad = 0;
for (const f of files) { try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { bad++; console.error('✗', f, '\n', String(e.stderr)); } }
console.log(bad ? `${bad} archivo(s) con errores` : `✓ ${files.length} archivos sin errores de sintaxis`);
process.exit(bad ? 1 : 0);
