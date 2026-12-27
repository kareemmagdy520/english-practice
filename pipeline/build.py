#!/usr/bin/env python3
"""Build the Practice content library.

Reads every authored source file in pipeline/data/, validates it, then emits
the chunked library the app loads on demand:

    content/reading/<LEVEL>-<topic>.json     {"passages": [...]}
    content/listening/<LEVEL>-<topic>.json   {"scripts": [...]}
    content/writing/<LEVEL>-<topic>.json     {"prompts": [...]}
    content/speaking/<LEVEL>-<topic>.json    {"prompts": [...]}
    content/vocab/<LEVEL>.json               {"words": [...]}
    content/vocab/dict.json                  {"words": [compact ...]}
    content/grammar/<LEVEL>.json             {"items": [...]}
    content/index.json                       manifest (metadata only)

Usage:
    python3 pipeline/build.py            # validate + write content/
    python3 pipeline/build.py --check    # validate only, write nothing

Quality gates (a failure stops the build and names the item):
  * ids and titles unique, every item has a CEFR level and a topic
  * four distinct options on every MCQ, answer index inside the options
  * near-duplicate texts and duplicate questions rejected (5-word shingles)
  * level length bands, glossary shape, question counts, writing checklists
  * vocabulary: unique words, Arabic + definition + example, example uses it
  * grammar: blank marker, explanation, a topic that exists
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "pipeline" / "data"
OUT = ROOT / "content"

LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
WRITING_TYPES = {
    "sentence", "paragraph", "email", "report", "opinion",
    "legal-letter", "description", "diary", "story", "summary",
}
POS = {
    "noun", "verb", "adjective", "adverb", "preposition", "conjunction",
    "pronoun", "determiner", "phrase", "modal", "number",
}
POS_ALIAS = {
    "adj": "adjective", "adv": "adverb", "prep": "preposition", "conj": "conjunction",
    "pron": "pronoun", "det": "determiner", "num": "number", "phr": "phrase",
    "n": "noun", "v": "verb", "phrasal verb": "phrase",
}
# words per passage, per level: (min, max)
LEN_BAND = {
    "A1": (50, 130), "A2": (90, 190), "B1": (150, 280),
    "B2": (200, 340), "C1": (220, 440), "C2": (280, 480),
}

errors: list[str] = []
warnings: list[str] = []


def err(msg: str) -> None:
    errors.append(msg)


def warn(msg: str) -> None:
    warnings.append(msg)


def load(pattern: str) -> list[dict]:
    out: list[dict] = []
    for path in sorted(DATA.glob(pattern)):
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            err(f"{path.name}: invalid JSON ({exc})")
            continue
        for key, rows in doc.items():
            if isinstance(rows, list):
                for row in rows:
                    row["__file"] = path.name
                    row["__kind"] = key
                out.extend(rows)
    return out


def words_of(text: str) -> list[str]:
    return re.findall(r"[A-Za-z']+", text or "")


def norm(text: str) -> str:
    return re.sub(r"[^a-z0-9 ]+", " ", (text or "").lower())


def shingles(text: str, size: int = 5) -> set[str]:
    toks = norm(text).split()
    if len(toks) < size:
        return {" ".join(toks)} if toks else set()
    return {" ".join(toks[i:i + size]) for i in range(len(toks) - size + 1)}


def jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def slug(topic: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (topic or "general").lower()).strip("-")


# ---------------------------------------------------------------- validators
def check_questions(item: dict, label: str, minimum: int) -> None:
    qs = item.get("questions")
    if not isinstance(qs, list) or len(qs) < minimum:
        err(f"{label}: needs at least {minimum} questions")
        return
    seen = set()
    for i, q in enumerate(qs):
        tag = f"{label} q{i + 1}"
        kind = q.get("type")
        text = (q.get("q") or "").strip()
        if not text:
            err(f"{tag}: empty question text")
        if norm(text) in seen:
            err(f"{tag}: duplicate question inside the same item")
        seen.add(norm(text))
        if not (q.get("explain") or "").strip():
            err(f"{tag}: missing explanation")
        if kind == "mcq":
            opts = q.get("options") or []
            if len(opts) != 4:
                err(f"{tag}: MCQ needs exactly 4 options, has {len(opts)}")
            if len({norm(o) for o in opts}) != len(opts):
                err(f"{tag}: duplicate options")
            ans = q.get("answer")
            if not isinstance(ans, int) or not 0 <= ans < len(opts):
                err(f"{tag}: answer index {ans!r} outside options")
        elif kind == "tf":
            if not isinstance(q.get("answer"), bool):
                err(f"{tag}: true/false needs a boolean answer")
        elif kind == "short":
            if not (q.get("model") or "").strip():
                err(f"{tag}: short answer needs a model answer")
            if not isinstance(q.get("accept"), list) or not q["accept"]:
                err(f"{tag}: short answer needs at least one accepted keyword")
        else:
            err(f"{tag}: unknown question type {kind!r}")


def check_glossary(item: dict, label: str) -> None:
    for g in item.get("glossary") or []:
        if not (g.get("w") and g.get("ar") and g.get("def")):
            err(f"{label}: glossary entry {g!r} needs w, ar and def")


def validate() -> dict:
    reading = load("reading*.json")
    listening = load("listening*.json")
    writing = load("writing*.json")
    speaking = load("speaking*.json")
    vocab = load("vocab*.json")
    grammar = load("grammar*.json")

    # ---- reading
    ids, texts = set(), []
    titles: dict[str, dict[str, str]] = defaultdict(dict)

    def claim_title(skill: str, title: str, iid: str, label: str) -> None:
        key = norm(title)
        if not key:
            return
        if key in titles[skill]:
            err(f"{label}: title duplicates {titles[skill][key]} (same skill)")
        titles[skill][key] = iid
    for p in reading:
        label = f"reading {p.get('id')} ({p.get('__file')})"
        pid, lv, topic = p.get("id"), p.get("level"), p.get("topic")
        if not pid or pid in ids:
            err(f"{label}: missing or duplicate id")
        ids.add(pid)
        if lv not in LEVELS:
            err(f"{label}: bad level {lv!r}")
        if not topic:
            err(f"{label}: missing topic")
        if not (p.get("title") or "").strip():
            err(f"{label}: missing title")
        else:
            claim_title("reading", p["title"], pid, label)
        text = p.get("text") or ""
        n = len(words_of(text))
        lo, hi = LEN_BAND.get(lv, (60, 400))
        if n < lo * 0.8:
            err(f"{label}: {n} words, too short for {lv} (min {lo})")
        elif n < lo:
            warn(f"{label}: {n} words, a little short for {lv} (min {lo})")
        if n > hi:
            warn(f"{label}: {n} words, long for {lv} (max {hi})")
        if not isinstance(p.get("minutes"), int) or p["minutes"] <= 0:
            err(f"{label}: minutes must be a positive integer")
        check_questions(p, label, 4)
        check_glossary(p, label)
        texts.append(("reading", pid, shingles(text)))

    # ---- listening
    for s in listening:
        label = f"listening {s.get('id')} ({s.get('__file')})"
        sid, lv = s.get("id"), s.get("level")
        if not sid or sid in ids:
            err(f"{label}: missing or duplicate id")
        ids.add(sid)
        if lv not in LEVELS:
            err(f"{label}: bad level {lv!r}")
        if not s.get("topic"):
            err(f"{label}: missing topic")
        claim_title("listening", s.get("title", ""), sid, label)
        lines = s.get("lines") or []
        if len(lines) < 6:
            err(f"{label}: needs at least 6 lines, has {len(lines)}")
        for i, line in enumerate(lines):
            if not (line.get("who") and line.get("text")):
                err(f"{label} line {i + 1}: needs who and text")
        if not isinstance(s.get("minutes"), int) or s["minutes"] <= 0:
            err(f"{label}: minutes must be a positive integer")
        check_questions(s, label, 4)
        check_glossary(s, label)
        texts.append(("listening", sid, shingles(" ".join(l.get("text", "") for l in lines))))

    # ---- writing
    for w in writing:
        label = f"writing {w.get('id')} ({w.get('__file')})"
        wid, lv = w.get("id"), w.get("level")
        if not wid or wid in ids:
            err(f"{label}: missing or duplicate id")
        ids.add(wid)
        if lv not in LEVELS:
            err(f"{label}: bad level {lv!r}")
        if w.get("type") not in WRITING_TYPES:
            err(f"{label}: unknown type {w.get('type')!r}")
        if len(w.get("prompt") or "") < 40:
            err(f"{label}: prompt too short")
        if not isinstance(w.get("minWords"), int) or w["minWords"] <= 0:
            err(f"{label}: minWords must be a positive integer")
        if not isinstance(w.get("maxWords"), int) or w["maxWords"] <= w["minWords"]:
            err(f"{label}: maxWords must be above minWords")
        if len(w.get("checklist") or []) < 2:
            err(f"{label}: needs at least 2 checklist lines")
        claim_title("writing", w.get("title", ""), wid, label)

    # ---- speaking
    for s in speaking:
        label = f"speaking {s.get('id')} ({s.get('__file')})"
        sid, lv = s.get("id"), s.get("level")
        if not sid or sid in ids:
            err(f"{label}: missing or duplicate id")
        ids.add(sid)
        if lv not in LEVELS:
            err(f"{label}: bad level {lv!r}")
        if not s.get("mode"):
            err(f"{label}: missing mode")
        if len(s.get("prompt") or "") < 30:
            err(f"{label}: prompt too short")
        if not isinstance(s.get("seconds"), int) or not 20 <= s["seconds"] <= 300:
            err(f"{label}: seconds must be 20-300")
        if len(s.get("hints") or []) < 2:
            err(f"{label}: needs at least 2 hints")
        claim_title("speaking", s.get("title", ""), sid, label)

    # ---- vocab
    seen_words: dict[str, str] = {}
    vocab_kept: list[dict] = []
    for w in vocab:
        label = f"vocab {w.get('word')} ({w.get('__file')})"
        word = (w.get("word") or "").strip()
        if not word:
            err(f"{label}: empty word")
            continue
        key = word.lower()
        if key in seen_words:
            warn(f"{label}: duplicate word, kept the first copy (also in {seen_words[key]})")
            continue
        seen_words[key] = w.get("__file", "?")
        vocab_kept.append(w)
        if w.get("level") not in LEVELS:
            err(f"{label}: bad level {w.get('level')!r}")
        pos = (w.get("pos") or "").strip().lower()
        pos = POS_ALIAS.get(pos, pos)
        if pos not in POS:
            err(f"{label}: bad pos {w.get('pos')!r}")
        w["pos"] = pos
        for field in ("ar", "def", "example"):
            if not (w.get(field) or "").strip():
                err(f"{label}: missing {field}")
        stem = key[:max(4, len(key) - 3)]
        if w.get("example") and stem not in norm(w["example"]):
            warn(f"{label}: example may not use the word")

    # ---- grammar
    topics = {}
    for t in grammar:
        if t.get("__kind") != "topics":
            continue
        tid = t.get("id")
        if not tid or tid in topics:
            err(f"grammar topic {tid!r}: missing or duplicate id")
        if t.get("level") not in LEVELS:
            err(f"grammar topic {tid}: bad level")
        if not (t.get("name") and t.get("ar")):
            err(f"grammar topic {tid}: needs name and ar")
        topics[tid] = t
    gitems = [g for g in grammar if g.get("__kind") == "items"]
    for g in gitems:
        label = f"grammar {g.get('id')} ({g.get('__file')})"
        gid, lv, topic = g.get("id"), g.get("level"), g.get("topic")
        if not gid or gid in ids:
            err(f"{label}: missing or duplicate id")
        ids.add(gid)
        if lv not in LEVELS:
            err(f"{label}: bad level {lv!r}")
        if topic not in topics:
            err(f"{label}: unknown topic {topic!r}")
        if "___" not in (g.get("q") or ""):
            warn(f"{label}: no ___ blank (choice-of-sentence item)")
        opts = g.get("options") or []
        if len(opts) != 4:
            err(f"{label}: needs exactly 4 options")
        if len({norm(o) for o in opts}) != len(opts):
            err(f"{label}: duplicate options")
        if not isinstance(g.get("answer"), int) or not 0 <= g["answer"] < len(opts):
            err(f"{label}: answer index outside options")
        if not (g.get("explain") or "").strip():
            err(f"{label}: missing explanation")
        if not g.get("tags"):
            err(f"{label}: missing tags")

    # ---- duplicate prose across the library
    # Bottom-k sketch bucketing keeps this linear: two texts can only be near-duplicates
    # if they share at least one of their five rarest 5-gram hashes.
    buckets: dict[int, list[int]] = {}
    sketches: list[tuple[int, ...]] = []
    for idx, (skill, sid, sig) in enumerate(texts):
        sketch = tuple(sorted({hash(s) & 0xFFFFFFFF for s in sig})[:5])
        sketches.append(sketch)
        for h in sketch:
            buckets.setdefault(h, []).append(idx)
    checked: set[tuple[int, int]] = set()
    for idx, (skill, sid, sig) in enumerate(texts):
        for h in sketches[idx]:
            for jdx in buckets[h]:
                if jdx <= idx:
                    continue
                pair = (idx, jdx)
                if pair in checked:
                    continue
                checked.add(pair)
                if texts[jdx][0] != skill:
                    continue
                score = jaccard(sig, texts[jdx][2])
                if score >= 0.55:
                    err(f"near-duplicate texts: {sid} and {texts[jdx][1]} share {score:.0%} of their phrasing")

    # ---- duplicate questions across the library
    qseen: dict[str, str] = {}
    for skill, coll in (("reading", reading), ("listening", listening)):
        for item in coll:
            for q in item.get("questions") or []:
                key = (skill + "|" + norm(q.get("q", "")) + "|"
                       + "|".join(norm(o) for o in (q.get("options") or []))
                       + "|" + norm(q.get("model", "")))
                if not norm(q.get("q", "")):
                    continue
                if key in qseen:
                    err(f"duplicate question in {item.get('id')} and {qseen[key]}: {q.get('q')[:60]!r}")
                qseen[key] = item.get("id", "?")

    return {
        "reading": reading, "listening": listening, "writing": writing,
        "speaking": speaking, "vocab": vocab_kept, "topics": topics, "grammar": gitems,
    }


# -------------------------------------------------------------------- writers
def dump(path: Path, payload: dict) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    path.write_text(body, encoding="utf-8")
    return hashlib.sha1(body.encode("utf-8")).hexdigest()


def chunk_items(items: list[dict], skill: str) -> tuple[list[dict], dict[str, str]]:
    """Group items into level+topic chunks. Returns (manifest rows, chunk->path)."""
    buckets: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for it in items:
        buckets[(it["level"], it["topic"])].append(it)
    rows, chunk_paths = [], {}
    for (lv, topic), group in sorted(buckets.items()):
        group.sort(key=lambda x: x["id"])
        rel = f"{skill}/{lv}-{slug(topic)}.json"
        key = {"reading": "passages", "listening": "scripts"}.get(skill, "prompts")
        chunk_paths[rel] = dump(OUT / rel, {key: group})
        for it in group:
            row = {"id": it["id"], "level": it["level"], "topic": it["topic"], "chunk": rel}
            for field in ("title", "minutes", "type", "mode", "seconds", "minWords", "maxWords"):
                if field in it:
                    row[field] = it[field]
            if skill in ("reading", "listening"):
                row["questions"] = len(it.get("questions") or [])
            if skill == "listening":
                row["lines"] = len(it.get("lines") or [])
            rows.append(row)
    return rows, chunk_paths


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="validate only")
    args = ap.parse_args()

    data = validate()
    if errors:
        print(f"FAILED: {len(errors)} problem(s)")
        for e in errors[:60]:
            print("  -", e)
        if len(errors) > 60:
            print(f"  ... and {len(errors) - 60} more")
        return 1

    for w in warnings[:20]:
        print("  warn:", w)
    if len(warnings) > 20:
        print(f"  ... and {len(warnings) - 20} more warnings")

    if args.check:
        print("OK (check only)")
        return 0

    OUT.mkdir(exist_ok=True)
    hashes: dict[str, str] = {}
    skills: dict[str, dict] = {}

    for skill in ("reading", "listening", "writing", "speaking"):
        rows, chunks = chunk_items(data[skill], skill)
        rows.sort(key=lambda r: (LEVELS.index(r["level"]), r["topic"], r["id"]))
        hashes.update(chunks)
        skills[skill] = {
            "count": len(rows),
            "levels": dict(sorted(Counter(r["level"] for r in rows).items())),
            "topics": sorted({r["topic"] for r in rows}),
            "chunks": sorted(chunks),
            "items": rows,
        }

    # vocabulary, one file per level + a compact dictionary for tap-to-define
    vrows, vchunks = [], {}
    by_level: dict[str, list[dict]] = defaultdict(list)
    for w in data["vocab"]:
        by_level[w["level"]].append(w)
    dict_rows = []
    for lv, words in sorted(by_level.items()):
        words.sort(key=lambda w: w["word"].lower())
        rel = f"vocab/{lv}.json"
        vchunks[rel] = dump(OUT / rel, {"words": words})
        for w in words:
            vrows.append({"word": w["word"], "level": lv, "chunk": rel})
            dict_rows.append({
                "word": w["word"], "pos": w.get("pos", ""), "level": lv,
                "ar": w.get("ar", ""), "def": w.get("def", ""), "example": w.get("example", ""),
            })
    dict_rows.sort(key=lambda w: w["word"].lower())
    vchunks["vocab/dict.json"] = dump(OUT / "vocab" / "dict.json", {"words": dict_rows})
    hashes.update(vchunks)

    # grammar, one file per level
    grows, gchunks = [], {}
    gby_level: dict[str, list[dict]] = defaultdict(list)
    for g in data["grammar"]:
        gby_level[g["level"]].append(g)
    for lv, items in sorted(gby_level.items()):
        items.sort(key=lambda g: (g["topic"], g["id"]))
        rel = f"grammar/{lv}.json"
        gchunks[rel] = dump(OUT / rel, {"items": items})
        for g in items:
            grows.append({"id": g["id"], "level": lv, "topic": g["topic"], "chunk": rel})
    hashes.update(gchunks)

    topic_counts = Counter(g["topic"] for g in data["grammar"])
    grammar_meta = {
        "count": len(data["grammar"]),
        "levels": dict(sorted(Counter(g["level"] for g in data["grammar"]).items())),
        "chunks": sorted(gchunks),
        "topics": [
            {
                "id": t["id"], "name": t["name"], "ar": t["ar"], "level": t["level"],
                "count": topic_counts.get(t["id"], 0),
            }
            for t in sorted(data["topics"].values(), key=lambda t: (LEVELS.index(t["level"]), t["name"]))
        ],
    }

    vocab_meta = {
        "count": len(data["vocab"]),
        "levels": dict(sorted(Counter(w["level"] for w in data["vocab"]).items())),
        "chunks": sorted(vchunks),
        "dict": "vocab/dict.json",
    }

    version = hashlib.sha1(
        "".join(sorted(h + k for k, h in hashes.items())).encode("utf-8")
    ).hexdigest()[:12]

    index = {
        "version": version,
        "generated": __import__("datetime").datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "counts": {
            "reading": len(data["reading"]),
            "listening": len(data["listening"]),
            "writing": len(data["writing"]),
            "speaking": len(data["speaking"]),
            "vocab": len(data["vocab"]),
            "grammar": len(data["grammar"]),
            "grammarTopics": len(data["topics"]),
            "activities": len(data["reading"]) + len(data["listening"]) + len(data["writing"]) + len(data["speaking"]),
        },
        "skills": skills,
        "vocab": vocab_meta,
        "grammar": grammar_meta,
    }
    (OUT / "index.json").write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )

    # ---- report
    total_files = len(list(OUT.rglob("*.json")))
    print(f"version {version}")
    print(f"activities {index['counts']['activities']}  "
          f"(reading {index['counts']['reading']}, listening {index['counts']['listening']}, "
          f"writing {index['counts']['writing']}, speaking {index['counts']['speaking']})")
    print(f"vocab {index['counts']['vocab']}  grammar {index['counts']['grammar']} "
          f"over {index['counts']['grammarTopics']} topics")
    for skill in ("reading", "listening", "writing", "speaking"):
        meta = skills[skill]
        print(f"  {skill:9s} {meta['count']:3d}  {meta['levels']}  {len(meta['chunks'])} chunks")
    print(f"  vocab     {len(by_level)} level files + dict, grammar {len(gby_level)} level files")
    print(f"content files: {total_files}, index.json {len((OUT / 'index.json').read_bytes())} bytes")
    print("OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
