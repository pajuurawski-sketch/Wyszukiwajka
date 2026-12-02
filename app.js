(function () {
  'use strict';
  var Core = window.Core;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  function el(tag, attrs) {
    var e = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c != null) e.append(c);
    }
    return e;
  }
  function abs(p) { return new URL(p, location.href).href; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ================= DANE ================= */
  var KEY = 'wyszukiwajka_v2';
  var DEFAULTS = { ocr: 'eng', scopeAll: false, sortDone: false };
  var S = load();

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var d = JSON.parse(raw);
        if (d && Array.isArray(d.lists)) {
          d.settings = Object.assign({}, DEFAULTS, d.settings);
          d.history = d.history || [];
          d.lists.forEach(function (l) { l.items.forEach(Core.prepareItem); });
          return d;
        }
      }
    } catch (e) { /* uszkodzone dane – zaczynamy od zera */ }
    var fresh = { lists: [], active: null, history: [], settings: Object.assign({}, DEFAULTS) };
    try { // migracja ze starej wersji
      var old = JSON.parse(localStorage.getItem('wyszukiwajka_items'));
      if (Array.isArray(old) && old.length) {
        var id = uid();
        fresh.lists.push({ id: id, name: 'Moja lista', created: Date.now(),
          items: old.map(function (o) { return Core.prepareItem({ code: o.code, name: o.name, done: !!o.done }); }) });
        fresh.active = id;
      }
    } catch (e) { }
    return fresh;
  }

  var saveTimer = null;
  function save(now) {
    clearTimeout(saveTimer);
    var run = function () {
      try {
        localStorage.setItem(KEY, JSON.stringify(S, function (k, v) { return k[0] === '_' ? undefined : v; }));
      } catch (e) { toast('Nie udało się zapisać danych (brak miejsca?)'); }
    };
    if (now) run(); else saveTimer = setTimeout(run, 250);
  }
  window.addEventListener('pagehide', function () { save(true); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) save(true); });

  function activeList() { return S.lists.find(function (l) { return l.id === S.active; }) || null; }
  function addHistory(t, x) {
    if (S.history.length && S.history[0].t === t && S.history[0].x === x) return;
    S.history.unshift({ t: t, x: x, at: Date.now() });
    if (S.history.length > 200) S.history.length = 200;
  }

  /* ================= UI: pomocnicze ================= */
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 3200);
  }
  function busy(msg) { $('#busyText').textContent = msg; $('#busy').classList.remove('hidden'); }
  function busyOff() { $('#busy').classList.add('hidden'); }

  var currentView = 'search';
  function showView(v) {
    currentView = v;
    $$('.view').forEach(function (s) { s.classList.add('hidden'); });
    $('#v-' + v).classList.remove('hidden');
    $$('nav button').forEach(function (b) { b.classList.toggle('active', b.dataset.view === v); });
    renderAll();
    window.scrollTo(0, 0);
  }

  /* ================= WYSZUKIWANIE ================= */
  var limit = 100, filter = 'all', histTimer;

  function scopeLists() {
    if (S.settings.scopeAll) return S.lists;
    var a = activeList();
    return a ? [a] : [];
  }

  function computeResults() {
    var q = $('#search').value, out = [];
    scopeLists().forEach(function (l) {
      Core.search(l.items, q).forEach(function (r) { out.push({ it: r.it, list: l, score: r.score }); });
    });
    var hasQ = !!q.trim();
    if (hasQ) out.sort(function (a, b) { return b.score - a.score; });
    if (filter === 'todo') out = out.filter(function (r) { return !r.it.done; });
    else if (filter === 'done') out = out.filter(function (r) { return r.it.done; });
    if (!hasQ && S.settings.sortDone) out.sort(function (a, b) { return (a.it.done ? 1 : 0) - (b.it.done ? 1 : 0); });
    return out;
  }

  function toggle(it, list, val) {
    it.done = val;
    it.doneAt = val ? Date.now() : null;
    if (val) addHistory('mark', (it.code + ' ' + it.name).trim());
    if (navigator.vibrate) { try { navigator.vibrate(val ? 25 : 10); } catch (e) { } }
    save();
    renderAll();
  }

  function rowEl(it, list, showList) {
    var row = el('label', { class: 'result' + (it.done ? ' done' : '') });
    var cb = el('input', { type: 'checkbox' });
    cb.checked = !!it.done;
    cb.addEventListener('change', function () { toggle(it, list, cb.checked); });
    var d = el('div', { class: 'details' });
    if (it.code) d.append(el('div', { class: 'code', text: it.code }));
    if (it.name) d.append(el('div', { class: 'description' + (it.code ? '' : ' solo'), text: it.name }));
    if (showList) d.append(el('div', { class: 'tag', text: list.name }));
    if (it.done) d.append(el('div', { class: 'status', text: '✓ ZAZNACZONO' }));
    row.append(cb, d);
    return row;
  }

  function plural(n) {
    if (n === 1) return '1 pozycja';
    var l = n % 10, h = n % 100;
    return n + (l >= 2 && l <= 4 && !(h >= 12 && h <= 14) ? ' pozycje' : ' pozycji');
  }

  function renderSearch() {
    var list = activeList();
    var noLists = S.lists.length === 0;
    $('#emptyState').classList.toggle('hidden', !noLists);
    $('#searchBody').classList.toggle('hidden', noLists);
    $('#clearBtn').classList.toggle('hidden', !$('#search').value);
    if (noLists) return;

    $('#listChip').textContent = S.settings.scopeAll
      ? '📋 Wszystkie listy (' + S.lists.length + ')'
      : '📋 ' + (list ? list.name + ' · ' + plural(list.items.length) : 'Brak aktywnej listy');

    var res = computeResults();
    $('#count').textContent = plural(res.length);
    var box = $('#results');
    box.textContent = '';
    if (!res.length) box.append(el('div', { class: 'empty', text: 'Nie znaleziono pasujących pozycji.' }));
    res.slice(0, limit).forEach(function (r) { box.append(rowEl(r.it, r.list, S.settings.scopeAll && S.lists.length > 1)); });
    var more = $('#btnMore');
    if (res.length > limit) { more.textContent = 'Pokaż więcej (' + (res.length - limit) + ')'; more.classList.remove('hidden'); }
    else more.classList.add('hidden');

    var total = list ? list.items.length : 0;
    var done = list ? list.items.filter(function (i) { return i.done; }).length : 0;
    var pct = total ? Math.round(done / total * 100) : 0;
    $('#progressText').textContent = done + ' / ' + total + ' zaznaczone';
    $('#barFill').style.width = pct + '%';
    $('#percent').textContent = pct + '%';
  }

  /* ================= LISTY ================= */
  function renderLists() {
    $('#listsCount').textContent = S.lists.length ? String(S.lists.length) : '';
    var box = $('#listsBox');
    box.textContent = '';
    if (!S.lists.length) { box.append(el('div', { class: 'empty', text: 'Brak list. Zaimportuj pierwszą.' })); return; }
    S.lists.forEach(function (l) {
      var done = l.items.filter(function (i) { return i.done; }).length;
      var pct = l.items.length ? Math.round(done / l.items.length * 100) : 0;
      var isA = l.id === S.active;
      var fill = el('div', { class: 'bar-fill' }); fill.style.width = pct + '%';
      box.append(el('div', { class: 'listcard' + (isA ? ' active' : '') },
        el('h4', { text: (isA ? '✓ ' : '') + l.name }),
        el('div', { class: 'muted', text: plural(l.items.length) + ' · zaznaczone ' + done + ' (' + pct + '%)' }),
        el('div', { class: 'bar' }, fill),
        el('div', { class: 'btnrow' },
          isA ? null : el('button', { class: 'green', text: 'Użyj', onclick: function () { S.active = l.id; save(); limit = 100; showView('search'); } }),
          el('button', { text: 'Nazwa', onclick: function () {
            var n = prompt('Nowa nazwa listy:', l.name);
            if (n && n.trim()) { l.name = n.trim(); save(); renderAll(); }
          } }),
          el('button', { text: 'Kopiuj', onclick: function () { copyList(l); } }),
          el('button', { class: 'red', text: 'Usuń', onclick: function () {
            if (!confirm('Usunąć listę „' + l.name + '”?')) return;
            S.lists = S.lists.filter(function (x) { return x.id !== l.id; });
            if (S.active === l.id) S.active = S.lists.length ? S.lists[0].id : null;
            save(); renderAll();
          } }))));
    });
  }

  function copyList(l) {
    var q = function (s) { return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var text = 'kod;nazwa;status\n' + l.items.map(function (i) {
      return [q(i.code), q(i.name), i.done ? 'ZAZNACZONE' : ''].join(';');
    }).join('\n');
    var ok = function () { toast('Skopiowano listę do schowka (wklej np. do Excela lub notatek)'); };
    var fallback = function () {
      var ta = el('textarea'); ta.value = text; document.body.append(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('Nie udało się skopiować'); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
    else fallback();
  }

  /* ================= HISTORIA ================= */
  var ICONS = { search: '⌕', scan: '📷', mark: '✓', import: '📄' };
  function renderHistory() {
    $('#histCount').textContent = S.history.length ? String(S.history.length) : '';
    var box = $('#histBox');
    box.textContent = '';
    if (!S.history.length) { box.append(el('div', { class: 'empty', text: 'Historia jest pusta.' })); return; }
    S.history.forEach(function (h) {
      var row = el('div', { class: 'hist' + (h.t === 'search' ? ' click' : '') },
        el('div', { class: 'ic', text: ICONS[h.t] || '•' }),
        el('div', { class: 'tx' }, document.createTextNode(h.x),
          el('small', { text: new Date(h.at).toLocaleString('pl-PL') })));
      if (h.t === 'search') row.addEventListener('click', function () {
        $('#search').value = h.x; limit = 100; showView('search');
      });
      box.append(row);
    });
  }

  /* ================= USTAWIENIA ================= */
  function renderSettings() {
    $('#setOcr').value = S.settings.ocr;
    $('#setScope').checked = !!S.settings.scopeAll;
    $('#setSort').checked = !!S.settings.sortDone;
  }

  function renderAll() {
    if (currentView === 'search') renderSearch();
    else if (currentView === 'lists') renderLists();
    else if (currentView === 'history') renderHistory();
    else if (currentView === 'settings') renderSettings();
    if (!$('#sheet').classList.contains('hidden') && lastOcrText != null) renderOcrMatches();
  }

  /* ================= IMPORT PLIKÓW ================= */
  function needLib(name, obj) {
    if (typeof obj === 'undefined') throw new Error('Brakuje biblioteki ' + name + '. Zbuduj aplikację przez „npm run build”.');
  }

  async function readText(file) {
    var buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { return new TextDecoder('windows-1250').decode(buf); } // polskie CSV z Excela
  }

  async function parseExcel(file) {
    needLib('SheetJS', window.XLSX);
    var wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    var all = [];
    wb.SheetNames.forEach(function (n) {
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' });
      all = all.concat(Core.rowsToItems(rows));
    });
    return Core.dedupe(all);
  }

  async function parseDocx(file) {
    needLib('mammoth', window.mammoth);
    var res = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    var doc = new DOMParser().parseFromString(res.value, 'text/html');
    var all = [];
    Array.prototype.slice.call(doc.body.children).forEach(function (node) {
      if (node.tagName === 'TABLE') {
        var rows = Array.prototype.slice.call(node.rows).map(function (tr) {
          return Array.prototype.slice.call(tr.cells).map(function (td) { return td.textContent; });
        });
        all = all.concat(Core.rowsToItems(rows));
      } else if (node.tagName === 'UL' || node.tagName === 'OL') {
        all = all.concat(Core.textToItems(Array.prototype.slice.call(node.children).map(function (li) { return li.textContent; }).join('\n')));
      } else {
        all = all.concat(Core.textToItems(node.textContent.replace(/\n/g, ' ')));
      }
    });
    return Core.dedupe(all);
  }

  async function pdfPageLines(page) {
    var tc = await page.getTextContent();
    var items = tc.items.filter(function (i) { return i.str && i.str.trim(); }).map(function (i) {
      return { s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0, h: Math.abs(i.height || i.transform[3] || 10) };
    });
    items.sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    var lines = [];
    items.forEach(function (it) {
      var ln = lines[lines.length - 1];
      if (ln && Math.abs(ln.y - it.y) <= Math.max(3, it.h * 0.4)) ln.parts.push(it);
      else lines.push({ y: it.y, parts: [it] });
    });
    return lines.map(function (ln) {
      ln.parts.sort(function (a, b) { return a.x - b.x; });
      var s = '', prevEnd = null;
      ln.parts.forEach(function (p) {
        if (prevEnd !== null) {
          var gap = p.x - prevEnd;
          s += gap > Math.max(8, p.h * 1.2) ? '\t' : (gap > 1 ? ' ' : '');
        }
        s += p.s.trim();
        prevEnd = p.x + p.w;
      });
      return s;
    });
  }

  async function parsePdf(file) {
    needLib('pdf.js', window.pdfjsLib);
    pdfjsLib.GlobalWorkerOptions.workerSrc = abs('vendor/pdf.worker.min.js');
    var pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    var lines = [];
    for (var p = 1; p <= pdf.numPages; p++) {
      $('#busyText').textContent = 'Czytam PDF: strona ' + p + ' / ' + pdf.numPages;
      lines = lines.concat(await pdfPageLines(await pdf.getPage(p)));
    }
    var chars = lines.join('').length;
    if (chars < 20) { // prawdopodobnie skan – OCR
      busyOff();
      if (!confirm('Ten PDF nie ma warstwy tekstowej (to skan). Rozpoznać tekst metodą OCR? To może potrwać (pierwsze ' + Math.min(pdf.numPages, 30) + ' stron).')) return null;
      busy('Przygotowuję OCR…');
      var worker = await getWorker(S.settings.ocr, function (m) {
        if (m.status) $('#busyText').textContent = 'OCR: ' + statusPl(m.status) + (m.progress ? ' ' + Math.round(m.progress * 100) + '%' : '');
      });
      lines = [];
      var n = Math.min(pdf.numPages, 30);
      for (var i = 1; i <= n; i++) {
        var page = await pdf.getPage(i);
        var vp = page.getViewport({ scale: 2 });
        var c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        var r = await worker.recognize(c);
        lines = lines.concat(r.data.text.split(/\r?\n/));
        $('#busyText').textContent = 'OCR PDF: strona ' + i + ' / ' + n;
      }
    }
    return Core.textToItems(lines.join('\n'));
  }

  async function importFile(file) {
    var m = file.name.match(/\.([^.]+)$/);
    var ext = m ? m[1].toLowerCase() : '';
    busy('Wczytuję ' + file.name + '…');
    try {
      var items;
      if (['xlsx', 'xlsm', 'xlsb', 'xls', 'ods'].indexOf(ext) >= 0) items = await parseExcel(file);
      else if (ext === 'docx') items = await parseDocx(file);
      else if (ext === 'pdf') items = await parsePdf(file);
      else if (ext === 'csv' || ext === 'tsv') items = Core.rowsToItems(Core.parseCSV(await readText(file)));
      else if (ext === 'doc') throw new Error('Stary format .doc nie jest obsługiwany. Zapisz plik jako .docx i spróbuj ponownie.');
      else if (['txt', 'text', 'md', ''].indexOf(ext) >= 0 || (file.type || '').indexOf('text/') === 0) items = Core.textToItems(await readText(file));
      else throw new Error('Nieobsługiwany format pliku: .' + ext);

      if (!items || !items.length) { busyOff(); if (items) toast('Nie znalazłem w pliku żadnych pozycji.'); return; }
      var list = { id: uid(), name: file.name.replace(/\.[^.]+$/, '') || 'Lista', created: Date.now(), items: items.map(function (i) { return Core.prepareItem(i); }) };
      S.lists.push(list);
      S.active = list.id;
      addHistory('import', list.name + ' (' + plural(items.length) + ')');
      save(true);
      $('#search').value = '';
      limit = 100; filter = 'all'; setFilterUI();
      busyOff();
      showView('search');
      toast('Wczytano ' + plural(items.length));
    } catch (e) {
      busyOff();
      console.error(e);
      alert('Nie udało się wczytać pliku:\n' + (e && e.message ? e.message : e));
    }
  }

  /* ================= OCR / SKAN ================= */
  var worker = null, workerLang = null, progressCb = null;
  function statusPl(s) {
    return ({
      'loading tesseract core': 'ładuję silnik OCR',
      'initializing tesseract': 'uruchamiam OCR',
      'initialized tesseract': 'uruchamiam OCR',
      'loading language traineddata': 'ładuję język',
      'loaded language traineddata': 'ładuję język',
      'initializing api': 'przygotowuję',
      'initialized api': 'przygotowuję',
      'recognizing text': 'rozpoznaję tekst'
    })[s] || s;
  }
  async function getWorker(lang, cb) {
    needLib('Tesseract', window.Tesseract);
    progressCb = cb;
    if (worker && workerLang === lang) return worker;
    if (worker) { try { await worker.terminate(); } catch (e) { } worker = null; }
    worker = await Tesseract.createWorker(lang, 1, {
      workerPath: abs('vendor/tesseract/worker.min.js'),
      corePath: abs('vendor/tesseract/core/'),
      langPath: abs('vendor/tesseract/lang/'),
      cacheMethod: 'none',
      logger: function (m) { if (progressCb) progressCb(m); }
    });
    workerLang = lang;
    return worker;
  }

  async function prepImage(file) {
    var bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      bmp = await new Promise(function (res, rej) {
        var img = new Image(), url = URL.createObjectURL(file);
        img.onload = function () { res(img); }; img.onerror = rej; img.src = url;
      });
    }
    var bw = bmp.width || bmp.naturalWidth, bh = bmp.height || bmp.naturalHeight;
    var sc = Math.min(1, 2000 / Math.max(bw, bh));
    var w = Math.round(bw * sc), h = Math.round(bh * sc);
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, w, h);
    var img = ctx.getImageData(0, 0, w, h), d = img.data, hist = new Uint32Array(256), i;
    for (i = 0; i < d.length; i += 4) {
      var g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
      d[i] = d[i + 1] = d[i + 2] = g; hist[g]++;
    }
    var total = w * h, acc = 0, lo = 0, hi = 255, v;
    for (v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.01) { lo = v; break; } }
    acc = 0;
    for (v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= total * 0.01) { hi = v; break; } }
    if (hi - lo > 20) {
      var k = 255 / (hi - lo);
      for (i = 0; i < d.length; i += 4) {
        var q = Math.max(0, Math.min(255, (d[i] - lo) * k));
        d[i] = d[i + 1] = d[i + 2] = q;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  var lastOcrText = null, lastMatches = [];

  function setOcrProgress(txt, p) {
    $('#ocrStatus').textContent = txt;
    $('#ocrBar').style.width = Math.round((p || 0) * 100) + '%';
  }

  async function scanImage(file) {
    if (!activeList()) { toast('Najpierw zaimportuj listę.'); return; }
    lastOcrText = null;
    $('#sheet').classList.remove('hidden');
    $('#ocrResult').classList.add('hidden');
    setOcrProgress('Przygotowuję zdjęcie…', 0.02);
    try {
      var canvas = await prepImage(file);
      var wk = await getWorker(S.settings.ocr, function (m) {
        if (m.status) setOcrProgress('OCR: ' + statusPl(m.status) + (m.progress ? ' ' + Math.round(m.progress * 100) + '%' : ''), m.progress || 0.05);
      });
      var r = await wk.recognize(canvas);
      lastOcrText = r.data.text || '';
      $('#ocrText').value = lastOcrText;
      setOcrProgress('Gotowe', 1);
      $('#ocrResult').classList.remove('hidden');
      renderOcrMatches(true);
    } catch (e) {
      console.error(e);
      $('#sheet').classList.add('hidden');
      alert('Nie udało się rozpoznać tekstu:\n' + (e && e.message ? e.message : e));
    }
  }

  function renderOcrMatches(logIt) {
    var text = $('#ocrText').value;
    lastOcrText = text;
    var all = [];
    scopeLists().forEach(function (l) {
      Core.ocrMatch(l.items, text).forEach(function (r) { all.push({ it: r.it, list: l, score: r.score }); });
    });
    all.sort(function (a, b) { return b.score - a.score; });
    var strong = all.filter(function (r) { return r.score >= 70; });
    var shown = (strong.length ? strong : all).slice(0, 30);
    lastMatches = shown;

    $('#ocrMatchLabel').textContent = shown.length
      ? (strong.length ? 'Znalezione na liście' : 'Możliwe dopasowania (po nazwie)')
      : 'Nic nie dopasowano do listy';
    var box = $('#ocrMatches');
    box.textContent = '';
    if (!shown.length) box.append(el('div', { class: 'empty', text: 'Spróbuj poprawić tekst poniżej albo zrobić ostrzejsze zdjęcie z bliska.' }));
    shown.forEach(function (r) { box.append(rowEl(r.it, r.list, S.settings.scopeAll && S.lists.length > 1)); });

    var chips = $('#ocrChips');
    chips.textContent = '';
    Core.ocrTokens(text).slice(0, 24).forEach(function (t) {
      chips.append(el('button', { class: 'chip', text: t, onclick: function () {
        $('#search').value = t; limit = 100; filter = 'all'; setFilterUI();
        addHistory('search', t); save();
        $('#sheet').classList.add('hidden');
        showView('search');
      } }));
    });
    if (logIt) {
      addHistory('scan', shown.length ? shown[0].it.code || shown[0].it.name : 'zdjęcie bez dopasowania');
      save();
    }
  }

  /* ================= ZDARZENIA ================= */
  function setFilterUI() { $$('#filters button').forEach(function (b) { b.classList.toggle('on', b.dataset.f === filter); }); }

  $('#search').addEventListener('input', function () {
    limit = 100; renderSearch();
    clearTimeout(histTimer);
    var q = this.value.trim();
    if (q.length >= 2) histTimer = setTimeout(function () { addHistory('search', q); save(); }, 2000);
  });
  $('#search').addEventListener('search', function () { this.blur(); });
  $('#clearBtn').addEventListener('click', function () { $('#search').value = ''; limit = 100; renderSearch(); $('#search').focus(); });
  $('#filters').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    filter = b.dataset.f; limit = 100; setFilterUI(); renderSearch();
  });
  $('#btnMore').addEventListener('click', function () { limit += 200; renderSearch(); });

  function pickFile() { $('#fileInput').value = ''; $('#fileInput').click(); }
  $('#btnImport').addEventListener('click', pickFile);
  $('#btnImport2').addEventListener('click', pickFile);
  $('#fileInput').addEventListener('change', function (e) { var f = e.target.files[0]; if (f) importFile(f); });

  function pickPhoto(id) { return function () {
    if (!activeList()) { toast('Najpierw zaimportuj listę.'); return; }
    var i = $(id); i.value = ''; i.click();
  }; }
  $('#btnScan').addEventListener('click', pickPhoto('#photoCam'));
  $('#btnGallery').addEventListener('click', pickPhoto('#photoGal'));
  $('#ocrAgain').addEventListener('click', function () { $('#photoCam').value = ''; $('#photoCam').click(); });
  ['#photoCam', '#photoGal'].forEach(function (id) {
    $(id).addEventListener('change', function (e) { var f = e.target.files[0]; if (f) scanImage(f); });
  });
  $('#sheetClose').addEventListener('click', function () { $('#sheet').classList.add('hidden'); renderAll(); });
  $('#ocrRerun').addEventListener('click', function () { renderOcrMatches(true); });

  $('#btnSample').addEventListener('click', function () {
    var items = [
      { code: 'W-0001', name: 'wtrysk' }, { code: 'T-00315-01', name: '' }, { code: '6384828', name: 'left perforation' }
    ].map(Core.prepareItem);
    var l = { id: uid(), name: 'Przykładowa lista', created: Date.now(), items: items };
    S.lists.push(l); S.active = l.id; save(true); renderAll();
  });

  $$('nav button').forEach(function (b) { b.addEventListener('click', function () { showView(b.dataset.view); }); });

  $('#setOcr').addEventListener('change', function () { S.settings.ocr = this.value; save(); });
  $('#setScope').addEventListener('change', function () { S.settings.scopeAll = this.checked; save(); });
  $('#setSort').addEventListener('change', function () { S.settings.sortDone = this.checked; save(); });
  $('#btnResetMarks').addEventListener('click', function () {
    var l = activeList(); if (!l) return toast('Brak aktywnej listy.');
    if (!confirm('Wyczyścić wszystkie zaznaczenia w liście „' + l.name + '”?')) return;
    l.items.forEach(function (i) { i.done = false; i.doneAt = null; });
    save(); toast('Zaznaczenia wyczyszczone.');
  });
  $('#btnClearHist').addEventListener('click', function () {
    if (!confirm('Usunąć historię?')) return;
    S.history = []; save(); toast('Historia usunięta.');
  });
  $('#btnWipe').addEventListener('click', function () {
    if (!confirm('Usunąć WSZYSTKIE listy, zaznaczenia i historię? Tego nie można cofnąć.')) return;
    S.lists = []; S.active = null; S.history = []; save(true); $('#search').value = ''; showView('search');
  });

  showView('search');
})();
