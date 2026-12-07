/* Atelier Zero — journal data layer.
   Published entries come from entries/index.json (built automatically on deploy).
   "Local" entries live in this browser's localStorage and are only visible to you. */
(function (g) {
  'use strict';
  const AZ = (g.AZ = g.AZ || {});
  const M = AZ.md;
  const LS = 'az.local.entries';
  const root = () => (document.body && document.body.dataset.root) || '';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const parts = iso => { const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? [+m[1], +m[2], +m[3]] : [0, 1, 1]; };
  const fmtMonth = iso => { const [y, mo] = parts(iso); return MONTHS[mo - 1] + ' ' + y; };
  const fmtLong = iso => { const [y, mo, d] = parts(iso); return d + ' ' + LONG[mo - 1] + ' ' + y; };
  const no = n => String(n).padStart(3, '0');

  function readLocal() { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch (e) { return []; } }
  function writeLocal(arr) { localStorage.setItem(LS, JSON.stringify(arr)); }

  async function loadPublished() {
    try {
      const r = await fetch(root() + 'entries/index.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      return (j.entries || []).map(e => Object.assign({}, e, { source: 'published' }));
    } catch (e) { return null; }
  }

  /* Returns every entry, newest first, numbered oldest = 001. */
  async function list() {
    const pub = await loadPublished();
    const local = readLocal().map(e => ({ slug: e.slug, title: e.title, date: e.date, tag: e.tag, summary: e.summary, source: 'local' }));
    const all = (pub || []).concat(local);
    const asc = all.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.slug < b.slug ? -1 : 1));
    asc.forEach((e, i) => { e.no = i + 1; });
    return { entries: asc.slice().reverse(), publishedOk: pub !== null };
  }

  async function get(entry) {
    let raw;
    if (entry.source === 'local') {
      const hit = readLocal().find(e => e.slug === entry.slug);
      if (!hit) throw new Error('Local entry missing');
      raw = hit.raw;
    } else {
      const r = await fetch(root() + 'entries/' + (entry.file || entry.slug + '.md'), { cache: 'no-cache' });
      if (!r.ok) throw new Error('Could not load entry');
      raw = await r.text();
    }
    const m = M.deriveMeta(raw, entry.slug);
    return { meta: m, html: M.render(m.body, { base: root() + 'entries/' }) };
  }

  function rowHTML(e) {
    const href = root() + 'journal/?e=' + encodeURIComponent(e.slug);
    return '<a class="row" href="' + href + '">' +
      '<span class="row-no">' + no(e.no) + '</span>' +
      '<span class="row-meta eyebrow"><span>' + M.esc(e.tag || 'Notes') + (e.source === 'local' ? ' · Local' : '') + '</span><span>' + fmtMonth(e.date) + '</span></span>' +
      '<span class="row-body"><span class="row-title">' + M.esc(e.title) + '</span>' +
      (e.summary ? '<span class="row-sum">' + M.esc(e.summary) + '</span>' : '') + '</span>' +
      '<span class="row-arrow" aria-hidden="true">↗</span></a>';
  }

  AZ.entries = { list, get, rowHTML, readLocal, writeLocal, fmtMonth, fmtLong, no };
})(window);
