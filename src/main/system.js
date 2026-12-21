// Información del sistema: unidades, aplicaciones instaladas, procesos y elementos de inicio.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8', ...opts }, (err, stdout) => {
      resolve(err && !stdout ? '' : stdout || '');
    });
  });
}

function ps(script) {
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
    '[Console]::OutputEncoding=[Text.Encoding]::UTF8;' + script]);
}

// ---------- Unidades ----------
async function getDrives() {
  const drives = [];
  let meta = {};
  try {
    const out = await ps('Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID,VolumeName,DriveType,FileSystem | ConvertTo-Json -Compress');
    const arr = [].concat(JSON.parse(out || '[]'));
    for (const d of arr) meta[d.DeviceID] = d;
  } catch { /* sin metadatos */ }
  for (let c = 65; c <= 90; c++) {
    const letter = String.fromCharCode(c) + ':';
    const root = letter + '\\';
    try {
      const st = fs.statfsSync(root);
      const total = st.blocks * st.bsize;
      if (!total) continue;
      const free = st.bavail * st.bsize;
      const m = meta[letter] || {};
      drives.push({
        letter, root, total, free, used: total - free,
        label: m.VolumeName || (letter === 'C:' ? 'OS' : 'Disco local'),
        type: m.DriveType === 2 ? 'removable' : m.DriveType === 4 ? 'network' : m.DriveType === 5 ? 'optical' : 'fixed',
        fs: m.FileSystem || '',
        system: root.toUpperCase() === (process.env.SystemDrive || 'C:').toUpperCase() + '\\',
      });
    } catch { /* no existe */ }
  }
  return drives;
}

// ---------- Aplicaciones instaladas (registro) ----------
function parseRegUninstall(text) {
  const apps = [];
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    if (/^HKEY_/.test(raw)) { if (cur && cur.name) apps.push(cur); cur = { key: raw.trim() }; continue; }
    const m = raw.match(/^\s+(\S+)\s+REG_\w+\s+(.*)$/);
    if (!m || !cur) continue;
    const [, k, v] = m;
    if (k === 'DisplayName') cur.name = v.trim();
    else if (k === 'Publisher') cur.publisher = v.trim();
    else if (k === 'InstallLocation') cur.location = v.trim().replace(/^"|"$/g, '').replace(/\\$/, '');
    else if (k === 'EstimatedSize') cur.estimatedSize = parseInt(v, 16) * 1024 || 0;
    else if (k === 'DisplayVersion') cur.version = v.trim();
    else if (k === 'InstallDate') cur.installDate = v.trim();
    else if (k === 'DisplayIcon') cur.icon = v.trim().replace(/,.*$/, '').replace(/^"|"$/g, '');
    else if (k === 'UninstallString') cur.uninstall = v.trim();
    else if (k === 'SystemComponent' && v.trim() === '0x1') cur.system = true;
  }
  if (cur && cur.name) apps.push(cur);
  return apps;
}

async function getInstalledApps() {
  const keys = [
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  ];
  const outs = await Promise.all(keys.map((k) => run('reg.exe', ['query', k, '/s'])));
  const map = new Map();
  for (const out of outs) {
    for (const a of parseRegUninstall(out)) {
      if (a.system || /^(KB\d+|Security Update|Update for)/i.test(a.name)) continue;
      const id = a.name.toLowerCase();
      if (!map.has(id)) map.set(id, a);
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- Procesos en ejecución ----------
async function getRunningProcesses() {
  const out = await run('tasklist.exe', ['/fo', 'csv', '/nh']);
  const set = new Set();
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^"([^"]+)"/);
    if (m) set.add(m[1].toLowerCase());
  }
  return set;
}

// ---------- Inicio ----------
async function getStartupItems() {
  const items = [];
  const keys = [
    ['HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', 'Usuario actual'],
    ['HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run', 'Todos los usuarios'],
    ['HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run', 'Todos los usuarios (32 bits)'],
  ];
  const approvedOut = await run('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run']);
  const approvedLM = await run('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run']);
  const disabled = new Set();
  for (const line of (approvedOut + '\n' + approvedLM).split(/\r?\n/)) {
    const m = line.match(/^\s+(.+?)\s+REG_BINARY\s+([0-9A-F]+)/i);
    if (m && /^0[3]/.test(m[2])) disabled.add(m[1].toLowerCase());
  }
  for (const [key, scope] of keys) {
    const out = await run('reg.exe', ['query', key]);
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/^\s+(.+?)\s+REG_(?:EXPAND_)?SZ\s+(.*)$/);
      if (m) items.push({ name: m[1], command: m[2], scope, source: 'Registro', enabled: !disabled.has(m[1].toLowerCase()) });
    }
  }
  const folders = [
    [path.join(process.env.APPDATA || '', 'Microsoft\\Windows\\Start Menu\\Programs\\Startup'), 'Usuario actual'],
    [path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs\\StartUp'), 'Todos los usuarios'],
  ];
  for (const [dir, scope] of folders) {
    try {
      for (const f of fs.readdirSync(dir)) {
        if (f.toLowerCase() === 'desktop.ini') continue;
        items.push({ name: f.replace(/\.lnk$/i, ''), command: path.join(dir, f), scope, source: 'Carpeta Inicio', enabled: true });
      }
    } catch { /* ignorar */ }
  }
  return items;
}

async function getRecycleBinSize() {
  const out = await ps("$s=(New-Object -ComObject Shell.Application).NameSpace(10); $t=0; $n=0; foreach($i in $s.Items()){ $t+= [int64]$i.ExtendedProperty('Size'); $n++ }; \"$t|$n\"");
  const [size, count] = (out.trim() || '0|0').split('|').map(Number);
  return { size: size || 0, count: count || 0 };
}

async function emptyRecycleBin() {
  await ps('Clear-RecycleBin -Force -ErrorAction SilentlyContinue');
  return true;
}

function hibernationInfo() {
  try {
    const st = fs.statSync('C:\\hiberfil.sys');
    return { size: st.size };
  } catch (e) {
    // El archivo existe pero está bloqueado: estimamos por listado del directorio.
    try {
      const ents = fs.readdirSync('C:\\');
      if (ents.some((n) => n.toLowerCase() === 'hiberfil.sys')) return { size: null, exists: true };
    } catch { /* */ }
    return null;
  }
}

module.exports = {
  getDrives, getInstalledApps, getRunningProcesses, getStartupItems,
  getRecycleBinSize, emptyRecycleBin, hibernationInfo, ps, run,
  userInfo: () => ({ name: os.userInfo().username, home: os.homedir(), host: os.hostname() }),
};
