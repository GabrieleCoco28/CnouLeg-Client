// Genera le icone dei file per i diagrammi Mermaid treeView.
//
//   node scripts/generate-treeview-icons.mjs
//
// Le icone vengono da @coreui/icons: i loghi "brand" (CC0, gli stessi di
// assets/lang-icons usati nel menu dei blocchi di codice) e le icone "free"
// (CC BY 4.0, https://coreui.io/icons/license/) per i file generici.
// Questo script è l'unica fonte da modificare: produce
// - src/app/treeview-icons/icon-pack.ts  pacchetto Iconify, caricato solo quando serve
// - src/app/treeview-icons/icon-map.ts   estensioni e nomi di file -> icona
// - src/app/treeview-icons/_colors.scss  colore di ogni icona nel tema chiaro e scuro

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COREUI = path.join(ROOT, 'node_modules/@coreui/icons/svg');
// I loghi dei linguaggi sono quelli del menu dei blocchi di codice (CoreUI brand, rinominati)
const LANG_ICONS = path.join(ROOT, 'src/assets/lang-icons');
const OUT_DIR = path.join(ROOT, 'src/app/treeview-icons');
const PACK = 'cnouleg';

// Nome dell'icona -> [file in @coreui/icons/svg (o lang/<id> per src/assets/lang-icons),
// colore tema chiaro, colore tema scuro].
// Senza colori l'icona usa quello neutro delle icone del treeView.
const ICONS = {
  // Linguaggi (stessi colori del menu dei blocchi di codice)
  c: ['lang/c', '#3d6ea6', '#7fa7d6'],
  clojure: ['lang/clojure', '#5881d8', '#7fa2ea'],
  cpp: ['lang/cpp', '#00599c', '#4c9be0'],
  csharp: ['lang/csharp', '#512bd4', '#9a7cf2'],
  css: ['lang/css', '#1572b6', '#3fa2e8'],
  dart: ['brand/cib-flutter', '#0175c2', '#40c4ff'],
  fsharp: ['lang/fsharp', '#378bba', '#5fb0db'],
  go: ['lang/go', '#00add8', '#00add8'],
  graphql: ['lang/graphql', '#e10098', '#f25cc1'],
  groovy: ['lang/groovy', '#4298b8', '#5fb3d3'],
  haskell: ['lang/haskell', '#5d4f85', '#9e8bd6'],
  html: ['brand/cib-html5', '#e34f26', '#f06529'],
  java: ['lang/java', '#e76f00', '#f08a24'],
  javascript: ['lang/javascript', '#d4b400', '#f7df1e'],
  json: ['lang/json', '#d49a00', '#f2c94c'],
  kotlin: ['lang/kotlin', '#7f52ff', '#9f7dff'],
  latex: ['lang/latex', '#008080', '#3fb3b3'],
  less: ['brand/cib-less', '#1d365d', '#6c8ebf'],
  lua: ['lang/lua', '#000080', '#7b88ff'],
  markdown: ['lang/markdown'],
  matlab: ['lang/matlab', '#e16737', '#f0855a'],
  nim: ['brand/cib-nim', '#c9a400', '#ffe953'],
  objectivec: ['lang/objectivec'],
  ocaml: ['brand/cib-ocaml', '#ec6813', '#f08a3e'],
  php: ['lang/php', '#777bb4', '#8f93d2'],
  powershell: ['lang/powershell', '#2671be', '#5391fe'],
  python: ['lang/python', '#3776ab', '#5a9fd4'],
  r: ['lang/r', '#276dc3', '#5a9be6'],
  react: ['lang/jsx', '#087ea4', '#61dafb'],
  ruby: ['lang/ruby', '#cc342d', '#e5534b'],
  rust: ['lang/rust', '#b7410e', '#dea584'],
  sass: ['lang/scss', '#cc6699', '#d97aae'],
  scala: ['lang/scala', '#dc322f', '#e8524f'],
  svelte: ['brand/cib-svelte', '#ff3e00', '#ff6a33'],
  swift: ['lang/swift', '#f05138', '#f26b52'],
  typescript: ['lang/typescript', '#3178c6', '#4a93e0'],
  vbnet: ['lang/vbnet', '#512bd4', '#9a7cf2'],
  vue: ['brand/cib-vue-js', '#42b883', '#42b883'],

  // Strumenti e configurazioni
  angular: ['brand/cib-angular', '#dd0031', '#f0506e'],
  babel: ['brand/cib-babel', '#b8a000', '#f9dc3e'],
  cmake: ['brand/cib-cmake', '#064f8c', '#4f9bd9'],
  docker: ['lang/docker', '#2496ed', '#2496ed'],
  dotnet: ['brand/cib-dot-net', '#512bd4', '#9a7cf2'],
  eslint: ['brand/cib-eslint', '#4b32c3', '#8080f2'],
  firebase: ['brand/cib-firebase', '#f5820d', '#ffa000'],
  git: ['lang/diff', '#f05032', '#f05032'],
  gradle: ['brand/cib-gradle', '#02303a', '#5fb0c9'],
  jupyter: ['brand/cib-jupyter', '#e46e2e', '#f37626'],
  kubernetes: ['brand/cib-kubernetes', '#326ce5', '#6d9bf0'],
  nginx: ['lang/nginx', '#009639', '#2fbf63'],
  nodejs: ['brand/cib-node-js', '#339933', '#5fb35f'],
  npm: ['brand/cib-npm', '#cb3837', '#e05d55'],
  prettier: ['brand/cib-prettier'],
  rubygems: ['brand/cib-rubygems', '#e9573f', '#ef7a66'],
  terraform: ['brand/cib-terraform', '#7b42bc', '#a77ee8'],
  vscode: ['brand/cib-visual-studio-code', '#007acc', '#3ea6f0'],
  visualstudio: ['brand/cib-visual-studio', '#5c2d91', '#a57fd8'],
  webpack: ['brand/cib-webpack', '#1c78c0', '#8dd6f9'],
  yarn: ['brand/cib-yarn', '#2c8ebb', '#4fb3e3'],

  // Database
  database: ['free/cil-storage', '#336791', '#6b9bd2'],
  mongodb: ['brand/cib-mongodb', '#47a248', '#5fbf5f'],
  mysql: ['brand/cib-mysql', '#00758f', '#4fb3cf'],
  postgresql: ['brand/cib-postgresql', '#336791', '#6b9bd2'],
  redis: ['brand/cib-redis', '#dc382d', '#e85d55'],

  // Grafica, 3D e motori di gioco
  blender: ['brand/cib-blender', '#e87d0d', '#f5922f'],
  figma: ['brand/cib-figma', '#f24e1e', '#f87652'],
  godot: ['brand/cib-godot-engine', '#478cbf', '#6ea6d4'],
  illustrator: ['brand/cib-adobe-illustrator', '#cc6a00', '#ff9a00'],
  model3d: ['free/cil-3d', '#e67700', '#ffa94d'],
  photoshop: ['brand/cib-adobe-photoshop', '#1473e6', '#31a8ff'],
  sketch: ['brand/cib-sketch', '#e9a600', '#fdb300'],
  unity: ['brand/cib-unity'],

  // Media
  image: ['free/cil-image', '#2f9e74', '#4cc38a'],
  video: ['free/cil-movie', '#d6336c', '#f06595'],
  audio: ['free/cil-music-note', '#7048e8', '#9775fa'],

  // Documenti
  pdf: ['brand/cib-adobe-acrobat-reader', '#e0291b', '#f25a4d'],
  document: ['free/cil-description', '#2b579a', '#6b9bd2'],
  spreadsheet: ['free/cil-spreadsheet', '#1d7044', '#3fb27f'],
  presentation: ['free/cil-chart-pie', '#c43e1c', '#ef7a54'],
  libreoffice: ['brand/cib-libreoffice', '#18a303', '#3cc23c'],
  text: ['free/cil-short-text'],
  license: ['free/cil-balance-scale'],
  calendar: ['free/cil-calendar'],
  email: ['free/cil-envelope-closed'],

  // Sistema, archivi e altro
  android: ['brand/cib-android', '#2fa866', '#3ddc84'],
  apple: ['brand/cib-apple'],
  archive: ['free/cil-compress', '#b8860b', '#e0b44a'],
  code: ['free/cil-code'],
  font: ['free/cil-font'],
  linux: ['brand/cib-linux'],
  secret: ['free/cil-lock-locked', '#b08800', '#e3b341'],
  settings: ['free/cil-settings'],
  terminal: ['free/cil-terminal', '#2f9e44', '#69db7c'],
  ubuntu: ['brand/cib-ubuntu', '#e95420', '#f07746'],
  windows: ['brand/cib-windows', '#0078d4', '#4fa6e8'],
};

// Estensione (senza punto, minuscola) -> icona
const EXTENSIONS = {
  c: 'c', h: 'c',
  cpp: 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'cpp', hh: 'cpp', hxx: 'cpp', ino: 'cpp',
  cs: 'csharp', csx: 'csharp',
  clj: 'clojure', cljs: 'clojure', cljc: 'clojure', edn: 'clojure',
  css: 'css',
  dart: 'dart',
  fs: 'fsharp', fsx: 'fsharp', fsi: 'fsharp',
  go: 'go',
  graphql: 'graphql', gql: 'graphql',
  groovy: 'groovy',
  hs: 'haskell', lhs: 'haskell',
  html: 'html', htm: 'html', xhtml: 'html',
  java: 'java', jar: 'java', class: 'java',
  js: 'javascript', mjs: 'javascript', cjs: 'javascript',
  jsx: 'react', tsx: 'react',
  json: 'json', jsonc: 'json', json5: 'json', geojson: 'json',
  kt: 'kotlin', kts: 'kotlin',
  tex: 'latex', bib: 'latex', sty: 'latex', cls: 'latex',
  less: 'less',
  lua: 'lua',
  md: 'markdown', markdown: 'markdown', mdx: 'markdown',
  mat: 'matlab', mlx: 'matlab',
  m: 'objectivec', mm: 'objectivec',
  nim: 'nim',
  ml: 'ocaml', mli: 'ocaml',
  php: 'php',
  ps1: 'powershell', psm1: 'powershell', psd1: 'powershell',
  py: 'python', pyw: 'python', pyi: 'python', pyc: 'python',
  r: 'r', rmd: 'r', rds: 'r',
  rb: 'ruby', erb: 'ruby', gemspec: 'rubygems',
  rs: 'rust',
  scss: 'sass', sass: 'sass',
  scala: 'scala', sc: 'scala',
  svelte: 'svelte',
  swift: 'swift',
  ts: 'typescript', mts: 'typescript', cts: 'typescript',
  vb: 'vbnet',
  vue: 'vue',
  xml: 'code', xsl: 'code', xsd: 'code', wasm: 'code', asm: 'code', s: 'code',
  sh: 'terminal', bash: 'terminal', zsh: 'terminal', fish: 'terminal', bat: 'terminal', cmd: 'terminal',
  ipynb: 'jupyter',
  gradle: 'gradle',
  tf: 'terraform', tfvars: 'terraform',
  sln: 'visualstudio', csproj: 'visualstudio', vcxproj: 'visualstudio',
  'code-workspace': 'vscode',
  dockerfile: 'docker',
  diff: 'git', patch: 'git',
  sql: 'database', db: 'database', sqlite: 'database', sqlite3: 'database',
  yml: 'settings', yaml: 'settings', toml: 'settings', ini: 'settings', cfg: 'settings',
  conf: 'settings', config: 'settings', properties: 'settings', editorconfig: 'settings',
  env: 'secret', pem: 'secret', key: 'secret', crt: 'secret', cer: 'secret', p12: 'secret', pfx: 'secret',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', bmp: 'image',
  ico: 'image', tif: 'image', tiff: 'image', avif: 'image', heic: 'image', heif: 'image', svg: 'image',
  raw: 'image', cr2: 'image', nef: 'image',
  mp4: 'video', mov: 'video', avi: 'video', mkv: 'video', webm: 'video', m4v: 'video',
  wmv: 'video', flv: 'video', mpg: 'video', mpeg: 'video', '3gp': 'video',
  mp3: 'audio', wav: 'audio', flac: 'audio', ogg: 'audio', oga: 'audio', m4a: 'audio',
  aac: 'audio', opus: 'audio', wma: 'audio', mid: 'audio', midi: 'audio',
  psd: 'photoshop', ai: 'illustrator', fig: 'figma', sketch: 'sketch', blend: 'blender',
  obj: 'model3d', stl: 'model3d', fbx: 'model3d', gltf: 'model3d', glb: 'model3d', '3ds': 'model3d', dae: 'model3d',
  unity: 'unity', prefab: 'unity', gd: 'godot', tscn: 'godot',
  pdf: 'pdf',
  doc: 'document', docx: 'document', rtf: 'document', pages: 'document', epub: 'document',
  odt: 'libreoffice', ods: 'libreoffice', odp: 'libreoffice', odg: 'libreoffice',
  csv: 'spreadsheet', tsv: 'spreadsheet', xls: 'spreadsheet', xlsx: 'spreadsheet', numbers: 'spreadsheet',
  ppt: 'presentation', pptx: 'presentation',
  txt: 'text', log: 'text',
  ics: 'calendar', eml: 'email', msg: 'email',
  zip: 'archive', rar: 'archive', '7z': 'archive', tar: 'archive', gz: 'archive', tgz: 'archive',
  bz2: 'archive', xz: 'archive', zst: 'archive',
  ttf: 'font', otf: 'font', woff: 'font', woff2: 'font', eot: 'font',
  exe: 'windows', msi: 'windows', dll: 'windows',
  dmg: 'apple', pkg: 'apple', ipa: 'apple',
  apk: 'android', aab: 'android',
  deb: 'ubuntu', rpm: 'linux', appimage: 'linux',
};

// Nomi di file noti (esatti, maiuscole comprese): hanno la precedenza sull'estensione
const FILENAMES = {
  'package.json': 'npm',
  'package-lock.json': 'npm',
  '.npmrc': 'npm',
  'yarn.lock': 'yarn',
  '.yarnrc': 'yarn',
  'tsconfig.json': 'typescript',
  'angular.json': 'angular',
  'firebase.json': 'firebase',
  '.firebaserc': 'firebase',
  'Dockerfile': 'docker',
  'docker-compose.yml': 'docker',
  'docker-compose.yaml': 'docker',
  'compose.yml': 'docker',
  'compose.yaml': 'docker',
  '.dockerignore': 'docker',
  '.gitignore': 'git',
  '.gitattributes': 'git',
  '.gitmodules': 'git',
  '.gitkeep': 'git',
  '.eslintrc': 'eslint',
  '.eslintrc.json': 'eslint',
  '.eslintrc.js': 'eslint',
  'eslint.config.js': 'eslint',
  'eslint.config.mjs': 'eslint',
  '.prettierrc': 'prettier',
  '.prettierrc.json': 'prettier',
  'prettier.config.js': 'prettier',
  '.babelrc': 'babel',
  'babel.config.js': 'babel',
  'webpack.config.js': 'webpack',
  'CMakeLists.txt': 'cmake',
  'Makefile': 'terminal',
  'makefile': 'terminal',
  'Gemfile': 'rubygems',
  'Gemfile.lock': 'rubygems',
  'build.gradle': 'gradle',
  'settings.gradle': 'gradle',
  'gradlew': 'gradle',
  'nginx.conf': 'nginx',
  'requirements.txt': 'python',
  'pyproject.toml': 'python',
  'Pipfile': 'python',
  'Cargo.toml': 'rust',
  'Cargo.lock': 'rust',
  'go.mod': 'go',
  'go.sum': 'go',
  'LICENSE': 'license',
  'LICENSE.md': 'license',
  'LICENSE.txt': 'license',
  '.env': 'secret',
  '.env.local': 'secret',
  '.env.example': 'secret',
};

/** Contenuto di un SVG di CoreUI, colorato con currentColor */
function iconBody(source) {
  const file = source.startsWith('lang/')
    ? path.join(LANG_ICONS, source.slice(5) + '.svg')
    : path.join(COREUI, source + '.svg');
  const svg = fs.readFileSync(file, 'utf8');
  const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
  if (!viewBox) throw new Error('viewBox mancante: ' + source);
  const inner = svg
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>[\s\S]*$/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\sfill="var\(--ci-primary-color, currentColor\)"/g, '')
    .replace(/\sclass="ci-primary"/g, '')
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .trim();
  return { inner, width: viewBox[2], height: viewBox[3] };
}

for (const [ext, icon] of Object.entries(EXTENSIONS)) {
  if (!ICONS[icon]) throw new Error(`Estensione .${ext}: icona "${icon}" inesistente`);
}
for (const [name, icon] of Object.entries(FILENAMES)) {
  if (!ICONS[icon]) throw new Error(`File ${name}: icona "${icon}" inesistente`);
}

const icons = {};
for (const [name, [source]] of Object.entries(ICONS)) {
  const { inner, width, height } = iconBody(source);
  // Le icone "free" di CoreUI sono a linee sottili: a 14px spariscono accanto ai
  // loghi pieni. Un contorno dello stesso colore le irrobustisce (~0.5px)
  const stroke = source.startsWith('free/')
    ? ` stroke="currentColor" stroke-width="${Math.round(width * 0.035)}" stroke-linejoin="round"`
    : '';
  // Classe per il colore (vedi _colors.scss): il riempimento segue `color`
  icons[name] = { body: `<g class="cnl-tv cnl-tv-${name}" fill="currentColor"${stroke}>${inner}</g>`, width, height };
}

const header = `// File generato da scripts/generate-treeview-icons.mjs: non modificarlo a mano.\n`;
const attribution =
  `// Icone di CoreUI Icons (https://coreui.io/icons/): loghi "brand" con licenza CC0 1.0,\n` +
  `// icone "free" con licenza CC BY 4.0 (https://coreui.io/icons/license/).\n`;

fs.mkdirSync(OUT_DIR, { recursive: true });

fs.writeFileSync(
  path.join(OUT_DIR, 'icon-pack.ts'),
  header + attribution + `\n` +
  `/** Pacchetto Iconify "${PACK}" per i treeView di Mermaid */\n` +
  `export const TREEVIEW_ICON_PACK = ${JSON.stringify({ prefix: PACK, icons }, null, 2)};\n`
);

const qualify = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, `${PACK}:${v}`]));
fs.writeFileSync(
  path.join(OUT_DIR, 'icon-map.ts'),
  header + `\n` +
  `/** Nome del pacchetto di icone registrato in Mermaid */\n` +
  `export const TREEVIEW_ICON_PACK_NAME = '${PACK}';\n\n` +
  `/** Nomi delle icone del pacchetto */\n` +
  `export const TREEVIEW_ICON_NAMES: ReadonlySet<string> = new Set(${JSON.stringify(Object.keys(ICONS))});\n\n` +
  `/** Estensione (senza punto) -> icona */\n` +
  `export const TREEVIEW_EXTENSION_ICONS: Record<string, string> = ${JSON.stringify(qualify(EXTENSIONS), null, 2)};\n\n` +
  `/** Nome esatto del file -> icona (ha la precedenza sull'estensione) */\n` +
  `export const TREEVIEW_FILENAME_ICONS: Record<string, string> = ${JSON.stringify(qualify(FILENAMES), null, 2)};\n`
);

// Regole globali (incluse in styles.scss): negli stili di un componente Angular
// aggiungerebbe il suo attributo anche a body.dark-theme e la regola non varrebbe mai
const colored = Object.entries(ICONS).filter(([, [, light]]) => light);
const lightRules = colored.map(([name, [, light]]) => `  .cnl-tv-${name} { color: ${light}; }`).join('\n');
const darkRules = colored.map(([name, [, light, dark]]) => `    .cnl-tv-${name} { color: ${dark ?? light}; }`).join('\n');
fs.writeFileSync(
  path.join(OUT_DIR, '_colors.scss'),
  header +
  `// Colore delle icone dei file nei treeView di Mermaid, per tema.\n` +
  `// Da includere negli stili globali: @include treeview-icon-colors;\n` +
  `@mixin treeview-icon-colors {\n${lightRules}\n\n  body.dark-theme {\n${darkRules}\n  }\n}\n`
);

console.log(`${Object.keys(icons).length} icone, ${Object.keys(EXTENSIONS).length} estensioni, ${Object.keys(FILENAMES).length} nomi di file`);
