#!/usr/bin/env python3
"""Build the vocabulary bank from the real-text corpus.

Word list: content words that appear at least three times in the corpus and are
in the top 8,000 of an open frequency list.
Level: CEFR band from that frequency rank (A1 1-600, A2 601-1500, B1 1501-3000,
B2 3001-6000, C1 6001+).
Definition and part of speech: Open English WordNet 2022 (CC BY 4.0), first
synset of the most likely part of speech.
Arabic: English Wiktionary translations (CC BY-SA 4.0), diacritics stripped.
Words without a WordNet definition are dropped; words without an Arabic
translation are kept with an empty Arabic field (the app shows them as
definition-only cards and leaves them out of the Arabic quiz).

    python3 pipeline/real_vocab.py --max 1500
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import time
import urllib.parse
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "sources" / "raw"
DATA = ROOT / "pipeline" / "data"
STOP = set("""a an the and or but if because so that than then when while of to in on at by for with from as is are was were be been being
it its this these those he she they them his her their we you i my your our not no do does did have has had will would can could shall should may might
there here what which who whom whose how why where all any some more most other into over under about after before between during through up down out off again
very too also just only own same such both each few many much one two three first last""".split())
HARAKAT = re.compile(r"[\u064B-\u0652\u0670\u0640]")


def band(rank: int) -> str:
    if rank <= 600:
        return "A1"
    if rank <= 1500:
        return "A2"
    if rank <= 3000:
        return "B1"
    if rank <= 6000:
        return "B2"
    return "C1"


def guess_pos(word: str) -> list[str]:
    if word.endswith("ly"):
        return ["r"]
    if word.endswith(("ing", "ed")):
        return ["v"]
    if word.endswith(("tion", "sion", "ment", "ness", "ity", "ance", "ence", "ship", "hood", "ism", "ist", "er", "or")):
        return ["n"]
    if word.endswith(("ous", "ful", "less", "able", "ible", "ive", "al", "ic", "ish", "ary")):
        return ["a", "s"]
    return ["n", "v", "a", "s"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max", type=int, default=1500)
    ap.add_argument("--from-progress", action="store_true")
    args = ap.parse_args()

    freq_rank = {}
    for i, line in enumerate((RAW / "freq-10000.txt").read_text(encoding="utf-8").splitlines()):
        w = line.strip().lower()
        if w and w not in freq_rank:
            freq_rank[w] = i + 1

    counts: Counter[str] = Counter()
    examples: dict[str, str] = {}
    for path in sorted(RAW.glob("*.txt")):
        text = path.read_text(encoding="utf-8", errors="ignore")
        for sent in re.split(r"(?<=[.!?])\s+", re.sub(r"\s+", " ", text)):
            for w in re.findall(r"[A-Za-z]+", sent):
                lw = w.lower()
                if len(lw) < 4 or lw in STOP:
                    continue
                if w[0].isupper() and sent.find(w) > 0:  # proper noun mid-sentence
                    continue
                counts[lw] += 1
                if lw not in examples and 6 <= len(sent.split()) <= 22:
                    examples[lw] = sent.strip()[:200]

    try:
        import wn
        wn.download("oewn:2022") if not wn.lexicons() else None
    except Exception as exc:  # pragma: no cover
        raise SystemExit(f"Open English WordNet is required: {exc}")

    bank = {}
    for path in sorted(DATA.glob("vocab-*.json")):
        for w in json.loads(path.read_text(encoding="utf-8")).get("words", []):
            bank[w["word"].lower()] = w

    if args.from_progress:
        prog = json.loads((DATA / "vocab-ar-progress.json").read_text(encoding="utf-8"))["ar"]
        out = []
        for word, ar in sorted(prog.items()):
            syn = None
            for pos in guess_pos(word):
                found = wn.synsets(word, pos=pos)
                if found:
                    syn = found[0]
                    break
            if syn is None:
                continue
            pos_name = {"n": "noun", "v": "verb", "a": "adjective", "s": "adjective", "r": "adverb"}.get(syn.pos, "noun")
            rank = freq_rank.get(word, 12000)
            example = (syn.examples()[0] if syn.examples() else examples.get(word, ""))[:200]
            if not example.strip():
                continue
            out.append({"word": word, "pos": pos_name, "level": band(rank), "ar": ar,
                        "def": syn.definition().strip(),
                        "example": example,
                        "syn": [l for l in syn.lemmas()[:3] if l.replace("_", " ") != word][:3],
                        "ant": [], "col": [], "fam": []})
        path = DATA / "vocab-real.json"
        path.write_text(json.dumps({"words": out}, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"rebuilt {path.name}: {len(out)} words {dict(Counter(w['level'] for w in out))}")
        return

    candidates = []
    for word, n in counts.most_common():
        if n < 3:
            continue
        rank = freq_rank.get(word, 12000)
        if rank > 8000 or word in bank:
            continue
        candidates.append((word, n, rank))
        if len(candidates) >= args.max:
            break

    words = []
    for word, n, rank in candidates:
        syn = None
        for pos in guess_pos(word):
            found = wn.synsets(word, pos=pos)
            if found:
                syn = found[0]
                break
        if syn is None:
            continue
        pos_name = {"n": "noun", "v": "verb", "a": "adjective", "s": "adjective", "r": "adverb"}.get(syn.pos, "noun")
        words.append({
            "word": word, "pos": pos_name, "level": band(rank), "ar": "",
            "def": syn.definition().strip(),
            "example": (syn.examples()[0] if syn.examples() else examples.get(word, ""))[:200],
            "syn": [l for l in syn.lemmas()[:3] if l.replace("_", " ") != word][:3],
            "ant": [], "col": [], "fam": [],
        })
    print(f"definitions: {len(words)} of {len(candidates)} candidates")

    # Arabic from Wiktionary, 20 titles per request with a delay between requests
    progress_path = DATA / "vocab-ar-progress.json"
    progress: dict[str, str] = {}
    if progress_path.exists():
        progress = json.loads(progress_path.read_text(encoding="utf-8")).get("ar", {})
    for w in words:
        if not w["ar"] and w["word"] in progress:
            w["ar"] = progress[w["word"]]

    def fetch(titles: list[str]) -> dict[str, str]:
        api = ("https://en.wiktionary.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles="
               + urllib.parse.quote("|".join(titles)))
        for attempt in (1, 2):
            raw = subprocess.run(["curl", "-s", "-L", "--max-time", "40", "-H",
                                  "User-Agent: english-practice-app/1.0 (personal study project; contact: local)",
                                  api], capture_output=True, text=True).stdout
            if "too many requests" in raw.lower() or not raw.strip().startswith("{"):
                time.sleep(20 * attempt)
                continue
            try:
                return json.loads(raw)["query"]["pages"]
            except Exception:
                time.sleep(10)
        return {}

    def absorb(pages: dict, titles: list[str]) -> int:
        got = 0
        for page in pages.values():
            title = page.get("title", "").lower()
            try:
                wt = page["revisions"][0]["slots"]["main"]["*"]
            except Exception:
                continue
            m = re.search(r"\{\{t\+?\|ar\|([^|}]+)", wt)
            if not m:
                continue
            ar = HARAKAT.sub("", m.group(1)).strip()
            if ar and not re.search(r"[A-Za-z]", ar):
                progress[title] = ar
                got += 1
        return got

    need = [w["word"] for w in words if not w["ar"]]
    found = 0
    for i in range(0, len(need), 50):
        chunk = need[i:i + 50]
        pages = fetch(chunk)
        found += absorb(pages, chunk)
        progress_path.write_text(json.dumps({"ar": progress}, ensure_ascii=False), encoding="utf-8")
        time.sleep(3)
    for w in words:
        if not w["ar"] and w["word"] in progress:
            w["ar"] = progress[w["word"]]
    print(f"arabic: {sum(1 for w in words if w['ar'])} of {len(words)} (this run fetched {found})")

    pending = [w for w in words if not w["ar"]]
    (DATA / "pending-vocab.json").write_text(
        json.dumps({"words": pending}, ensure_ascii=False, indent=1), encoding="utf-8")
    words = [w for w in words if w["ar"]]
    out_path = DATA / "vocab-new.json"  # scratch: build.py must not pick this up, delete it after --from-progress
    out_path.write_text(json.dumps({"words": words}, ensure_ascii=False, indent=1), encoding="utf-8")
    by_level = Counter(w["level"] for w in words)
    print(f"wrote {out_path.name}: {len(words)} words {dict(by_level)}")


if __name__ == "__main__":
    main()
