---
title: Your entry title
date: 2026-12-07
tag: Notes
summary: One or two sentences shown under the title in the archive. Optional — the first paragraph is used if you leave it out.
---

Files whose names start with an underscore, like this one, are ignored by the journal.
Copy this file, rename it (for example `002-my-first-real-entry.md`), and write below the front matter.

## Everything in the header is optional

- **title** — falls back to the first `# Heading`, then to the file name
- **date** — `YYYY-MM-DD`; falls back to a date at the start of the file name, then today
- **tag** — the small label next to the date; defaults to `Notes`
- **summary** — the line in the archive list
- **draft** — add `draft: true` to keep an entry off the site while you work on it

## What you can write

Regular **bold**, *italic*, ~~strikethrough~~ and `inline code`, plus [links](https://example.com).

> Blockquotes look like this.

1. Numbered lists
2. Work as expected
   - and so do nested bullets

```
fenced code blocks
keep their spacing
```

| Table | Works |
| ----- | ----- |
| yes   | too   |

Images can sit next to the entry: put `shot.png` in the `entries/` folder and write `![caption](shot.png)`.
