#!/usr/bin/env python3
"""Build practice activities from real, legally reusable texts.

Sources (all recorded in sources/MANIFEST.json with licence and URL):
  * Project Gutenberg  — public domain books, licence: public domain in the US
  * Simple English Wikipedia — CC BY-SA 4.0, attribution kept per passage

What it produces, per passage, using only the passage's own sentences:
  * reading activity: the text, a glossary from the curated bank, and 4-5
    questions (cloze completion, controlled true/false, sentence order)
  * listening activity: the same text as a narrator script with 3 questions
  * writing and speaking tasks generated from templates around the passage
  * vocabulary candidates with a CEFR band from an open frequency list

Nothing here invents opinion or inference questions: every question is built
from a sentence that exists in the text, and the answer is checkable against it.

    python3 pipeline/real_content.py --fetch        # download sources (needs network)
    python3 pipeline/real_content.py --build 300    # generate the batch
    python3 pipeline/build.py                       # validate + emit content/

Generated batches are written to pipeline/data/real-*.json and are picked up by
build.py like any other batch file.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import random
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "sources"
RAW = SRC / "raw"
DATA = ROOT / "pipeline" / "data"
UA = "english-practice-app/1.0 (personal study project; contact: owner)"

GUTENBERG = [
    {"id": "pg11339", "title": "Aesop's Fables", "author": "Aesop (trans. V. S. Vernon Jones)",
     "url": "https://www.gutenberg.org/cache/epub/11339/pg11339.txt", "license": "public domain (US)",
     "license_url": "https://www.gutenberg.org/policy/license.html", "topic": "Culture"},
    {"id": "pg902", "title": "The Happy Prince and Other Tales", "author": "Oscar Wilde",
     "url": "https://www.gutenberg.org/cache/epub/902/pg902.txt", "license": "public domain (US)",
     "license_url": "https://www.gutenberg.org/policy/license.html", "topic": "Culture"},
    {"id": "pg11", "title": "Alice's Adventures in Wonderland", "author": "Lewis Carroll",
     "url": "https://www.gutenberg.org/cache/epub/11/pg11.txt", "license": "public domain (US)",
     "license_url": "https://www.gutenberg.org/policy/license.html", "topic": "Culture"},
    {"id": "pg2591", "title": "Grimms' Fairy Tales", "author": "Jacob and Wilhelm Grimm",
     "url": "https://www.gutenberg.org/cache/epub/2591/pg2591.txt", "license": "public domain (US)",
     "license_url": "https://www.gutenberg.org/policy/license.html", "topic": "Culture"},
]
WIKI_TITLES = ["Water", "Cairo", "Football", "Coffee", "Cat", "Egypt", "Law",
               "Salt", "Sugar", "Milk", "Rice", "Horse", "Dog", "Bird", "Tree", "Flower", "Mountain",
               "Desert", "Nile", "Pyramid", "Bus", "Car", "Ship", "Hospital", "Teacher", "Student",
               "Bank", "Television", "Radio", "Computer", "Winter", "Summer", "Music", "Bread", "Rain"]
FREQ_URL = "https://raw.githubusercontent.com/first20hours/google-10000-english/master/google-10000-english.txt"

ABBREV = {"mr", "mrs", "ms", "dr", "st", "prof", "no", "vs", "etc", "e.g", "i.e", "jr", "sr"}
STOP = set("""a an the and or but if because so that than then when while of to in on at by for with from as is are was were be been being
it its this these those he she they them his her their we you i my your our not no do does did have has had will would can could shall should may might
there here what which who whom whose how why where all any some more most other into over under about after before between during through up down out off again
very too also just only own same such both each few many much one two three first last""".split())


# --------------------------------------------------------------------- fetching
def fetch() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    manifest = []
    for book in GUTENBERG:
        path = RAW / f"{book['id']}.txt"
        if not path.exists():
            subprocess.run(["curl", "-s", "-L", "--max-time", "60", "-o", str(path), book["url"]], check=True)
        manifest.append({**book, "file": str(path.relative_to(ROOT)), "kind": "gutenberg",
                         "sha256": hashlib.sha256(path.read_bytes()).hexdigest()[:16]})
    for title in WIKI_TITLES:
        path = RAW / f"wiki-{title.lower()}.txt"
        if not path.exists():
            api = ("https://simple.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&format=json&titles="
                   + title)
            out = subprocess.run(["curl", "-s", "-L", "--max-time", "30", "-H", f"User-Agent: {UA}", api],
                                 capture_output=True, text=True).stdout
            try:
                page = list(json.loads(out)["query"]["pages"].values())[0]
                text = page.get("extract", "")
            except Exception:
                text = ""
            path.write_text(text, encoding="utf-8")
        manifest.append({"id": f"wiki-{title.lower()}", "title": title, "author": "Simple English Wikipedia contributors",
                         "url": f"https://simple.wikipedia.org/wiki/{title}", "license": "CC BY-SA 4.0",
                         "license_url": "https://creativecommons.org/licenses/by-sa/4.0/", "kind": "simplewiki",
                         "topic": "Knowledge", "file": str(path.relative_to(ROOT)),
                         "sha256": hashlib.sha256(path.read_bytes()).hexdigest()[:16]})
    freq = RAW / "freq-10000.txt"
    if not freq.exists():
        subprocess.run(["curl", "-s", "-L", "--max-time", "60", "-o", str(freq), FREQ_URL], check=True)
    manifest.append({"id": "freq-google-10000", "title": "Google 10,000 English word frequency list",
                     "author": "Google Web Trillion Word Corpus (compiled by first20hours)",
                     "url": FREQ_URL, "license": "public data (frequency counts only)",
                     "license_url": "https://github.com/first20hours/google-10000-english",
                     "kind": "frequency", "topic": "Reference", "file": str(freq.relative_to(ROOT)),
                     "sha256": hashlib.sha256(freq.read_bytes()).hexdigest()[:16]})
    (SRC / "MANIFEST.json").write_text(json.dumps({"sources": manifest}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"fetched {len(manifest)} sources into sources/raw/")


# --------------------------------------------------------------------- cleaning
def clean_gutenberg(text: str) -> str:
    text = text.replace("\r\n", "\n")
    start = re.search(r"\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG.*?\*\*\*", text)
    end = re.search(r"\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG", text)
    if start:
        text = text[start.end():]
    if end:
        text = text[:end.start()]
    lines = []
    for line in text.split("\n"):
        s = line.strip()
        if not s:
            lines.append("")
            continue
        if re.fullmatch(r"[\[\(]?(Illustration|Transcriber|Produced by|Page|Chapter)?[^\w]*[\]\)]?", s, re.I):
            continue
        if len(s) < 4:
            continue
        lines.append(s)
    text = "\n".join(lines)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text


def clean_wiki(text: str) -> str:
    text = text.replace("\r\n", "\n")
    text = re.sub(r"^==+.*?==+$", "", text, flags=re.M)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def sentences(text: str) -> list[str]:
    text = re.sub(r"\s+", " ", text)
    text = text.replace("“", '"').replace("”", '"').replace("’", "'").replace("‘", "'")
    text = text.replace("—", " - ").replace("–", " - ")
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z\"'])", text)
    out = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if p.split()[0].lower().strip(".,") in ABBREV:
            if out:
                out[-1] = out[-1] + " " + p
                continue
        out.append(p)
    return [s for s in out if 4 <= len(s.split()) <= 45]


# ----------------------------------------------------------------- level model
class Freq:
    def __init__(self, path: Path):
        self.rank = {}
        for i, line in enumerate(path.read_text(encoding="utf-8").splitlines()):
            w = line.strip().lower()
            if w and w not in self.rank:
                self.rank[w] = i + 1

    def band(self, word: str) -> str:
        r = self.rank.get(word.lower(), 12000)
        if r <= 600:
            return "A1"
        if r <= 1500:
            return "A2"
        if r <= 3000:
            return "B1"
        if r <= 6000:
            return "B2"
        return "C1"


def words_of(text: str) -> list[str]:
    return re.findall(r"[A-Za-z']+", text)


def passage_level(text: str, freq: Freq) -> str:
    toks = [w.lower() for w in words_of(text)]
    if not toks:
        return "C1"
    n = len(toks)
    cov = sum(1 for w in toks if freq.rank.get(w, 12000) <= 2000) / n
    rare = sum(1 for w in toks if freq.rank.get(w, 12000) > 5000) / n
    ttr = len(set(toks)) / n
    sents = sentences(text)
    msl = sum(len(s.split()) for s in sents) / max(1, len(sents))
    complex_share = sum(1 for s in sents if len(re.findall(r"[,;:]|\b(which|that|although|while|whereas|because)\b", s)) > 0) / max(1, len(sents))
    if cov >= 0.76 and msl <= 17 and complex_share <= 0.6 and rare <= 0.30:
        return "A2"
    if cov >= 0.69 and msl <= 24 and complex_share <= 0.8 and rare <= 0.40:
        return "B1"
    if cov >= 0.60:
        return "B2"
    return "C1"


# ---------------------------------------------------------------- question gen
def is_proper(word: str) -> bool:
    return word[:1].isupper()


def content_words(sentence: str) -> list[str]:
    out = []
    for w in re.findall(r"[A-Za-z']+", sentence):
        lw = w.lower()
        if lw in STOP or len(lw) < 4 or lw.endswith("'s"):
            continue
        if is_proper(w):
            continue
        out.append(w)
    return out


def cloze(sentence: str, passage_words: list[str]) -> dict | None:
    cands = [w for w in content_words(sentence) if sentence.count(w) == 1]
    if not cands:
        return None
    target = random.choice(cands)
    toks = sentence.split()
    pos = [i for i, t in enumerate(toks) if t.strip(".,;:!?\"'\u201c\u201d").lower() == target.lower()]
    if not pos or min(pos) < 3 or len(target) < 4:
        return None
    pool = [w for w in passage_words if w.lower() != target.lower() and w.lower() not in STOP
            and abs(len(w) - len(target)) <= 3 and w.lower()[0] != target.lower()[0]
            and w.lower() not in sentence.lower()]
    pool = sorted(set(pool))
    if len(pool) < 3:
        return None
    distractors = random.sample(pool, 3)
    options = [target] + distractors
    random.shuffle(options)
    blanked = re.sub(rf"\b{re.escape(target)}\b", "___", sentence, count=1)
    return {"type": "mcq", "q": f"Choose the word that completes this sentence from the text: “{blanked}”",
            "options": options, "answer": options.index(target),
            "explain": f"The text says: “{sentence}”"}


def tf_item(sentence: str, passage: str, all_sentences: list[str]) -> dict | None:
    """A true statement, or a false one built by one controlled change."""
    kinds = []
    if re.search(r"\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|hundred|thousand)\b", sentence, re.I):
        kinds.append("number")
    props = [w for w in re.findall(r"\b[A-Z][a-z]{2,}\b", passage) if w.lower() not in STOP]
    if len(set(props)) >= 2:
        kinds.append("name")
    if re.search(r"\b(he|she)\b", sentence):
        kinds.append("pronoun")
    if not kinds:
        if random.random() < 0.5:
            return {"type": "tf", "q": sentence, "answer": True, "explain": "This sentence appears in the text."}
        return None
    kind = random.choice(kinds)
    if kind == "number":
        m = re.search(r"\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|hundred|thousand)\b", sentence, re.I)
        num = m.group(0)
        swap = {"one": "two", "two": "three", "three": "four", "four": "five", "five": "six", "six": "seven",
                "seven": "eight", "eight": "nine", "nine": "ten", "ten": "twenty", "twelve": "twenty",
                "twenty": "thirty", "hundred": "thousand", "thousand": "hundred"}.get(num.lower())
        if not swap:
            return None
        statement = sentence[:m.start()] + swap + sentence[m.end():]
        return {"type": "tf", "q": statement, "answer": False,
                "explain": f"The text says “{num}”, not “{swap}”."}
    if kind == "name":
        names = [w for w in re.findall(r"\b[A-Z][a-z]{2,}\b", passage) if w.lower() not in STOP]
        names = [n for n in names if n.lower() not in sentence.lower()]
        if not names:
            return None
        orig = re.search(r"\b[A-Z][a-z]{2,}\b", sentence)
        if not orig:
            return None
        statement = sentence[:orig.start()] + random.choice(names) + sentence[orig.end():]
        return {"type": "tf", "q": statement, "answer": False,
                "explain": f"The text names “{orig.group(0)}”, not “{statement.split()[0]}”."}
    # pronoun swap
    m = re.search(r"\b(he|she)\b", sentence)
    other = "she" if m.group(0).lower() == "he" else "he"
    statement = sentence[:m.start()] + other + sentence[m.end():]
    return {"type": "tf", "q": statement, "answer": False,
            "explain": f"The text says “{m.group(0)}”, not “{other}”."}


def order_item(sents: list[str]) -> dict | None:
    usable = [s for s in sents if 6 <= len(s.split()) <= 16]
    if len(usable) < 4:
        return None
    idx = sorted(random.sample(range(len(usable)), 4))
    picked = [(i, usable[i]) for i in idx]
    options = [s for _, s in picked]
    first = min(picked, key=lambda x: x[0])[1]
    random.shuffle(options)
    return {"type": "mcq", "q": "Which of these sentences comes first in the text?",
            "options": options, "answer": options.index(first),
            "explain": "It appears earliest in the passage."}


def completion_item(sentence: str) -> dict | None:
    if len(sentence.split()) < 8:
        return None
    cands = [w for w in content_words(sentence) if sentence.count(w) == 1 and len(w) >= 5]
    if not cands:
        return None
    target = random.choice(cands)
    toks = sentence.split()
    pos = [i for i, t in enumerate(toks) if t.strip(".,;:!?\"'\u201c\u201d").lower() == target.lower()]
    if not pos or min(pos) < 3 or len(target) < 4:
        return None
    blanked = re.sub(rf"\b{re.escape(target)}\b", "___", sentence, count=1)
    return {"type": "short", "q": f"Complete the sentence from the text: “{blanked}”",
            "accept": [target.lower()], "model": sentence,
            "explain": f"The missing word is “{target}”."}


def make_questions(text: str) -> list[dict]:
    sents = sentences(text)
    pool_words = [w for s in sents for w in content_words(s)]
    qs, used = [], set()
    for maker in (cloze, cloze, completion_item):
        for s in sents:
            if s in used:
                continue
            q = maker(s, pool_words) if maker is cloze else maker(s)
            if q:
                qs.append(q)
                used.add(s)
                break
    for _ in range(2):
        for s in sents:
            if s in used:
                continue
            q = tf_item(s, text, sents)
            if q:
                qs.append(q)
                used.add(s)
                break
    o = order_item(sents)
    if o:
        qs.append(o)
    return qs


# ------------------------------------------------------------------ generation
def shingles5(text: str) -> set:
    toks = [w.lower() for w in re.findall(r"[A-Za-z']+", text)]
    if len(toks) < 5:
        return set(toks)
    return {" ".join(toks[i:i + 5]) for i in range(len(toks) - 4)}


def jaccard5(a: set, b: set) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def segment(text: str, target: int) -> list[str]:
    sents = sentences(text)
    out, buf, n = [], [], 0
    for s in sents:
        w = len(s.split())
        if w > target:
            continue
        buf.append(s)
        n += w
        if n >= target:
            out.append(" ".join(buf))
            buf, n = [], 0
    return out


def build(target_activities: int, seed: int = 7) -> None:
    random.seed(seed)
    freq = Freq(RAW / "freq-10000.txt")
    manifest = json.loads((SRC / "MANIFEST.json").read_text(encoding="utf-8"))["sources"]
    bank = []
    for path in sorted(DATA.glob("vocab-*.json")):
        for w in json.loads(path.read_text(encoding="utf-8")).get("words", []):
            bank.append(w)
    bank_map = {}
    for w in bank:  # a word without Arabic cannot be glossed in the app, so it does not win the slot
        if not (w.get("ar") or "").strip():
            continue
        bank_map[w["word"].lower()] = w

    passages = []
    for src in manifest:
        if src["kind"] == "frequency":
            continue
        raw = (ROOT / src["file"]).read_text(encoding="utf-8", errors="ignore")
        text = clean_gutenberg(raw) if src["kind"] == "gutenberg" else clean_wiki(raw)
        for band, size in (("A2", 120), ("B1", 185), ("B2", 245)):
            for seg in segment(text, size):
                lv = passage_level(seg, freq)
                if lv != band:
                    continue
                wc = len(words_of(seg))
                if not (size * 0.7 <= wc <= size * 1.35):
                    continue
                if len(set(words_of(seg))) / max(1, wc) < 0.45:
                    continue
                passages.append({"text": seg, "level": band, "source": src, "words": wc})
    random.shuffle(passages)
    print("pool:", dict(Counter(p["level"] for p in passages)))

    # keep the batch balanced across levels, but follow what the corpus can supply
    per_level = {"A2": 0.4, "B1": 0.35, "B2": 0.25}
    reading_target = int(target_activities * 0.5)
    listening_target = int(target_activities * 0.34)
    chosen, seen_text, seen_sigs = [], set(), []
    used_q: set[str] = set()

    def qkey(q) -> str:
        return "|".join([q.get("type", ""), q.get("q", ""), "~".join(q.get("options") or []), str(q.get("answer"))])

    def try_add(p) -> bool:
        key = p["text"][:120].lower()
        if key in seen_text:
            return False
        sig = shingles5(p["text"])
        if any(jaccard5(sig, other) > 0.35 for other in seen_sigs):
            return False
        qs = [q for q in make_questions(p["text"]) if qkey(q) not in used_q]
        if len([q for q in qs if q["type"] in ("mcq", "tf")]) < 3:
            return False
        for q in qs:
            used_q.add(qkey(q))
        seen_text.add(key)
        seen_sigs.append(sig)
        p["questions"] = qs
        chosen.append(p)
        return True

    for lv, share in per_level.items():
        want = int(reading_target * share) + 1
        picked = 0
        for p in passages:
            if p["level"] != lv:
                continue
            if try_add(p):
                picked += 1
                if picked >= want:
                    break

    # top up from every level until the reading target is met
    if len(chosen) < reading_target:
        for p in passages:
            if len(chosen) >= reading_target:
                break
            if any(c is p for c in chosen):
                continue
            try_add(p)

    # reading items
    reading, listening = [], []
    counters = Counter()
    src_count: Counter = Counter()
    lq_by_level: Counter = Counter()
    lq_quota = {"A2": int(listening_target * 0.42), "B1": int(listening_target * 0.33),
                "B2": int(listening_target * 0.25)}
    lq_quota["B2"] = max(lq_quota["B2"], 420)
    for p in chosen:
        lv = p["level"]
        counters[lv] += 1
        n = counters[lv]
        src = p["source"]
        src_count[src["id"]] += 1
        gloss = []
        for w in sorted({w.lower() for w in words_of(p["text"])}):
            if w in bank_map and len(gloss) < 6:
                b = bank_map[w]
                gloss.append({"w": b["word"], "ar": b["ar"], "def": b["def"]})
        attribution = f"{src['title']} · {src['author']} · {src['license']}"
        item = {
            "id": f"rr_{lv.lower()}_{n:03d}",
            "level": lv,
            "topic": src["topic"],
            "title": f"{src['title']} — part {src_count[src['id']]}",
            "minutes": max(2, round(p["words"] / 70)),
            "text": p["text"],
            "glossary": gloss,
            "questions": p["questions"][:5],
            "source": {"title": src["title"], "author": src["author"], "url": src["url"],
                       "license": src["license"], "license_url": src["license_url"],
                       "attribution": attribution},
        }
        reading.append(item)

        if lq_by_level[lv] < lq_quota.get(lv, 0) and p["words"] <= 320:
            lq = [q for q in p["questions"] if q["type"] == "tf"][:3]
            lq += [q for q in p["questions"] if q["type"] == "mcq" and q["q"].startswith("Which of these")][:1]
            if len(lq) < 4:
                lq += [q for q in p["questions"] if q["type"] == "mcq" and q["q"].startswith("Choose the word")][:1]
            if len(lq) >= 4:
                lq_by_level[lv] += 1
                listening.append({
                    "id": f"rl_{lv.lower()}_{len(listening) + 1:03d}",
                    "level": lv,
                    "topic": src["topic"],
                    "title": item["title"],
                    "minutes": max(2, round(p["words"] / 90)),
                    "lines": [{"who": "Narrator", "text": s} for s in sentences(p["text"])],
                    "questions": lq,
                    "glossary": gloss[:3],
                    "source": item["source"],
                })

    # writing and speaking tasks built around the passages
    writing_tpl = [
        ("summary", "Summarise this text in your own words", "Write {n} words summarising the text. Keep the main events in order and do not copy sentences from it.", ["Use your own words", "Keep the order of events", "Do not add new information"]),
        ("paragraph", "What this text made me think about", "Write {n} words about the idea in this text. Say what you think and give one reason from your own life.", ["State one idea from the text", "Give a reason", "Use two words from the glossary"]),
        ("email", "Recommending this text", "Write an email of {n} words to a friend recommending this text. Say what it is about and why they would like it.", ["Greeting and closing", "Say what it is about", "Give one reason to read it"]),
    ]
    speaking_tpl = [
        ("Free talk", "Retell it in one minute", "Retell this text in your own words in about {s} seconds. Keep the main events in order."),
        ("Presentation", "Explain the main idea", "Explain the main idea of this text in {s} seconds, as if you were telling a friend who has not read it."),
        ("Free talk", "What would you do?", "Talk for {s} seconds about what you would have done in the same situation."),
    ]
    writing, speaking = [], []
    for i, p in enumerate(chosen[:60]):
        lv = p["level"]
        t = writing_tpl[i % len(writing_tpl)]
        words = {"A2": (60, 90), "B1": (90, 130), "B2": (130, 180)}[lv]
        writing.append({
            "id": f"rw_{lv.lower()}_{i + 1:03d}", "level": lv, "topic": p["source"]["topic"],
            "type": t[0], "title": f"{t[1]}: {p['text'].split('.')[0][:40].strip()}",
            "prompt": t[2].format(n=f"{words[0]}-{words[1]}"), "minWords": words[0], "maxWords": words[1],
            "checklist": t[3], "source": {"title": p["source"]["title"], "license": p["source"]["license"]},
        })
        st = speaking_tpl[i % len(speaking_tpl)]
        secs = {"A2": 75, "B1": 90, "B2": 120}[lv]
        speaking.append({
            "id": f"rs_{lv.lower()}_{i + 1:03d}", "level": lv, "topic": p["source"]["topic"],
            "mode": st[0], "title": f"{st[1]}: {p['text'].split('.')[0][:40].strip()}",
            "prompt": st[2].format(s=secs), "seconds": secs,
            "hints": ["The text says ...", "First ... then ...", "In my opinion ..."],
            "source": {"title": p["source"]["title"], "license": p["source"]["license"]},
        })

    # vocabulary candidates from the passages, banded by frequency
    counts = Counter()
    for p in chosen:
        for w in words_of(p["text"]):
            lw = w.lower()
            if len(lw) >= 4 and lw not in STOP and lw not in bank_map:
                counts[lw] += 1
    vocab = []
    for word, n in counts.most_common(400):
        if n < 3:
            continue
        band = freq.band(word)
        if band == "A1":
            continue
        example = next((s for p in chosen for s in sentences(p["text"]) if re.search(rf"\b{word}\b", s, re.I)), "")
        vocab.append({"word": word, "pos": "noun", "level": band, "ar": "",
                      "def": "", "example": example[:180], "syn": [], "ant": [], "col": [], "fam": [],
                      "source": "text corpus (definition pending)"})

    def dump(name: str, key: str, rows: list[dict]) -> None:
        path = DATA / name
        path.write_text(json.dumps({key: rows}, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{path.name}: {len(rows)}")

    dump("reading-real.json", "passages", reading)
    dump("listening-real.json", "scripts", listening)
    dump("writing-real.json", "prompts", writing)
    dump("speaking-real.json", "prompts", speaking)
    dump("candidates-vocab.json", "words", vocab)
    total = len(reading) + len(listening) + len(writing) + len(speaking)
    print(f"total activities: {total} (reading {len(reading)}, listening {len(listening)}, "
          f"writing {len(writing)}, speaking {len(speaking)}), vocab candidates {len(vocab)}")
    print("sources used:", sorted({p['source']['title'] for p in chosen}))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--build", type=int, default=0, metavar="N")
    args = ap.parse_args()
    if args.fetch:
        fetch()
    if args.build:
        build(args.build)
    if not args.fetch and not args.build:
        ap.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
