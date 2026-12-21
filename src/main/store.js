// Persistencia simple en JSON dentro de la carpeta de datos del usuario.
const fs = require('fs');
const path = require('path');

class Store {
  constructor(dir, name, defaults) {
    this.file = path.join(dir, name + '.json');
    this.defaults = defaults;
    fs.mkdirSync(dir, { recursive: true });
    try {
      this.data = { ...structuredClone(defaults), ...JSON.parse(fs.readFileSync(this.file, 'utf8')) };
    } catch {
      this.data = structuredClone(defaults);
    }
  }
  get(key) { return this.data[key]; }
  set(key, value) { this.data[key] = value; this.save(); }
  save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1));
    fs.renameSync(tmp, this.file);
  }
}

const DEFAULT_SETTINGS = {
  minLargeFileMB: 250,
  oldFileDays: 180,
  minOldFileMB: 50,
  minDuplicateMB: 1,
  quarantineRetentionDays: 14,
  growthAlertGB: 2,
  lowSpacePercent: 10,
  exclusions: [],
  scanHidden: true,
};

module.exports = { Store, DEFAULT_SETTINGS };
