#!/usr/bin/env python3
"""Pull everyday, modern English from open wikis: Wikivoyage (travel/practical) and Wikinews (news).

Both are CC BY-SA, both are written in present-day English, which is what the library
needs more of than 19th-century fiction.
"""
from __future__ import annotations
import argparse, json, re, subprocess, time, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "sources" / "raw"
SRC = ROOT / "sources"
UA = "english-practice-app/1.0 (personal study project)"
HOSTS = {
    "voyage": ("https://en.wikivoyage.org/w/api.php",
               ["Phrasebook", "airport", "train station", "hotel", "restaurant", "market", "museum",
                "city centre", "bus", "taxi", "beach", "national park", "visa", "money", "shopping",
                "food", "drink", "health", "safety", "weather", "festival", "temple", "castle", "hiking"]),
    "news": ("https://en.wikinews.org/w/api.php",
             ["economy", "election", "climate", "health", "technology", "education", "transport",
              "sport", "culture", "science", "energy", "housing", "food", "law", "business"]),
}

def get(api: str, params: dict) -> dict:
    url = api + "?" + urllib.parse.urlencode(params)
    for attempt in (1, 2):
        raw = subprocess.run(["curl", "-s", "-L", "--max-time", "30", "-H", f"User-Agent: {UA}", url],
                             capture_output=True, text=True).stdout
        if raw.strip().startswith("{"):
            try:
                return json.loads(raw)
            except Exception:
                pass
        time.sleep(6)
    return {}

def slug(t: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")[:60]

def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max", type=int, default=60, help="articles per host")
    args = ap.parse_args()
    for host, (api, queries) in HOSTS.items():
        titles: list[str] = []
        seen = set()
        for q in queries:
            d = get(api, {"action": "query", "list": "search", "srsearch": q, "srlimit": "20",
                          "srnamespace": "0", "format": "json", "formatversion": "2"})
            for hit in (d.get("query") or {}).get("search", []):
                t = hit.get("title", "")
                if t and t not in seen and not t.startswith("Special:"):
                    seen.add(t)
                    titles.append(t)
            time.sleep(1.2)
        added = 0
        for title in titles:
            if added >= args.max:
                break
            path = RAW / f"{host}-{slug(title)}.txt"
            if path.exists():
                continue
            d = get(api, {"action": "query", "prop": "extracts", "explaintext": "1", "exlimit": "1",
                          "titles": title, "format": "json", "formatversion": "2", "redirects": "1"})
            for page in (d.get("query") or {}).get("pages", []):
                text = (page.get("extract") or "").strip()
                if len(text.split()) < 200:
                    continue
                path.write_text(text, encoding="utf-8")
                added += 1
            time.sleep(1.5)
        total = len(list(RAW.glob(f"{host}-*.txt")))
        print(f"{host}: added {added}, {total} files on disk", flush=True)

if __name__ == "__main__":
    main()
