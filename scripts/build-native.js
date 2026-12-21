// Compila el enumerador nativo (src/native/fastwalk.cs -> build-native/bin/fastwalk.exe) con el
// csc.exe de .NET Framework que ya trae Windows. Se ejecuta antes de crear el instalador.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'src', 'native', 'fastwalk.cs');
const out = path.join(root, 'build-native', 'bin', 'fastwalk.exe');
const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');

if (!fs.existsSync(csc)) { console.error('No se encontró csc.exe (.NET Framework 4).'); process.exit(1); }
if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) { console.log('✓ build-native/bin/fastwalk.exe ya está actualizado'); process.exit(0); }
fs.mkdirSync(path.dirname(out), { recursive: true });
execFileSync(csc, ['/nologo', '/optimize+', '/platform:x64', '/out:' + out, src], { stdio: 'inherit' });
console.log('✓ build-native/bin/fastwalk.exe compilado');
