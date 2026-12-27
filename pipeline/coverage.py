#!/usr/bin/env python3
"""Coverage report: what the library holds, and how long it lasts.

Reads the built content/index.json (run build.py first) and prints, per skill and
level, how many activities exist, how many minutes of material that is, and how
many practice days that covers at a given daily load. It also lists level+topic
pairs with thin coverage, which is the shopping list for the next batch.

    python3 pipeline/coverage.py
    python3 pipeline/coverage.py --per-day 3 --minutes 15
"""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "content" / "index.json"
LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
SKILLS = ["reading", "listening", "writing", "speaking"]
# typical minutes spent on one activity of each kind
MINUTES = {"reading": 12, "listening": 12, "writing": 20, "speaking": 10}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-day", type=float, default=3.0, help="activities per practice day")
    ap.add_argument("--minutes", type=int, default=15, help="minutes per activity (rough)")
    args = ap.parse_args()

    if not INDEX.exists():
        raise SystemExit("content/index.json not found — run pipeline/build.py first")
    index = json.loads(INDEX.read_text(encoding="utf-8"))

    print(f"library version {index['version']}  built {index['generated']}\n")
    print(f"{'skill':10s} " + " ".join(f"{lv:>5s}" for lv in LEVELS) + "   total  minutes")
    total_items = 0
    total_minutes = 0
    for skill in SKILLS:
        meta = index["skills"][skill]
        per = Counter(row["level"] for row in meta["items"])
        items = meta["count"]
        minutes = sum(MINUTES[skill] for _ in meta["items"])
        total_items += items
        total_minutes += minutes
        print(f"{skill:10s} " + " ".join(f"{per.get(lv, 0):5d}" for lv in LEVELS) + f"   {items:5d}  {minutes:7d}")

    print(f"\nvocabulary {index['vocab']['count']} words: " +
          " ".join(f"{lv} {index['vocab']['levels'].get(lv, 0)}" for lv in LEVELS if index['vocab']['levels'].get(lv)))
    print(f"grammar    {index['grammar']['count']} items over {len(index['grammar']['topics'])} topics: " +
          " ".join(f"{lv} {index['grammar']['levels'].get(lv, 0)}" for lv in LEVELS if index['grammar']['levels'].get(lv)))

    days = total_items / max(0.1, args.per_day)
    print(f"\nactivities {total_items}, about {total_minutes // 60} hours of material")
    print(f"at {args.per_day:g} activities a day that is {days:.0f} days "
          f"(about {days / 7:.0f} weeks, or {days / 30:.1f} months)")
    print(f"vocabulary review: {index['vocab']['count']} words, "
          f"{index['vocab']['count'] * 20 // 60} minutes of spaced review if every word is seen once")

    thin = []
    for skill in SKILLS:
        pairs = Counter((row["level"], row["topic"]) for row in index["skills"][skill]["items"])
        for lv in ("A2", "B1", "B2"):
            topics = {row["topic"] for row in index["skills"][skill]["items"] if row["level"] == lv}
            for topic in sorted(topics):
                if pairs[(lv, topic)] < 2:
                    thin.append(f"{skill} {lv} {topic} ({pairs[(lv, topic)]})")
    if thin:
        print("\nthin coverage (one activity in the level+topic pair):")
        for row in thin:
            print("  -", row)


if __name__ == "__main__":
    main()
