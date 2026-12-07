# Atelier Zero

A small personal site: home, journal and about. Plain HTML, CSS, and a little vanilla JavaScript. No framework, no bundler, no npm, no build step you have to run yourself.

```
atelier-zero/
├── index.html               home page
├── journal/index.html       journal archive + single-entry view
├── about/index.html         about page
├── entries/                 your journal entries, one .md file each
│   ├── index.json           generated list of entries (don't edit by hand)
│   └── _template.md         copy this to start a new entry
├── assets/
│   ├── css/style.css        all styling; colours are at the top
│   ├── js/                  markdown renderer, journal, admin panel
│   └── fonts/               self-hosted fonts (SIL Open Font License)
├── tools/build-index.py     builds entries/index.json (standard library only)
└── .github/workflows/deploy.yml   publishes the site to GitHub Pages
```

---

## 1. Run It on Your Computer

The site loads `entries/index.json` with `fetch`, which browsers block on `file://` pages, so use any tiny local server:

```bash
cd atelier-zero
python3 tools/build-index.py        # refresh the journal index
python3 -m http.server 8000
```

Open <http://localhost:8000>. Stop the server with `Ctrl+C`.

---

## 2. Put it on GitHub and host it with Pages

Do this once. You need a GitHub account and `git` installed.

**a. Create the repository**

1. On GitHub, click **New repository**.
2. Name it **`Atelier-Zero`**. Your site will then live at `https://<your-username>.github.io/Atelier-Zero/`.
   (Name it `<your-username>.github.io` instead if you want the site at the root of your domain. Every link in the site is relative, so either works.)
3. Leave it empty: no README, no `.gitignore`, no licence. Click **Create repository**.

**b. Push the files**

From inside the `atelier-zero` folder:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<your-username>/Atelier-Zero.git
git push -u origin main
```

If git asks for a password, GitHub no longer accepts account passwords over HTTPS. Easiest fixes:
- Install the [GitHub CLI](https://cli.github.com), run `gh auth login`, then retry; or
- Use SSH (`git@github.com:<your-username>/Atelier-Zero.git`); or
- Use a personal access token as the password. It must include the **`workflow`** scope, because the repo contains a file in `.github/workflows/`.

**c. Turn on Pages**

1. In the repo go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**. (Not "Deploy from a branch".)
3. Go to the **Actions** tab. The "Deploy to GitHub Pages" run starts on its own; if it doesn't, open it and click **Run workflow**.
4. When it turns green (about a minute), your site is live at the address shown in **Settings → Pages**.

From now on, **every push to `main` redeploys the site automatically.**

---

## 3. Adding journal entries

Each entry is a markdown file in `entries/`. The site builds the archive from them, numbers them (oldest = 001) and sorts them newest first. Pick whichever method suits you.

### Method A: upload from the site itself (easiest)

This lets you drop a `.md` file onto the journal page and have it go live for everyone.

**One-time setup: create an access token**

1. GitHub → your avatar → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Give it a name like `atelier-zero-journal` and an expiry (e.g. 1 year).
3. **Repository access → Only select repositories →** pick `Atelier-Zero`.
4. **Permissions → Repository permissions → Contents → Read and write.** Nothing else.
5. Generate and copy the token (`github_pat_…`). You only see it once.

**Using it**

1. Open your live journal page with `?admin` on the end, e.g. `https://<you>.github.io/Atelier-Zero/journal/?admin`.
   A "Manage entries" panel appears. The panel stays available in that browser (visitors never see it). **Hide panel** turns it off again.
2. Open **Publishing settings**, check the repository (`owner/repo`) and branch (`main`), paste the token, and click **Save settings**. The token is stored only in that browser and only ever sent to `api.github.com`. Don't do this on a shared computer.
3. Drop one or more `.md` files on the panel (or click it to choose).
4. Click **Publish to site**. This commits the files to `entries/`; GitHub Actions then rebuilds the site. Refresh after about a minute.

The panel can also **Delete from site** (published entries) and has **Save in this browser only**. That second option keeps a file in your browser's storage as a private preview: nobody else sees it, and clearing browser data removes it. Use **Download .md** on a local entry if you want to commit it for real.

### Method B: upload through the GitHub website (no tokens, no git)

1. Open your repo → the `entries` folder.
2. **Add file → Upload files**, drop in your `.md` file(s), and **Commit changes**.
3. The deploy workflow runs; your entry is live in about a minute.

### Method C: git

```bash
cp entries/_template.md entries/002-my-second-entry.md
# write the entry, then:
git add entries
git commit -m "Add entry 002"
git push
```

(Optional) run `python3 tools/build-index.py` first if you want to preview locally.

### Entry format

A markdown file, optionally starting with a header between `---` lines:

```markdown
---
title: First boot of the shell
date: 2026-12-07
tag: Kana
summary: Optional one-liner shown in the archive.
---

Your text here. **Bold**, *italic*, `code`, [links](https://example.com),
lists, quotes, tables and fenced code blocks all work.
```

Every header field is optional:

| Field | If you leave it out |
| --- | --- |
| `title` | the first `# Heading`, then the file name |
| `date` | a `YYYY-MM-DD` at the start of the file name, then today |
| `tag` | `Notes` |
| `summary` | the first paragraph |
| `draft: true` | (add it to keep an entry off the site while you work on it) |

Notes:
- Raw HTML in markdown is shown as text, on purpose. It keeps entries safe.
- Images: put the image file in `entries/` and reference it relatively, e.g. `![caption](shot.png)`, or use a full URL.
- Files whose names start with `_` are ignored.
- The file name becomes the entry's address (`journal/?e=<file-name>`), so renaming a file changes its link.

---

## 4. Editing the rest of the site

- **Text:** open `index.html`, `about/index.html` or `journal/index.html` in any editor. The copy is plain HTML.
- **Kana's description:** `index.html`, in the `<article class="project" id="kana">` block. Point the "Explore project" button at your repo by changing its `href="#kana"`.
- **Add another project:** copy the whole `<article class="project">…</article>` block under the first one and edit it.
- **Colours:** the top of `assets/css/style.css`. `--accent` is the single accent colour; the dark theme has its own block just below. Change it and the whole site follows.
- **Fonts:** Instrument Serif, Instrument Sans and DM Mono, stored in `assets/fonts/`, so the site makes no third-party requests.

Commit and push after any edit; Pages redeploys on its own.

---

## 5. Troubleshooting

| Symptom | Fix |
| --- | --- |
| Journal says "Could not load the journal index" | You opened the file directly. Use `python3 -m http.server` (section 1). |
| Site shows a 404 after pushing | Settings → Pages → Source must be **GitHub Actions**; check the Actions tab for a failed run. |
| Workflow run fails at "configure-pages" | Same as above: Pages isn't switched to GitHub Actions yet. |
| Push rejected: "refusing to allow … without `workflow` scope" | Use `gh auth login`, SSH, or a token with the `workflow` scope. |
| Published an entry but it's not showing | Wait for the Actions run to finish (Actions tab), then hard-refresh. |
| Publish says "token was rejected" / "needs Contents: Read and write" | Re-create the token with access to this repo and **Contents → Read and write**. |
| An entry is missing from the archive | Check it doesn't start with `_`, doesn't have `draft: true`, and ends in `.md`. |
| Changed theme/fonts but see the old look | Hard-refresh (`Ctrl+Shift+R`); browsers cache CSS. |

---

## Credits

Fonts are © their authors and used under the SIL Open Font License; the licence texts are in `assets/fonts/`.
