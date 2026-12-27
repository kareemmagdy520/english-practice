#!/usr/bin/env python3
"""Grow the Simple English Wikipedia source set steadily.

Walks the article list alphabetically with a saved cursor, so each run picks up
where the last one stopped and never repeats a title. Polite: a few requests per
run with a delay between them, which keeps well under the API rate limit.
"""
from __future__ import annotations
import argparse, json, re, subprocess, time, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "sources" / "raw"
SRC = ROOT / "sources"
API = "https://simple.wikipedia.org/w/api.php"
UA = "english-practice-app/1.0 (personal study project)"


def get(params: dict) -> dict:
    url = API + "?" + urllib.parse.urlencode(params)
    for attempt in (1, 2, 3):
        raw = subprocess.run(["curl", "-s", "-L", "--max-time", "40", "-H", f"User-Agent: {UA}", url],
                             capture_output=True, text=True).stdout
        if raw.strip().startswith("{"):
            try:
                return json.loads(raw)
            except Exception:
                pass
        time.sleep(12 * attempt)
    return {}


def slug(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:60]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--batches", type=int, default=3, help="how many 50-title batches to pull")
    ap.add_argument("--max-add", type=int, default=40)
    args = ap.parse_args()
    cur_path = SRC / "wiki_cursor.json"
    cursor = json.loads(cur_path.read_text(encoding="utf-8")).get("from", "") if cur_path.exists() else ""
    if cursor and not cursor[0].isalpha():
        cursor = "A"

    added = 0
    for _ in range(args.batches):
        doc = get({"action": "query", "list": "allpages", "aplimit": "50", "apnamespace": "0",
                   "apfrom": cursor, "format": "json", "formatversion": "2"})
        pages = (doc.get("query") or {}).get("allpages", [])
        if not pages:
            break
        cursor = pages[-1]["title"]
        titles = [p["title"] for p in pages
                  if "(" not in p["title"] and not p["title"].startswith(("List of", "Category:"))]
        for title in titles:
            if added >= args.max_add:
                break
            d = get({"action": "query", "prop": "extracts", "explaintext": "1", "exlimit": "1",
                     "titles": title, "format": "json", "formatversion": "2", "redirects": "1"})
            for page in (d.get("query") or {}).get("pages", []):
                text = (page.get("extract") or "").strip()
                if len(text.split()) < 180:
                    continue
                path = RAW / f"wiki-{slug(page.get('title', title))}.txt"
                if path.exists():
                    continue
                path.write_text(text, encoding="utf-8")
                added += 1
            time.sleep(2.2)
        cur_path.write_text(json.dumps({"from": cursor}), encoding="utf-8")
        print(f"batch done: {added} added so far, cursor {cursor!r}", flush=True)
        time.sleep(2)
    total = len(list(RAW.glob("wiki-*.txt")))
    print(f"added {added} articles, {total} wiki files on disk, cursor at {cursor!r}")


if __name__ == "__main__":
    main()
