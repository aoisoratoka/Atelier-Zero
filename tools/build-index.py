#!/usr/bin/env python3
"""Build entries/index.json from the markdown files in entries/.

Standard library only. Run it by hand (`python3 tools/build-index.py`) or let the
GitHub Actions workflow run it on every deploy.

Rules
  * Every entries/*.md is an entry, except files whose name starts with "_".
  * Front matter (title, date, tag, summary, slug, draft) is optional.
  * `draft: true` keeps an entry out of the index.
"""
import json
import re
import sys
import unicodedata
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTRIES = ROOT / "entries"


def front_matter(text):
    text = text.lstrip("﻿").replace("\r\n", "\n").replace("\r", "\n")
    m = re.match(r"^---[ \t]*\n(.*?)\n---[ \t]*(?:\n|$)", text, re.S)
    if not m:
        return {}, text
    meta = {}
    for line in m.group(1).split("\n"):
        k = re.match(r"^([A-Za-z_][\w-]*)\s*:\s*(.*)$", line)
        if not k:
            continue
        v = k.group(2).strip()
        if len(v) > 1 and v[0] == '"' and v[-1] == '"':
            v = v[1:-1].replace('\\"', '"')
        elif len(v) > 1 and v[0] == "'" and v[-1] == "'":
            v = v[1:-1]
        meta[k.group(1).lower()] = v
    return meta, text[m.end():]


def slugify(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def plain(md):
    t = re.sub(r"```.*?```", " ", md, flags=re.S)
    t = re.sub(r"!\[([^\]]*)\]\([^)]*\)", r"\1", t)
    t = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", t)
    t = re.sub(r"`([^`]*)`", r"\1", t)
    t = re.sub(r"^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+", "", t, flags=re.M)
    t = re.sub(r"[*_~]{1,3}", "", t)
    return re.sub(r"\s+", " ", t).strip()


def summary_of(body):
    for para in re.split(r"\n\s*\n", body):
        p = para.strip()
        if not p or re.match(r"^(#{1,6}\s|```|~~~|---|\|)", p):
            continue
        s = plain(p)
        if not s:
            continue
        if len(s) <= 200:
            return s
        return re.sub(r"[.,;:]+$", "", s[:200].rsplit(" ", 1)[0]) + "…"
    return ""


def to_iso(v):
    if not v:
        return ""
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", v)
    if m:
        return "-".join(m.groups())
    for fmt in ("%d %B %Y", "%B %d, %Y", "%d %b %Y", "%b %d, %Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(v, fmt).date().isoformat()
        except ValueError:
            pass
    return ""


def derive(path):
    raw = path.read_text(encoding="utf-8")
    meta, body = front_matter(raw)
    stem = path.stem

    title = meta.get("title", "")
    lines = body.split("\n")
    k = 0
    while k < len(lines) and not lines[k].strip():
        k += 1
    h1 = re.match(r"^#\s+(.+?)\s*#*\s*$", lines[k]) if k < len(lines) else None
    if h1 and (not title or h1.group(1).strip().lower() == title.strip().lower()):
        if not title:
            title = h1.group(1).strip()
        del lines[k]
        body = "\n".join(lines)
    if not title:
        title = re.sub(r"[-_]+", " ", re.sub(r"^\d{4}-\d{2}-\d{2}[-_ ]*", "", stem)).strip() or "Untitled"

    stem_date = re.match(r"^(\d{4}-\d{2}-\d{2})", stem)
    when = (
        to_iso(meta.get("date", ""))
        or (stem_date.group(1) if stem_date else "")
        or date.fromtimestamp(path.stat().st_mtime).isoformat()
    )
    draft = meta.get("draft", "").lower() in ("true", "yes", "1")
    return {
        "slug": slugify(meta.get("slug") or stem) or slugify(title),
        "file": path.name,
        "title": title,
        "date": when,
        "tag": meta.get("tag") or meta.get("category") or "Notes",
        "summary": meta.get("summary") or meta.get("description") or summary_of(body),
    }, draft


def main():
    ENTRIES.mkdir(exist_ok=True)
    items, seen = [], set()
    for path in sorted(ENTRIES.glob("*.md")):
        if path.name.startswith("_"):
            continue
        item, draft = derive(path)
        if draft:
            print(f"skip   {path.name} (draft)")
            continue
        if item["slug"] in seen:
            print(f"warn   duplicate slug '{item['slug']}' in {path.name}; skipped", file=sys.stderr)
            continue
        seen.add(item["slug"])
        items.append(item)
        print(f"entry  {path.name}  ->  {item['date']}  {item['title']}")

    items.sort(key=lambda e: (e["date"], e["slug"]), reverse=True)
    out = ENTRIES / "index.json"
    out.write_text(json.dumps({"entries": items}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote  {out.relative_to(ROOT)}  ({len(items)} entries)")


if __name__ == "__main__":
    main()
