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
    if (numbering) {
      rest = rest.slice(1);
      if (rest.length === 1) return parseLine(rest[0], true);
    }
    var idx = rest.findIndex(looksLikeCode);
    if (idx < 0) idx = 0;
    return { code: rest[idx], name: rest.filter(function (_, i) { return i !== idx; }).join(' ') };
  }

  function parseLine(line, noSplit) {
    var t = String(line == null ? '' : line).replace(/\u00a0/g, ' ').trim();
    if (!t) return null;
    t = t.replace(/^[-•*▪●·]\s+/, '').replace(/^\d{1,4}\s*[.)]\s+/, '');
    if (!t) return null;
    if (!noSplit && /\t|;|\||\s{2,}/.test(t)) {
      var parts = t.split(/\t|;|\||\s{2,}/);
      if (parts.filter(function (p) { return p.trim(); }).length > 1) return cellsToItem(parts);
    }
    var tokens = t.split(/\s+/);
    var idx = tokens.findIndex(function (tok) { return looksLikeCode(tok.replace(/[,:;]+$/, '')); });
    if (idx < 0) return { code: '', name: t };
    var code = tokens[idx].replace(/[,:;]+$/, '');
    var name = tokens.filter(function (_, i) { return i !== idx; }).join(' ').replace(/^[-–—:,]\s*/, '').trim();
    return { code: code, name: name };
  }

  var HEADER_RE = /(indeks|index|numer|\bnr\b|kod|code|nazwa|name|opis|\blp\b|artyku|towar|symbol|part)/i;

  function dedupe(list) {
    var seen = new Set(), out = [];
    list.forEach(function (it) {
      if (!it || (!it.code && !it.name)) return;
      var k = (it.code + '|' + it.name).toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ code: it.code, name: it.name });
    });
    return out;
  }

  function rowsToItems(rows) {
    var out = [], first = true;
    rows.forEach(function (r) {
      var cells = r.map(cleanCell).filter(Boolean);
      if (!cells.length) return;
      if (first) {
        first = false;
        if (cells.length >= 2 && !cells.some(function (c) { return /\d/.test(c); }) &&
            cells.every(function (c) { return HEADER_RE.test(c); })) return; // nagłówek
      }
      out.push(cellsToItem(cells));
    });
    return dedupe(out);
  }

  function textToItems(text) {
    return dedupe(String(text || '').split(/\r?\n/).map(function (l) { return parseLine(l); }));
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
    items.forEach(function (it, i) {
      var score = 0;
      if (qc) {
        if (it._c === qc) score = 1000;
        else if (it._c.startsWith(qc)) score = 800;
        else if (it._c.includes(qc)) score = 600;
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
            else if (lev(x.k, ik, 1) <= 1) best = Math.max(best, 85);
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

  var api = {
    norm: norm, compact: compact, ocrKey: ocrKey, prepareItem: prepareItem,
    parseLine: parseLine, cellsToItem: cellsToItem, rowsToItems: rowsToItems,
    textToItems: textToItems, parseCSV: parseCSV, dedupe: dedupe,
    search: search, ocrTokens: ocrTokens, ocrMatch: ocrMatch
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof window !== 'undefined' ? window : this);
