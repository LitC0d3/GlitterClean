<div align="center">

<img src="docs/screenshots/hero.png" alt="GlitterClean: recupera tu espacio, recupera el control" width="100%">

<br>

![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?logo=windows&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-22c55e)
![Sin telemetría](https://img.shields.io/badge/telemetr%C3%ADa-ninguna-8b5cf6)
![100 % local](https://img.shields.io/badge/funciona-100%25%20sin%20conexi%C3%B3n-a855f7)

**Administrador inteligente de almacenamiento para Windows 10 y 11.**<br>
Investiga a fondo qué ocupa tu disco, encuentra el espacio que puedes recuperar y lo libera **sin poner en riesgo tus archivos**.

<a href="https://github.com/LitC0d3/GlitterClean/releases/latest"><img src="https://img.shields.io/badge/Descargar%20para%20Windows-GlitterClean--Setup.exe-7c3aed?style=for-the-badge&logo=windows&logoColor=white" alt="Descargar GlitterClean para Windows"></a>

[Funciones](#funciones) · [Capturas](#capturas) · [Por qué confiar](#por-qué-confiar-en-glitterclean) · [Instalación](#instalación) · [Licencia](#licencia)

</div>

---

## Índice

- [Por qué GlitterClean](#por-qué-glitterclean)
- [Funciones](#funciones)
- [Capturas](#capturas)
- [Por qué confiar en GlitterClean](#por-qué-confiar-en-glitterclean)
- [Seguridad absoluta](#seguridad-absoluta)
- [Instalación](#instalación)
- [Cómo se usa](#cómo-se-usa)
- [Automatización](#automatización)
- [Diseño](#diseño)
- [Arquitectura](#arquitectura)
- [Rendimiento](#rendimiento)
- [Datos y privacidad](#datos-y-privacidad)
- [Limitaciones conocidas](#limitaciones-conocidas)
- [Hoja de ruta](#hoja-de-ruta)
- [Licencia](#licencia)

---

## Por qué GlitterClean

Los limpiadores tradicionales borran "temporales" y poco más. Los mayores desperdicios de espacio suelen estar en otro sitio: cachés de herramientas de desarrollo que llegan a decenas de GB, sombreadores de la GPU, residuos de programas desinstalados, instaladores olvidados, copias duplicadas y carpetas gigantes que nadie recuerda.

GlitterClean sigue la filosofía **Maximum Safe Recovery**: recuperar la mayor cantidad posible de espacio, empezando siempre por lo más seguro, y explicar cada recomendación para que decidas con información.


---

## Funciones

| Módulo | Qué hace |
|---|---|
| **Dashboard** | Espacio usado, libre y **recuperable estimado**; salud del almacenamiento, uso por categoría, mapa visual del disco y recomendaciones. |
| **Analizador de Almacenamiento** | Explora cada carpeta con un **gráfico radial** de 3 niveles o un **mapa anidado** (treemap). Cuando una carpeta solo contiene otra, la salta para mostrar directamente el contenido útil. |
| **Limpieza Inteligente** | Oportunidades ordenadas por riesgo, tamaño, confianza, antigüedad, aplicación o ubicación. El total se calcula **sin contar dos veces** los mismos archivos. |
| **Objetivos de Espacio** | Elige 10, 25, 50 o 100 GB, o el máximo posible. GlitterClean arma un plan empezando por lo más seguro y te dice cuánto falta. |
| **Aplicaciones** | Cuánto ocupa cada programa, con su icono real, y qué parte es instalación, datos, caché, temporales, registros o actualizaciones. |
| **Archivos Duplicados** | Copias idénticas verificadas por contenido (hash MD5 en dos fases). Siempre se conserva una copia. |
| **Archivos Grandes** | Archivos grandes, carpetas gigantes, archivos antiguos, juegos instalados y proyectos de desarrollo (`node_modules`, `target`, `.gradle`…). |
| **Fotos Similares** | Hash perceptual (dHash) para encontrar ráfagas y copias redimensionadas. |
| **Herramientas** | Atajos al Liberador de espacio, Sensor de almacenamiento, hibernación, Papelera y reinicio como administrador. |
| **Administrar Inicio** | Programas que arrancan con Windows. |
| **Automatización** | Limpieza programada, monitoreo en segundo plano, inicio con Windows, mover archivos a otra unidad e informe de almacenamiento. |
| **Cuarentena** | Todo lo que no se puede regenerar se mueve a una cuarentena reversible, con purga automática tras el período de retención. |
| **Historial y Monitoreo** | Guarda el uso de los discos cada hora y avisa cuando una aplicación o carpeta crece de forma anormal, o cuando queda poco espacio. |

**Más de 30 reglas** reconocen cachés y temporales de Windows, navegadores (Chrome, Edge, Brave, Opera, Vivaldi, Firefox), Discord, Teams, Slack, Spotify, VS Code, Steam, Epic, Adobe, DaVinci Resolve, Office y herramientas de desarrollo (npm, Yarn, pnpm, pip, uv, Poetry, NuGet, Gradle, Maven, Cargo, Go, Android, Docker).

---

## Capturas

<table>
<tr>
<td width="50%" valign="top"><img src="docs/screenshots/dashboard.png" alt="Dashboard"><p align="center"><b>Dashboard</b><br><sub>Espacio usado, libre y recuperable de un vistazo</sub></p></td>
<td width="50%" valign="top"><img src="docs/screenshots/analyzer-radial.png" alt="Analizador · vista radial"><p align="center"><b>Analizador · vista radial</b><br><sub>Pasa el cursor para ver detalles; haz clic para entrar</sub></p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screenshots/analyzer-map.png" alt="Analizador · mapa anidado"><p align="center"><b>Analizador · mapa anidado</b><br><sub>Cada bloque muestra dentro sus subcarpetas principales</sub></p></td>
<td width="50%" valign="top"><img src="docs/screenshots/clean.png" alt="Limpieza Inteligente"><p align="center"><b>Limpieza Inteligente</b><br><sub>Riesgo, confianza y justificación de cada oportunidad</sub></p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screenshots/cleaning-progress.png" alt="Limpieza en curso"><p align="center"><b>Limpieza en curso</b><br><sub>Progreso real, espacio liberado en vivo y botón Cancelar</sub></p></td>
<td width="50%" valign="top"><img src="docs/screenshots/cleaning-result.png" alt="Resumen detallado"><p align="center"><b>Resumen detallado</b><br><sub>Qué se liberó, qué se omitió y por qué</sub></p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screenshots/goals.png" alt="Objetivos de Espacio"><p align="center"><b>Objetivos de Espacio</b><br><sub>Un plan para tu meta, empezando por lo más seguro</sub></p></td>
<td width="50%" valign="top"><img src="docs/screenshots/apps.png" alt="Aplicaciones"><p align="center"><b>Aplicaciones</b><br><sub>Cuánto ocupa cada programa y en qué</sub></p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screenshots/duplicates.png" alt="Archivos Duplicados"><p align="center"><b>Archivos Duplicados</b><br><sub>Verificados por contenido; siempre se conserva una copia</sub></p></td>
<td width="50%" valign="top"><img src="docs/screenshots/large.png" alt="Archivos Grandes"><p align="center"><b>Archivos Grandes</b><br><sub>Lo que más ocupa, con su categoría y antigüedad</sub></p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screenshots/auto.png" alt="Automatización"><p align="center"><b>Automatización</b><br><sub>Limpieza programada, segundo plano e informes</sub></p></td>
<td width="50%" valign="top"><img src="docs/screenshots/responsive.png" alt="Diseño responsivo"><p align="center"><b>Diseño responsivo</b><br><sub>En ventanas estrechas la barra lateral pasa a solo iconos</sub></p></td>
</tr>
</table>

---

## Por qué confiar en GlitterClean

Una herramienta que borra archivos tiene que ganarse tu confianza. Así lo hace GlitterClean:

| | |
|---|---|
| 🔒 **100 % local** | El código no contiene ni una sola conexión a internet: ni telemetría, ni anuncios, ni cuentas. Tus datos nunca salen de tu equipo. |
| 👀 **Código abierto (MIT)** | Puedes leer cada línea antes de ejecutarla. Toda operación sobre archivos pasa por una única función de seguridad, [`safetyCheck()`](src/main/actions.js). |
| ↩️ **Reversible por defecto** | Solo se eliminan cachés y temporales que las propias aplicaciones regeneran. Todo lo demás va a una cuarentena que puedes restaurar con un clic. |
| 🧠 **Te explica cada decisión** | Cada recomendación muestra por qué existe, su nivel de riesgo y su nivel de confianza. Nada se borra sin que lo elijas. |
| 🛡️ **Protección incorporada** | Las carpetas del sistema y tus documentos, fotos, música, videos y partidas guardadas están bloqueados. Las cachés de aplicaciones abiertas se omiten. |
| 🪶 **Sin dependencias ocultas** | Solo usa Electron. La interfaz no tiene acceso directo al sistema (`contextIsolation`, `sandbox` y una política de seguridad de contenido estricta). |

> **Probado en un equipo real:** en un disco al 98 % de uso, GlitterClean encontró 23.4 GB recuperables y una sola limpieza de bajo riesgo liberó 11.3 GB sin tocar ningún archivo personal.

---

## Seguridad absoluta

GlitterClean está diseñado para que **una limpieza nunca te cueste un archivo importante**.

- **Nunca borra automáticamente** documentos, escritorio, imágenes, videos, música, partidas guardadas, proyectos ni bibliotecas.
- **Bloquea las rutas del sistema** (System32, WinSxS, Program Files, Installer, Recovery…).
- **Comprueba que la aplicación esté cerrada** antes de limpiar su caché. Si está abierta, omite esa caché y te avisa.
- **Solo elimina contenido regenerable** (cachés y temporales). Todo lo demás va a una **cuarentena reversible**: se mueve sin copiar, dentro del mismo disco, y puedes restaurarlo con un clic.
- **Los archivos antiguos solo se muestran para revisión**: que un archivo sea antiguo no significa que sea inútil.
- **Detecta residuos con cuidado**: cruza cada carpeta con los programas instalados (registro de Windows), su inactividad (90 días o más) y la ausencia de partidas guardadas.
- **Cada recomendación explica por qué**, con su nivel de riesgo y de confianza.

| Riesgo | Ejemplos | Qué pasa |
|---|---|---|
| 🟢 Bajo | Cachés de navegador, npm, pip, sombreadores, temporales | Se eliminan (se regeneran solos) |
| 🟡 Medio | Residuos de programas, instaladores, copias de seguridad | Van a cuarentena reversible |
| 🔴 Revisar | Archivos antiguos, archivos grandes personales | Solo se muestran; decides tú |

---

## Instalación

### Opción 1 · Instalador (recomendado)

1. Descarga **`GlitterClean-Setup-1.0.0.exe`** desde la página de [**Releases**](https://github.com/LitC0d3/GlitterClean/releases/latest).
2. Ábrelo y sigue el asistente (en español). No necesita permisos de administrador: se instala solo para tu usuario y puedes elegir la carpeta.
3. GlitterClean se abre al terminar y queda en el menú Inicio y en el escritorio.

Para desinstalarlo: **Configuración de Windows → Aplicaciones → GlitterClean → Desinstalar**. Tu configuración y tu cuarentena se conservan en `%LOCALAPPDATA%\GlitterClean` por si lo vuelves a instalar.

> **¿Windows muestra "Windows protegió tu PC"?** Aparece con cualquier programa nuevo que todavía no tiene firma digital de pago; no significa que tenga virus. Pulsa **Más información → Ejecutar de todas formas**. Si prefieres comprobarlo, el código completo está en este repositorio y puedes compilar tu propio instalador (opción 3).

### Opción 2 · Desde el código

**Requisitos:** Windows 10 u 11 (x64) y [Node.js](https://nodejs.org) 20 o superior.

```powershell
git clone https://github.com/LitC0d3/GlitterClean.git
cd GlitterClean
npm install
npm start
```

También puedes hacer doble clic en **`GlitterClean.cmd`**: instala las dependencias la primera vez y abre la aplicación.

> Para limpiar carpetas protegidas del sistema (Windows Update, temporales de Windows), abre **Herramientas → Reiniciar como administrador**.

### Opción 3 · Crear tu propio instalador

```powershell
npm install
npm run dist
```

El instalador aparece en `dist\GlitterClean-Setup-<versión>.exe`. `npm run dist` compila el motor nativo (`fastwalk.exe`) con el compilador de .NET que ya trae Windows y empaqueta la app con [electron-builder](https://www.electron.build).

### Scripts

| Comando | Qué hace |
|---|---|
| `npm start` | Abre la aplicación |
| `npm run check` | Verifica la sintaxis de todos los archivos JavaScript |
| `npm run dist` | Crea el instalador `.exe` en `dist\` |
| `npm run brand` | Vuelve a crear `GlitterClean.exe` (por ejemplo, después de cambiar el icono) |

---

## Cómo se usa

1. **Analiza.** Pulsa **Iniciar Análisis**. El análisis **rápido** (alrededor de 1 minuto) revisa cachés, temporales, residuos e instaladores. El **profundo** recorre todas tus unidades: archivos grandes, duplicados, carpetas gigantes y el mapa completo.
2. **Revisa.** El Dashboard muestra cuánto puedes recuperar. En **Limpieza Inteligente** ves cada oportunidad con su riesgo, su confianza y la razón por la que se recomienda.
3. **Libera.** Selecciona lo que quieras (o usa **Objetivos de Espacio** para que GlitterClean elija por ti) y pulsa **Limpiar**. Verás el progreso en tiempo real y, al terminar, un resumen detallado.
4. **Arrepiéntete si quieres.** Lo que fue a cuarentena se restaura desde **Cuarentena**.

---

## Automatización

Todas las funciones son **gratuitas y sin límites**: no hay licencias, planes ni períodos de prueba.

- **Limpieza automática programada** cada 1, 3, 7, 14 o 30 días. Solo toca cachés y temporales de bajo riesgo, nunca usa la cuarentena y omite las aplicaciones abiertas.
- **Monitoreo en segundo plano**: al cerrar la ventana, GlitterClean sigue en la bandeja del sistema y avisa cuando queda poco espacio o una aplicación crece de forma anormal.
- **Iniciar con Windows** (minimizado), para que la limpieza programada y las alertas funcionen siempre.
- **Mover archivos grandes a otra unidad**: copia, verifica el tamaño y solo entonces borra el original.
- **Informe de almacenamiento** exportable en HTML, con el estado de tus discos, las recomendaciones y las aplicaciones que más ocupan.

La tarjeta **Piloto automático** de la barra lateral muestra si la limpieza programada está activa.

---

## Diseño

Interfaz oscura, minimalista y premium, con acentos violeta y fucsia.

| Token | Valor | Uso |
|---|---|---|
| Fondo | `#070a1a` | Fondo de la ventana |
| Superficie | `#0d1230` | Tarjetas y paneles |
| Línea | `#1c2550` | Bordes y separadores |
| Violeta | `#7c3aed` → `#a78bfa` | Acento principal y botones |
| Fucsia | `#d946ef` | Degradados y énfasis |
| Verde | `#34d399` | Espacio liberado y riesgo bajo |
| Naranja | `#fb923c` | Advertencias y elementos omitidos |

- **Gráficos SVG propios**, sin librerías: dona, medidor, anillo, línea, gráfico radial (sunburst) y treemap anidado con algoritmo *squarified*. Todos comparten la misma paleta, así que una carpeta tiene el mismo color en el gráfico y en la lista.
- **Responsivo**: puntos de corte en 1500, 1280, 1100, 860 y 700 px. Por debajo de 1100 px la barra lateral pasa a solo iconos y las cuadrículas se reorganizan. Tamaño mínimo de la ventana: 760 × 560.
- **Icono propio**: estrella con el degradado violeta‑fucsia de la app y un anillo que representa el disco. Aparece en la barra de tareas, la bandeja, el menú Inicio y las notificaciones.
- **Ventana sin marco** con controles propios.

---

## Arquitectura

```
GlitterClean/
├── assets/                 Icono de la app (PNG, ICO) y de la bandeja
├── docs/screenshots/       Capturas del README
├── scripts/
│   ├── brand.js            Crea GlitterClean.exe con icono y nombre propios (desarrollo)
│   ├── build-native.js     Compila el motor nativo para el instalador
│   └── check.js            Verificación de sintaxis
├── src/
│   ├── main/               Proceso principal (Node.js)
│   │   ├── main.js         Ventana, IPC, bandeja, monitoreo, historial, programación
│   │   ├── preload.js      Puente seguro (contextBridge) hacia la interfaz
│   │   ├── scanWorker.js   Motor de investigación (worker thread)
│   │   ├── cleanWorker.js  Eliminación en segundo plano, con progreso y cancelación
│   │   ├── walker.js       Recorrido de carpetas por eventos
│   │   ├── rules.js        Base de conocimiento: cachés, temporales, rutas protegidas
│   │   ├── recommend.js    Oportunidades, totales sin duplicar, recomendaciones, objetivos
│   │   ├── actions.js      Cuarentena, limpieza segura, verificaciones de seguridad
│   │   ├── photos.js       Fotos similares (dHash)
│   │   ├── extras.js       Mover archivos a otra unidad e informe HTML
│   │   ├── system.js       Unidades, programas instalados, procesos, inicio, Papelera
│   │   └── store.js        Persistencia JSON y configuración por defecto
│   ├── native/
│   │   └── fastwalk.cs     Enumerador nativo de archivos (FindFirstFileExW)
│   └── renderer/           Interfaz (HTML, CSS y JS sin dependencias)
│       ├── index.html
│       ├── styles.css
│       ├── app.js          Vistas, navegación y estado
│       ├── charts.js       Gráficos SVG
│       └── icons.js        Iconos SVG
├── GlitterClean.cmd        Lanzador con doble clic
└── package.json
```

**Decisiones clave**

- **Nada pesado en el hilo de la interfaz.** El análisis corre en `scanWorker.js` y la limpieza en `cleanWorker.js`, así la ventana nunca se congela, incluso al borrar cientos de miles de archivos.
- **Seguridad en el proceso principal.** La interfaz no tiene acceso a Node: `contextIsolation`, `sandbox` y una CSP estricta. Toda operación sobre archivos pasa por `safetyCheck()`.
- **Sin dependencias en runtime.** Solo Electron (y `rcedit` para el ejecutable con marca, en desarrollo).

---

## Rendimiento

El recorrido de archivos usa un **enumerador nativo en C#** (`fastwalk.exe`) basado en `FindFirstFileExW` con `FIND_FIRST_EX_LARGE_FETCH`. Es unas **5 veces más rápido** que `fs.stat` de Node. Se compila automáticamente la primera vez con el `csc.exe` de .NET Framework que ya trae Windows, así que no hay que instalar nada. Si no está disponible, GlitterClean usa un recorrido en JavaScript.

| Prueba (SSD NVMe, disco de 237 GB) | Resultado |
|---|---|
| Análisis rápido | ≈ 70 s |
| Análisis profundo del disco C: | 2.3 millones de archivos en 132 s |
| Detección de duplicados | 93 grupos verificados por hash |

---

## Datos y privacidad

- **Todo ocurre en tu equipo.** GlitterClean no envía datos a ningún servidor.
- Configuración, historial e índice de cuarentena se guardan en `%LOCALAPPDATA%\GlitterClean`.
- La cuarentena del disco C: está en `%LOCALAPPDATA%\GlitterClean\Quarantine`. En otras unidades está en `X:\GlitterClean.Quarantine` (oculta).

---

## Limitaciones conocidas

- **El instalador no tiene firma digital.** Por eso Windows SmartScreen puede mostrar un aviso la primera vez. Firmarlo requiere un certificado de firma de código (de pago).
- **Solo Windows.** Usa APIs, rutas y herramientas propias de Windows.

---

## Hoja de ruta

- [x] Instalador `.exe` en español
- [ ] Firma de código
- [ ] Actualizaciones automáticas
- [ ] Interfaz en inglés
- [ ] Más reglas de aplicaciones (Unity, Unreal, JetBrains, OBS…)

---

## Licencia

GlitterClean se distribuye bajo la [licencia MIT](LICENSE): puedes usarlo, estudiarlo, modificarlo y compartirlo libremente, incluso con fines comerciales, siempre que conserves el aviso de copyright.

---

<div align="center">
<sub>Hecho con 💜 para que tu disco respire.</sub>
</div>
