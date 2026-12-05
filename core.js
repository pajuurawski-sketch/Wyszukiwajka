/* Logika bez DOM: parsowanie list, wyszukiwanie, dopasowanie z OCR. */
(function (root) {
  'use strict';

  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/ł/g, 'l')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }
  function compact(s) { return norm(s).replace(/[^a-z0-9]/g, ''); }

  // typowe pomyłki OCR: O/0, I/l/1, S/5, B/8, Z/2
  const OCRMAP = { o: '0', q: '0', i: '1', l: '1', s: '5', b: '8', z: '2' };
  function ocrKey(s) { return compact(s).replace(/[oqilsbz]/g, function (c) { return OCRMAP[c]; }); }

  function prepareItem(it) {
    it.code = String(it.code || '').trim();
    it.name = String(it.name || '').trim();
    it.no = it.no == null ? '' : String(it.no).trim();
    it.qtyOrd = (typeof it.qtyOrd === 'number' && isFinite(it.qtyOrd)) ? it.qtyOrd : null; // ilość zamówiona (z listy)
    it.qty = (typeof it.qty === 'number' && isFinite(it.qty)) ? it.qty : null;             // ilość z WZ
    it.sec = it.sec ? String(it.sec) : '';
    it.info = it.info ? String(it.info) : '';
    it.unit = it.unit ? String(it.unit) : '';
    it._h = norm(it.code + ' ' + it.name);
    it._c = compact(it.code);
    it._n = norm(it.name);
    it._o = ocrKey(it.code);
    return it;
  }

  /* ---------- PARSOWANIE ---------- */

  function cleanCell(s) { return String(s == null ? '' : s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); }

  function looksLikeCode(tok) {
    return /\d/.test(tok) && tok.length >= 2 && tok.length <= 32 && /^[A-Za-z0-9][A-Za-z0-9\-_.\/\\]*$/.test(tok);
  }
  function hasStrongCodeToken(cell) {
    return cell.split(/\s+/).some(function (t) { return t.length >= 4 && looksLikeCode(t); });
  }

  function cellsToItem(cells) {
    cells = cells.map(cleanCell).filter(Boolean);
    if (!cells.length) return null;
    if (cells.length === 1) return parseLine(cells[0], true);
    var rest = cells;
    var first = rest[0];
    var numbering = /^\d{1,4}[.)]$/.test(first) ||
      (/^\d{1,3}$/.test(first) && rest.slice(1).some(hasStrongCodeToken));
    var no = '';
    if (numbering) {
      no = first.replace(/[.)]+$/, '');
      rest = rest.slice(1);
      if (rest.length === 1) { var one = parseLine(rest[0], true); if (one && no) one.no = no; return one; }
    }
    var idx = rest.findIndex(looksLikeCode);
    if (idx < 0) idx = 0;
    var res = { code: rest[idx], name: rest.filter(function (_, i) { return i !== idx; }).join(' ') };
    if (no) res.no = no;
    return res;
  }

  function parseLine(line, noSplit) {
    var t = String(line == null ? '' : line).replace(/\u00a0/g, ' ').trim();
    if (!t) return null;
    t = t.replace(/^[-•*▪●·]\s+/, '');
    var no = '';
    var nm = /^(\d{1,4})\s*[.)]\s+/.exec(t);
    if (nm) { no = nm[1]; t = t.slice(nm[0].length); }
    if (!t) return null;
    var res;
    if (!noSplit && /\t|;|\||\s{2,}/.test(t)) {
      var parts = t.split(/\t|;|\||\s{2,}/);
      if (parts.filter(function (p) { return p.trim(); }).length > 1) res = cellsToItem(parts);
    }
    if (!res) {
      var tokens = t.split(/\s+/);
      var idx = tokens.findIndex(function (tok) { return looksLikeCode(tok.replace(/[,:;]+$/, '')); });
      if (idx < 0) res = { code: '', name: t };
      else {
        var code = tokens[idx].replace(/[,:;]+$/, '');
        var name = tokens.filter(function (_, i) { return i !== idx; }).join(' ').replace(/^[-–—:,]\s*/, '').trim();
        res = { code: code, name: name };
      }
    }
    if (res && no && !res.no) res.no = no;
    return res;
  }

  /* ---------- NAGŁÓWKI KOLUMN ---------- */
  var HEADER_RE = /(indeks|index|numer|\bnr\b|kod|code|nazwa|name|opis|\blp\b|artyku|towar|symbol|part|ilosc|qty|quantity|szt|zamow|\bpoz|\bjm\b|jednostka|unit|uwagi|material)/;

  function headerNorm(c) { return norm(c).replace(/[.:]/g, ''); }
  function isHeaderCell(c) { return HEADER_RE.test(headerNorm(c)); }
  function roleOf(c) {
    var n = headerNorm(c);
    if (/^(lp|poz|pozycja|nr|no|l p)$/.test(n)) return 'lp';
    if (/ilosc|qty|quantity|szt|zamow/.test(n)) return 'qty';
    if (/^(jm|jednostka|unit|uwagi)$/.test(n)) return 'skip';
    if (/indeks|index|kod|code|symbol|artyku|towar|numer|part|material/.test(n)) return 'code';
    if (/nazwa|name|opis/.test(n)) return 'name';
    return 'skip';
  }

  function parseQty(s) {
    var m = /^\s*(\d+(?:[.,]\d+)?)/.exec(String(s == null ? '' : s));
    return m ? parseFloat(m[1].replace(',', '.')) : null;
  }

  function detectHeader(raw) {
    var ne = raw.filter(Boolean);
    if (ne.length < 2) return null;
    if (ne.some(function (c) { return /\d/.test(c); })) return null;
    if (!ne.every(isHeaderCell)) return null;
    var roles = raw.map(function (c) { return c ? roleOf(c) : 'skip'; });
    return { roles: roles, len: raw.length, hasCode: roles.indexOf('code') >= 0, hasName: roles.indexOf('name') >= 0 };
  }

  function rowWithMap(raw, map) {
    var no = '', code = '', names = [], qty = null;
    raw.forEach(function (c, i) {
      if (!c) return;
      var role = map.roles[i];
      if (role === 'lp') { if (/^\d{1,5}[.)]?$/.test(c)) no = c.replace(/[.)]+$/, ''); }
      else if (role === 'qty') { if (qty == null) qty = parseQty(c); }
      else if (role === 'code') { if (!code) code = c; else names.push(c); }
      else if (role === 'name') names.push(c);
    });
    if (!code && names.length) {
      var p = parseLine(names.join(' '), true);
      if (p) { code = p.code; names = p.name ? [p.name] : []; }
    }
    if (!code && !names.length) return null;
    var res = { code: code, name: names.join(' ') };
    if (no) res.no = no;
    if (qty != null) res.qtyOrd = qty;
    return res;
  }

  function dedupe(list) {
    var seen = new Set(), out = [];
    list.forEach(function (it) {
      if (!it || (!it.code && !it.name)) return;
      var k = (it.code + '|' + it.name + '|' + (it.no || '') + '|' + (it.sec || '')).toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      var o = { code: it.code, name: it.name };
      if (it.no) o.no = it.no;
      if (it.qtyOrd != null) o.qtyOrd = it.qtyOrd;
      if (it.sec) o.sec = it.sec;
      if (it.info) o.info = it.info;
      if (it.unit) o.unit = it.unit;
      out.push(o);
    });
    return out;
  }

  function rowsToItems(rows) {
    var out = [], first = true, map = null;
    rows.forEach(function (r) {
      var raw = r.map(cleanCell);
      var cells = raw.filter(Boolean);
      if (!cells.length) return;
      if (first) {
        first = false;
        var h = detectHeader(raw);
        if (h) { if (h.hasCode || h.hasName) map = h; return; } // nagłówek
      }
      // mapowanie po nagłówku tylko gdy wiersz nie jest szerszy niż nagłówek
      if (map && raw.length <= map.len) out.push(rowWithMap(raw, map));
      else out.push(cellsToItem(cells));
    });
    return dedupe(out);
  }

  function textToItems(text) {
    var withSec = linesToItems(String(text || '').split(/\r?\n/));
    if (withSec) return withSec;
    return dedupe(String(text || '').split(/\r?\n/).map(function (l) { return parseLine(l); }));
  }

  /* ---------- LISTA Z SEKCJAMI ----------
     Linia z numerem  „5. 0706337_side of drawer right_1szt / 74”  = pozycja do zaznaczenia,
     linia bez numeru „DREWNO / LAKIERNIA MOKRA:”                    = tytuł sekcji (nie do zaznaczania). */
  var UNIT_RE = /[_\s]*(\d+(?:[.,]\d+)?)\s*(sztuk[ia]?|szt\.?|kpl\.?|ks|mb|kg|op\.?|opak\.?|m)\s*$/i;

  function parseOrderLine(rest) {
    var t = String(rest || '').replace(/\u00a0/g, ' ').trim();
    var info = '';
    var ex = /\s\/\s*(.+)$/.exec(t);                      // „ / 38”, „ / 80 + 2 PSP”
    if (ex) { info = ex[1].trim(); t = t.slice(0, ex.index).trim(); }
    var qty = null, unit = '';
    var u = UNIT_RE.exec(t);
    if (u) { qty = parseFloat(u[1].replace(',', '.')); unit = u[2].replace(/\.$/, '').toLowerCase(); if (/^sztuk/.test(unit)) unit = 'szt'; t = t.slice(0, u.index).trim(); }
    var code = '', name = t;
    var m = /^([A-Za-z0-9][A-Za-z0-9.\-]*)_+\s*(.*)$/.exec(t);   // indeks_nazwa
    if (m) { code = m[1]; name = m[2]; }
    else { var p = parseLine(t, true); if (p) { code = p.code; name = p.name; } }
    name = name.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
    var it = { code: code, name: name };
    if (qty != null) { it.qtyOrd = qty; if (unit) it.unit = unit; }
    if (info) it.info = info;
    return it;
  }

  var MACHINE_RE = /^[A-Za-z]{1,3}\s?\d{1,2}\s*[-–:]?\s*[A-ZĄĆĘŁŃÓŚŹŻ][A-ZĄĆĘŁŃÓŚŹŻ \/\-]{2,}:?$/;

  /* stare / błędnie zaimportowane listy: „G1 GILOTYNA” jako pozycja -> tytuł sekcji dla kolejnych pozycji */
  function fixMachineHeaders(items) {
    var override = '', orig = null, changed = false;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var isHead = !it.no && it.qtyOrd == null && /^[A-Za-z]{1,3}\d{1,2}$/.test(it.code || '') &&
        /^[A-ZĄĆĘŁŃÓŚŹŻ][A-ZĄĆĘŁŃÓŚŹŻ \/\-]{2,}$/.test(it.name || '');
      if (isHead) { override = (it.code + ' ' + it.name).trim(); orig = it.sec || ''; items.splice(i, 1); i--; changed = true; continue; }
      if (override) {
        if ((it.sec || '') === orig) { it.sec = override; changed = true; } else { override = ''; orig = null; }
      }
    }
    return changed;
  }

  function linesToItems(lines) {
    var numbered = lines.filter(function (l) { return /^\s*\d{1,4}\s*[.)]\s+\S/.test(l); }).length;
    if (!numbered) return null;
    var out = [], sec = '';
    lines.forEach(function (l) {
      var t = String(l || '').replace(/\u00a0/g, ' ').trim();
      if (!t) return;
      var m = /^(\d{1,4})\s*[.)]\s+(\S.*)$/.exec(t);
      if (m) {
        var it = parseOrderLine(m[2]);
        it.no = m[1];
        if (sec) it.sec = sec;
        out.push(it);
      } else {
        // nazwa maszyny / stanowiska („G1 GILOTYNA”) to tytuł sekcji, nie detal
        if (MACHINE_RE.test(t)) { sec = t.replace(/[:\s]+$/, ''); return; }
        var hasCode = t.split(/\s+/).some(function (tok) { return looksLikeCode(tok.replace(/[,:;]+$/, '')); });
        if (hasCode) { var p = parseLine(t); if (p) { if (sec) p.sec = sec; out.push(p); } }   // pozycja bez numeru, ale z kodem
        else sec = t.replace(/[:\s]+$/, '');                                                  // tytuł sekcji
      }
    });
    return dedupe(out);
  }

  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var firstLine = text.split(/\r?\n/).find(function (l) { return l.trim(); }) || '';
    var delim = ',', best = 0;
    [';', '\t', '|', ','].forEach(function (d) {
      var n = firstLine.split(d).length - 1;
      if (n > best) { best = n; delim = d; }
    });
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch !== '\r') cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }

  /* ---------- WYSZUKIWANIE ---------- */

  function search(items, query) {
    var q = norm(query);
    if (!q) return items.map(function (it) { return { it: it, score: 0 }; });
    var qc = compact(query);
    var words = q.split(' ');
    var out = [];
    // "#12", "lp 12", "poz 12", "nr 12" – szukaj tylko po numerze pozycji
    var lpOnly = /^(?:#|lp\.?|poz\.?|nr\.?)\s*(\d{1,5})$/.exec(q);
    var lpQ = lpOnly ? lpOnly[1] : (/^\d{1,5}$/.test(q) ? q : null);
    if (lpOnly) {
      items.forEach(function (it, i) { if (it.no && +it.no === +lpQ) out.push({ it: it, score: 1000, i: i }); });
      return out;
    }
    items.forEach(function (it, i) {
      var score = 0;
      if (lpQ && it.no && +it.no === +lpQ) score = 900;
      if (qc) {
        if (it._c === qc) score = 1000;
        else if (!score && it._c.startsWith(qc)) score = 800;
        else if (!score && it._c.includes(qc)) score = 600;
      }
      if (!score && words.every(function (w) { return it._h.includes(w); })) {
        score = 300 + (it._n.startsWith(q) ? 50 : 0);
      }
      if (score) out.push({ it: it, score: score, i: i });
    });
    out.sort(function (a, b) { return b.score - a.score || a.i - b.i; });
    return out;
  }

  /* ---------- OCR ---------- */

  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], j;
    for (j = 0; j <= b.length; j++) prev.push(j);
    for (var i = 1; i <= a.length; i++) {
      var cur = [i], rowMin = i;
      for (j = 1; j <= b.length; j++) {
        var v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        cur[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  function ocrTokens(text) {
    var seen = new Set(), out = [];
    String(text || '').split(/[\s,;:|]+/).forEach(function (raw) {
      var t = raw.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
      if (t.length < 3) return;
      var k = t.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push(t);
    });
    var withDigit = out.filter(function (t) { return /\d/.test(t); });
    var rest = out.filter(function (t) { return !/\d/.test(t); });
    return withDigit.concat(rest);
  }

  function ocrMatch(items, text) {
    var toks = ocrTokens(text).map(function (t) {
      return { k: ocrKey(t), n: norm(t), digit: /\d/.test(t) };
    });
    var lines = String(text || '').split(/\r?\n/).map(ocrKey).filter(function (l) { return l.length >= 5; });
    var res = [];
    items.forEach(function (it) {
      var best = 0, ik = it._o, x, i;
      if (ik && ik.length >= 3) {
        for (i = 0; i < toks.length; i++) {
          x = toks[i];
          if (x.k.length < 3) continue;
          if (x.k === ik) { best = 100; break; }
          if (ik.length >= 5 && x.k.length >= 5) {
            if (x.k.indexOf(ik) >= 0 || ik.indexOf(x.k) >= 0) best = Math.max(best, 70);
            else if (lev(x.k, ik, 1) <= 1 || handClose(x.k, ik)) best = Math.max(best, 85);
            else if (/^\d{7,}$/.test(ik) && /^\d{6,}$/.test(x.k) && lev(x.k, ik, 2) <= 2) best = Math.max(best, 60); // 2 pomyłki w długim numerze: tylko jako „możliwe”
          }
        }
        if (best < 100 && ik.length >= 5) {
          for (i = 0; i < lines.length; i++) if (lines[i].indexOf(ik) >= 0) { best = Math.max(best, 90); break; }
        }
      }
      if (best < 70 && it._n) {
        for (i = 0; i < toks.length; i++) {
          x = toks[i];
          if (!x.digit && x.n.length >= 4 && it._n.indexOf(x.n) >= 0) { best = Math.max(best, 40); break; }
        }
      }
      if (best) res.push({ it: it, score: best });
    });
    res.sort(function (a, b) { return b.score - a.score; });
    return res;
  }



  /* ---------- PISMO RĘCZNE / CIEŃ: spłaszczenie tła ----------
     Tło (papier + cienie od zmarszczek) szacujemy jako rozmyte maksimum lokalne i dzielimy przez nie obraz.
     Atrament (czarny, niebieski, każdy) zostaje ciemny, a cienie znikają. Wejście: tablica jasności 0–255. */
  function flattenGray(g, w, h) {
    var f = Math.max(1, Math.round(Math.min(w, h) / 80));
    var sw = Math.ceil(w / f), sh = Math.ceil(h / f), x, y, i, j, k;
    var small = new Float32Array(sw * sh), cnt = new Float32Array(sw * sh);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { k = ((y / f) | 0) * sw + ((x / f) | 0); small[k] += g[y * w + x]; cnt[k]++; }
    for (k = 0; k < small.length; k++) small[k] /= (cnt[k] || 1);
    var r = Math.max(2, Math.round(Math.min(w, h) / 24 / f));            // promień maksimum (ok. 1/12 krótszego boku)
    function maxPass(src, horiz) {
      var out = new Float32Array(src.length), a, b, m, t;
      for (var yy = 0; yy < sh; yy++) for (var xx = 0; xx < sw; xx++) {
        m = 0;
        if (horiz) { for (t = Math.max(0, xx - r); t <= Math.min(sw - 1, xx + r); t++) { b = src[yy * sw + t]; if (b > m) m = b; } }
        else { for (t = Math.max(0, yy - r); t <= Math.min(sh - 1, yy + r); t++) { b = src[t * sw + xx]; if (b > m) m = b; } }
        out[yy * sw + xx] = m;
      }
      return out;
    }
    var bgS = maxPass(maxPass(small, true), false);
    function boxPass(src, horiz, rad) {
      var out = new Float32Array(src.length);
      for (var yy = 0; yy < sh; yy++) for (var xx = 0; xx < sw; xx++) {
        var sum = 0, n = 0, t;
        if (horiz) { for (t = Math.max(0, xx - rad); t <= Math.min(sw - 1, xx + rad); t++) { sum += src[yy * sw + t]; n++; } }
        else { for (t = Math.max(0, yy - rad); t <= Math.min(sh - 1, yy + rad); t++) { sum += src[t * sw + xx]; n++; } }
        out[yy * sw + xx] = sum / n;
      }
      return out;
    }
    var br = Math.max(2, r);
    for (i = 0; i < 2; i++) bgS = boxPass(boxPass(bgS, true, br), false, br);
    var out = new Float32Array(w * h), hist = new Uint32Array(256);
    for (y = 0; y < h; y++) {
      var fy = Math.min(sh - 1, Math.max(0, (y + 0.5) / f - 0.5)), y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
      for (x = 0; x < w; x++) {
        var fx = Math.min(sw - 1, Math.max(0, (x + 0.5) / f - 0.5)), x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
        var bg = (bgS[y0 * sw + x0] * (1 - tx) + bgS[y0 * sw + x1] * tx) * (1 - ty) + (bgS[y1 * sw + x0] * (1 - tx) + bgS[y1 * sw + x1] * tx) * ty;
        var v = g[y * w + x] / (bg + 1); if (v > 1.2) v = 1.2;
        v *= 200; out[y * w + x] = v; hist[Math.min(255, v | 0)]++;
      }
    }
    var total = w * h, acc = 0, lo = 0, hi = 255;
    for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= total * 0.01) { lo = i; break; } }
    acc = 0; for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= total * 0.01) { hi = i; break; } }
    var rg = Math.max(20, hi - lo), res = new Uint8ClampedArray(w * h);
    for (i = 0; i < out.length; i++) res[i] = (out[i] - lo) * 255 / rg;
    return res;
  }
  // pogrubienie ciemnych pociągnięć (filtr minimum 3×3) – cienki długopis czyta się pewniej
  function thickenDark(g, w, h) {
    var o = new Uint8ClampedArray(g.length);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var m = 255;
      for (var dy = -1; dy <= 1; dy++) { var yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (var dx = -1; dx <= 1; dx++) { var xx = x + dx; if (xx < 0 || xx >= w) continue; var v = g[yy * w + xx]; if (v < m) m = v; } }
      o[y * w + x] = m;
    }
    return o;
  }

  /* pomyłki typowe dla pisma ręcznego (1↔4, 1↔7, 0↔6, 5↔6, 3↔8 …): różnica tylko na takich cyfrach to nadal „możliwe” trafienie */
  var HAND = {}; ['14', '17', '49', '06', '56', '35', '38', '80', '27', '69', '89', '16'].forEach(function (p) { HAND[p] = HAND[p[1] + p[0]] = true; });
  function handClose(a, b) {
    if (a.length !== b.length || a.length < 6) return false;
    var d = 0;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) { if (!HAND[a[i] + b[i]]) return false; if (++d > 2) return false; }
    return d > 0;
  }

  /* ---------- SZYBKI INDEKS DLA SKANERA NA ŻYWO ----------
     Mapa „klucz OCR indeksu -> pozycje”: odczyt numeru to kilka zapytań do mapy zamiast
     przeglądania całej listy z odległością Levenshteina dla każdej pozycji. */
  function buildOcrIndex(items) {
    var map = new Map(), lens = new Set();
    items.forEach(function (it) {
      var k = it._o;
      if (!k || k.length < 3) return;
      var a = map.get(k);
      if (a) a.push(it); else map.set(k, [it]);
      lens.add(k.length);
    });
    return { map: map, lens: Array.from(lens).sort(function (a, b) { return a - b; }) };
  }

  // trafienia dokładne (100 = cały token, 90 = indeks wewnątrz linii); pusta tablica => użyj ocrMatch (rozmyte)
  function ocrMatchFast(index, text) {
    var best = new Map(), i, k, arr, j;
    function hit(key, score) {
      arr = index.map.get(key);
      if (!arr) return;
      for (j = 0; j < arr.length; j++) if ((best.get(arr[j]) || 0) < score) best.set(arr[j], score);
    }
    ocrTokens(text).forEach(function (t) { k = ocrKey(t); if (k.length >= 3) hit(k, 100); });
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var lk = ocrKey(line);
      if (lk.length < 5) return;
      for (i = 0; i < index.lens.length; i++) {
        var L = index.lens[i];
        if (L < 5) continue;
        if (L > lk.length) break;
        for (var p = 0; p + L <= lk.length; p++) hit(lk.substr(p, L), 90);
      }
    });
    var res = [];
    best.forEach(function (score, it) { res.push({ it: it, score: score }); });
    res.sort(function (a, b) { return b.score - a.score; });
    return res;
  }

  // zgadnięcie ilości z linii WZ: tylko gdy liczba stoi przy jednostce (np. "10 szt")
  function guessQty(text, it) {
    var ik = it._o;
    if (!ik || ik.length < 5) return null;
    var lines = String(text || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      if (ocrKey(lines[i]).indexOf(ik) < 0) continue;
      var m = /(\d+(?:[.,]\d+)?)\s*(szt|pcs|kpl|ks|op|opak|mb|kg|m)\b\.?/i.exec(lines[i]);
      if (m) return parseFloat(m[1].replace(',', '.'));
    }
    return null;
  }

  /* ---------- RAPORT ---------- */
  // ok = dojechało, partial = zaznaczone ale mniej niż zamówiono, missing = nie zaznaczone (brakuje)
  function itemState(it) {
    if (!it.done) return 'missing';
    if (it.qtyOrd != null && it.qty != null && it.qty < it.qtyOrd) return 'partial';
    if (it.qtyOrd != null && it.qty != null && it.qty > it.qtyOrd) return 'over';   // nadwyżka
    return 'ok';
  }
  function buildReport(items) {
    var r = { total: items.length, ok: [], partial: [], over: [], missing: [] };
    items.forEach(function (it) { r[itemState(it)].push(it); });
    r.checked = r.ok.length + r.partial.length + r.over.length;
    return r;
  }
  function fmtQty(n) { return n == null ? '' : String(Math.round(n * 1000) / 1000).replace('.', ','); }

  var api = {
    parseQty: parseQty, linesToItems: linesToItems, parseOrderLine: parseOrderLine, guessQty: guessQty, itemState: itemState, buildReport: buildReport, fmtQty: fmtQty,
    norm: norm, compact: compact, ocrKey: ocrKey, prepareItem: prepareItem, fixMachineHeaders: fixMachineHeaders,
    parseLine: parseLine, cellsToItem: cellsToItem, rowsToItems: rowsToItems,
    textToItems: textToItems, parseCSV: parseCSV, dedupe: dedupe,
    search: search, ocrTokens: ocrTokens, ocrMatch: ocrMatch, buildOcrIndex: buildOcrIndex, flattenGray: flattenGray, thickenDark: thickenDark, handClose: handClose, ocrMatchFast: ocrMatchFast
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof window !== 'undefined' ? window : this);
