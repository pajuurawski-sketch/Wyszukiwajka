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
  var DEFAULTS = { ocr: 'eng', scopeAll: false, sortDone: false, by: '' };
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

  function parseNum(v) {
    var n = Core.parseQty(v);
    return n == null || !isFinite(n) ? null : n;
  }

  function ordText(it) {
    var p = [];
    if (it.qtyOrd != null) p.push('zamówiono: ' + Core.fmtQty(it.qtyOrd) + (it.unit ? ' ' + it.unit : ''));
    if (it.info) p.push('/ ' + it.info);
    return p.join('   ');
  }

  function rowEl(it, list, showList) {
    var st = Core.itemState(it);
    var row = el('div', { class: 'result' + (it.done ? ' done' : '') + (st === 'partial' ? ' partial' : '') });
    var cb = el('input', { type: 'checkbox', 'aria-label': 'Zaznaczone', tabindex: '-1' });
    cb.checked = !!it.done;
    var d = el('div', { class: 'details' });
    var head = el('div', { class: 'code' });
    if (it.no) head.append(el('span', { class: 'lp', text: it.no }));
    head.append(document.createTextNode(it.code || ''));
    if (it.code || it.no) d.append(head);
    if (it.name) d.append(el('div', { class: 'description' + (it.code ? '' : ' solo'), text: it.name }));
    if (showList) d.append(el('div', { class: 'tag', text: list.name }));
    if (ordText(it)) d.append(el('div', { class: 'ord', text: ordText(it) }));
    if (st === 'partial') d.append(el('div', { class: 'status warn', text: '⚠ NIEPEŁNA ILOŚĆ (' + Core.fmtQty(it.qty) + ' z ' + Core.fmtQty(it.qtyOrd) + ')' }));
    else if (it.done) d.append(el('div', { class: 'status', text: '✓ ZAZNACZONO' }));

    var q = el('div', { class: 'qtybox' + (it.qty != null ? ' has' : '') },
      el('small', { text: 'ilość WZ' }),
      el('div', { class: 'qtyval', text: it.qty != null ? Core.fmtQty(it.qty) : '✎' }));
    row.addEventListener('click', function () { openQty(it, list); });
    row.append(cb, d, q);
    return row;
  }

  /* ----- okno ilości: klik w pozycję -> wpisz ilość -> Zatwierdź ----- */
  var qCur = null;
  function openQty(it, list) {
    qCur = { it: it, list: list };
    $('#qTitle').textContent = (it.no ? it.no + '. ' : '') + (it.code || it.name);
    $('#qName').textContent = it.code ? it.name : '';
    $('#qOrd').textContent = ordText(it);
    var inp = $('#qInput');
    inp.value = it.qty != null ? Core.fmtQty(it.qty) : '';
    inp.placeholder = it.qtyOrd != null ? Core.fmtQty(it.qtyOrd) : 'ilość';
    $('#qErr').textContent = '';
    $('#qUndo').classList.toggle('hidden', !it.done);
    $('#qsheet').classList.remove('hidden');
    setTimeout(function () { inp.focus(); inp.select(); }, 60);
  }
  function closeQty() { $('#qsheet').classList.add('hidden'); qCur = null; }
  function confirmQty() {
    if (!qCur) return;
    var n = parseNum($('#qInput').value);
    if (n == null || n <= 0) { $('#qErr').textContent = 'Wpisz ilość z dokumentu WZ (liczba większa od 0).'; return; }
    var c = qCur;
    c.it.qty = n;
    closeQty();
    toggle(c.it, c.list, true); // zaznacza, zapisuje i odświeża
  }
  function undoQty() {
    if (!qCur) return;
    var c = qCur; c.it.qty = null; closeQty();
    toggle(c.it, c.list, false);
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
    var prevSec = null, heads = !$('#search').value.trim() && !(S.settings.scopeAll && S.lists.length > 1);
    res.slice(0, limit).forEach(function (r) {
      if (heads && r.it.sec && r.it.sec !== prevSec) { box.append(el('div', { class: 'sectitle', text: r.it.sec })); }
      prevSec = r.it.sec || '';
      box.append(rowEl(r.it, r.list, S.settings.scopeAll && S.lists.length > 1));
    });
    var more = $('#btnMore');
    if (res.length > limit) { more.textContent = 'Pokaż więcej (' + (res.length - limit) + ')'; more.classList.remove('hidden'); }
    else more.classList.add('hidden');

    var total = list ? list.items.length : 0;
    var done = list ? list.items.filter(function (i) { return i.done; }).length : 0;
    var fb = $$('#filters button');
    fb[0].textContent = 'Wszystkie (' + total + ')';
    fb[1].textContent = 'Do zrobienia (' + (total - done) + ')';
    fb[2].textContent = 'Zaznaczone (' + done + ')';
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
          el('button', { class: 'blue', text: '📄 Raport PDF', onclick: function () { openReport(l); } }),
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
    var text = 'lp;kod;nazwa;zamowiono;ilosc_wz;status\n' + l.items.map(function (i) {
      return [q(i.no || ''), q(i.code), q(i.name), Core.fmtQty(i.qtyOrd), Core.fmtQty(i.qty),
        i.done ? 'ZAZNACZONE' : 'DO ZROBIENIA'].join(';');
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
  var ICONS = { search: '⌕', scan: '📷', mark: '✓', import: '📄', report: '📑' };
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
    // Numeracja z Worda jest automatyczna i nie ma jej w tekście – wstawiamy ją sami („5. …”),
    // żeby numery z dokumentu zgadzały się z numerami w aplikacji.
    var counters = [];
    var opts = {};
    if (mammoth.transforms && mammoth.transforms.paragraph) {
      opts.transformDocument = mammoth.transforms.paragraph(function (p) {
        var n = p.numbering;
        if (!n || n.isOrdered === false) return p;
        var lv = n.level ? parseInt(n.level, 10) || 0 : 0;
        counters[lv] = (counters[lv] || 0) + 1;
        counters.length = lv + 1;                       // niższe poziomy liczymy od nowa
        var run = { type: 'run', children: [{ type: 'text', value: counters[lv] + '. ' }] };
        return Object.assign({}, p, { numbering: null, children: [run].concat(p.children || []) });
      });
    }
    var res = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, opts);
    var doc = new DOMParser().parseFromString(res.value, 'text/html');
    var tableItems = [], lines = [];
    Array.prototype.slice.call(doc.body.children).forEach(function (node) {
      if (node.tagName === 'TABLE') {
        var rows = Array.prototype.slice.call(node.rows).map(function (tr) {
          return Array.prototype.slice.call(tr.cells).map(function (td) { return td.textContent; });
        });
        tableItems = tableItems.concat(Core.rowsToItems(rows));
      } else if (node.tagName === 'OL') {
        Array.prototype.slice.call(node.children).forEach(function (li, i) { lines.push((i + 1) + '. ' + li.textContent.replace(/\s+/g, ' ')); });
      } else if (node.tagName === 'UL') {
        Array.prototype.slice.call(node.children).forEach(function (li) { lines.push(li.textContent.replace(/\s+/g, ' ')); });
      } else {
        lines.push(node.textContent.replace(/\s+/g, ' ').trim());
      }
    });
    return Core.dedupe(tableItems.concat(Core.textToItems(lines.join('\n'))));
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
      'loaded language traineddata': 'język gotowy',
      'initializing api': 'przygotowuję',
      'initialized api': 'przygotowuję',
      'recognizing text': 'rozpoznaję tekst'
    })[s] || s;
  }
  function withTimeout(p, ms, msg) {
    var t;
    return Promise.race([p, new Promise(function (_, rej) { t = setTimeout(function () { rej(new Error(msg)); }, ms); })])
      .then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; });
  }

  // sprawdza, czy pliki języka są w aplikacji (zamiast wisieć bez końca)
  async function preflightLang(lang) {
    var langs = lang.split('+');
    for (var i = 0; i < langs.length; i++) {
      var url = abs('vendor/tesseract/lang/' + langs[i] + '.traineddata');
      var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, 15000), r;
      try { r = await fetch(url, { signal: ctrl.signal }); }
      catch (e) { throw new Error('Nie można odczytać danych języka „' + langs[i] + '” z aplikacji (' + (e && e.message || e) + ').'); }
      finally { clearTimeout(timer); }
      if (!r.ok) throw new Error('Brak danych języka „' + langs[i] + '” w aplikacji (HTTP ' + r.status + '). Zbuduj APK od nowa.');
      try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) { }
    }
  }

  async function killWorker() {
    var w = worker; worker = null; workerLang = null;
    if (w) { try { await w.terminate(); } catch (e) { } }
  }

  async function getWorker(lang, cb) {
    needLib('Tesseract', window.Tesseract);
    progressCb = cb;
    if (worker && workerLang === lang) return worker;
    await killWorker();
    await preflightLang(lang);
    if (cb) cb({ status: 'initializing tesseract', progress: 0.03 });
    // UWAGA: langPath i corePath bez ukośnika na końcu – inaczej powstaje „//” w adresie pliku języka
    // i w aplikacji na Androidzie ładowanie języka potrafi zawisnąć.
    var w = await withTimeout(Tesseract.createWorker(lang, 1, {
      workerPath: abs('vendor/tesseract/worker.min.js'),
      corePath: abs('vendor/tesseract/core'),
      langPath: abs('vendor/tesseract/lang'),
      cacheMethod: 'none',
      gzip: false, // pliki języka są w aplikacji rozpakowane (.traineddata)
      logger: function (m) { if (progressCb) progressCb(m); }
    }), 90000, 'Silnik OCR nie uruchomił się w 90 s. Zamknij aplikację całkiem, otwórz ją ponownie i spróbuj jeszcze raz.');
    worker = w; workerLang = lang;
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

  var ocrRun = 0;
  async function scanImage(file) {
    if (!activeList()) { toast('Najpierw zaimportuj listę.'); return; }
    var run = ++ocrRun;
    lastOcrText = null;
    $('#sheet').classList.remove('hidden');
    $('#ocrResult').classList.add('hidden');
    setOcrProgress('Przygotowuję zdjęcie…', 0.02);
    try {
      var canvas = await prepImage(file);
      var wk = await getWorker(S.settings.ocr, function (m) {
        if (run !== ocrRun) return;
        if (m.status) setOcrProgress('OCR: ' + statusPl(m.status) + (m.progress ? ' ' + Math.round(m.progress * 100) + '%' : ''), m.progress || 0.05);
      });
      if (run !== ocrRun) return;
      setOcrProgress('OCR: rozpoznaję tekst…', 0.1);
      var r = await withTimeout(wk.recognize(canvas), 120000, 'Rozpoznawanie trwa zbyt długo. Zrób ostrzejsze zdjęcie z bliska.');
      if (run !== ocrRun) return;
      lastOcrText = r.data.text || '';
      $('#ocrText').value = lastOcrText;
      setOcrProgress('Gotowe', 1);
      $('#ocrResult').classList.remove('hidden');
      renderOcrMatches(true);
    } catch (e) {
      console.error(e);
      if (run !== ocrRun) return;
      await killWorker(); // następna próba startuje od czystego silnika
      setOcrProgress('❌ ' + (e && e.message ? e.message : e), 0);
      lastOcrText = '';
      $('#ocrText').value = '';
      $('#ocrResult').classList.remove('hidden');
      $('#ocrMatches').textContent = '';
      $('#ocrChips').textContent = '';
      $('#ocrMatchLabel').textContent = 'Skanowanie się nie udało – możesz wpisać numer w polu wyszukiwania albo spróbować ponownie.';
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
    shown.forEach(function (r) {
      box.append(rowEl(r.it, r.list, S.settings.scopeAll && S.lists.length > 1));
      var g = r.score >= 70 && !r.it.done ? Core.guessQty(text, r.it) : null;
      if (g != null) box.append(el('button', { class: 'guess', text: 'Na WZ: ' + Core.fmtQty(g) + ' → wpisz i zaznacz', onclick: function () {
        r.it.qty = g; toggle(r.it, r.list, true);
      } }));
    });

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

  /* ================= RAPORT PDF ================= */
  var repList = null;

  function openReport(l) {
    if (!l) { toast('Brak aktywnej listy.'); return; }
    repList = l;
    l.meta = l.meta || {};
    $('#repOrder').value = l.meta.order || l.name;
    $('#repWz').value = l.meta.wz || '';
    $('#repBy').value = l.meta.by || S.settings.by || '';
    var r = Core.buildReport(l.items);
    $('#repSummary').textContent = '';
    $('#repSummary').append(
      el('div', { class: 'sum ok' }, el('b', { text: String(r.checked) }), 'zaznaczone'),
      el('div', { class: 'sum bad' }, el('b', { text: String(r.missing.length) }), 'do zrobienia'),
      el('div', { class: 'sum warn' }, el('b', { text: String(r.partial.length) }), 'niepełne ilości'));
    $('#repNote').textContent = r.missing.length
      ? 'Pozycje niezaznaczone trafią do raportu jako „DO ZROBIENIA – NIE DOJECHAŁO”.'
      : 'Wszystko zaznaczone – raport pokaże komplet.';
    $('#rsheet').classList.remove('hidden');
  }

  function bytesToB64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(s);
  }

  function nativePlugin(name) {
    var C = window.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null;
    try { return (C.Plugins && C.Plugins[name]) || (C.registerPlugin ? C.registerPlugin(name) : null); } catch (e) { return null; }
  }

  async function deliverPdf(bytes, filename) {
    var FS = nativePlugin('Filesystem'), SH = nativePlugin('Share');
    if (FS && SH) {
      var w = await FS.writeFile({ path: filename, data: bytesToB64(bytes), directory: 'CACHE' });
      await SH.share({ title: filename, text: 'Raport odbioru z magazynu', url: w.uri, dialogTitle: 'Zapisz lub wyślij raport' });
      return;
    }
    var blob = new Blob([bytes], { type: 'application/pdf' });
    var file;
    try { file = new File([blob], filename, { type: 'application/pdf' }); } catch (e) { }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    var a = el('a', { href: URL.createObjectURL(blob), download: filename });
    document.body.append(a); a.click();
    setTimeout(function () { a.remove(); }, 1500);
  }

  async function makeReport() {
    var l = repList; if (!l) return;
    l.meta = { order: $('#repOrder').value.trim(), wz: $('#repWz').value.trim(), by: $('#repBy').value.trim() };
    S.settings.by = l.meta.by;
    save(true);
    $('#rsheet').classList.add('hidden');
    busy('Tworzę raport PDF…');
    try {
      await new Promise(function (r) { setTimeout(r, 30); }); // pozwól narysować okno „pracuję”
      var now = new Date();
      var out = Report.render({ order: l.meta.order, wz: l.meta.wz, by: l.meta.by, list: l.name, date: now, items: l.items, Core: Core });
      var bytes = Report.toPdf(out.pages);
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      var base = (l.meta.order || l.name).replace(/[^A-Za-z0-9ĄąĆćĘęŁłŃńÓóŚśŹźŻż_-]+/g, '_').slice(0, 40) || 'lista';
      var fname = 'Raport_' + base + '_' + now.getFullYear() + p(now.getMonth() + 1) + p(now.getDate()) + '_' + p(now.getHours()) + p(now.getMinutes()) + '.pdf';
      addHistory('report', fname);
      save();
      busyOff();
      await deliverPdf(bytes, fname);
      toast('Raport gotowy: ' + out.summary.missing.length + ' do zrobienia, ' + out.summary.checked + ' zaznaczone');
    } catch (e) {
      busyOff();
      console.error(e);
      alert('Nie udało się utworzyć raportu:\n' + (e && e.message ? e.message : e));
    }
  }

  /* ================= ZDARZENIA ================= */
  $('#qOk').addEventListener('click', confirmQty);
  $('#qCancel').addEventListener('click', closeQty);
  $('#qUndo').addEventListener('click', undoQty);
  $('#qInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); confirmQty(); } });
  $('#btnReport').addEventListener('click', function () { openReport(activeList()); });
  $('#repCancel').addEventListener('click', function () { $('#rsheet').classList.add('hidden'); });
  $('#repMake').addEventListener('click', makeReport);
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
  $('#sheetClose').addEventListener('click', function () {
    var running = $('#ocrResult').classList.contains('hidden');
    ocrRun++; // unieważnia trwające skanowanie
    if (running) killWorker();
    $('#sheet').classList.add('hidden'); renderAll();
  });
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
    if (!confirm('Wyczyścić zaznaczenia i wpisane ilości w liście „' + l.name + '”?')) return;
    l.items.forEach(function (i) { i.done = false; i.doneAt = null; i.qty = null; });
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
