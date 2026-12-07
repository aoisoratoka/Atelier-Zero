/* Atelier Zero — tiny Markdown renderer + front-matter reader.
   No dependencies. All input is HTML-escaped first, so entries cannot inject markup.
   Supported: headings, paragraphs, **bold**, *italic*, ~~strike~~, `code`, fenced code,
   links, images, ordered/unordered/nested lists, task lists, blockquotes, tables, rules. */
(function (g) {
  'use strict';
  const AZ = (g.AZ = g.AZ || {});
  let BASE = ''; // prefix for relative image paths

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function safeUrl(u) {
    const probe = u.replace(/[\u0000- ]/g, '').toLowerCase();
    return /^(javascript|vbscript|data):/.test(probe) ? '#' : u;
  }
  function resolveSrc(u) {
    u = safeUrl(u);
    return /^([a-z][a-z0-9+.-]*:|\/|#)/i.test(u) ? u : BASE + u;
  }

  /* ---- inline (operates on already-escaped text) ------------------------ */
  function format(s) {
    const stash = [];
    const hold = h => '\u0001' + (stash.push(h) - 1) + '\u0001';

    s = s.replace(/`([^`]+)`/g, (_, c) => hold('<code>' + c + '</code>'));
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;(.*?)&quot;)?\)/g, (_, alt, src, title) =>
      hold('<img src="' + resolveSrc(src) + '" alt="' + alt + '" loading="lazy"' + (title ? ' title="' + title + '"' : '') + '>'));
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;(.*?)&quot;)?\)/g, (_, text, url, title) => {
      const href = safeUrl(url);
      const ext = /^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : '';
      return hold('<a href="' + href + '"' + (title ? ' title="' + title + '"' : '') + ext + '>' + format(text) + '</a>');
    });
    s = s.replace(/&lt;(https?:\/\/[^\s<>]+?)&gt;/g, (_, url) =>
      hold('<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>'));

    s = s
      .replace(/\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(>\u0001])__([^\s_](?:[^_]*?[^\s_])?)__(?=[\s.,;:!?)<\u0001]|$)/g, '$1<strong>$2</strong>')
      .replace(/\*([^\s*](?:[^*]*?[^\s*])?)\*/g, '<em>$1</em>')
      .replace(/(^|[\s(>\u0001])_([^\s_](?:[^_]*?[^\s_])?)_(?=[\s.,;:!?)<\u0001]|$)/g, '$1<em>$2</em>')
      .replace(/~~([^\s~](?:[^~]*?[^\s~])?)~~/g, '<del>$1</del>');

    return s.replace(/\u0001(\d+)\u0001/g, (_, i) => stash[+i]);
  }
  const inline = src => format(esc(src));

  /* ---- blocks ----------------------------------------------------------- */
  const fenceRe = /^\s*(```|~~~)\s*([\w+-]*)/;
  const headRe = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
  const hrRe = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
  const listRe = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
  const interruptListRe = /^\s*([-*+]|1[.)])\s+/;
  const quoteRe = /^\s{0,3}>\s?(.*)$/;
  const tableSepRe = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  const blank = l => /^\s*$/.test(l);
  const indentOf = l => l.match(/^ */)[0].length;

  function splitRow(line) {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
  }

  function parseList(lines, i) {
    const first = lines[i].match(listRe);
    const base = first[1].length;
    const ordered = /\d/.test(first[2]);
    const start = ordered ? parseInt(first[2], 10) : 1;
    const strip = new RegExp('^ {0,' + (base + (ordered ? 3 : 2)) + '}');
    const items = [];
    let cur = null;

    while (i < lines.length) {
      const l = lines[i];
      if (blank(l)) {
        let j = i + 1;
        while (j < lines.length && blank(lines[j])) j++;
        if (j >= lines.length) break;
        const nl = lines[j], ind = indentOf(nl), nm = nl.match(listRe);
        if (ind > base || (ind === base && nm && /\d/.test(nm[2]) === ordered)) {
          if (cur) cur.push('');
          i = j;
          continue;
        }
        break;
      }
      const lm = l.match(listRe), ind = indentOf(l);
      if (lm && ind === base) {
        if (/\d/.test(lm[2]) !== ordered) break;
        cur = [lm[3]];
        items.push(cur);
        i++;
        continue;
      }
      if (ind > base && cur) { cur.push(l.replace(strip, '')); i++; continue; }
      if (ind <= base && !lm && cur && !blank(lines[i - 1])) { cur.push(l.trim()); i++; continue; }
      break;
    }

    const tag = ordered ? 'ol' : 'ul';
    const loose = items.some(it => it.includes(''));
    const html = items.map(it => {
      let task = '';
      const t = it[0].match(/^\[( |x|X)\]\s+/);
      if (t) {
        task = '<input type="checkbox" disabled' + (t[1] !== ' ' ? ' checked' : '') + '> ';
        it[0] = it[0].slice(t[0].length);
      }
      let body = blocks(it);
      if (!loose) body = body.replace(/^<p>([\s\S]*?)<\/p>/, '$1');
      return '<li' + (t ? ' class="task"' : '') + '>' + task + body + '</li>';
    }).join('');
    return { html: '<' + tag + (ordered && start !== 1 ? ' start="' + start + '"' : '') + '>' + html + '</' + tag + '>', next: i };
  }

  function blocks(lines) {
    const out = [];
    let i = 0, m;
    while (i < lines.length) {
      const line = lines[i];
      if (blank(line)) { i++; continue; }

      if ((m = line.match(fenceRe))) {
        const fence = m[1], lang = m[2], buf = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) buf.push(lines[i++]);
        i++;
        out.push('<pre><code' + (lang ? ' class="lang-' + esc(lang) + '"' : '') + '>' + esc(buf.join('\n')) + '</code></pre>');
        continue;
      }
      if ((m = line.match(headRe))) {
        const lvl = Math.min(m[1].length + 1, 6); // page title is the h1, so body headings start at h2
        out.push('<h' + lvl + '>' + inline(m[2]) + '</h' + lvl + '>');
        i++;
        continue;
      }
      if (hrRe.test(line)) { out.push('<hr>'); i++; continue; }
      if (quoteRe.test(line)) {
        const buf = [];
        while (i < lines.length && (m = lines[i].match(quoteRe))) { buf.push(m[1]); i++; }
        out.push('<blockquote>' + blocks(buf) + '</blockquote>');
        continue;
      }
      if (line.includes('|') && i + 1 < lines.length && lines[i + 1].includes('|') && tableSepRe.test(lines[i + 1])) {
        const head = splitRow(line);
        const aligns = splitRow(lines[i + 1]).map(c => (/^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : /^:-/.test(c) ? 'left' : ''));
        const cell = (tag, c, k) => '<' + tag + (aligns[k] ? ' style="text-align:' + aligns[k] + '"' : '') + '>' + inline(c) + '</' + tag + '>';
        i += 2;
        const rows = [];
        while (i < lines.length && !blank(lines[i]) && lines[i].includes('|')) {
          rows.push('<tr>' + splitRow(lines[i]).map((c, k) => cell('td', c, k)).join('') + '</tr>');
          i++;
        }
        out.push('<table><thead><tr>' + head.map((c, k) => cell('th', c, k)).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>');
        continue;
      }
      if (listRe.test(line)) {
        const r = parseList(lines, i);
        out.push(r.html);
        i = r.next;
        continue;
      }

      const buf = [line];
      i++;
      while (i < lines.length && !blank(lines[i]) && !fenceRe.test(lines[i]) && !headRe.test(lines[i]) &&
             !hrRe.test(lines[i]) && !quoteRe.test(lines[i]) && !interruptListRe.test(lines[i])) {
        buf.push(lines[i++]);
      }
      const text = buf.join('\n').replace(/(?: {2,}|\\)\n/g, '\u0002').replace(/\n/g, ' ');
      out.push('<p>' + inline(text).replace(/\u0002/g, '<br>') + '</p>');
    }
    return out.join('\n');
  }

  function render(md, opts) {
    BASE = (opts && opts.base) || '';
    const lines = String(md).replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
    return blocks(lines);
  }

  /* ---- front matter + metadata ------------------------------------------ */
  function frontMatter(text) {
    text = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    const m = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
    if (!m) return { meta: {}, body: text, has: false };
    const meta = {};
    m[1].split('\n').forEach(line => {
      const k = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
      if (!k) return;
      let v = k[2].trim();
      if (v.length > 1 && v[0] === '"' && v[v.length - 1] === '"') v = v.slice(1, -1).replace(/\\"/g, '"');
      else if (v.length > 1 && v[0] === "'" && v[v.length - 1] === "'") v = v.slice(1, -1);
      meta[k[1].toLowerCase()] = v;
    });
    return { meta, body: text.slice(m[0].length), has: true };
  }

  function plainText(md) {
    return String(md)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
      .replace(/[*_~]{1,3}/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function summaryOf(body) {
    for (const para of body.split(/\n\s*\n/)) {
      const p = para.trim();
      if (!p || /^(#{1,6}\s|```|~~~|---|\|)/.test(p)) continue;
      const s = plainText(p);
      if (!s) continue;
      return s.length <= 200 ? s : s.slice(0, 200).replace(/\s+\S*$/, '').replace(/[.,;:]+$/, '') + '…';
    }
    return '';
  }

  const pad = n => String(n).padStart(2, '0');
  const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  function toISO(v) {
    if (!v) return '';
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    const d = new Date(v);
    return isNaN(d) ? '' : d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  function deriveMeta(raw, filename) {
    const fm = frontMatter(raw);
    const meta = fm.meta;
    let body = fm.body;
    const stem = String(filename || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');

    let title = meta.title || '';
    const lines = body.split('\n');
    let k = 0;
    while (k < lines.length && blank(lines[k])) k++;
    const h1 = k < lines.length && lines[k].match(/^#\s+(.+?)\s*#*\s*$/);
    if (h1 && (!title || h1[1].trim().toLowerCase() === title.trim().toLowerCase())) {
      if (!title) title = h1[1].trim();
      lines.splice(k, 1);
      body = lines.join('\n');
    }
    if (!title) title = stem.replace(/^\d{4}-\d{2}-\d{2}[-_ ]*/, '').replace(/[-_]+/g, ' ').trim() || 'Untitled';

    const stemDate = (stem.match(/^(\d{4}-\d{2}-\d{2})/) || [])[1];
    return {
      title,
      date: toISO(meta.date) || stemDate || todayISO(),
      tag: meta.tag || meta.category || 'Notes',
      summary: meta.summary || meta.description || summaryOf(body),
      summaryGiven: !!(meta.summary || meta.description),
      slug: slugify(meta.slug || stem) || slugify(title) || 'entry-' + Date.now(),
      draft: /^(true|yes|1)$/i.test(meta.draft || ''),
      body,
    };
  }

  AZ.md = { render, frontMatter, deriveMeta, plainText, summaryOf, slugify, esc, todayISO };
})(typeof window !== 'undefined' ? window : globalThis);
