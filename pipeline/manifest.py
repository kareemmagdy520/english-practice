#!/usr/bin/env python3
"""Regenerate sources/MANIFEST.json from sources/books.json plus every raw file on disk."""
from __future__ import annotations
import hashlib, json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "sources"
RAW = SRC / "raw"
PG_LICENSE = "public domain (US)"
PG_LICENSE_URL = "https://www.gutenberg.org/policy/license.html"
WIKI_LICENSE = "CC BY-SA 4.0"
WIKI_LICENSE_URL = "https://creativecommons.org/licenses/by-sa/4.0/"

TOPICS = {
    "Aesop": "Culture", "Pride": "Literature", "Alice": "Literature", "Frankenstein": "Literature",
    "Dracula": "Literature", "Sherlock": "Literature", "Time Machine": "Science", "Jungle": "Nature",
    "Treasure": "Adventure", "Oz": "Literature", "Tom Sawyer": "Literature", "Huckleberry": "Literature",
    "Little Women": "Literature", "Emma": "Literature", "Metamorphosis": "Literature",
    "Fairy": "Culture", "Myth": "Culture", "Art of War": "History", "Wealth": "Business",
    "Common Sense": "History", "Relativity": "Science", "Republic": "Society", "Meditations": "Society",
    "Utopia": "Society", "Leviathan": "Society", "Rights": "Society", "Odyssey": "Culture",
}

def topic_for(title: str, kind: str) -> str:
    for key, topic in TOPICS.items():
        if key.lower() in title.lower():
            return topic
    return "General" if kind == "simplewiki" else "Literature"

def main() -> None:
    books = json.loads((SRC / "books.json").read_text(encoding="utf-8"))
    titles = {}
    tp = SRC / "wiki_titles.json"
    if tp.exists():
        raw = json.loads(tp.read_text(encoding="utf-8"))
        titles = raw if isinstance(raw, dict) else {t: t for t in raw}
    entries = []
    for b in books:
        path = RAW / Path(b["file"]).name
        if not path.exists():
            continue
        entries.append({
            "id": b["id"], "title": b["title"], "author": b["author"],
            "url": f"https://www.gutenberg.org/ebooks/{b['gid']}",
            "license": PG_LICENSE, "license_url": PG_LICENSE_URL,
            "topic": topic_for(b["title"], "gutenberg"),
            "file": f"sources/raw/{path.name}", "kind": "gutenberg",
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest()[:16],
        })
    for path in sorted(RAW.glob("wiki-*.txt")):
        slug = path.stem[len("wiki-"):]
        title = titles.get(slug) or slug.replace("-", " ").title()
        entries.append({
            "id": f"wiki-{slug}", "title": title, "author": "Simple English Wikipedia contributors",
            "url": f"https://simple.wikipedia.org/wiki/{title.replace(' ', '_')}",
            "license": WIKI_LICENSE, "license_url": WIKI_LICENSE_URL,
            "topic": topic_for(title, "simplewiki"),
            "file": f"sources/raw/{path.name}", "kind": "simplewiki",
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest()[:16],
        })
    freq = RAW / "freq-10000.txt"
    if freq.exists():
        entries.append({
            "id": "freq-google-10000", "title": "google-10000-english frequency list",
            "author": "first20hours", "url": "https://github.com/first20hours/google-10000-english",
            "license": "public domain", "license_url": "https://github.com/first20hours/google-10000-english",
            "topic": "Reference", "file": "sources/raw/freq-10000.txt", "kind": "frequency",
            "sha256": hashlib.sha256(freq.read_bytes()).hexdigest()[:16],
        })
    out = SRC / "MANIFEST.json"
    prev = {}
    if out.exists():
        prev = {s["id"]: s for s in json.loads(out.read_text(encoding="utf-8"))["sources"]}
    for e in entries:  # keep hand-written titles/urls where they already exist
        old = prev.get(e["id"])
        if old:
            for k in ("title", "author", "url", "topic"):
                if old.get(k):
                    e[k] = old[k]
    out.write_text(json.dumps({"sources": entries}, indent=1, ensure_ascii=False), encoding="utf-8")
    kinds = {}
    for e in entries:
        kinds[e["kind"]] = kinds.get(e["kind"], 0) + 1
    print("manifest sources:", len(entries), kinds)

if __name__ == "__main__":
    main()
