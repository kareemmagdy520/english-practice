#!/usr/bin/env python3
"""Keep only vocabulary entries that carry Arabic, taking it from the curated bank when it exists."""
from __future__ import annotations
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "pipeline" / "data"
curated = {}
for path in sorted(DATA.glob("vocab-*.json")):
    if path.name == "vocab-real.json":
        continue
    for w in json.loads(path.read_text(encoding="utf-8")).get("words", []):
        curated[w["word"].lower()] = w
real = json.loads((DATA / "vocab-real.json").read_text(encoding="utf-8"))["words"]
kept = []
for w in real:
    base = curated.get(w["word"].lower())
    if not w.get("ar") and base:
        w["ar"] = base.get("ar", "")
    if w.get("ar") and w.get("def") and w.get("example"):
        kept.append(w)
(DATA / "vocab-real.json").write_text(json.dumps({"words": kept}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"vocab-real kept {len(kept)} of {len(real)} (Arabic from the curated bank where it matched)")
