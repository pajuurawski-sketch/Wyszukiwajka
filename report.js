/* Raport PDF: strony rysowane na canvasie (polskie znaki zawsze działają) i składane w prosty plik PDF. */
(function (root) {
  'use strict';

  var PW = 595, PH = 842, M = 36, SC = 2.2;           // A4 w punktach, margines, skala rysowania
  var FONT = 'Roboto, "Helvetica Neue", Arial, "DejaVu Sans", sans-serif';
  var COL = { navy: '#09294b', green: '#0b8a2a', greenBg: '#e3f7e3', red: '#b42318', redBg: '#fde8e6',
              amber: '#a15c00', amberBg: '#fff3dc', grey: '#667085', line: '#d1d9ed' };
  // kolumny tabeli: [x, szerokość]
  var X = { box: M, no: M + 20, code: M + 52, name: M + 175, ord: M + 410, qty: M + 463 };
  var W = { no: 30, code: 120, name: 228, ord: 50, qty: 60 };

  function fmtDate(d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function wrap(ctx, text, maxW) {
    var words = String(text || '').split(/\s+/).filter(Boolean), lines = [], cur = '';
    function push(w) {
      // bardzo długie słowa (kody) łamiemy znakami
      while (ctx.measureText(w).width > maxW && w.length > 1) {
        var i = w.length;
        while (i > 1 && ctx.measureText(w.slice(0, i)).width > maxW) i--;
        lines.push(w.slice(0, i)); w = w.slice(i);
      }
      return w;
    }
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW) { cur = t; return; }
      if (cur) lines.push(cur);
      cur = push(w);
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  /* data: { title, order, wz, by, date(Date), list: nazwa listy, items: [...] , Core } */
  function render(data) {
    var Core = data.Core;
    var rep = Core.buildReport(data.items);
    var pages = [], cv, ctx, y, pageNo = 0;

    function newPage() {
      cv = document.createElement('canvas');
      cv.width = Math.round(PW * SC); cv.height = Math.round(PH * SC);
      ctx = cv.getContext('2d');
      ctx.scale(SC, SC);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PW, PH);
      ctx.textBaseline = 'alphabetic';
      pages.push(cv); pageNo++; y = M;
    }
    function font(sz, bold) { ctx.font = (bold ? 'bold ' : '') + sz + 'px ' + FONT; }
    function text(t, x, yy, sz, bold, color, align) {
      font(sz, bold); ctx.fillStyle = color || '#101010'; ctx.textAlign = align || 'left'; ctx.fillText(t, x, yy);
    }
    function rrect(x, yy, w, h, r, fill, stroke) {
      ctx.beginPath();
      ctx.moveTo(x + r, yy); ctx.arcTo(x + w, yy, x + w, yy + h, r); ctx.arcTo(x + w, yy + h, x, yy + h, r);
      ctx.arcTo(x, yy + h, x, yy, r); ctx.arcTo(x, yy, x + w, yy, r); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    }
    function ensure(h) { if (y + h > PH - 46) { newPage(); return true; } return false; }

    function checkbox(x, yy, state) {
      var c = state === 'ok' ? COL.green : state === 'partial' ? COL.amber : COL.red;
      ctx.strokeStyle = c; ctx.lineWidth = 1.2; ctx.strokeRect(x, yy, 10, 10);
      ctx.lineWidth = 1.8; ctx.beginPath();
      if (state === 'ok') { ctx.moveTo(x + 2, yy + 5.5); ctx.lineTo(x + 4.3, yy + 8); ctx.lineTo(x + 8.5, yy + 2.5); }
      else if (state === 'partial') { ctx.moveTo(x + 2.5, yy + 5); ctx.lineTo(x + 7.5, yy + 5); }
      else { ctx.moveTo(x + 2.5, yy + 2.5); ctx.lineTo(x + 7.5, yy + 7.5); ctx.moveTo(x + 7.5, yy + 2.5); ctx.lineTo(x + 2.5, yy + 7.5); }
      ctx.stroke();
    }

    function tableHead() {
      rrect(M, y, PW - 2 * M, 18, 4, '#e2e9f8');
      text('Lp', X.no, y + 12.5, 9, true, COL.navy);
      text('Indeks', X.code, y + 12.5, 9, true, COL.navy);
      text('Nazwa', X.name, y + 12.5, 9, true, COL.navy);
      text('Zam.', X.ord + W.ord, y + 12.5, 9, true, COL.navy, 'right');
      text('WZ', X.qty + W.qty, y + 12.5, 9, true, COL.navy, 'right');
      y += 22;
    }

    function section(title, color, bg, items, kind) {
      if (!items.length) return;
      ensure(70);
      rrect(M, y, PW - 2 * M, 26, 6, bg, color);
      text(title, M + 10, y + 17.5, 12, true, color);
      text(String(items.length), PW - M - 10, y + 17.5, 12, true, color, 'right');
      y += 32;
      tableHead();
      var prevSec = null;
      items.forEach(function (it) {
        if (it.sec && it.sec !== prevSec) {
          if (ensure(40)) { text(title + ' (cd.)', M, y + 8, 9, true, color); y += 14; tableHead(); }
          text(it.sec, M + 2, y + 11, 9.5, true, COL.navy);
          ctx.strokeStyle = COL.navy; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(M, y + 15); ctx.lineTo(PW - M, y + 15); ctx.stroke();
          y += 19;
        }
        prevSec = it.sec || '';
        font(10.5, true);
        var codeL = wrap(ctx, it.code || '—', W.code);
        font(10, false);
        var nameL = wrap(ctx, (it.name || '') + (it.info ? '   / ' + it.info : ''), W.name);
        var n = Math.max(codeL.length, nameL.length, 1);
        var h = n * 12.5 + 8;
        if (ensure(h + 2)) { text(title + ' (cd.)', M, y + 8, 9, true, color); y += 14; tableHead(); }
        var st = Core.itemState(it);
        checkbox(X.box, y + 3, st);
        text(it.no || '', X.no, y + 12, 10, false, COL.grey);
        codeL.forEach(function (l, i) { text(l, X.code, y + 12 + i * 12.5, 10.5, true); });
        nameL.forEach(function (l, i) { text(l, X.name, y + 12 + i * 12.5, 10, false); });
        if (it.qtyOrd != null) text(Core.fmtQty(it.qtyOrd) + (it.unit ? ' ' + it.unit : ''), X.ord + W.ord, y + 12, 10, false, '#101010', 'right');
        if (it.qty != null) text(Core.fmtQty(it.qty), X.qty + W.qty, y + 12, 10, true, st === 'partial' ? COL.amber : COL.green, 'right');
        else if (kind === 'ok' && it.qtyOrd != null) text('brak', X.qty + W.qty, y + 12, 9, false, COL.grey, 'right');
        ctx.strokeStyle = COL.line; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(M, y + h); ctx.lineTo(PW - M, y + h); ctx.stroke();
        y += h + 1;
      });
      y += 12;
    }

    /* ----- strona 1: nagłówek i podsumowanie ----- */
    newPage();
    rrect(M, y, PW - 2 * M, 54, 8, '#061e3d');
    text('RAPORT ODBIORU Z MAGAZYNU', M + 14, y + 24, 17, true, '#ffffff');
    text('WYSZUKIWAJKA · sprawdzenie dostawy do produkcji', M + 14, y + 42, 9.5, false, '#65ff00');
    y += 68;

    var meta = [
      ['Zlecenie', data.order || data.list || '—'],
      ['Lista', data.list || '—'],
      ['Nr WZ', data.wz || '—'],
      ['Sprawdził', data.by || '—'],
      ['Data', fmtDate(data.date || new Date())]
    ];
    meta.forEach(function (m) {
      text(m[0] + ':', M, y + 10, 10, false, COL.grey);
      font(11, true);
      var ls = wrap(ctx, m[1], PW - 2 * M - 80);
      ls.forEach(function (l, i) { text(l, M + 80, y + 10 + i * 13, 11, true); });
      y += Math.max(1, ls.length) * 13 + 3;
    });
    y += 6;

    var complete = rep.missing.length === 0 && rep.partial.length === 0;
    var banner = complete ? 'KOMPLET – wszystko dojechało'
      : 'BRAKI: ' + rep.missing.length + (rep.missing.length === 1 ? ' pozycja nie dojechała' : ' poz. nie dojechało') +
        (rep.partial.length ? ' · niepełne ilości: ' + rep.partial.length : '');
    rrect(M, y, PW - 2 * M, 30, 8, complete ? COL.greenBg : COL.redBg, complete ? COL.green : COL.red);
    text(banner, M + 12, y + 20, 12.5, true, complete ? COL.green : COL.red);
    y += 42;

    var boxW = (PW - 2 * M - 24) / 4;
    [['RAZEM', rep.total, COL.navy, '#e2e9f8'],
     ['ZAZNACZONE', rep.checked, COL.green, COL.greenBg],
     ['DO ZROBIENIA', rep.missing.length, COL.red, COL.redBg],
     ['NIEPEŁNE ILOŚCI', rep.partial.length, COL.amber, COL.amberBg]].forEach(function (b, i) {
      var bx = M + i * (boxW + 8);
      rrect(bx, y, boxW, 48, 8, b[3]);
      text(String(b[1]), bx + boxW / 2, y + 24, 20, true, b[2], 'center');
      text(b[0], bx + boxW / 2, y + 40, 7.5, true, b[2], 'center');
    });
    y += 66;

    /* ----- sekcje: najpierw to, czego brakuje ----- */
    section('DO ZROBIENIA – NIE DOJECHAŁO', COL.red, COL.redBg, rep.missing, 'missing');
    section('NIEPEŁNE ILOŚCI (mniej niż zamówiono)', COL.amber, COL.amberBg, rep.partial, 'partial');
    section('ZAZNACZONE – DOJECHAŁO', COL.green, COL.greenBg, rep.ok, 'ok');

    if (data.items.length === 0) text('Lista jest pusta.', M, y + 12, 11, false, COL.grey);

    /* ----- stopki ----- */
    pages.forEach(function (c, i) {
      var g = c.getContext('2d');
      g.setTransform(SC, 0, 0, SC, 0, 0);
      g.font = '8.5px ' + FONT; g.fillStyle = COL.grey; g.textAlign = 'left';
      g.fillText('WYSZUKIWAJKA · ' + (data.order || data.list || '') + ' · ' + fmtDate(data.date || new Date()), M, PH - 22);
      g.textAlign = 'right'; g.fillText('Strona ' + (i + 1) + ' / ' + pages.length, PW - M, PH - 22);
    });
    return { pages: pages, summary: rep };
  }

  /* ---------- minimalny zapis PDF (strony = obrazy JPEG) ---------- */
  function dataUrlToBytes(url) {
    var b = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }

  function toPdf(canvases) {
    var enc = new TextEncoder(), chunks = [], offsets = [], pos = 0;
    function put(x) { var u = typeof x === 'string' ? enc.encode(x) : x; chunks.push(u); pos += u.length; }
    function obj(n, body) { offsets[n] = pos; put(n + ' 0 obj\n'); put(body); put('\nendobj\n'); }
    var n = canvases.length, kids = [], i;
    for (i = 0; i < n; i++) kids.push((3 + 3 * i) + ' 0 R');

    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>');
    for (i = 0; i < n; i++) {
      var jpg = dataUrlToBytes(canvases[i].toDataURL('image/jpeg', 0.88));
      var pg = 3 + 3 * i, ct = pg + 1, im = pg + 2;
      obj(pg, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 ' + im + ' 0 R >> >> /Contents ' + ct + ' 0 R >>');
      var cs = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /Im0 Do Q';
      obj(ct, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
      offsets[im] = pos;
      put(im + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + canvases[i].width + ' /Height ' + canvases[i].height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
      put(jpg); put('\nendstream\nendobj\n');
    }
    var total = 3 + 3 * n, xref = pos;
    put('xref\n0 ' + total + '\n0000000000 65535 f \n');
    for (i = 1; i < total; i++) put(('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n');
    put('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');

    var out = new Uint8Array(pos), p = 0;
    chunks.forEach(function (c) { out.set(c, p); p += c.length; });
    return out;
  }

  root.Report = { render: render, toPdf: toPdf };
})(window);
