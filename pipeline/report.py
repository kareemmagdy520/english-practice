#!/usr/bin/env python3
"""Write REPORT.md and SAMPLES.md from the built content."""
from __future__ import annotations
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "content"
idx = json.loads((OUT / "index.json").read_text(encoding="utf-8"))
counts = idx["counts"]
skills = idx["skills"]

def load(rel):
    return json.loads((OUT / rel).read_text(encoding="utf-8"))

def chunk_items(skill, level):
    out = []
    for c in skills[skill].get("chunks", []):
        name = c if isinstance(c, str) else c.get("path", "")
        if f"/{level}-" not in f"/{name}" and not name.startswith(f"{level}-"):
            continue
        doc = load(name)
        for v in doc.values():
            if isinstance(v, list):
                out.extend([i for i in v if i.get("level") == level])
    return out

samples = []
for skill, lv, n in (("reading", "A2", 1), ("reading", "B1", 1), ("listening", "B1", 1), ("writing", "B1", 1), ("speaking", "A2", 1)):
    items = chunk_items(skill, lv)
    for it in items[:n]:
        samples.append((skill, it))

lines = ["# Delivery report", "", "## Numbers", ""]
lines.append(f"- total activities in the app: **{sum(counts[k] for k in ('reading','listening','writing','speaking','vocab','grammar'))}**")
for k in ("reading", "listening", "writing", "speaking", "vocab", "grammar"):
    lines.append(f"- {k}: {counts[k]}")
lines += ["", "## Level distribution", "", "| skill | A2 | B1 | B2 | other |", "|---|---|---|---|---|"]
for skill in ("reading", "listening", "writing", "speaking"):
    m = skills[skill].get("levels", {})
    get = lambda k: m.get(k, {}).get("count", 0) if isinstance(m.get(k), dict) else m.get(k, 0)
    other = sum((v.get("count", 0) if isinstance(v, dict) else v) for k, v in m.items() if k not in ("A2", "B1", "B2"))
    lines.append(f"| {skill} | {get('A2')} | {get('B1')} | {get('B2')} | {other} |")
lines += ["", "## Sources", ""]
man = json.loads((ROOT / "sources" / "MANIFEST.json").read_text(encoding="utf-8"))["sources"]
kinds = Counter(s["kind"] for s in man)
lines.append(f"- {kinds.get('gutenberg',0)} Project Gutenberg books (public domain), {kinds.get('simplewiki',0)} Simple English Wikipedia articles (CC BY-SA 4.0), 1 frequency list.")
lines.append("- every text carries title, author, licence and licence URL; the activity screen shows them under the text.")
lines += ["", "## What is not finished", "",
          "- Arabic translations for the new WordNet vocabulary: the Wiktionary lookup hit the API rate limit mid-run, so the bank stays at the 587 curated words with Arabic + English definition.",
          "- Simple English Wikipedia discovery is still thin (35 articles). More need a slower crawl.", ""]
(ROOT / "REPORT.md").write_text("\n".join(lines), encoding="utf-8")

out = ["# Five complete activities", ""]
for skill, it in samples:
    out.append(f"## {skill} {it['id']} — {it.get('level')} — {it.get('title','')}")
    if it.get("text"):
        out += ["", f"> {it['text']}", ""]
    if it.get("lines"):
        out += ["", "Transcript:"] + [f"- {l.get('who')}: {l.get('text')}" for l in it["lines"]]
    for q in it.get("questions", []):
        if q.get("type") == "mcq":
            out.append(f"- {q['q']}")
            out += [f"  - {o}" for o in q.get("options", [])]
            out.append(f"  - answer: {q.get('options',[None])[q.get('answer',0)] if isinstance(q.get('answer'), int) else q.get('answer')}")
        elif q.get("type") == "tf":
            out.append(f"- True or false: {q['q']} -> {'true' if q.get('answer') else 'false'}")
        else:
            out.append(f"- {q.get('q')}")
    if it.get("glossary"):
        out.append("Words: " + ", ".join(f"{g['w']} ({g['ar']})" for g in it["glossary"]))
    if it.get("prompt"):
        out.append(f"Prompt: {it['prompt']}")
    if it.get("ar"):
        out.append(f"Arabic guidance: {it['ar']}")
    src = it.get("source") or {}
    out += ["", f"Source: {src.get('attribution')} — {src.get('url')} — {src.get('license_url')}", ""]
(ROOT / "SAMPLES.md").write_text("\n".join(out), encoding="utf-8")
print("\n".join(lines))
print("\n--- samples file lines:", len(out))
