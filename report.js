/* Raport HTML: samodzielny plik .html (zwykły tekst, który można zaznaczać i kopiować),
   z przyciskami „Kopiuj całość” i „Kopiuj” przy każdej sekcji. Bez zewnętrznych zależności. */
(function (root) {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(d) {
    return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  var CSS = [
    ':root{--navy:#09294b;--ink:#14243a;--grey:#667085;--line:#d9e0f0;--green:#0b8a2a;--green-bg:#e3f7e3;--red:#b42318;--red-bg:#fde8e6;--amber:#e8710a;--amber-bg:#fff1e0;--blue-bg:#e2e9f8;--over:#1d4ed8;--over-bg:#dbeafe}',
    '*{box-sizing:border-box}',
    'html{-webkit-text-size-adjust:100%}',
    'body{margin:0;background:#eef2f9;color:var(--ink);font:15px/1.4 Roboto,"Segoe UI","Helvetica Neue",Arial,sans-serif}',
    '.page{max-width:900px;margin:0 auto;padding:14px 14px 40px}',
    '.toolbar{position:sticky;top:0;z-index:20;display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 14px;background:#eef2f9;border-bottom:1px solid var(--line)}',
    '.toolbar .hint{flex:1 1 160px;font-size:11.5px;color:var(--grey)}',
    'button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:10px 16px;cursor:pointer;background:var(--navy);color:#fff}',
    'button.small{padding:6px 12px;font-size:13px;border-radius:8px;background:#fff;color:var(--navy);border:1px solid currentColor}',
    'button[hidden]{display:none!important}',
    'button.ok{background:var(--green)!important;color:#fff!important;border-color:var(--green)!important}',
    '.head{background:#061e3d;color:#fff;border-radius:14px;padding:18px 20px;margin:14px 0}',
    '.head h1{margin:0;font-size:22px;letter-spacing:.3px}',
    '.head p{margin:4px 0 0;color:#65ff00;font-size:13px}',
    '.meta{display:grid;grid-template-columns:auto 1fr;gap:4px 18px;margin:0 4px 14px}',
    '.meta dt{color:var(--grey)}',
    '.meta dd{margin:0;font-weight:700;overflow-wrap:anywhere}',
    '.banner{border:1.5px solid;border-radius:12px;padding:12px 16px;font-weight:700;font-size:17px;margin-bottom:12px}',
    '.banner.bad{background:var(--red-bg);border-color:var(--red);color:var(--red)}',
    '.banner.good{background:var(--green-bg);border-color:var(--green);color:var(--green)}',
    '.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:18px}',
    '.stat{border-radius:12px;padding:10px 4px;text-align:center}',
    '.stat b{display:block;font-size:26px;line-height:1.1}',
    '.stat span{font-size:10.5px;font-weight:700;letter-spacing:.3px}',
    '.s-all{background:var(--blue-bg);color:var(--navy)}.s-ok{background:var(--green-bg);color:var(--green)}.s-bad{background:var(--red-bg);color:var(--red)}.s-warn{background:var(--amber-bg);color:var(--amber)}',
    '.sec{margin-bottom:22px;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 1px 3px rgba(9,41,75,.08)}',
    '.sec-head{display:flex;align-items:center;gap:10px;padding:11px 14px;font-weight:700;font-size:15px;border-bottom:1.5px solid}',
    '.sec-head .t{flex:1}',
    '.sec-head .n{font-size:16px}',
    '.sec.bad .sec-head{background:var(--red-bg);color:var(--red);border-color:var(--red)}',
    '.sec.warn .sec-head{background:var(--amber-bg);color:var(--amber);border-color:var(--amber)}',
    '.sec.ok .sec-head{background:var(--green-bg);color:var(--green);border-color:var(--green)}',
    'table{width:100%;border-collapse:collapse}',
    'thead th{background:var(--blue-bg);color:var(--navy);font-size:12px;text-align:left;padding:7px 8px}',
    'th.r,td.r{text-align:right;white-space:nowrap}',
    'td{padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top;white-space:pre-wrap}',
    'td.lp{color:var(--grey);width:42px;white-space:nowrap}',
    'td.code{font-weight:700;overflow-wrap:anywhere;min-width:90px}',
    'td.name{overflow-wrap:anywhere}',
    'td.name small{display:block;color:var(--grey)}',
    'td.wz{font-weight:700}',
    '.sec.ok td.wz,.sec.ok td.qty{color:var(--green)}.sec.warn td.wz{color:var(--amber)}',
    'tr.grp td{background:#f6f8fc;color:var(--navy);font-weight:700;font-size:12.5px;letter-spacing:.4px;border-bottom:1.5px solid var(--navy)}',
    '.st{display:inline-block;width:16px;height:16px;border:1.5px solid;border-radius:3px;vertical-align:-3px;margin-right:6px;position:relative}',
    '.st::after{position:absolute;left:0;right:0;top:-2px;text-align:center;font-size:13px;font-weight:700;line-height:16px}',
    '.st.missing{color:var(--red)}.st.missing::after{content:"\\00d7"}',
    '.st.ok{color:var(--green)}.st.ok::after{content:"\\2713"}',
    '.st.partial{color:var(--amber)}.st.partial::after{content:"\\2212"}',
    '.sec.over .sec-head{background:var(--over-bg);color:var(--over);border-color:var(--over)}',
    '.sec.over td.wz,.sec.over td.qty{color:var(--over)}',
    '.s-over{background:var(--over-bg);color:var(--over)}',
    '.st.over{color:var(--over)}.st.over::after{content:"+"}',
    '.empty{padding:16px;color:var(--grey)}',
    '.foot{text-align:center;color:var(--grey);font-size:12px;margin-top:10px}',
    '.toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#111c2e;color:#fff;padding:10px 18px;border-radius:999px;font-size:14px;opacity:0;transition:opacity .2s;pointer-events:none;z-index:9}',
    '.toast.on{opacity:1}',
    '::selection{background:#ffe27a;color:#000}',
    '.copybox{background:#fff;border-radius:14px;padding:10px 14px;margin:0 0 18px;box-shadow:0 1px 3px rgba(9,41,75,.08)}',
    '.copybox summary{font-weight:700;color:var(--navy);padding:6px 0;cursor:pointer}',
    '.copybox p{margin:4px 0 8px;font-size:12.5px;color:var(--grey)}',
    '.copybox textarea{display:block;width:100%;min-height:150px;font:16px/1.45 ui-monospace,Menlo,Consolas,monospace;border:1px solid var(--line);border-radius:8px;padding:8px;color:var(--ink);background:#f8faff;white-space:pre;overflow:auto}',
    '.modal{position:fixed;inset:0;z-index:50;background:rgba(9,20,40,.6);display:flex;align-items:center;justify-content:center;padding:14px}',
    '.modal-box{background:#fff;border-radius:14px;padding:14px;width:100%;max-width:600px;max-height:90vh;display:flex;flex-direction:column;gap:10px}',
    '.modal-box p{margin:0;font-size:13px;color:var(--grey)}',
    '.modal-box textarea{flex:1;min-height:45vh;font:13px/1.4 ui-monospace,Menlo,Consolas,monospace;border:1px solid var(--line);border-radius:8px;padding:8px;color:var(--ink)}',
    '@media(max-width:560px){body{font-size:14px}.page{padding:10px 8px 40px}.head h1{font-size:18px}.stat b{font-size:22px}.stat span{font-size:9px}td,thead th{padding:6px 5px}td.lp{width:30px}.sec-head{padding:9px 10px}}',
    '@media print{body{background:#fff}.copybox,.toolbar,button,.toast{display:none!important}.page{max-width:none;padding:0}.sec{box-shadow:none;border:1px solid var(--line)}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}tr{break-inside:avoid}thead{display:table-header-group}}'
  ].join('\n');

  /* Skrypt wbudowany w raport. T = gotowe teksty do schowka (all, tab, secs[]) */
  var JS = '(' + function (T) {
    var toastEl = document.getElementById('toast'), tm, own = false;
    var hint = document.getElementById('hint');
    if (hint) hint.textContent = 'Możesz też skopiować tekst z pól „Tekst do skopiowania” poniżej.';
    document.querySelectorAll('button[hidden]').forEach(function (b) { b.hidden = false; });
    function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(tm); tm = setTimeout(function () { toastEl.classList.remove('on'); }, 2000); }

    /* okno awaryjne: tekst zaznaczony – wystarczy przytrzymać i wybrać „Kopiuj” */
    function manual(text) {
      var m = document.createElement('div'); m.className = 'modal';
      m.innerHTML = '<div class="modal-box"><p>Przeglądarka nie pozwala skopiować automatycznie. Przytrzymaj tekst → „Zaznacz wszystko” → „Kopiuj”.</p><textarea></textarea><button type="button">Zamknij</button></div>';
      var ta = m.querySelector('textarea'); ta.value = text;
      m.querySelector('button').addEventListener('click', function () { m.remove(); });
      document.body.appendChild(m); ta.focus(); ta.select(); try { ta.setSelectionRange(0, text.length); } catch (e) {}
    }
    function legacy(text) {
      var ta = document.createElement('textarea'), ok = false;
      ta.value = text; ta.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;font-size:16px';
      document.body.appendChild(ta); ta.focus(); ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e) {}
      own = true; try { ok = document.execCommand('copy'); } catch (e) {} own = false;
      ta.remove(); return ok;
    }
    function copy(text) {
      return new Promise(function (res) {
        function fallback() { res(legacy(text)); }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { res(true); }, fallback);
        else fallback();
      });
    }
    function flash(btn, label) { var o = btn.getAttribute('data-l') || btn.textContent; btn.setAttribute('data-l', o); btn.textContent = label; btn.classList.add('ok'); setTimeout(function () { btn.textContent = o; btn.classList.remove('ok'); }, 1500); }
    function go(btn, text, msg) {
      copy(text).then(function (ok) {
        if (ok) { flash(btn, 'Skopiowano ✓'); toast(msg); } else manual(text);
      });
    }
    document.getElementById('copyAll').addEventListener('click', function () { go(this, T.all, 'Skopiowano cały raport'); });
    document.getElementById('copyTab').addEventListener('click', function () { go(this, T.tab, 'Skopiowano (wklej do Excela)'); });
    document.querySelectorAll('.copySec').forEach(function (b) {
      b.addEventListener('click', function () { go(b, T.secs[+b.getAttribute('data-i')], 'Skopiowano sekcję'); });
    });

    /* ręczne zaznaczenie + „Kopiuj”: komórki rozdzielamy spacją, wiersze nowym wierszem */
    document.addEventListener('copy', function (e) {
      if (own) return;
      var sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount || !e.clipboardData) return;
      var box = document.createElement('div');
      for (var i = 0; i < sel.rangeCount; i++) box.appendChild(sel.getRangeAt(i).cloneContents());
      box.querySelectorAll('button,.st,style,script').forEach(function (n) { n.remove(); });
      box.querySelectorAll('td,th,dt,small,.t,.n').forEach(function (n) { n.appendChild(document.createTextNode(' ')); });
      box.querySelectorAll('tr,dd,div,section,p,h1,pre').forEach(function (n) { n.appendChild(document.createTextNode('\n')); });
      var text = box.textContent.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!text) return;
      e.clipboardData.setData('text/plain', text);
      e.preventDefault();
    });
  } + ')';

  function rowsFor(Core, items, kind) {
    var out = '', prev = null;
    items.forEach(function (it) {
      if (it.sec && it.sec !== prev) out += '<tr class="grp"><td colspan="5">' + esc(it.sec) + '</td></tr>';
      prev = it.sec || '';
      var st = Core.itemState(it);
      var ord = it.qtyOrd != null ? Core.fmtQty(it.qtyOrd) + (it.unit ? ' ' + it.unit : '') : '—';
      var wz = it.qty != null ? Core.fmtQty(it.qty) : '';
      out += '<tr><td class="lp"><span class="st ' + st + '"></span>' + esc(it.no ? it.no + '.' : '') + ' </td>' +
        '<td class="code">' + esc(it.code || '—') + ' </td>' +
        '<td class="name">' + esc(it.name || '') + ' ' + (it.info ? '<small>' + esc(it.info) + ' </small>' : '') + '</td>' +
        '<td class="r qty">' + esc(ord) + ' </td><td class="r wz">' + esc(wz) + ' </td></tr>';
    });
    return out;
  }

  function section(Core, cls, title, items, idx) {
    if (!items.length) return '';
    return '<section class="sec ' + cls + '"><div class="sec-head"><span class="t">' + esc(title) + '</span><span class="n">' + items.length +
      '</span><button hidden class="small copySec" data-i="' + idx + '" type="button">Kopiuj</button></div>' +
      '<table><thead><tr><th>Lp</th><th>Indeks</th><th>Nazwa</th><th class="r">Zam.</th><th class="r">WZ</th></tr></thead><tbody>' +
      rowsFor(Core, items, cls) + '</tbody></table></section>';
  }

  /* ---------- teksty do schowka ---------- */
  function sectionList(rep) {
    return [
      ['bad', 'DO ZROBIENIA – NIE DOJECHAŁO', rep.missing],
      ['warn', 'NIEPEŁNE ILOŚCI (mniej niż zamówiono)', rep.partial],
      ['over', 'NADWYŻKA ILOŚCI (więcej niż zamówiono)', rep.over],
      ['ok', 'ZAZNACZONE – DOJECHAŁO', rep.ok]
    ].filter(function (x) { return x[2].length; });
  }
  function sectionText(Core, title, items, tab) {
    var mark = { missing: '✗', ok: '✓', partial: '~' }, lines = [title + ' (' + items.length + ')'], prev = null;
    if (tab) lines.push(['Lp', 'Indeks', 'Nazwa', 'Zam.', 'WZ'].join('\t'));
    items.forEach(function (it) {
      if (it.sec && it.sec !== prev) { lines.push(''); lines.push(it.sec); }
      prev = it.sec || '';
      var name = String(it.name || '') + (it.info ? ' ' + it.info : '');
      var ord = it.qtyOrd != null ? Core.fmtQty(it.qtyOrd) + (it.unit ? ' ' + it.unit : '') : '';
      var wz = it.qty != null ? Core.fmtQty(it.qty) : '';
      if (tab) { lines.push([it.no || '', it.code || '', name, ord, wz].join('\t')); return; }
      lines.push([it.no ? it.no + '.' : '', it.code || '—', name.trim(), ord, wz].filter(Boolean).join(' '));
    });
    return lines.join('\n');
  }
  function itemLine(Core, it) {
    var name = String(it.name || '') + (it.info ? ' ' + it.info : '');
    var ord = it.qtyOrd != null ? Core.fmtQty(it.qtyOrd) + (it.unit ? ' ' + it.unit : '') : '';
    var wz = it.qty != null ? Core.fmtQty(it.qty) : '';
    return [it.no ? it.no + '.' : '', it.code || '—', name.trim(), ord, wz].filter(Boolean).join(' ');
  }
  var COL = { ok: '#0b8a2a', missing: '#d92d20', partial: '#e8710a', over: '#1d4ed8' };  // zielony / czerwony / pomarańczowy / niebieski
  var SEC_COL = { ok: COL.ok, bad: COL.missing, warn: COL.partial, over: COL.over };

  /* kolorowy tekst do wklejenia w e-mail (style inline – działają w Gmailu i Outlooku) */
  function emailHtml(data) {
    var i = info(data), Core = i.Core, rep = i.rep, out = [];
    function line(txt, st) { out.push('<div style="margin:0 0 3px;' + (st || '') + '">' + esc(txt) + '</div>'); }
    function span(txt, col) { return '<span style="color:' + col + ';font-weight:bold">' + esc(txt) + '</span>'; }
    out.push('<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#14243a">');
    line('RAPORT ODBIORU Z MAGAZYNU', 'font-size:17px;font-weight:bold');
    i.metaLines.forEach(function (m) { line(m[0] + ': ' + m[1]); });
    line(i.banner, 'font-weight:bold;color:' + (i.complete ? COL.ok : COL.missing));
    out.push('<div style="margin:0 0 3px">Razem: <b>' + rep.total + '</b> · ' + span('Zaznaczone: ' + rep.checked, COL.ok) + ' · ' +
      span('Do zrobienia: ' + rep.missing.length, COL.missing) +
      (rep.partial.length ? ' · ' + span('Niepełne ilości: ' + rep.partial.length, COL.partial) : '') +
      (rep.over.length ? ' · ' + span('Nadwyżki: ' + rep.over.length, COL.over) : '') + '</div>');
    sectionList(rep).forEach(function (x) {
      var col = SEC_COL[x[0]], prev = null;
      out.push('<div style="margin:14px 0 4px;font-weight:bold;font-size:16px;color:' + col + '">' + esc(x[1] + ' (' + x[2].length + ')') + '</div>');
      x[2].forEach(function (it) {
        if (it.sec && it.sec !== prev) out.push('<div style="margin:8px 0 2px;font-weight:bold;color:#09294b">' + esc(it.sec) + '</div>');
        prev = it.sec || '';
        line(itemLine(Core, it), 'color:' + col);
      });
    });
    out.push('</div>');
    return out.join('');
  }

  function info(data) {
    var Core = data.Core, rep = Core.buildReport(data.items), date = fmtDate(data.date || new Date());
    var order = data.order || data.list || '—', complete = rep.missing.length === 0 && rep.partial.length === 0;
    var banner = complete ? 'KOMPLET – wszystko dojechało'
      : 'BRAKI: ' + rep.missing.length + (rep.missing.length === 1 ? ' pozycja nie dojechała' : ' poz. nie dojechało') +
        (rep.partial.length ? ' · niepełne ilości: ' + rep.partial.length : '');
    var metaLines = [['Zlecenie', order], ['Sprawdził', data.by || '—'], ['Data', date]];
    var metaText = 'RAPORT ODBIORU Z MAGAZYNU\n' + metaLines.map(function (m) { return m[0] + ': ' + m[1]; }).join('\n') + '\n' + banner +
      '\nRazem: ' + rep.total + ' · Zaznaczone: ' + rep.checked + ' · Do zrobienia: ' + rep.missing.length + (rep.partial.length ? ' · Niepełne ilości: ' + rep.partial.length : '') + (rep.over.length ? ' · Nadwyżki: ' + rep.over.length : '');
    return { Core: Core, rep: rep, date: date, order: order, complete: complete, banner: banner, metaLines: metaLines, metaText: metaText };
  }
  /* tab=false: czytelne linie; tab=true: kolumny rozdzielone tabulatorem (Excel) */
  function text(data, tab) {
    var i = info(data), parts = [i.metaText];
    sectionList(i.rep).forEach(function (x) { parts.push(sectionText(i.Core, x[1], x[2], tab)); });
    return parts.join('\n\n');
  }

  /* pola tekstowe – kopiowanie działa także bez JavaScript (zaznacz wszystko w polu → Kopiuj) */
  function box(title, hintTxt, txt) {
    var rows = Math.min(24, txt.split('\n').length + 1);
    return '<details class=\"copybox\"><summary>' + esc(title) + '</summary><p>' + esc(hintTxt) + '</p>' +
      '<textarea readonly rows=\"' + rows + '\" wrap=\"off\" spellcheck=\"false\">' + esc(txt) + '</textarea></details>';
  }
  function boxes(T, secs) {
    return box('Tekst do skopiowania – cały raport', 'Dotknij pola, przytrzymaj → „Zaznacz wszystko” → „Kopiuj”. Każda pozycja w osobnej linii.', T.all) +
      box('Tekst do skopiowania – dla Excela', 'Kolumny rozdzielone tabulatorem: po wklejeniu do Excela trafią do osobnych komórek.', T.tab) +
      secs.map(function (x, n) { return box('Tekst do skopiowania – ' + x[1], 'Tylko ta sekcja.', T.secs[n]); }).join('');
  }

  /* data: { order, wz, by, list, date(Date), items, Core } → pełny dokument HTML (string) */
  function html(data) {
    var i = info(data), Core = i.Core, rep = i.rep, secs = sectionList(rep);
    var T = { all: text(data, false), tab: text(data, true), secs: secs.map(function (x) { return sectionText(Core, x[1], x[2], false); }) };
    var tj = JSON.stringify(T).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

    return '<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Raport odbioru ' + esc(i.order) + '</title><style>' + CSS + '</style></head><body>' +
      '<div class="toolbar"><button hidden id="copyAll" type="button">Kopiuj całość</button>' +
      '<button hidden id="copyTab" type="button" class="small">Dla Excela</button>' +
      '<span class="hint" id="hint">Kopiowanie: rozwiń „Tekst do skopiowania” poniżej, dotknij pola, przytrzymaj → „Zaznacz wszystko” → „Kopiuj”.</span></div>' +
      '<div class="page" id="report">' +
      '<div class="head"><h1>RAPORT ODBIORU Z MAGAZYNU</h1><p>WYSZUKIWAJKA · sprawdzenie dostawy do produkcji</p></div>' +
      '<dl class="meta">' + i.metaLines.map(function (m) { return '<dt>' + m[0] + ': </dt><dd>' + esc(m[1]) + '</dd>'; }).join('') + '</dl>' +
      '<div class="banner ' + (i.complete ? 'good' : 'bad') + '">' + esc(i.banner) + '</div>' +
      '<div class="stats" style="grid-template-columns:repeat(' + (3 + (rep.partial.length ? 1 : 0) + (rep.over.length ? 1 : 0)) + ',1fr)"><div class="stat s-all"><b>' + rep.total + '</b><span>RAZEM</span></div>' +
      '<div class="stat s-ok"><b>' + rep.checked + '</b><span>ZAZNACZONE</span></div>' +
      '<div class="stat s-bad"><b>' + rep.missing.length + '</b><span>DO ZROBIENIA</span></div>' +
      (rep.partial.length ? '<div class="stat s-warn"><b>' + rep.partial.length + '</b><span>NIEPEŁNE ILOŚCI</span></div>' : '') +
      (rep.over.length ? '<div class="stat s-over"><b>' + rep.over.length + '</b><span>NADWYŻKI</span></div>' : '') + '</div>' +
      (data.items.length === 0 ? '<div class="empty">Lista jest pusta.</div>' : '') +
      secs.map(function (x, n) { return section(Core, x[0], x[1], x[2], n); }).join('') +
      '<div class="foot">WYSZUKIWAJKA · ' + esc(i.order) + ' · ' + esc(i.date) + '</div></div>' +
      '<div class="toast" id="toast"></div><script>(' + JS.slice(1, -1) + ')(' + tj + ');<\/script></body></html>';
  }

  root.Report = { html: html, text: text, emailHtml: emailHtml };
})(typeof window !== 'undefined' ? window : this);
