// Recorrido de carpetas por eventos. Usa fastwalk.exe (nativo) si existe; si no, un recorrido en JS.
// handlers: enter(name, fullPath) -> false para ignorar el subárbol; file(name, size, mtime, dirPath); leave(fullPath)
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

let helper = null;
function setHelper(p) { helper = p && fs.existsSync(p) ? p : null; }

function walkJS(root, excludes, h) {
  const ex = new Set(excludes.map((e) => e.toLowerCase()));
  const visit = (dir) => {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const dirs = [];
    for (const e of ents) {
      if (e.isSymbolicLink()) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { dirs.push([e.name, full]); continue; }
      if (!e.isFile()) continue;
      let st; try { st = fs.lstatSync(full); } catch { continue; }
      h.file(e.name, st.size, st.mtimeMs, dir);
    }
    for (const [name, full] of dirs) {
      if (ex.has(full.toLowerCase())) continue;
      if (h.enter(name, full) === false) continue;
      visit(full);
      h.leave(full);
    }
  };
  visit(root);
  return Promise.resolve();
}

function walkNative(root, excludes, h, isCancelled) {
  return new Promise((resolve) => {
    let exFile = null;
    const args = [root];
    if (excludes.length) {
      exFile = path.join(os.tmpdir(), 'gc-ex-' + process.pid + '-' + Date.now() + '.txt');
      fs.writeFileSync(exFile, excludes.join('\n'), 'utf8');
      args.push(exFile);
    }
    const child = spawn(helper, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const stack = [root.replace(/\\+$/, '') || root];
    let skipDepth = 0; // >0 = dentro de un subárbol ignorado
    let rest = '';
    const handle = (line) => {
      const c = line.charCodeAt(0);
      if (c === 70) { // F
        if (skipDepth) return;
        const a = line.indexOf('\t', 2), b = line.indexOf('\t', a + 1);
        h.file(line.slice(b + 1), +line.slice(2, a), +line.slice(a + 1, b), stack[stack.length - 1]);
      } else if (c === 68) { // D
        const name = line.slice(2);
        const full = stack[stack.length - 1] + '\\' + name;
        stack.push(full);
        if (skipDepth) { skipDepth++; return; }
        if (h.enter(name, full) === false) skipDepth = 1;
      } else if (c === 85) { // U
        const full = stack.pop();
        if (skipDepth) { skipDepth--; return; }
        h.leave(full);
      }
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      if (isCancelled && isCancelled()) { child.kill(); return; }
      const data = rest + chunk;
      let start = 0, i;
      while ((i = data.indexOf('\n', start)) !== -1) { handle(data.slice(start, i)); start = i + 1; }
      rest = data.slice(start);
    });
    const done = () => { if (rest) handle(rest); rest = ''; if (exFile) fs.rm(exFile, () => {}); resolve(); };
    child.on('close', done);
    child.on('error', () => { if (exFile) fs.rm(exFile, () => {}); walkJS(root, excludes, h).then(resolve); });
  });
}

function walk(root, excludes, handlers, isCancelled) {
  const h = { enter: () => true, file: () => {}, leave: () => {}, ...handlers };
  return helper ? walkNative(root, excludes || [], h, isCancelled) : walkJS(root, excludes || [], h);
}

module.exports = { walk, setHelper, usingNative: () => !!helper };
