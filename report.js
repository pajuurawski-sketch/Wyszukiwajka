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
    ':root{--navy:#09294b;--ink:#14243a;--grey:#667085;--line:#d9e0f0;--green:#0b8a2a;--green-bg:#e3f7e3;--red:#b42318;--red-bg:#fde8e6;--amber:#a15c00;--amber-bg:#fff3dc;--blue-bg:#e2e9f8}',
    '*{box-sizing:border-box}',
    'html{-webkit-text-size-adjust:100%}',
    'body{margin:0;background:#eef2f9;color:var(--ink);font:15px/1.4 Roboto,"Segoe UI","Helvetica Neue",Arial,sans-serif}',
    '.page{max-width:900px;margin:0 auto;padding:14px 14px 40px}',
    '.toolbar{position:sticky;top:0;z-index:20;display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 14px;background:#eef2f9;border-bottom:1px solid var(--line)}',
    '.toolbar .hint{flex:1 1 160px;font-size:11.5px;color:var(--grey)}',
    'button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:10px 16px;cursor:pointer;background:var(--navy);color:#fff}',
    'button.small{padding:6px 12px;font-size:13px;border-radius:8px;background:#fff;color:var(--navy);border:1px solid currentColor}',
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
    'td{padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}',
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
    '.empty{padding:16px;color:var(--grey)}',
    '.foot{text-align:center;color:var(--grey);font-size:12px;margin-top:10px}',
    '.toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#111c2e;color:#fff;padding:10px 18px;border-radius:999px;font-size:14px;opacity:0;transition:opacity .2s;pointer-events:none;z-index:9}',
    '.toast.on{opacity:1}',
    '::selection{background:#ffe27a;color:#000}',
    '@media(max-width:560px){body{font-size:14px}.page{padding:10px 8px 40px}.head h1{font-size:18px}.stat b{font-size:22px}.stat span{font-size:9px}td,thead th{padding:6px 5px}td.lp{width:30px}.sec-head{padding:9px 10px}}',
    '@media print{body{background:#fff}.toolbar,button,.toast{display:none!important}.page{max-width:none;padding:0}.sec{box-shadow:none;border:1px solid var(--line)}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}tr{break-inside:avoid}thead{display:table-header-group}}'
  ].join('\n');

  /* Skrypt wbudowany w raport: kopiowanie całości / sekcji (zwykły tekst + tabela HTML) */
  var JS = '(' + function () {
    var toastEl = document.getElementById('toast'), tm;
    function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(tm); tm = setTimeout(function () { toastEl.classList.remove('on'); }, 1800); }
    function copyData(text, html) {
      var done = false;
      function onCopy(e) { e.preventDefault(); e.clipboardData.setData('text/plain', text); if (html) e.clipboardData.setData('text/html', html); done = true; }
      document.addEventListener('copy', onCopy);
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      document.removeEventListener('copy', onCopy); ta.remove();
      if (ok || done) return Promise.resolve();
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
      return Promise.reject(new Error('no clipboard'));
    }
    function clean(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
    /* tab = true: kolumny rozdzielone tabulatorem (Excel); false: czytelne linie (notatki, komunikatory) */
    function sectionText(sec, tab) {
      var lines = [], title = clean(sec.querySelector('.sec-head .t').textContent) + ' (' + clean(sec.querySelector('.sec-head .n').textContent) + ')';
      var mark = { missing: '✗', ok: '✓', partial: '~' };
      lines.push(title);
      if (tab) lines.push(['Lp', 'Indeks', 'Nazwa', 'Zam.', 'WZ'].join('\t'));
      sec.querySelectorAll('tbody tr').forEach(function (tr) {
        if (tr.classList.contains('grp')) { lines.push(''); lines.push(clean(tr.textContent)); return; }
        var c = tr.children, no = clean(c[0].textContent), code = clean(c[1].textContent), name = clean(c[2].textContent), ord = clean(c[3].textContent), wz = clean(c[4].textContent);
        if (tab) { lines.push([no, code, name, ord, wz].join('\t')); return; }
        var st = tr.querySelector('.st'), k = st ? st.className.replace('st', '').trim() : 'missing';
        var head = (mark[k] || '') + ' ' + (no ? no + '. ' : '') + code;
        var rest = [name, ord ? 'zam. ' + ord : '', wz ? 'WZ: ' + wz : ''].filter(Boolean).join(' · ');
        lines.push(head + (rest ? ' – ' + rest : ''));
      });
      return lines.join('\n');
    }
    function allText(tab) {
      var parts = [document.getElementById('metaText').textContent.trim()];
      document.querySelectorAll('.sec').forEach(function (s) { parts.push(sectionText(s, tab)); });
      return parts.join('\n\n');
    }
    function flash(btn, label) { var o = btn.getAttribute('data-l') || btn.textContent; btn.setAttribute('data-l', o); btn.textContent = label; btn.classList.add('ok'); setTimeout(function () { btn.textContent = o; btn.classList.remove('ok'); }, 1500); }
    function go(btn, text, html, msg) {
      copyData(text, html).then(function () { flash(btn, 'Skopiowano ✓'); toast(msg); }, function () { toast('Nie udało się skopiować – zaznacz tekst ręcznie'); });
    }
    document.getElementById('copyAll').addEventListener('click', function () { go(this, allText(false), null, 'Skopiowano cały raport'); });
    document.getElementById('copyTab').addEventListener('click', function () { go(this, allText(true), null, 'Skopiowano (tabulatory – wklej do Excela)'); });
    document.querySelectorAll('.copySec').forEach(function (b) {
      b.addEventListener('click', function () { go(b, sectionText(b.closest('.sec'), false), null, 'Skopiowano sekcję'); });
    });
  } + ')();';

  function rowsFor(Core, items, kind) {
    var out = '', prev = null;
    items.forEach(function (it) {
      if (it.sec && it.sec !== prev) out += '<tr class="grp"><td colspan="5">' + esc(it.sec) + '</td></tr>';
      prev = it.sec || '';
      var st = Core.itemState(it);
      var ord = it.qtyOrd != null ? Core.fmtQty(it.qtyOrd) + (it.unit ? ' ' + it.unit : '') : '';
      var wz = it.qty != null ? Core.fmtQty(it.qty) : '';
      out += '<tr><td class="lp"><span class="st ' + st + '"></span>' + esc(it.no || '') + '</td>' +
        '<td class="code">' + esc(it.code || '—') + '</td>' +
        '<td class="name">' + esc(it.name || '') + (it.info ? '<small>' + esc(it.info) + '</small>' : '') + '</td>' +
        '<td class="r qty">' + esc(ord) + '</td><td class="r wz">' + esc(wz) + '</td></tr>';
    });
    return out;
  }

  function section(Core, cls, title, items) {
    if (!items.length) return '';
    return '<section class="sec ' + cls + '"><div class="sec-head"><span class="t">' + esc(title) + '</span><span class="n">' + items.length +
      '</span><button class="small copySec" type="button">Kopiuj</button></div>' +
      '<table><thead><tr><th>Lp</th><th>Indeks</th><th>Nazwa</th><th class="r">Zam.</th><th class="r">WZ</th></tr></thead><tbody>' +
      rowsFor(Core, items, cls) + '</tbody></table></section>';
  }

  /* data: { order, wz, by, list, date(Date), items, Core } → pełny dokument HTML (string) */
  function html(data) {
    var Core = data.Core, rep = Core.buildReport(data.items), date = fmtDate(data.date || new Date());
    var order = data.order || data.list || '—';
    var complete = rep.missing.length === 0 && rep.partial.length === 0;
    var banner = complete ? 'KOMPLET – wszystko dojechało'
      : 'BRAKI: ' + rep.missing.length + (rep.missing.length === 1 ? ' pozycja nie dojechała' : ' poz. nie dojechało') +
        (rep.partial.length ? ' · niepełne ilości: ' + rep.partial.length : '');
    var metaLines = [['Zlecenie', order], ['Lista', data.list || '—'], ['Nr WZ', data.wz || '—'], ['Sprawdził', data.by || '—'], ['Data', date]];
    var metaText = 'RAPORT ODBIORU Z MAGAZYNU\n' + metaLines.map(function (m) { return m[0] + ': ' + m[1]; }).join('\n') + '\n' + banner +
      '\nRazem: ' + rep.total + ' · Zaznaczone: ' + rep.checked + ' · Do zrobienia: ' + rep.missing.length + ' · Niepełne ilości: ' + rep.partial.length;

    return '<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Raport odbioru ' + esc(order) + '</title><style>' + CSS + '</style></head><body>' +
      '<div class="toolbar"><button id="copyAll" type="button">Kopiuj całość</button>' +
      '<button id="copyTab" type="button" class="small">Dla Excela</button>' +
      '<span class="hint">Możesz też zaznaczyć dowolny fragment tekstu i skopiować go zwykłym sposobem.</span></div>' +
      '<div class="page" id="report">' +
      '<div class="head"><h1>RAPORT ODBIORU Z MAGAZYNU</h1><p>WYSZUKIWAJKA · sprawdzenie dostawy do produkcji</p></div>' +
      '<dl class="meta">' + metaLines.map(function (m) { return '<dt>' + m[0] + ':</dt><dd>' + esc(m[1]) + '</dd>'; }).join('') + '</dl>' +
      '<pre id="metaText" hidden>' + esc(metaText) + '</pre>' +
      '<div class="banner ' + (complete ? 'good' : 'bad') + '">' + esc(banner) + '</div>' +
      '<div class="stats"><div class="stat s-all"><b>' + rep.total + '</b><span>RAZEM</span></div>' +
      '<div class="stat s-ok"><b>' + rep.checked + '</b><span>ZAZNACZONE</span></div>' +
      '<div class="stat s-bad"><b>' + rep.missing.length + '</b><span>DO ZROBIENIA</span></div>' +
      '<div class="stat s-warn"><b>' + rep.partial.length + '</b><span>NIEPEŁNE ILOŚCI</span></div></div>' +
      (data.items.length === 0 ? '<div class="empty">Lista jest pusta.</div>' : '') +
      section(Core, 'bad', 'DO ZROBIENIA – NIE DOJECHAŁO', rep.missing) +
      section(Core, 'warn', 'NIEPEŁNE ILOŚCI (mniej niż zamówiono)', rep.partial) +
      section(Core, 'ok', 'ZAZNACZONE – DOJECHAŁO', rep.ok) +
      '<div class="foot">WYSZUKIWAJKA · ' + esc(order) + ' · ' + esc(date) + '</div></div>' +
      '<div class="toast" id="toast"></div><script>' + JS + '<\/script></body></html>';
  }

  root.Report = { html: html };
})(typeof window !== 'undefined' ? window : this);
