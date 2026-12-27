#!/usr/bin/env python3
"""Add more Project Gutenberg books: ids come from Gutenberg's own top lists, and each
text's header supplies the title and author, so no metadata is guessed."""
from __future__ import annotations
import argparse, json, re, subprocess, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "sources" / "raw"
SRC = ROOT / "sources"
UA = "english-practice-app/1.0 (personal study project)"

def curl(url: str, out: str | None = None) -> str:
    cmd = ["curl", "-s", "-L", "--max-time", "60", "-H", f"User-Agent: {UA}", url]
    if out:
        cmd += ["-o", out]
        subprocess.run(cmd, capture_output=True, text=True)
        return ""
    return subprocess.run(cmd, capture_output=True, text=True).stdout

def top_ids() -> list[int]:
    html = curl("https://www.gutenberg.org/browse/scores/top")
    ids = [int(m) for m in re.findall(r'href="/ebooks/(\d+)"', html)]
    seen, out = set(), []
    for i in ids:
        if i not in seen:
            seen.add(i)
            out.append(i)
    return out

def header(text: str) -> tuple[str, str, bool]:
    head = text[:4000]
    title = re.search(r"^Title:\s*(.+)$", head, re.M)
    author = re.search(r"^Author:\s*(.+)$", head, re.M)
    lang = re.search(r"^Language:\s*(.+)$", head, re.M)
    english = (lang.group(1).strip().lower().startswith("english") if lang else True)
    return (title.group(1).strip() if title else "", author.group(1).strip() if author else "", english)

def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max", type=int, default=60)
    args = ap.parse_args()
    books = json.loads((SRC / "books.json").read_text(encoding="utf-8"))
    have = {b["gid"] for b in books}
    added = 0
    for gid in top_ids():
        if added >= args.max:
            break
        if gid in have:
            continue
        path = RAW / f"pg{gid}.txt"
        if not path.exists():
            curl(f"https://www.gutenberg.org/cache/epub/{gid}/pg{gid}.txt", str(path))
        if not path.exists() or path.stat().st_size < 20000:
            path.unlink(missing_ok=True)
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        title, author, english = header(text)
        if not english or len(text.split()) < 15000 or "*** START OF" not in text[:6000]:
            path.unlink(missing_ok=True)
            continue
        books.append({"id": f"pg{gid}", "gid": gid, "title": title or f"Gutenberg {gid}",
                      "author": author or "Unknown", "file": f"raw/pg{gid}.txt"})
        have.add(gid)
        added += 1
        print(f"+ {gid} {title[:45]} — {author[:30]} ({len(text.split())} words)", flush=True)
        time.sleep(2)
    (SRC / "books.json").write_text(json.dumps(books, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"added {added} books, {len(books)} total")

if __name__ == "__main__":
    main()
