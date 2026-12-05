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
  var DEFAULTS = { ocr: 'eng', scopeAll: false, sortDone: false, by: '', frame: 's' };
  /* „G1 GILOTYNA” (kod maszyny + nazwa wielkimi literami, bez numeru i ilości) to tytuł sekcji, nie pozycja.
     Usuwamy taką pozycję, a kolejnym pozycjom (z tej samej dotychczasowej sekcji) nadajemy ją jako sekcję. */
  var HEAD_RE = /^[A-Za-z]{1,3}\s?\d{1,3}\s*[-–:]?\s+[A-ZĄĆĘŁŃÓŚŹŻ][A-ZĄĆĘŁŃÓŚŹŻ \/\-]{2,}$/;
  function fixHeaders(items) {
    var override = '', orig = null, changed = false;
    for (var i = 0; i < items.length; i++) {
      var it = items[i], txt = ((it.code || '') + ' ' + (it.name || '')).replace(/\s+/g, ' ').trim();
      if (!it.no && it.qtyOrd == null && HEAD_RE.test(txt)) {
        override = txt.replace(/[:\s]+$/, ''); orig = it.sec || '';
        items.splice(i, 1); i--; changed = true; continue;
      }
      if (override) {
        if ((it.sec || '') === orig) { it.sec = override; changed = true; } else { override = ''; orig = null; }
      }
    }
    return changed;
  }
  var S = load();

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var d = JSON.parse(raw);
        if (d && Array.isArray(d.lists)) {
          d.settings = Object.assign({}, DEFAULTS, d.settings);
          d.history = d.history || [];
          d.lists.forEach(function (l) { l.items.forEach(Core.prepareItem); try { fixHeaders(l.items); } catch (e) {} });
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
  function toast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 3200);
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
    p.push(it.qtyOrd != null ? 'zamówiono: ' + Core.fmtQty(it.qtyOrd) + (it.unit ? ' ' + it.unit : '') : 'zamówiono: brak ilości w liście');
    if (it.info) p.push('/ ' + it.info);
    return p.join('   ');
  }

  function rowEl(it, list, showList) {
    var st = Core.itemState(it);
    var row = el('div', { class: 'result' + (it.done ? ' done' : '') + (st === 'partial' ? ' partial' : '') + (st === 'over' ? ' over' : '') });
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
    if (st === 'over') d.append(el('div', { class: 'status over', text: 'ℹ NADWYŻKA (' + Core.fmtQty(it.qty) + ' z ' + Core.fmtQty(it.qtyOrd) + ')' }));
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
    inp.placeholder = 'ilość';
    $('#qErr').textContent = '';
    $('#qUndo').classList.toggle('hidden', !it.done);
    $('#qsheet').classList.remove('hidden');
    setTimeout(function () { inp.focus(); inp.select(); try { inp.click(); } catch (e) {} }, 120);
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
    if (scanFlow) { scanFlow = false; setTimeout(function () { startCamera(); }, 300); } // jak skaner kodów: od razu następny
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
          el('button', { class: 'blue', text: '📄 Raport HTML', onclick: function () { openReport(l); } }),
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
    $('#setFrame').value = S.settings.frame || 's';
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
      try { await worker.setParameters({ tessedit_pageseg_mode: '3' }); } catch (e) { }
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
      try { fixHeaders(list.items); } catch (e) {}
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
  var langOk = {};
  async function preflightLang(lang) {
    var langs = lang.split('+');
    for (var i = 0; i < langs.length; i++) {
      if (langOk[langs[i]]) continue;
      var url = abs('vendor/tesseract/lang/' + langs[i] + '.traineddata');
      var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, 15000), r;
      try { r = await fetch(url, { signal: ctrl.signal }); }
      catch (e) { throw new Error('Nie można odczytać danych języka „' + langs[i] + '” z aplikacji (' + (e && e.message || e) + ').'); }
      finally { clearTimeout(timer); }
      if (!r.ok) throw new Error('Brak danych języka „' + langs[i] + '” w aplikacji (HTTP ' + r.status + '). Zbuduj APK od nowa.');
      try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) { }
      langOk[langs[i]] = true;
    }
  }

  async function killWorker() {
    var w = worker; worker = null; workerLang = null;
    if (w) { try { await w.terminate(); } catch (e) { } }
  }

  var workerP = null;
  function makeWorker(lang) {
    // UWAGA: langPath i corePath bez ukośnika na końcu – inaczej powstaje „//” w adresie pliku języka
    // i w aplikacji na Androidzie ładowanie języka potrafi zawisnąć.
    return withTimeout(Tesseract.createWorker(lang, 1, {
      workerPath: abs('vendor/tesseract/worker.min.js'),
      corePath: abs('vendor/tesseract/core'),
      langPath: abs('vendor/tesseract/lang'),
      cacheMethod: 'none',
      gzip: false, // pliki języka są w aplikacji rozpakowane (.traineddata)
      logger: function (m) { if (progressCb) progressCb(m); }
    }), 90000, 'Silnik OCR nie uruchomił się w 90 s. Zamknij aplikację całkiem, otwórz ją ponownie i spróbuj jeszcze raz.');
  }
  // jeden współdzielony silnik; równoległe wywołania (np. start aplikacji + otwarcie skanera) czekają na ten sam
  async function getWorker(lang, cb) {
    needLib('Tesseract', window.Tesseract);
    progressCb = cb;
    if (workerP) { try { await workerP; } catch (e) { } }
    if (worker && workerLang === lang) return worker;
    workerP = (async function () {
      await killWorker();
      await preflightLang(lang);
      if (cb) cb({ status: 'initializing tesseract', progress: 0.03 });
      var w = await makeWorker(lang);
      worker = w; workerLang = lang;
      return w;
    })();
    try { return await workerP; } finally { workerP = null; }
  }

  /* drugi silnik tylko do cyfr – skaner czyta ramkę dwoma silnikami równolegle */
  var digWorker = null, digP = null;
  async function getDigWorker() {
    needLib('Tesseract', window.Tesseract);
    if (digWorker) return digWorker;
    if (digP) return digP;
    digP = (async function () {
      await preflightLang('eng');
      var w = await makeWorker('eng');
      digWorker = w;
      return w;
    })();
    try { return await digP; } finally { digP = null; }
  }
  async function killDigWorker() {
    var w = digWorker; digWorker = null;
    if (w) { try { await w.terminate(); } catch (e) { } }
  }

  // ustawia tryb rozpoznawania tylko gdy się zmienił (setParameters przy każdej klatce spowalnia)
  async function ensureMode(w, mode) {
    if (w.__mode === mode) return;
    await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: mode === 'dig' ? '0123456789' : '' });
    w.__mode = mode;
  }
  // pierwsze rozpoznanie ładuje sieć neuronową – robimy je z góry na małym obrazku
  async function warmUp(w, mode) {
    try {
      await ensureMode(w, mode);
      var c = document.createElement('canvas'); c.width = 220; c.height = 64;
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 220, 64);
      x.fillStyle = '#000'; x.font = 'bold 34px sans-serif'; x.fillText('0706337', 10, 44);
      await withTimeout(w.recognize(c), 30000, 'timeout');
    } catch (e) { console.error(e); }
  }

  var preloadState = '';   // '', 'loading', 'ready'
  async function preloadOcr() {
    if (!window.Tesseract || preloadState === 'loading') return;
    preloadState = 'loading';
    try {
      var w = await getWorker(S.settings.ocr, null);
      await warmUp(w, 'gen');
      var d = await getDigWorker();
      await warmUp(d, 'dig');
      preloadState = 'ready';
    } catch (e) { console.error(e); preloadState = ''; }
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
    var mx = Math.max(bw, bh);
    var sc = mx < 1200 ? Math.min(3, 1200 / mx) : Math.min(1, 2000 / mx); // małe wycinki powiększamy
    var iw = Math.round(bw * sc), ih = Math.round(bh * sc), pad = 24;
    var w = iw + pad * 2, h = ih + pad * 2;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); // biały margines poprawia odczyt przy ciasnym kadrze
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, pad, pad, iw, ih);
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

  /* binaryzacja adaptacyjna (próg = lokalna średnia): czytelny druk także przy cieniu i słabym kontraście */
  function binarize(src) {
    var w = src.width, h = src.height;
    var d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    var W = w + 1, I = new Float64Array(W * (h + 1)), x, y;
    for (y = 0; y < h; y++) {
      var run = 0;
      for (x = 0; x < w; x++) { run += d[(y * w + x) * 4]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + run; }
    }
    var out = document.createElement('canvas'); out.width = w; out.height = h;
    var octx = out.getContext('2d'), o = octx.createImageData(w, h), od = o.data;
    var r = Math.max(12, Math.round(Math.min(w, h) / 8));
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        var sum = I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0];
        var mean = sum / ((x1 - x0) * (y1 - y0));
        var v = d[(y * w + x) * 4] < mean * 0.86 ? 0 : 255, p = (y * w + x) * 4;
        od[p] = od[p + 1] = od[p + 2] = v; od[p + 3] = 255;
      }
    }
    octx.putImageData(o, 0, 0);
    return out;
  }

  var lastOcrText = null, lastMatches = [];

  function setOcrProgress(txt, p) {
    $('#ocrStatus').textContent = txt;
    $('#ocrBar').style.width = Math.round((p || 0) * 100) + '%';
  }

  var ocrRun = 0, cropSourceUrl = null, cropSourceFile = null, cameraStream = null;

  /* --- ramka skanowania: rozmiar z ustawień, położenie = dotknięcie podglądu --- */
  var FRAME = { s: [0.60, 0.14], m: [0.75, 0.22], l: [0.88, 0.34] };
  var FRAME_NAME = { s: 'mała', m: 'średnia', l: 'duża' };
  var frameCtr = { x: 0.5, y: 0.5 };
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function frameRect() {
    var sz = FRAME[S.settings.frame] || FRAME.s;
    return { w: sz[0], h: sz[1], x: clamp(frameCtr.x - sz[0] / 2, 0, 1 - sz[0]), y: clamp(frameCtr.y - sz[1] / 2, 0, 1 - sz[1]) };
  }
  function drawFrames() {
    var r = frameRect();
    $$('.crop-frame').forEach(function (f) {
      f.style.left = (r.x * 100) + '%'; f.style.top = (r.y * 100) + '%';
      f.style.width = (r.w * 100) + '%'; f.style.height = (r.h * 100) + '%';
    });
    $$('.sizebtn').forEach(function (b) { b.textContent = 'Rozmiar ramki: ' + FRAME_NAME[S.settings.frame || 's'] + ' (zmień)'; });
  }
  // dopasowuje obszar podglądu dokładnie do proporcji obrazu – dzięki temu ramka pokrywa się z wycinanym fragmentem
  function fitMedia(media, nw, nh) {
    var host = media.parentNode;
    var maxW = host.clientWidth || 320, maxH = Math.round(window.innerHeight * (media.id === 'cameraMedia' ? 0.40 : 0.56));
    var s = Math.min(maxW / nw, maxH / nh);
    media.style.width = Math.round(nw * s) + 'px';
    media.style.height = Math.round(nh * s) + 'px';
    media.style.aspectRatio = 'auto';
  }
  function bindFramePicker(media) {
    var move = function (e) {
      var b = media.getBoundingClientRect();
      frameCtr.x = clamp((e.clientX - b.left) / b.width, 0, 1);
      frameCtr.y = clamp((e.clientY - b.top) / b.height, 0, 1);
      drawFrames();
    };
    var down = false;
    media.addEventListener('pointerdown', function (e) { down = true; try { media.setPointerCapture(e.pointerId); } catch (x) { } move(e); });
    media.addEventListener('pointermove', function (e) { if (down) move(e); });
    media.addEventListener('pointerup', function () { down = false; });
    media.addEventListener('pointercancel', function () { down = false; });
  }
  bindFramePicker($('#cameraMedia'));
  bindFramePicker($('#cropMedia'));
  $('#cameraMedia').addEventListener('pointerup', function (e) {
    var b = this.getBoundingClientRect();
    refocus({ x: clamp((e.clientX - b.left) / b.width, 0, 1), y: clamp((e.clientY - b.top) / b.height, 0, 1) });
  });
  $$('.sizebtn').forEach(function (b) {
    b.addEventListener('click', function () {
      var order = ['s', 'm', 'l'];
      S.settings.frame = order[(order.indexOf(S.settings.frame || 's') + 1) % 3];
      save(); drawFrames(); renderSettings();
    });
  });

  function cropCanvas(src, sw, sh, dz) {
    var r = frameRect();
    if (dz && dz > 1) { r = { x: 0.5 + (r.x - 0.5) / dz, y: 0.5 + (r.y - 0.5) / dz, w: r.w / dz, h: r.h / dz }; } // zoom cyfrowy: ramka widzi mniejszy wycinek
    var sx = Math.round(sw * r.x), sy = Math.round(sh * r.y), cw = Math.round(sw * r.w), ch = Math.round(sh * r.h);
    var c = document.createElement('canvas'); c.width = cw; c.height = ch;
    c.getContext('2d').drawImage(src, sx, sy, cw, ch, 0, 0, cw, ch);
    return c;
  }
  // wycinek ramki od razu w docelowej szerokości (bez wielkiego pośredniego canvasa z klatki 4K)
  function cropScaled(src, sw, sh, dz, maxW) {
    var r = frameRect();
    if (dz && dz > 1) { r = { x: 0.5 + (r.x - 0.5) / dz, y: 0.5 + (r.y - 0.5) / dz, w: r.w / dz, h: r.h / dz }; }
    var cw = Math.round(sw * r.w), ch = Math.round(sh * r.h);
    var s = cw > maxW ? maxW / cw : (cw < 420 ? Math.min(2, 420 / cw) : 1);
    var tw = Math.max(16, Math.round(cw * s)), th = Math.max(16, Math.round(ch * s));
    var c = document.createElement('canvas'); c.width = tw; c.height = th;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, Math.round(sw * r.x), Math.round(sh * r.y), cw, ch, 0, 0, tw, th);
    return c;
  }
  function cropFrom(src, sw, sh, dz) { return toBlob(cropCanvas(src, sw, sh, dz)); }

  var digiZoom = 1, zoomTrack = null;
  /* ostrość: po zmianie zoomu i po dotknięciu podglądu wymuszamy ponowne ustawienie ostrości */
  function camTrack() { return cameraStream && cameraStream.getVideoTracks()[0]; }
  function camCaps() { var t = camTrack(); try { return (t && t.getCapabilities && t.getCapabilities()) || {}; } catch (e) { return {}; } }
  function refocus(pt) {
    var t = camTrack(), caps = camCaps();
    if (!t || !caps.focusMode) return Promise.resolve();
    var modes = caps.focusMode, adv = {};
    if (pt && caps.pointsOfInterest) adv.pointsOfInterest = [pt];
    var first = modes.indexOf('single-shot') >= 0 ? 'single-shot' : (modes.indexOf('continuous') >= 0 ? 'continuous' : null);
    if (!first) return Promise.resolve();
    adv.focusMode = first;
    return t.applyConstraints({ advanced: [adv] }).then(function () {
      return new Promise(function (r) { setTimeout(r, 700); });
    }).then(function () {
      if (first !== 'continuous' && modes.indexOf('continuous') >= 0) return t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
    }).catch(function () { });
  }
  function sharpness(c) { // wariancja laplasjanu: im większa, tym ostrzejszy obraz
    var s = Math.min(1, 360 / c.width), w = Math.max(8, Math.round(c.width * s)), h = Math.max(8, Math.round(c.height * s));
    var t = document.createElement('canvas'); t.width = w; t.height = h;
    var tc = t.getContext('2d', { willReadFrequently: true }); tc.drawImage(c, 0, 0, w, h);
    var d = tc.getImageData(0, 0, w, h).data, g = new Float32Array(w * h), i, x, y;
    for (i = 0; i < w * h; i++) g[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
    var sum = 0, sq = 0, n = 0;
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      var l = 4 * g[y * w + x] - g[y * w + x - 1] - g[y * w + x + 1] - g[(y - 1) * w + x] - g[(y + 1) * w + x];
      sum += l; sq += l * l; n++;
    }
    return n ? sq / n - (sum / n) * (sum / n) : 0;
  }
  function toBlob(c) { return new Promise(function (resolve) { c.toBlob(resolve, 'image/jpeg', 0.95); }); }
  function setupZoom() {
    var row = $('#zoomRow'), rng = $('#zoomRange'), val = $('#zoomVal'), video = $('#cameraVideo');
    digiZoom = 1; video.style.transform = ''; zoomTrack = null;
    var track = cameraStream && cameraStream.getVideoTracks()[0], caps = {};
    try { caps = (track && track.getCapabilities && track.getCapabilities()) || {}; } catch (e) { }
    try { // ciągły autofocus – ostrość na drobnym druku
      if (track && caps.focusMode && caps.focusMode.indexOf('continuous') >= 0) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () { });
    } catch (e) { }
    if (caps.zoom && caps.zoom.max > caps.zoom.min) { // zoom optyczny aparatu (ostry obraz)
      zoomTrack = track;
      rng.min = caps.zoom.min; rng.max = Math.min(caps.zoom.max, caps.zoom.min * 4); rng.step = caps.zoom.step || 0.1; rng.value = rng.max; // domyślnie maksimum (4×)
      try { track.applyConstraints({ advanced: [{ zoom: parseFloat(rng.value) }] }).then(refocus, function () { }); } catch (e) { }
    } else { // zoom cyfrowy
      rng.min = 1; rng.max = 4; rng.step = 0.1; rng.value = 4; digiZoom = 4; video.style.transform = 'scale(4)';
    }
    val.textContent = (+rng.value).toFixed(1).replace('.0', '') + '×';
    row.classList.remove('hidden');
    rng.oninput = function () {
      var z = parseFloat(rng.value);
      val.textContent = z.toFixed(1).replace('.0', '') + '×';
      if (zoomTrack) { zoomTrack.applyConstraints({ advanced: [{ zoom: z }] }).then(refocus, function () { }); }
      else { digiZoom = z; video.style.transform = 'scale(' + z + ')'; }
    };
  }
  function stopCamera() {
    if (cameraStream) cameraStream.getTracks().forEach(function (t) { t.stop(); });
    liveRun++; cameraStream = null; $('#cameraVideo').srcObject = null; zoomTrack = null; digiZoom = 1; $('#cameraVideo').style.transform = '';
    $('#zoomRow').classList.add('hidden');
    $('#cameraSheet').classList.add('hidden');
  }
  async function startCamera() {
    beepInit();
    if (!activeList()) { toast('Najpierw zaimportuj listę.'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      $('#photoCam').value = ''; $('#photoCam').click(); return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false });
      var video = $('#cameraVideo'); video.srcObject = cameraStream;
      frameCtr = { x: 0.5, y: 0.5 };
      S.settings.frame = 'l'; save(); // skaner startuje z dużą ramką
      $('#cameraSheet').classList.remove('hidden');
      drawFrames();
      await video.play();
      if (!video.videoWidth) await new Promise(function (res) { video.onloadedmetadata = res; setTimeout(res, 1500); });
      if (video.videoWidth && video.videoHeight) fitMedia($('#cameraMedia'), video.videoWidth, video.videoHeight);
      setupZoom();
      startLive();
    } catch (e) {
      stopCamera();
      toast('Nie można uruchomić podglądu aparatu. Otwieram standardowy aparat.');
      $('#photoCam').value = ''; $('#photoCam').click();
    }
  }
  async function captureCamera() {
    var video = $('#cameraVideo');
    if (!cameraStream || !video.videoWidth) { toast('Aparat jeszcze się uruchamia.'); return; }
    toast('Ustawiam ostrość…');
    await refocus();
    // 5 klatek w odstępie 160 ms – do OCR bierzemy najostrzejszą
    var best = null, bestS = -1;
    for (var k = 0; k < 5; k++) {
      var cv = cropCanvas(video, video.videoWidth, video.videoHeight, digiZoom), sc = sharpness(cv);
      if (sc > bestS) { bestS = sc; best = cv; }
      if (k < 4) await new Promise(function (r) { setTimeout(r, 160); });
    }
    var blob = best ? await toBlob(best) : null;
    stopCamera();
    if (blob) await scanImage(blob); else toast('Nie udało się wykonać zdjęcia.');
  }
  /* ======= SKANER NA ŻYWO (jak skaner kodów kreskowych) =======
     Kamera cały czas czyta ramkę. Gdy odczytany numer pasuje do pozycji z aktywnej listy:
     sygnał dźwiękowy + wibracja -> od razu okno wpisywania ilości WZ. */
  var liveRun = 0, scanFlow = false, audioCtx = null;
  function beepInit() {
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) { }
  }
  function beep() {
    try {
      beepInit();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
      o.type = 'square'; o.frequency.value = 1900; g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.2);
    } catch (e) { }
    try { if (navigator.vibrate) navigator.vibrate(90); } catch (e) { }
  }
  function liveStatus(txt, cls) { var n = $('#liveStatus'); n.textContent = txt; n.className = 'live-status' + (cls ? ' ' + cls : ''); }
  function liveGray(c) { // klatka jest już przeskalowana (cropScaled): tylko skala szarości + rozciągnięcie kontrastu
    var w = c.width, h = c.height, ctx = c.getContext('2d', { willReadFrequently: true });
    var img = ctx.getImageData(0, 0, w, h), d = img.data, hist = new Uint32Array(256), i, n = w * h;
    for (i = 0; i < n; i++) { var g = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; d[i * 4] = g; hist[g]++; }
    var lo = 0, hi = 255, acc = 0;
    for (i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.02) { lo = i; break; } }
    acc = 0; for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.02) { hi = i; break; } }
    var rg = Math.max(30, hi - lo);
    for (i = 0; i < n; i++) { var v = Math.max(0, Math.min(255, Math.round((d[i * 4] - lo) * 255 / rg))); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  async function startLive() {
    var list = activeList(); if (!list) return;
    var id = ++liveRun;
    var index = Core.buildOcrIndex(list.items);   // indeks gotowy zanim padnie pierwsza klatka
    var wk, wd = null;
    var ready = preloadState === 'ready' && worker && workerLang === S.settings.ocr;
    liveStatus(ready ? '🔎 Szukam numeru z listy…' : 'Ładuję moduł rozpoznawania…');
    try {
      wk = await getWorker(S.settings.ocr, function (m) {
        if (id === liveRun && m.status) liveStatus('Ładuję moduł rozpoznawania… ' + (m.progress ? Math.round(m.progress * 100) + '%' : ''));
      });
      wk.__mode = null;   // inne funkcje (PDF, zdjęcie) mogły zmienić parametry
      await ensureMode(wk, 'gen');
    } catch (e) {
      if (id === liveRun) liveStatus('Skaner na żywo niedostępny – użyj zdjęcia ręcznie.', 'warn');
      return;
    }
    if (id !== liveRun) return;
    // silnik cyfr: jeśli już gotowy – używamy go równolegle; jeśli nie, dołączy w trakcie
    if (digWorker) { try { digWorker.__mode = null; await ensureMode(digWorker, 'dig'); wd = digWorker; } catch (e) { wd = null; } }
    else getDigWorker().then(function (w) { return ensureMode(w, 'dig').then(function () { if (id === liveRun) wd = w; }); }).catch(function () { });

    var video = $('#cameraVideo'), tick = 0, prev = null, hits = 0, sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    function recog(w, cv, mode) {
      return ensureMode(w, mode).then(function () {
        return withTimeout(w.recognize(mode === 'dig' ? binarize(cv) : cv), 20000, 'timeout');
      }).then(function (r) { return (r && r.data && r.data.text) || ''; }, function () { return ''; });
    }
    function evaluate(text) {
      var ms = Core.ocrMatchFast(index, text);
      if (!ms.length) ms = Core.ocrMatch(list.items, text);   // rozmyte dopasowanie tylko gdy nie ma trafienia dokładnego
      var top = ms[0], second = ms[1];
      var unique = top && (!second || second.score < top.score || second.it === top.it);
      return { top: top, unique: unique, sure: !!(top && unique && top.score >= 100) };
    }
    async function found(top) {
      liveRun++;                        // koniec pętli
      beep();
      liveStatus('✔ ZNALEZIONO: ' + (top.it.code || top.it.name), 'ok');
      stopCamera();
      scanFlow = true;
      openQty(top.it, list);
    }

    while (id === liveRun && cameraStream) {
      if (!video.videoWidth || video.readyState < 2) { await sleep(60); continue; }
      var text = '', ev;
      try {
        var cv = liveGray(cropScaled(video, video.videoWidth, video.videoHeight, digiZoom, 760));
        var pA, pB = null;
        if (wd) { pA = recog(wk, cv, 'gen'); pB = recog(wd, cv, 'dig'); }   // dwa silniki równolegle
        else { var useDig = (tick++ % 2 === 1); pA = recog(wk, cv, useDig ? 'dig' : 'gen'); }
        // reagujemy na pierwszy, który skończy – pewny numer = natychmiast
        var tagA = pA.then(function (t) { return { t: t, o: 'a' }; });
        var first = pB ? await Promise.race([tagA, pB.then(function (t) { return { t: t, o: 'b' }; })]) : await tagA;
        if (id !== liveRun) return;
        ev = evaluate(first.t);
        if (ev.sure) { await found(ev.top); return; }
        text = first.t;
        if (pB) {
          var other = first.o === 'a' ? await pB : await pA;
          if (id !== liveRun) return;
          text = first.t + '\n' + other;
          ev = evaluate(text);
          if (ev.sure) { await found(ev.top); return; }
        }
      } catch (e) { if (id !== liveRun) return; await sleep(100); continue; }
      var top = ev.top;
      if (top && ev.unique && top.score >= 85) { if (prev === top.it) hits++; else { prev = top.it; hits = 1; } } else { prev = null; hits = 0; }
      if (top && ev.unique && top.score >= 85 && hits >= 2) { await found(top); return; }
      var snip = (text.match(/[A-Za-z0-9][A-Za-z0-9\-_.\/]{3,}/) || [''])[0];
      liveStatus(snip ? '🔎 Odczyt: ' + snip + (top ? ' – możliwe dopasowanie…' : ' – nie ma na liście') : '🔎 Szukam numeru z listy…', snip && !top ? 'warn' : '');
      await sleep(0);
    }
  }

  function openCrop(file) {
    cropSourceFile = file;
    if (cropSourceUrl) URL.revokeObjectURL(cropSourceUrl);
    cropSourceUrl = URL.createObjectURL(file);
    var img = $('#cropPreview');
    frameCtr = { x: 0.5, y: 0.5 };
    img.onload = function () { fitMedia($('#cropMedia'), img.naturalWidth, img.naturalHeight); };
    $('#cropSheet').classList.remove('hidden');
    drawFrames();
    img.src = cropSourceUrl;
  }
  function cancelCrop() {
    $('#cropSheet').classList.add('hidden');
    if (cropSourceUrl) URL.revokeObjectURL(cropSourceUrl);
    cropSourceUrl = null; cropSourceFile = null;
  }
  async function confirmCrop() {
    if (!cropSourceFile) return;
    var img = $('#cropPreview');
    if (!img.complete || !img.naturalWidth) { toast('Nie udało się odczytać zdjęcia.'); return; }
    var blob = await cropFrom(img, img.naturalWidth, img.naturalHeight);
    if (!blob) { toast('Nie udało się przyciąć zdjęcia.'); return; }
    cancelCrop();
    await scanImage(blob);
  }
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
      /* 3 przebiegi: (1) obraz z wyrównanym kontrastem, (2) wersja czarno-biała (rzadki tekst), (3) tylko cyfry.
         Wyniki łączymy – dopasowanie do listy dostaje więcej szans na trafienie. */
      var parts = [];
      try { await wk.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' }); } catch (e) { }
      setOcrProgress('OCR 1/3: rozpoznaję tekst…', 0.1);
      var r = await withTimeout(wk.recognize(canvas), 120000, 'Rozpoznawanie trwa zbyt długo. Zrób ostrzejsze zdjęcie z bliska.');
      if (run !== ocrRun) return;
      parts.push(r.data.text || '');
      var bin = null;
      try { bin = binarize(canvas); } catch (e) { console.error(e); }
      if (bin) {
        try {
          await wk.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' });
          setOcrProgress('OCR 2/3: wersja czarno-biała…', 0.5);
          var r2 = await withTimeout(wk.recognize(bin), 60000, 'timeout');
          if (run !== ocrRun) return;
          parts.push(r2.data.text || '');
          await wk.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '0123456789' });
          setOcrProgress('OCR 3/3: cyfry…', 0.8);
          var r3 = await withTimeout(wk.recognize(bin), 60000, 'timeout');
          if (run !== ocrRun) return;
          parts.push(r3.data.text || '');
        } catch (e2) { console.error(e2); }
        try { await wk.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' }); } catch (e) { }
      }
      var seenL = new Set(), merged = [];
      parts.join('\n').split(/\r?\n/).forEach(function (ln) {
        var t = ln.trim(), k = t.toLowerCase();
        if (t && !seenL.has(k)) { seenL.add(k); merged.push(t); }
      });
      lastOcrText = merged.join('\n');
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

  /* ================= RAPORT HTML ================= */
  var repList = null;
  /* Ręcznie dodane pozycje dostają kolejny numer Lp (największy istniejący + 1). */
  function nextNo(l) {
    var max = 0;
    l.items.forEach(function (it) { var n = parseInt(it.no, 10); if (n > max) max = n; });
    return String(max + 1);
  }
  function numberManual(l) {
    var changed = false;
    l.items.forEach(function (it) {
      // także starsze pozycje dodane ręcznie przed tą zmianą (zaznaczone, bez Lp, sekcji i ilości zamówionej)
      if (!it.no && (it.manual || (it.done && !it.sec && it.qtyOrd == null))) { it.no = nextNo(l); it.manual = true; changed = true; }
    });
    if (changed) save(true);
  }
  function openReport(l) {
    if (!l) { toast('Brak aktywnej listy.'); return; }
    numberManual(l);
    repList = l; l.meta = l.meta || {};
    $('#repOrder').value = l.meta.order || l.name;
    $('#repWz').value = l.meta.wz || '';
    $('#repBy').value = l.meta.by || S.settings.by || '';
    var r = Core.buildReport(l.items);
    $('#repSummary').textContent = '';
    $('#repSummary').append(el('div', { class: 'sum ok' }, el('b', { text: String(r.checked) }), 'zaznaczone'), el('div', { class: 'sum bad' }, el('b', { text: String(r.missing.length) }), 'do zrobienia'), el('div', { class: 'sum warn' }, el('b', { text: String(r.partial.length) }), 'niepełne ilości'));
    if (r.over.length) $('#repSummary').append(el('div', { class: 'sum over' }, el('b', { text: String(r.over.length) }), 'nadwyżki'));
    $('#repSummary').style.gridTemplateColumns = 'repeat(' + (r.over.length ? 4 : 3) + ',1fr)';
    $('#repNote').textContent = r.missing.length ? 'Pozycje niezaznaczone trafią do raportu jako DO ZROBIENIA – NIE DOJECHAŁO.' : 'Wszystko zaznaczone – raport pokaże komplet.';
    $('#rsheet').classList.remove('hidden');
  }
  function nativePlugin(name) {
    var C = window.Capacitor;
    if (!C || !(C.isNativePlatform ? C.isNativePlatform() : C.platform && C.platform !== 'web')) return null;
    return (C.Plugins && C.Plugins[name]) || null;
  }
  async function deliverReport(html, filename) {
    var FS = nativePlugin('Filesystem'), SH = nativePlugin('Share');
    if (FS && SH) {
      var w = await FS.writeFile({ path: filename, data: html, directory: 'CACHE', encoding: 'utf8' });
      await SH.share({ title: filename, text: 'Raport odbioru (HTML)', url: w.uri, dialogTitle: 'Zapisz lub wyślij raport HTML' }); return;
    }
    var blob = new Blob([html], { type: 'text/html;charset=utf-8' }), file;
    try { file = new File([blob], filename, { type: 'text/html' }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    var a = el('a', { href: URL.createObjectURL(blob), download: filename }); document.body.append(a); a.click(); setTimeout(function () { a.remove(); }, 1500);
  }
  async function copyText(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) {}
    var ta = el('textarea', { style: 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;font-size:16px' }); ta.value = text;
    document.body.append(ta); ta.focus(); ta.select(); try { ta.setSelectionRange(0, text.length); } catch (e) {}
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); return ok;
  }
  async function copyReport(tab) {
    var l = repList; if (!l) return;
    var meta = { order: $('#repOrder').value.trim(), wz: $('#repWz').value.trim(), by: $('#repBy').value.trim() };
    var data = { order: meta.order, wz: meta.wz, by: meta.by, list: l.name, date: new Date(), items: l.items, Core: Core };
    var text = Report.text(data, tab);
    if (tab) { toast((await copyText(text)) ? 'Skopiowano – wklej do Excela' : 'Nie udało się skopiować'); return; }
    /* tekst kolorowy: do schowka trafia wersja HTML (kolory) + zwykły tekst, potem otwieramy pocztę */
    var ok = await copyRich(Report.emailHtml(data), text);
    if (!ok) ok = await copyText(text);
    var r = Core.buildReport(l.items);
    var subj = 'Raport odbioru ' + (meta.order || l.name) + (r.missing.length ? ' – braki: ' + r.missing.length : ' – komplet');
    toast(ok ? 'Raport skopiowany (z kolorami). W mailu przytrzymaj treść → Wklej.' : 'Nie udało się skopiować raportu', 6000);
    setTimeout(function () { window.location.href = 'mailto:?subject=' + encodeURIComponent(subj); }, 350);
  }
  /* kopiowanie tekstu sformatowanego (kolory) – zachowane po wklejeniu do Gmaila/Outlooka */
  async function copyRich(html, plain) {
    try {
      if (navigator.clipboard && window.ClipboardItem && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })]);
        return true;
      }
    } catch (e) { }
    var box = el('div', { contenteditable: 'true', style: 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;overflow:hidden;font-size:16px' });
    box.innerHTML = html;
    document.body.append(box);
    var ok = false;
    try {
      var rg = document.createRange(); rg.selectNodeContents(box);
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(rg);
      ok = document.execCommand('copy'); sel.removeAllRanges();
    } catch (e) { }
    box.remove(); return ok;
  }
  async function makeReport() {
    var l = repList; if (!l) return;
    numberManual(l);
    l.meta = { order: $('#repOrder').value.trim(), wz: $('#repWz').value.trim(), by: $('#repBy').value.trim() }; S.settings.by = l.meta.by; save(true);
    $('#rsheet').classList.add('hidden'); busy('Tworzę raport HTML…');
    try {
      await new Promise(function (r) { setTimeout(r, 30); });
      var now = new Date(), base = (l.meta.order || l.name).replace(/[^A-Za-z0-9ĄąĆćĘęŁłŃńÓóŚśŹźŻż_-]+/g, '_').slice(0, 40) || 'lista';
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      var fname = 'Raport_' + base + '_' + now.getFullYear() + p(now.getMonth() + 1) + p(now.getDate()) + '_' + p(now.getHours()) + p(now.getMinutes()) + '.html';
      var html = Report.html({ order: l.meta.order, wz: l.meta.wz, by: l.meta.by, list: l.name, date: now, items: l.items, Core: Core });
      addHistory('report', fname); save(); busyOff(); await deliverReport(html, fname);
      var r = Core.buildReport(l.items); toast('Raport HTML gotowy: ' + r.missing.length + ' braków, ' + r.checked + ' zaznaczonych');
    } catch (e) { busyOff(); console.error(e); alert('Nie udało się utworzyć raportu:\n' + (e && e.message ? e.message : e)); }
  }

  /* ================= RĘCZNE DODAWANIE INDEKSU ================= */
  function openManual() {
    if (!activeList()) { toast('Najpierw zaimportuj listę.'); return; }
    $('#manualCode').value = ''; $('#manualName').value = ''; $('#manualQty').value = ''; $('#manualErr').textContent = '';
    $('#manualSheet').classList.remove('hidden');
    setTimeout(function () { $('#manualCode').focus(); }, 100);
  }
  function saveManual() {
    var l = activeList(); if (!l) return;
    var code = $('#manualCode').value.trim(), name = $('#manualName').value.trim();
    var qty = parseNum($('#manualQty').value);
    if (!code) { $('#manualErr').textContent = 'Wpisz indeks.'; $('#manualCode').focus(); return; }
    if (qty == null || qty <= 0) { $('#manualErr').textContent = 'Wpisz ilość większą od zera.'; $('#manualQty').focus(); return; }
    var exists = l.items.find(function (it) { return String(it.code || '').toLowerCase() === code.toLowerCase(); });
    if (exists) { $('#manualErr').textContent = 'Taki indeks już jest na liście. Wybierz go z wyników wyszukiwania.'; return; }
    var it = Core.prepareItem({ code: code, name: name, qty: qty, done: true, doneAt: Date.now(), no: nextNo(l), manual: true });
    l.items.push(it);
    $('#manualSheet').classList.add('hidden');
    $('#search').value = code; limit = 100; filter = 'all'; setFilterUI();
    addHistory('manual', code); save(true); renderAll();
    toast('Dodano ręcznie indeks ' + code + ' – ilość ' + Core.fmtQty(qty));
  }

  /* ================= ZDARZENIA ================= */
  $('#qOk').addEventListener('click', confirmQty);
  $('#btnManual').addEventListener('click', openManual);
  $('#manualSave').addEventListener('click', saveManual);
  $('#manualCancel').addEventListener('click', function () { $('#manualSheet').classList.add('hidden'); });
  $('#manualCancelTop').addEventListener('click', function () { $('#manualSheet').classList.add('hidden'); });
  $('#manualQty').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveManual(); } });
  $('#qCancel').addEventListener('click', function () { scanFlow = false; closeQty(); });
  $('#qUndo').addEventListener('click', undoQty);
  $('#qInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); confirmQty(); } });
  $('#btnReport').addEventListener('click', function () { openReport(activeList()); });
  $('#repCancel').addEventListener('click', function () { $('#rsheet').classList.add('hidden'); });
  $('#repMake').addEventListener('click', makeReport);
  $('#repCopy').addEventListener('click', function () { copyReport(false); });
  $('#repCopyTab').addEventListener('click', function () { copyReport(true); });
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
  $('#btnScan').addEventListener('click', startCamera);
  $('#cameraCancel').addEventListener('click', stopCamera);
  $('#cameraCapture').addEventListener('click', captureCamera);
  $('#btnGallery').addEventListener('click', pickPhoto('#photoGal'));
  $('#ocrAgain').addEventListener('click', startCamera);
  $('#cropCancel').addEventListener('click', cancelCrop);
  $('#cropConfirm').addEventListener('click', confirmCrop);
  ['#photoCam', '#photoGal'].forEach(function (id) {
    $(id).addEventListener('change', function (e) { var f = e.target.files[0]; if (f) openCrop(f); });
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

  $('#setOcr').addEventListener('change', function () { S.settings.ocr = this.value; save(); preloadState = ''; preloadOcr(); });
  $('#setFrame').addEventListener('change', function () { S.settings.frame = this.value; save(); });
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
  // silnik OCR ładuje się i rozgrzewa od razu po starcie – skaner nie czeka na nic
  setTimeout(preloadOcr, 300);
})();
