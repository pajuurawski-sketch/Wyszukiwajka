/* Składa aplikację do folderu www/ (to z niego Capacitor robi APK). */
const fs = require('fs');
const path = require('path');

const root = __dirname;
const www = path.join(root, 'www');
const skipVendor = process.argv.includes('--skip-vendor');

function rm(p) { fs.rmSync(p, { recursive: true, force: true }); }
function mkdir(p) { fs.mkdirSync(p, { recursive: true }); }
function copy(from, to) { mkdir(path.dirname(to)); fs.copyFileSync(from, to); }

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

// szuka pliku po nazwie wewnątrz paczki npm (niezależnie od układu folderów)
function find(pkg, name, prefer) {
  const dir = path.join(root, 'node_modules', pkg);
  if (!fs.existsSync(dir)) throw new Error('Brak paczki ' + pkg + ' – uruchom „npm install”.');
  const hits = walk(dir).filter(f => path.basename(f) === name);
  if (!hits.length) throw new Error('Nie znaleziono ' + name + ' w ' + pkg);
  if (prefer) { const p = hits.find(f => f.includes(prefer)); if (p) return p; }
  return hits[0];
}

rm(www);
mkdir(www);
copy(path.join(root, 'index.html'), path.join(www, 'index.html'));
copy(path.join(root, 'style.css'), path.join(www, 'style.css'));
copy(path.join(root, 'core.js'), path.join(www, 'core.js'));
copy(path.join(root, 'report.js'), path.join(www, 'report.js'));
copy(path.join(root, 'app.js'), path.join(www, 'app.js'));

if (skipVendor) { console.log('Zbudowano bez bibliotek (--skip-vendor).'); process.exit(0); }

const v = path.join(www, 'vendor');
copy(find('xlsx', 'xlsx.full.min.js'), path.join(v, 'xlsx.full.min.js'));
copy(find('mammoth', 'mammoth.browser.min.js'), path.join(v, 'mammoth.browser.min.js'));
copy(find('pdfjs-dist', 'pdf.min.js', path.join('build')), path.join(v, 'pdf.min.js'));
copy(find('pdfjs-dist', 'pdf.worker.min.js', path.join('build')), path.join(v, 'pdf.worker.min.js'));
copy(find('tesseract.js', 'tesseract.min.js', 'dist'), path.join(v, 'tesseract.min.js'));
copy(find('tesseract.js', 'worker.min.js', 'dist'), path.join(v, 'tesseract', 'worker.min.js'));

// silnik OCR – tylko warianty LSTM (mniejszy APK)
const coreDir = path.join(root, 'node_modules', 'tesseract.js-core');
const cores = fs.readdirSync(coreDir).filter(f => /^tesseract-core.*lstm.*\.(js|wasm)$/.test(f));
if (!cores.length) throw new Error('Nie znaleziono plików tesseract.js-core (lstm).');
cores.forEach(f => copy(path.join(coreDir, f), path.join(v, 'tesseract', 'core', f)));

// dane językowe OCR (offline) – rozpakowane (.traineddata), bo pliki .gz nie były widoczne w aplikacji (HTTP 404)
const zlib = require('zlib');
for (const lang of ['eng', 'pol']) {
  const src = find('@tesseract.js-data/' + lang, lang + '.traineddata.gz', '4.0.0_best_int');
  const dst = path.join(v, 'tesseract', 'lang', lang + '.traineddata');
  mkdir(path.dirname(dst));
  fs.writeFileSync(dst, zlib.gunzipSync(fs.readFileSync(src)));
  console.log('Język OCR ' + lang + ': ' + (fs.statSync(dst).size / 1048576).toFixed(1) + ' MB');
}

const mb = walk(www).reduce((s, f) => s + fs.statSync(f).size, 0) / 1048576;
console.log('Zbudowano www/ (' + mb.toFixed(1) + ' MB)');
