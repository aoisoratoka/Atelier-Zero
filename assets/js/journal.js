/* Atelier Zero — journal page: archive list, single entry view, admin panel. */
(function () {
  'use strict';
  const E = AZ.entries, M = AZ.md;
  const $ = s => document.querySelector(s);
  const head = $('#journal-head'), body = $('#journal-body'), view = $('#entry-view');
  const listEl = $('#entries'), countEl = $('#count'), adminEl = $('#admin');
  const slug = new URLSearchParams(location.search).get('e');
  const pad2 = n => String(n).padStart(2, '0');

  async function renderList() {
    const { entries, publishedOk } = await E.list();
    countEl.textContent = pad2(entries.length) + (entries.length === 1 ? ' entry' : ' entries');
    if (entries.length) {
      listEl.innerHTML = entries.map(E.rowHTML).join('');
    } else {
      listEl.innerHTML = '<p class="empty">' + (publishedOk
        ? 'Nothing here yet.'
        : 'Could not load the journal index. If you opened this file directly, run a local server instead (see README).') + '</p>';
    }
    return entries;
  }

  async function renderEntry() {
    head.hidden = true; body.hidden = true; view.hidden = false;
    const { entries } = await E.list();
    const i = entries.findIndex(e => e.slug === slug);
    if (i < 0) {
      view.innerHTML = '<div class="wrap entry"><a class="back" href="./">← Back to the archive</a><h1 style="margin-top:3rem;font-size:3rem">Entry not found.</h1></div>';
      document.title = 'Not found — Atelier Zero';
      return;
    }
    const entry = entries[i];
    let data;
    try { data = await E.get(entry); } catch (e) {
      view.innerHTML = '<div class="wrap entry"><a class="back" href="./">← Back to the archive</a><p class="empty">Could not load this entry.</p></div>';
      return;
    }
    const newer = entries[i - 1], older = entries[i + 1];
    const link = (e, label) => e
      ? '<a href="?e=' + encodeURIComponent(e.slug) + '"><span class="eyebrow">' + label + '</span><span class="t">' + M.esc(e.title) + '</span></a>'
      : '<span></span>';
    document.title = entry.title + ' — Atelier Zero';
    view.innerHTML =
      '<div class="wrap entry">' +
        '<a class="back" href="./">← Back to the archive</a>' +
        '<header class="entry-head">' +
          '<p class="eyebrow entry-meta"><span>No. ' + E.no(entry.no) + '</span><span>' + M.esc(entry.tag || 'Notes') + '</span><span>' + E.fmtLong(entry.date) + '</span>' +
          (entry.source === 'local' ? '<span class="local">Local — only visible in this browser</span>' : '') + '</p>' +
          '<h1>' + M.esc(entry.title) + '</h1>' +
        '</header>' +
        '<div class="prose">' + data.html + '</div>' +
        '<nav class="entry-nav" aria-label="More entries">' + link(older, '← Earlier') + link(newer, 'Later →') + '</nav>' +
      '</div>';
    window.scrollTo(0, 0);
  }

  async function refresh() { await renderList(); }

  /* Admin panel is hidden from visitors; open the journal with ?admin once on your device. */
  const wantsAdmin = /(^|[?&])admin(=|&|$)/.test(location.search);
  if (wantsAdmin) { try { localStorage.setItem('az.admin', '1'); } catch (e) { /* ignore */ } }
  let adminOn = false;
  try { adminOn = localStorage.getItem('az.admin') === '1'; } catch (e) { /* ignore */ }

  if (slug) {
    renderEntry();
  } else {
    renderList().then(() => {
      if (adminOn && AZ.admin) {
        adminEl.hidden = false;
        AZ.admin.mount(adminEl, {
          onChange: refresh,
          onClose: () => { try { localStorage.removeItem('az.admin'); } catch (e) { /* ignore */ } adminEl.hidden = true; },
        });
      }
    });
  }
})();
