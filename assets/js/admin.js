/* Atelier Zero — admin panel (upload / publish / manage journal entries).

   Two ways to add an entry:
   1. "Publish to site": commits the .md file to your GitHub repo through the GitHub API.
      GitHub Actions then rebuilds the site (about a minute). Visible to everyone.
   2. "Save in this browser": keeps it in localStorage only. Good for previewing a draft.

   The access token is stored only in this browser and is only ever sent to api.github.com. */
(function (g) {
  'use strict';
  const AZ = g.AZ, M = AZ.md, E = AZ.entries;
  const LSK = 'az.publish';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = M.esc;

  function guessRepo() {
    const m = location.hostname.match(/^([^.]+)\.github\.io$/i);
    if (!m) return '';
    const first = location.pathname.split('/').filter(Boolean)[0];
    return first && first !== 'journal' && first !== 'about' ? m[1] + '/' + first : m[1] + '/' + m[1] + '.github.io';
  }
  const cfg = () => { try { return JSON.parse(localStorage.getItem(LSK) || '{}'); } catch (e) { return {}; } };
  const saveCfg = c => localStorage.setItem(LSK, JSON.stringify(c));
  const connected = () => { const c = cfg(); return !!(c.repo && c.token); };

  function b64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  const headers = c => ({
    Accept: 'application/vnd.github+json',
    Authorization: 'Bearer ' + c.token,
    'X-GitHub-Api-Version': '2022-11-28',
  });
  async function apiError(res) {
    let msg = '';
    try { msg = (await res.json()).message || ''; } catch (e) { /* no body */ }
    const hint = res.status === 401 ? ' — the token was rejected.'
      : res.status === 403 ? ' — the token needs "Contents: Read and write" on this repository.'
      : res.status === 404 ? ' — repository not found, or the token cannot see it.' : '';
    return new Error('GitHub said ' + res.status + (msg ? ': ' + msg : '') + hint);
  }

  const q = v => (/[:#"'\n]|^\s|\s$/.test(v) ? '"' + String(v).replace(/"/g, '\\"') + '"' : v);
  function buildRaw(m) {
    const fm = ['---', 'title: ' + q(m.title), 'date: ' + m.date, 'tag: ' + q(m.tag)];
    if (m.summaryGiven) fm.push('summary: ' + q(m.summary));
    if (m.draft) fm.push('draft: true');
    fm.push('---', '');
    return fm.join('\n') + '\n' + m.body.replace(/^\n+/, '').replace(/\s+$/, '') + '\n';
  }

  async function putFile(c, m) {
    const url = 'https://api.github.com/repos/' + c.repo + '/contents/entries/' + encodeURIComponent(m.slug) + '.md';
    let sha;
    const got = await fetch(url + '?ref=' + encodeURIComponent(c.branch || 'main'), { headers: headers(c) });
    if (got.status === 200) sha = (await got.json()).sha;
    else if (got.status !== 404) throw await apiError(got);
    const res = await fetch(url, {
      method: 'PUT',
      headers: Object.assign({ 'Content-Type': 'application/json' }, headers(c)),
      body: JSON.stringify(Object.assign({
        message: (sha ? 'Update' : 'Add') + ' journal entry: ' + m.title,
        content: b64(m.raw),
        branch: c.branch || 'main',
      }, sha ? { sha } : {})),
    });
    if (!res.ok) throw await apiError(res);
  }

  async function deleteFile(c, file, title) {
    const url = 'https://api.github.com/repos/' + c.repo + '/contents/entries/' + encodeURIComponent(file);
    const got = await fetch(url + '?ref=' + encodeURIComponent(c.branch || 'main'), { headers: headers(c) });
    if (!got.ok) throw await apiError(got);
    const { sha } = await got.json();
    const res = await fetch(url, {
      method: 'DELETE',
      headers: Object.assign({ 'Content-Type': 'application/json' }, headers(c)),
      body: JSON.stringify({ message: 'Remove journal entry: ' + title, sha, branch: c.branch || 'main' }),
    });
    if (!res.ok) throw await apiError(res);
  }

  function mount(host, opts) {
    opts = opts || {};
    let staged = [];

    host.innerHTML =
      '<div class="admin">' +
        '<div class="admin-head"><p class="eyebrow">Manage entries</p><button class="link-btn" type="button" data-act="close">Hide panel</button></div>' +
        '<label class="drop" id="drop"><input id="file" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" multiple hidden>' +
          '<span class="drop-title">Drop markdown files here</span>' +
          '<span class="drop-sub">or click to choose · .md with optional front matter</span></label>' +
        '<ul class="staged" id="staged"></ul>' +
        '<div class="actions" id="actions" hidden>' +
          '<button class="btn" type="button" data-act="publish">Publish to site</button>' +
          '<button class="btn ghost" type="button" data-act="local">Save in this browser only</button></div>' +
        '<p class="status-line" id="status" role="status"></p>' +
        '<ul class="manage" id="manage"></ul>' +
        '<details class="settings" id="settings-box"><summary class="eyebrow">Publishing settings</summary>' +
          '<form id="settings" autocomplete="off">' +
            '<label>Repository<input name="repo" placeholder="owner/repo"></label>' +
            '<label>Branch<input name="branch" placeholder="main"></label>' +
            '<label>Access token<input name="token" type="password" placeholder="github_pat_…"></label>' +
            '<div class="actions"><button class="btn" type="submit">Save settings</button>' +
            '<button class="btn ghost" type="button" data-act="forget">Forget token</button></div>' +
            '<p class="note">Use a fine-grained token limited to this one repository with “Contents: Read and write”. It is kept only in this browser and sent only to api.github.com. Don’t enable publishing on a shared computer.</p>' +
          '</form></details>' +
      '</div>';

    const status = (msg, kind) => { const s = $('#status', host); s.textContent = msg || ''; s.className = 'status-line' + (kind === 'err' ? ' err' : ''); };

    function fillSettings() {
      const c = cfg(), f = $('#settings', host);
      f.repo.value = c.repo || guessRepo();
      f.branch.value = c.branch || 'main';
      f.token.value = c.token || '';
      if (!connected()) $('#settings-box', host).open = true;
    }

    function drawStaged() {
      $('#staged', host).innerHTML = staged.map(m =>
        '<li><div><span class="t">' + esc(m.title) + '</span><span class="m eyebrow">' + esc(m.tag) + ' · ' + m.date + ' · ' + esc(m.slug) + '.md</span></div>' +
        '<button class="link-btn" type="button" data-act="unstage" data-slug="' + esc(m.slug) + '">Remove</button></li>').join('');
      $('#actions', host).hidden = !staged.length;
    }

    async function drawManage() {
      const { entries } = await E.list();
      const ul = $('#manage', host);
      if (!entries.length) { ul.innerHTML = ''; return; }
      ul.innerHTML = '<li style="border:0;padding:0"><p class="eyebrow manage-title">Existing entries</p></li>' + entries.map(e =>
        '<li><div><span class="t">' + esc(e.title) + '</span><span class="m eyebrow">' + (e.source === 'local' ? 'Local' : 'Published') + ' · ' + e.date + '</span></div>' +
        '<span style="display:flex;gap:1.25rem">' +
          (e.source === 'local'
            ? '<button class="link-btn" type="button" data-act="download" data-slug="' + esc(e.slug) + '">Download .md</button><button class="link-btn" type="button" data-act="remove-local" data-slug="' + esc(e.slug) + '">Remove</button>'
            : (connected() ? '<button class="link-btn" type="button" data-act="delete" data-slug="' + esc(e.slug) + '" data-file="' + esc(e.file || e.slug + '.md') + '" data-title="' + esc(e.title) + '">Delete from site</button>' : '')) +
        '</span></li>').join('');
    }

    async function stage(files) {
      for (const f of files) {
        if (f.size > 1.5e6) { status(f.name + ' is too large (limit 1.5 MB).', 'err'); continue; }
        const m = M.deriveMeta(await f.text(), f.name);
        m.raw = buildRaw(m);
        const i = staged.findIndex(s => s.slug === m.slug);
        if (i >= 0) staged[i] = m; else staged.push(m);
      }
      status(staged.length ? 'Review the list, then publish or save.' : '');
      drawStaged();
    }

    async function publish() {
      if (!connected()) { status('Add a repository and access token under Publishing settings first.', 'err'); $('#settings-box', host).open = true; return; }
      const c = cfg();
      let done = 0;
      try {
        for (const m of staged) { status('Publishing ' + (done + 1) + ' of ' + staged.length + '…'); await putFile(c, m); done++; }
        staged = [];
        drawStaged();
        status('Published ' + done + (done === 1 ? ' entry' : ' entries') + '. The site rebuilds in about a minute — refresh then.');
      } catch (e) {
        staged = staged.slice(done);
        drawStaged();
        status((done ? 'Published ' + done + ', then stopped. ' : '') + e.message, 'err');
      }
    }

    function saveLocal() {
      const all = E.readLocal();
      staged.forEach(m => {
        const rec = { slug: 'local-' + m.slug, title: m.title, date: m.date, tag: m.tag, summary: m.summary, raw: m.raw };
        const i = all.findIndex(e => e.slug === rec.slug);
        if (i >= 0) all[i] = rec; else all.push(rec);
      });
      try { E.writeLocal(all); } catch (e) { status('Browser storage is full or blocked.', 'err'); return; }
      const n = staged.length;
      staged = [];
      drawStaged();
      status('Saved ' + n + (n === 1 ? ' entry' : ' entries') + ' in this browser. Only you can see ' + (n === 1 ? 'it' : 'them') + '.');
      refreshAll();
    }

    async function refreshAll() { if (opts.onChange) await opts.onChange(); await drawManage(); }

    host.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act, s = b.dataset.slug;
      if (act === 'close') opts.onClose && opts.onClose();
      else if (act === 'publish') publish();
      else if (act === 'local') saveLocal();
      else if (act === 'unstage') { staged = staged.filter(m => m.slug !== s); drawStaged(); }
      else if (act === 'forget') { const c = cfg(); delete c.token; saveCfg(c); $('#settings', host).token.value = ''; status('Token removed from this browser.'); drawManage(); }
      else if (act === 'remove-local') { E.writeLocal(E.readLocal().filter(e => e.slug !== s)); refreshAll(); }
      else if (act === 'download') {
        const rec = E.readLocal().find(e => e.slug === s);
        if (!rec) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([rec.raw], { type: 'text/markdown' }));
        a.download = s.replace(/^local-/, '') + '.md';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } else if (act === 'delete') {
        if (!confirm('Delete “' + b.dataset.title + '” from the site? This commits a removal to your repository.')) return;
        try { status('Deleting…'); await deleteFile(cfg(), b.dataset.file, b.dataset.title); status('Deleted. The site rebuilds in about a minute — refresh then.'); }
        catch (e) { status(e.message, 'err'); }
      }
    });

    $('#settings', host).addEventListener('submit', ev => {
      ev.preventDefault();
      const f = ev.target;
      const repo = f.repo.value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { status('Repository should look like owner/repo.', 'err'); return; }
      saveCfg({ repo, branch: f.branch.value.trim() || 'main', token: f.token.value.trim() });
      f.repo.value = repo;
      status(connected() ? 'Settings saved. Publishing is on.' : 'Settings saved. Add a token to enable publishing.');
      drawManage();
    });

    const drop = $('#drop', host), input = $('#file', host);
    input.addEventListener('change', () => { stage(Array.from(input.files)); input.value = ''; });
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => stage(Array.from(e.dataTransfer.files).filter(f => /\.(md|markdown|txt)$/i.test(f.name))));

    fillSettings();
    drawManage();
  }

  AZ.admin = { mount };
})(window);
