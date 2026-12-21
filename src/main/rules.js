// Base de conocimiento: ubicaciones conocidas de cachés, temporales, residuos y más.
// risk: low (regenerable), medium (revisar), high (solo informativo / con mucho cuidado)
// action: 'delete' = se borra el contenido (regenerable); 'quarantine' = se mueve a cuarentena reversible.

const L = process.env.LOCALAPPDATA || '';
const R = process.env.APPDATA || '';
const U = process.env.USERPROFILE || '';
const W = process.env.SystemRoot || 'C:\\Windows';
const PD = process.env.ProgramData || 'C:\\ProgramData';
const T = process.env.TEMP || L + '\\Temp';

const CHROMIUM = [
  ['Google Chrome', L + '\\Google\\Chrome\\User Data', 'chrome.exe'],
  ['Microsoft Edge', L + '\\Microsoft\\Edge\\User Data', 'msedge.exe'],
  ['Brave', L + '\\BraveSoftware\\Brave-Browser\\User Data', 'brave.exe'],
  ['Vivaldi', L + '\\Vivaldi\\User Data', 'vivaldi.exe'],
  ['Opera', L + '\\Opera Software\\Opera Stable', 'opera.exe'],
  ['Opera GX', L + '\\Opera Software\\Opera GX Stable', 'opera.exe'],
];

const rules = [
  // ---------- Temporales ----------
  { id: 'user-temp', name: 'Archivos temporales del usuario', app: 'Windows', category: 'temp', risk: 'low', confidence: 95, action: 'delete', minAgeDays: 2,
    paths: [T], why: 'Archivos temporales creados por programas e instaladores. Solo se incluyen los que tienen más de 2 días sin modificarse.' },
  { id: 'win-temp', name: 'Temporales de Windows', app: 'Windows', category: 'temp', risk: 'low', confidence: 90, action: 'delete', minAgeDays: 2, admin: true,
    paths: [W + '\\Temp'], why: 'Carpeta temporal del sistema. Windows y los instaladores la regeneran según necesidad.' },
  { id: 'win-update', name: 'Descargas de Windows Update', app: 'Windows Update', category: 'update', risk: 'low', confidence: 85, action: 'delete', minAgeDays: 7, admin: true,
    paths: [W + '\\SoftwareDistribution\\Download'], why: 'Paquetes de actualización ya descargados. Windows vuelve a descargarlos si hacen falta.' },
  { id: 'delivery-opt', name: 'Caché de Optimización de distribución', app: 'Windows Update', category: 'update', risk: 'low', confidence: 85, action: 'delete', admin: true,
    paths: [W + '\\ServiceProfiles\\NetworkService\\AppData\\Local\\Microsoft\\Windows\\DeliveryOptimization\\Cache'], why: 'Copias de actualizaciones compartidas con otros equipos. Es seguro liberarlas.' },
  { id: 'win-old', name: 'Instalación anterior de Windows (Windows.old)', app: 'Windows', category: 'update', risk: 'medium', confidence: 80, action: 'tool', admin: true,
    paths: ['C:\\Windows.old', 'C:\\$Windows.~BT', 'C:\\$Windows.~WS'], why: 'Restos de una actualización mayor de Windows. Solo sirven para volver a la versión anterior. Se recomienda eliminarlos con el Liberador de espacio de Windows.' },
  { id: 'crash-dumps', name: 'Volcados de memoria y errores', app: 'Windows', category: 'logs', risk: 'low', confidence: 90, action: 'delete',
    paths: [L + '\\CrashDumps', W + '\\Minidump', W + '\\MEMORY.DMP', L + '\\Microsoft\\Windows\\WER\\ReportArchive', L + '\\Microsoft\\Windows\\WER\\ReportQueue', PD + '\\Microsoft\\Windows\\WER\\ReportArchive', PD + '\\Microsoft\\Windows\\WER\\ReportQueue'],
    why: 'Informes de errores y volcados de bloqueos antiguos. Solo son útiles para diagnóstico.' },
  { id: 'win-logs', name: 'Registros (logs) de Windows', app: 'Windows', category: 'logs', risk: 'low', confidence: 75, action: 'delete', minAgeDays: 14, admin: true,
    paths: [W + '\\Logs\\CBS', W + '\\Logs\\DISM', W + '\\Panther'], why: 'Registros de instalación y mantenimiento con más de 14 días.' },
  { id: 'thumbcache', name: 'Caché de miniaturas', app: 'Explorador de Windows', category: 'cache', risk: 'low', confidence: 85, action: 'delete', fileMatch: /^(thumbcache|iconcache)_.*\.db$/i,
    paths: [L + '\\Microsoft\\Windows\\Explorer'], why: 'Miniaturas de imágenes y videos. Windows las regenera al abrir las carpetas.' },
  { id: 'dx-cache', name: 'Caché de sombreadores (DirectX / GPU)', app: 'Controladores gráficos', category: 'cache', risk: 'low', confidence: 85, action: 'delete',
    paths: [L + '\\D3DSCache', L + '\\NVIDIA\\DXCache', L + '\\NVIDIA\\GLCache', L + '\\AMD\\DxCache', L + '\\AMD\\DxcCache', L + '\\AMD\\GLCache', L + '\\Intel\\ShaderCache', L + '\\NVIDIA Corporation\\NV_Cache'],
    why: 'Sombreadores compilados. Los juegos los regeneran (la primera carga puede tardar un poco más).' },
  { id: 'inet-cache', name: 'Caché de Internet de Windows', app: 'Windows', category: 'cache', risk: 'low', confidence: 85, action: 'delete',
    paths: [L + '\\Microsoft\\Windows\\INetCache', L + '\\Microsoft\\Windows\\WebCache.old'], why: 'Caché web del sistema y de aplicaciones heredadas.' },

  // ---------- Navegadores ----------
  ...CHROMIUM.map(([name, base, proc]) => ({
    id: 'browser-' + name.toLowerCase().replace(/\W+/g, '-'), name: 'Caché de ' + name, app: name, category: 'cache', risk: 'low', confidence: 90, action: 'delete', process: [proc],
    paths: ['Cache\\Cache_Data', 'Code Cache', 'GPUCache', 'Service Worker\\CacheStorage', 'Service Worker\\ScriptCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'GrShaderCache', 'ShaderCache', 'Media Cache']
      .flatMap((s) => [base + '\\*\\' + s, base + '\\' + s]),
    why: name + ' guarda copias de páginas, scripts e imágenes. No incluye contraseñas, historial ni marcadores.' })),
  { id: 'browser-firefox', name: 'Caché de Firefox', app: 'Mozilla Firefox', category: 'cache', risk: 'low', confidence: 90, action: 'delete', process: ['firefox.exe'],
    paths: [L + '\\Mozilla\\Firefox\\Profiles\\*\\cache2', L + '\\Mozilla\\Firefox\\Profiles\\*\\startupCache'], why: 'Caché web de Firefox. No incluye contraseñas, historial ni marcadores.' },

  // ---------- Aplicaciones ----------
  { id: 'discord', name: 'Caché de Discord', app: 'Discord', category: 'cache', risk: 'low', confidence: 90, action: 'delete', process: ['discord.exe'],
    paths: [R + '\\discord\\Cache', R + '\\discord\\Code Cache', R + '\\discord\\GPUCache'], why: 'Imágenes y archivos multimedia ya vistos en Discord.' },
  { id: 'teams', name: 'Caché de Microsoft Teams', app: 'Microsoft Teams', category: 'cache', risk: 'low', confidence: 85, action: 'delete', process: ['teams.exe', 'ms-teams.exe'],
    paths: [R + '\\Microsoft\\Teams\\Cache', R + '\\Microsoft\\Teams\\Service Worker\\CacheStorage', R + '\\Microsoft\\Teams\\GPUCache', L + '\\Packages\\MSTeams_8wekyb3d8bbwe\\LocalCache\\Microsoft\\MSTeams\\EBWebView\\Default\\Cache'],
    why: 'Caché de mensajes multimedia de Teams. Se vuelve a descargar al usarse.' },
  { id: 'slack', name: 'Caché de Slack', app: 'Slack', category: 'cache', risk: 'low', confidence: 85, action: 'delete', process: ['slack.exe'],
    paths: [R + '\\Slack\\Cache', R + '\\Slack\\Code Cache', R + '\\Slack\\Service Worker\\CacheStorage'], why: 'Caché de Slack. Se regenera automáticamente.' },
  { id: 'spotify', name: 'Caché de Spotify', app: 'Spotify', category: 'cache', risk: 'low', confidence: 85, action: 'delete', process: ['spotify.exe'],
    paths: [L + '\\Spotify\\Data', L + '\\Packages\\SpotifyAB.SpotifyMusic_zpdnekdrzrea0\\LocalCache\\Spotify\\Data'], why: 'Canciones en caché para reproducción. No incluye las descargas offline.' },
  { id: 'vscode', name: 'Caché de Visual Studio Code', app: 'Visual Studio Code', category: 'cache', risk: 'low', confidence: 85, action: 'delete', process: ['code.exe'],
    paths: [R + '\\Code\\Cache', R + '\\Code\\CachedData', R + '\\Code\\CachedExtensionVSIXs', R + '\\Code\\Code Cache', R + '\\Code\\GPUCache', R + '\\Code\\logs'], why: 'Caché y registros de VS Code. Configuración y extensiones no se tocan.' },
  { id: 'steam-cache', name: 'Caché web y de sombreadores de Steam', app: 'Steam', category: 'cache', risk: 'low', confidence: 80, action: 'delete', process: ['steam.exe'],
    paths: ['C:\\Program Files (x86)\\Steam\\appcache\\httpcache', 'C:\\Program Files (x86)\\Steam\\steamapps\\shadercache', 'C:\\Program Files (x86)\\Steam\\depotcache', L + '\\Steam\\htmlcache'],
    why: 'Caché del cliente Steam y sombreadores precompilados. Steam los regenera.' },
  { id: 'epic-cache', name: 'Caché de Epic Games Launcher', app: 'Epic Games', category: 'cache', risk: 'low', confidence: 80, action: 'delete', process: ['epicgameslauncher.exe'],
    paths: [L + '\\EpicGamesLauncher\\Saved\\webcache', L + '\\EpicGamesLauncher\\Saved\\webcache_4147', L + '\\EpicGamesLauncher\\Saved\\webcache_4430', L + '\\EpicGamesLauncher\\Saved\\Logs'],
    why: 'Caché web y registros del lanzador de Epic.' },
  { id: 'adobe-media', name: 'Caché multimedia de Adobe (Premiere / After Effects)', app: 'Adobe Creative Cloud', category: 'cache', risk: 'low', confidence: 85, action: 'delete', process: ['adobe premiere pro.exe', 'afterfx.exe', 'adobe media encoder.exe'],
    paths: [R + '\\Adobe\\Common\\Media Cache Files', R + '\\Adobe\\Common\\Media Cache', R + '\\Adobe\\Common\\Peak Files', L + '\\Temp\\Adobe', R + '\\Adobe\\Common\\Team Projects Cache'],
    why: 'Archivos de audio conformado y previsualizaciones. Premiere los recrea al abrir los proyectos.' },
  { id: 'adobe-ae-disk', name: 'Caché de disco de After Effects', app: 'Adobe After Effects', category: 'cache', risk: 'low', confidence: 80, action: 'delete', process: ['afterfx.exe'],
    paths: [L + '\\Temp\\Adobe\\After Effects\\Disk Cache*', U + '\\AppData\\Local\\Adobe\\After Effects\\*\\Disk Cache*'], why: 'Fotogramas renderizados temporalmente por After Effects.' },
  { id: 'resolve', name: 'Caché de DaVinci Resolve', app: 'DaVinci Resolve', category: 'cache', risk: 'low', confidence: 75, action: 'delete', process: ['resolve.exe'],
    paths: [R + '\\Blackmagic Design\\DaVinci Resolve\\Support\\CacheClip', U + '\\Videos\\CacheClip', R + '\\Blackmagic Design\\DaVinci Resolve\\logs'], why: 'Clips de render en caché de Resolve. Se regeneran desde los medios originales.' },
  { id: 'office-cache', name: 'Caché de Microsoft Office', app: 'Microsoft Office', category: 'cache', risk: 'low', confidence: 75, action: 'delete', process: ['winword.exe', 'excel.exe', 'powerpnt.exe', 'outlook.exe'],
    paths: [L + '\\Microsoft\\Office\\16.0\\OfficeFileCache', L + '\\Microsoft\\Office\\OTele'], why: 'Caché de documentos de Office ya sincronizados.' },

  // ---------- Desarrollo ----------
  { id: 'npm-cache', name: 'Caché de npm', app: 'Node.js / npm', category: 'dev', risk: 'low', confidence: 90, action: 'delete', paths: [L + '\\npm-cache\\_cacache', R + '\\npm-cache'], why: 'Paquetes descargados por npm. Se vuelven a descargar cuando se necesiten.' },
  { id: 'yarn-pnpm', name: 'Caché de Yarn / pnpm', app: 'Node.js', category: 'dev', risk: 'low', confidence: 85, action: 'delete', paths: [L + '\\Yarn\\Cache', L + '\\pnpm-cache', L + '\\pnpm\\store'], why: 'Paquetes en caché de gestores de dependencias JavaScript.' },
  { id: 'pip-cache', name: 'Caché de pip / Python', app: 'Python', category: 'dev', risk: 'low', confidence: 90, action: 'delete', paths: [L + '\\pip\\cache', L + '\\pypoetry\\Cache', L + '\\uv\\cache'], why: 'Paquetes de Python descargados previamente.' },
  { id: 'nuget-cache', name: 'Caché de NuGet', app: '.NET', category: 'dev', risk: 'medium', confidence: 80, action: 'delete', paths: [U + '\\.nuget\\packages', L + '\\NuGet\\v3-cache', L + '\\NuGet\\Cache'], why: 'Paquetes .NET. Se restauran con "dotnet restore", pero requieren conexión.' },
  { id: 'gradle-cache', name: 'Caché de Gradle', app: 'Gradle / Android', category: 'dev', risk: 'medium', confidence: 75, action: 'delete', paths: [U + '\\.gradle\\caches', U + '\\.gradle\\wrapper\\dists'], why: 'Dependencias y distribuciones de Gradle. Se vuelven a descargar al compilar.' },
  { id: 'maven-cache', name: 'Repositorio local de Maven', app: 'Java / Maven', category: 'dev', risk: 'medium', confidence: 70, action: 'delete', paths: [U + '\\.m2\\repository'], why: 'Dependencias de Java descargadas. Maven las vuelve a obtener.' },
  { id: 'cargo-cache', name: 'Caché de Cargo (Rust)', app: 'Rust', category: 'dev', risk: 'low', confidence: 80, action: 'delete', paths: [U + '\\.cargo\\registry\\cache', U + '\\.cargo\\registry\\src'], why: 'Crates descargados. Cargo los recupera automáticamente.' },
  { id: 'go-cache', name: 'Caché de compilación de Go', app: 'Go', category: 'dev', risk: 'low', confidence: 80, action: 'delete', paths: [L + '\\go-build'], why: 'Resultados de compilación de Go.' },
  { id: 'android-avd', name: 'Emuladores de Android (AVD)', app: 'Android Studio', category: 'dev', risk: 'high', confidence: 60, action: 'quarantine', paths: [U + '\\.android\\avd'], why: 'Imágenes de emuladores Android. Pueden ocupar muchos GB; elimina solo los que ya no usas.' },
  { id: 'docker', name: 'Disco virtual de Docker / WSL', app: 'Docker / WSL', category: 'dev', risk: 'high', confidence: 50, action: 'info', paths: [L + '\\Docker\\wsl', L + '\\Packages\\*\\LocalState\\ext4.vhdx'],
    why: 'Discos virtuales que crecen y no se reducen solos. Usa "docker system prune" y compacta el VHDX en lugar de borrarlo.' },
];

// Carpetas de desarrollo regenerables detectadas durante el análisis profundo.
const DEV_DIR_NAMES = {
  node_modules: 'Dependencias de Node.js (se restauran con npm install)',
  '__pycache__': 'Bytecode de Python',
  '.pytest_cache': 'Caché de pytest',
  '.mypy_cache': 'Caché de mypy',
  '.next': 'Compilación de Next.js',
  '.nuxt': 'Compilación de Nuxt',
  '.parcel-cache': 'Caché de Parcel',
  '.angular': 'Caché de Angular',
  '.turbo': 'Caché de Turborepo',
  '.gradle': 'Caché de Gradle del proyecto',
  '.terraform': 'Proveedores de Terraform',
  'DerivedData': 'Compilaciones de Xcode',
};

// Nombres de carpetas que son caché/temporal/logs dentro de una aplicación (para el detector de desperdicio).
const WASTE_SUBDIR = [
  [/^(cache|caches|cache_data|code cache|gpucache|shadercache|grshadercache|dawncache|cachedata|cachestorage|webcache|htmlcache|httpcache|media cache files|media cache|thumbnails|cache2)$/i, 'cache'],
  [/^(temp|tmp|crashpad|crashdumps|crashes|crash reports|pending)$/i, 'temp'],
  [/^(logs|log|diagnostics|telemetry)$/i, 'logs'],
  [/^(updates|update|packages|installer|download|downloads|squirreltemp)$/i, 'update'],
];

// Rutas que GlitterClean NUNCA modifica.
const PROTECTED = [
  W + '\\System32', W + '\\SysWOW64', W + '\\WinSxS', W + '\\servicing', W + '\\Boot', W + '\\Fonts', W + '\\assembly',
  W + '\\Installer', 'C:\\Program Files\\WindowsApps', 'C:\\Boot', 'C:\\Recovery', 'C:\\System Volume Information',
];
const PROTECTED_EXACT = [
  W, 'C:\\', 'C:\\Program Files', 'C:\\Program Files (x86)', PD, 'C:\\Users', U, R, L,
  U + '\\Documents', U + '\\Desktop', U + '\\Pictures', U + '\\Videos', U + '\\Music', U + '\\Downloads',
  U + '\\Saved Games', U + '\\OneDrive', U + '\\AppData', U + '\\AppData\\LocalLow',
];
const PERSONAL_HINT = /\\(documents|documentos|desktop|escritorio|pictures|im[aá]genes|videos|v[ií]deos|music|m[uú]sica|saved games|onedrive|my games)(\\|$)/i;
const SAVEGAME_HINT = /\\(saves?|savegames?|saved games|savedata|profiles?\\.*\\save)(\\|$)/i;

module.exports = { rules, DEV_DIR_NAMES, WASTE_SUBDIR, PROTECTED, PROTECTED_EXACT, PERSONAL_HINT, SAVEGAME_HINT, paths: { L, R, U, W, PD, T } };
