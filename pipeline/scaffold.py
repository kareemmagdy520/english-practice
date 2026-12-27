#!/usr/bin/env python3
"""Create an empty batch file with every required field in place.

The content line is: scaffold a batch -> fill the text -> build.py validates it
-> content/ is emitted. This keeps the shape of every item identical, which is
what makes a large library safe to load and safe to grade.

Examples
    python3 pipeline/scaffold.py reading --level B1 --topic Work --count 8
    python3 pipeline/scaffold.py vocab --level A2 --count 60
    python3 pipeline/scaffold.py grammar --level B2 --count 30 --topic inversion

The output file is named <skill>-<level>-<next free number>.json and is picked up
by build.py automatically (it reads pipeline/data/<skill>*.json).
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"

TEMPLATES = {
    "reading": {
        "key": "passages",
        "item": {
            "id": "r_{lv}_{n:02d}",
            "level": "{LV}",
            "topic": "{topic}",
            "title": "",
            "minutes": 3,
            "text": "",
            "glossary": [{"w": "", "ar": "", "def": ""}],
            "questions": [
                {"type": "mcq", "q": "", "options": ["", "", "", ""], "answer": 0, "explain": ""},
                {"type": "mcq", "q": "", "options": ["", "", "", ""], "answer": 0, "explain": ""},
                {"type": "tf", "q": "", "answer": True, "explain": ""},
                {"type": "short", "q": "", "accept": [""], "model": "", "explain": ""},
            ],
        },
    },
    "listening": {
        "key": "scripts",
        "item": {
            "id": "l_{lv}_{n:02d}",
            "level": "{LV}",
            "topic": "{topic}",
            "title": "",
            "minutes": 2,
            "lines": [{"who": "A", "text": ""}, {"who": "B", "text": ""}],
            "questions": [
                {"type": "mcq", "q": "", "options": ["", "", "", ""], "answer": 0, "explain": ""},
                {"type": "tf", "q": "", "answer": True, "explain": ""},
            ],
            "glossary": [{"w": "", "ar": "", "def": ""}],
        },
    },
    "writing": {
        "key": "prompts",
        "item": {
            "id": "w_{lv}_{n:02d}",
            "level": "{LV}",
            "topic": "{topic}",
            "type": "email",
            "title": "",
            "prompt": "",
            "minWords": 90,
            "maxWords": 140,
            "checklist": ["", ""],
        },
    },
    "speaking": {
        "key": "prompts",
        "item": {
            "id": "s_{lv}_{n:02d}",
            "level": "{LV}",
            "topic": "{topic}",
            "mode": "Free talk",
            "title": "",
            "prompt": "",
            "seconds": 90,
            "hints": ["", ""],
        },
    },
    "vocab": {
        "key": "words",
        "item": {
            "word": "",
            "pos": "noun",
            "level": "{LV}",
            "ar": "",
            "def": "",
            "example": "",
            "syn": [],
            "ant": [],
            "col": [],
            "fam": [],
        },
    },
    "grammar": {
        "key": "items",
        "item": {
            "id": "g_{lv}_{n:02d}",
            "level": "{LV}",
            "topic": "{topic}",
            "tags": ["{topic}"],
            "q": "",
            "options": ["", "", "", ""],
            "answer": 0,
            "explain": "",
        },
    },
}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("skill", choices=sorted(TEMPLATES))
    ap.add_argument("--level", required=True, choices=["A1", "A2", "B1", "B2", "C1", "C2"])
    ap.add_argument("--topic", default="Daily life")
    ap.add_argument("--count", type=int, default=5)
    ap.add_argument("--start", type=int, default=None, help="first number in the ids")
    args = ap.parse_args()

    tpl = TEMPLATES[args.skill]
    lv = args.level.lower()
    used = {p.name for p in DATA.glob(f"{args.skill}*.json")}
    n = 1
    while f"{args.skill}-{lv}-{n}.json" in used:
        n += 1
    out = DATA / f"{args.skill}-{lv}-{n}.json"

    start = args.start or 1
    items = []
    for k in range(args.count):
        item = json.loads(json.dumps(tpl["item"]))
        blob = json.dumps(item)
        blob = blob.replace("{LV}", args.level).replace("{topic}", args.topic)
        blob = blob.replace("{lv}", lv).replace("{n:02d}", f"{start + k:02d}")
        items.append(json.loads(blob))

    out.write_text(json.dumps({tpl["key"]: items}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {out} with {len(items)} {args.skill} items at {args.level}")
    print("fill the empty text, then run: python3 pipeline/build.py --check")


if __name__ == "__main__":
    main()
