#!/usr/bin/env python3
"""Generate everyday-English activities from modern open sources.

Sources
  Simple English Wikipedia dump  -> reading + listening passages (CC BY-SA 4.0)
  Tatoeba English sentences      -> speaking prompts and chunk practice (CC BY 2.0 FR)
  Project Gutenberg              -> a capped literary share of reading/listening (public domain)

Dedup is global across the whole run: no passage may reuse more than a quarter of
another passage's sentences, and no question may repeat across the whole library.
"""
from __future__ import annotations
import argparse, json, random, re, sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import real_content as rc  # noqa: E402  (shared cleaners, level estimator, question makers)
import templates as tpl  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "sources"
DATA = ROOT / "pipeline" / "data"
RAW = SRC / "raw"

WIKI_LICENSE = ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/")
TATOEBA_LICENSE = ("CC BY 2.0 FR", "https://creativecommons.org/licenses/by/2.0/fr/")
PG_LICENSE = ("public domain (US)", "https://www.gutenberg.org/policy/license.html")

BAD = re.compile(r"\b(fuck|shit|bitch|damn|sex|nigg|porn|kill yourself)\b", re.I)


def ok_question(q: dict) -> bool:
    if q.get("type") != "mcq":
        return True
    opts = q.get("options") or []
    if len({o.strip().lower() for o in opts}) < len(opts):
        return False
    quoted = q.get("q", "").split("\u201c")[-1].strip("\u201d")
    if len(quoted.split()) < 8:
        return False
    if quoted.startswith(("\"", "'", "\u201c", "___")) or '." "' in quoted or ".' '" in quoted:
        return False
    return True


def norm_sent(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]+", "", s.lower()).strip()


TOPIC_WORDS = {
    "Food": "food bread milk cheese rice sugar salt honey potato tomato onion fruit apple banana cooking recipe tea coffee restaurant kitchen".split(),
    "Animals": "animal cat dog horse cow sheep bird fish insect bee ant spider whale shark lion tiger elephant monkey tree flower plant".split(),
    "Places": "city town country river mountain ocean sea island desert forest park road street village capital".split(),
    "Science": "science physics chemistry biology atom molecule cell energy electricity magnet gravity light sound heat space planet star sun moon earth".split(),
    "Health": "health medicine hospital doctor nurse disease virus vaccine blood heart brain sleep skin body".split(),
    "Work": "work job company money bank tax law police court business market shop factory salary".split(),
    "Sport": "football basketball tennis swimming cycling boxing chess sport game team player race".split(),
    "Technology": "computer internet telephone television radio software website email camera engine train car bus aeroplane ship rocket".split(),
    "History": "war king queen empire history ancient revolution president government parliament election".split(),
    "Culture": "music art painting film cinema theatre book novel poetry language religion holiday festival dance".split(),
}


def topic_of(title: str) -> str:
    low = " " + title.lower() + " "
    for topic, words in TOPIC_WORDS.items():
        if any(f" {w} " in low or low.startswith(f" {w}") or f"{w}s " in low for w in words):
            return topic
    return "General"


def title_score(title: str, freq) -> int:
    words = title.split()
    low = title.lower()
    score = 0
    if freq.rank.get(low, 99999) <= 3000:
        score += 4
    elif freq.rank.get(words[0].lower(), 99999) <= 3000:
        score += 2
    if len(words) <= 2:
        score += 2
    if any(ch.isdigit() for ch in title):
        score -= 4
    if len(words) >= 3 and sum(1 for w in words if w[:1].isupper()) >= 3:
        score -= 3          # person names and titles
    if re.search(r"\b(born|died|\d{4})\b", title):
        score -= 3
    return score


def wiki_sources(limit: int, freq=None) -> list[dict]:
    path = SRC / "simplewiki.jsonl"
    out = []
    with path.open(encoding="utf-8") as fh:
        for line in fh:
            if len(out) >= limit:
                break
            d = json.loads(line)
            title = d["title"]
            out.append({
                "id": "wiki:" + title,
                "title": title,
                "author": "Simple English Wikipedia contributors",
                "url": "https://simple.wikipedia.org/wiki/" + title.replace(" ", "_"),
                "license": WIKI_LICENSE[0],
                "license_url": WIKI_LICENSE[1],
                "topic": topic_of(title),
                "text": d["text"],
                "attribution": f"{title} · Simple English Wikipedia contributors · {WIKI_LICENSE[0]}",
            })
    return out


def book_sources() -> list[dict]:
    man = json.loads((SRC / "MANIFEST.json").read_text(encoding="utf-8"))["sources"]
    out = []
    for s in man:
        if s["kind"] != "gutenberg":
            continue
        raw = (ROOT / s["file"]).read_text(encoding="utf-8", errors="ignore")
        out.append({**s, "text": rc.clean_gutenberg(raw),
                    "attribution": f"{s['title']} · {s['author']} · {s['license']}"})
    return out


def passages_from(sources: list[dict], freq, limit: int,
                  sizes=(("A2", 90), ("A2", 120), ("B1", 185), ("B2", 245))) -> list[dict]:
    out = []
    part: Counter = Counter()
    for src in sources:
        for band, size in sizes:
            for seg in rc.segment(src["text"], size):
                if rc.passage_level(seg, freq) != band:
                    continue
                wc = len(rc.words_of(seg))
                lo = 0.85 if size == 90 else 0.7
                if not (size * lo <= wc <= size * 1.35):
                    continue
                if len(set(rc.words_of(seg))) / max(1, wc) < 0.45:
                    continue
                part[src["id"]] += 1
                out.append({"text": seg, "level": band, "source": src, "words": wc,
                            "title": f"{src['title']} — part {part[src['id']]}"})
                if len(out) >= limit:
                    return out
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--reading", type=int, default=3000)
    ap.add_argument("--listening", type=int, default=2000)
    ap.add_argument("--speaking", type=int, default=1200)
    ap.add_argument("--writing", type=int, default=600)
    ap.add_argument("--articles", type=int, default=20000)
    ap.add_argument("--seed", type=int, default=21)
    args = ap.parse_args()
    random.seed(args.seed)
    freq = rc.Freq(RAW / "freq-10000.txt")

    wiki = wiki_sources(args.articles, freq)
    books = book_sources()
    if freq is not None:
        wiki.sort(key=lambda a: -title_score(a["title"], freq))
    random.shuffle(wiki[: max(1, len(wiki) // 4)])
    wiki = wiki[: max(1, len(wiki) // 2)] + wiki[max(1, len(wiki) // 2):]
    random.shuffle(books)
    print(f"sources: {len(wiki)} wiki articles, {len(books)} books", flush=True)

    total_passages = args.reading + args.listening
    wiki_quota = int(total_passages * 0.8)
    pool = passages_from(wiki, freq, wiki_quota)
    print("wiki passages:", len(pool), dict(Counter(p["level"] for p in pool)), flush=True)
    pool += passages_from(books, freq, total_passages - len(pool))
    print("pool:", len(pool), dict(Counter(p["level"] for p in pool)), flush=True)
    random.shuffle(pool)

    used_sent: set[str] = set()
    used_q: set[str] = set()
    chosen: list[dict] = []

    def qkey(q) -> str:
        return "|".join([q.get("type", ""), q.get("q", ""), "~".join(q.get("options") or []), str(q.get("answer"))])

    for p in pool:
        if len(chosen) >= total_passages:
            break
        sents = [norm_sent(s) for s in rc.sentences(p["text"])]
        sents = [s for s in sents if len(s.split()) >= 4]
        if not sents:
            continue
        reuse = sum(1 for s in sents if s in used_sent) / len(sents)
        if reuse > 0.25:
            continue
        qs = [q for q in rc.make_questions(p["text"]) if qkey(q) not in used_q and ok_question(q)]
        if len([q for q in qs if q["type"] in ("mcq", "tf")]) < 4:
            continue
        for q in qs:
            used_q.add(qkey(q))
        used_sent.update(sents)
        p["questions"] = qs
        chosen.append(p)
    print("chosen:", len(chosen), dict(Counter(p["level"] for p in chosen)), flush=True)

    reading, listening = [], []
    counters: Counter = Counter()
    src_count: Counter = Counter()
    lq_level: Counter = Counter()
    lq_quota = {"A2": int(args.listening * 0.42), "B1": int(args.listening * 0.33), "B2": int(args.listening * 0.25)}
    for p in chosen:
        lv = p["level"]
        src = p["source"]
        src_count[src["id"]] += 1
        gloss = []
        for w in sorted({w.lower() for w in rc.words_of(p["text"])}):
            b = BANK.get(w)
            if b and len(gloss) < 6:
                gloss.append({"w": b["word"], "ar": b["ar"], "def": b["def"]})
        attribution = f"{src['title']} · {src['author']} · {src['license']}"
        counters["r" + lv] += 1
        rid = f"mr_{lv.lower()}_{counters['r' + lv]:04d}"
        reading.append({
            "id": rid,
            "level": lv, "topic": src.get("topic", "General"),
            "title": f"{p['title']} · {rid[-4:]}",
            "minutes": max(2, round(p["words"] / 70)),
            "text": p["text"], "glossary": gloss, "questions": p["questions"][:5],
            "source": {"title": src["title"], "author": src["author"], "url": src["url"],
                       "license": src["license"], "license_url": src["license_url"],
                       "attribution": attribution},
        })
        if lq_level[lv] < lq_quota.get(lv, 0) and p["words"] <= 320:
            lq = [q for q in p["questions"] if q["type"] == "tf"][:3]
            lq += [q for q in p["questions"] if q["type"] == "mcq" and q["q"].startswith("Which of these")][:1]
            if len(lq) < 4:
                lq += [q for q in p["questions"] if q["type"] == "mcq" and q["q"].startswith("Choose the word")][:1]
            if len(lq) >= 4:
                lq_level[lv] += 1
                counters["l" + lv] += 1
                listening.append({
                    "id": f"ml_{lv.lower()}_{counters['l' + lv]:04d}",
                    "level": lv, "topic": src.get("topic", "General"),
                    "title": p["title"],
                    "minutes": max(2, round(p["words"] / 110)),
                    "script": p["text"],
                    "lines": [{"who": "Narrator", "text": s.strip()} for s in rc.sentences(p["text"])],
                    "questions": lq,
                    "source": {"title": src["title"], "author": src["author"], "url": src["url"],
                               "license": src["license"], "license_url": src["license_url"],
                               "attribution": attribution},
                })
    print(f"reading {len(reading)} listening {len(listening)}", flush=True)

    # ---- speaking: template tasks over the chosen texts, Tatoeba questions, chunk prompts
    by_level: dict[str, list[dict]] = {}
    for p in chosen:
        by_level.setdefault(p["level"], []).append(p)

    speaking, writing = [], []
    scount: Counter = Counter()
    per_level_speak = max(1, args.speaking // 6)
    for lv in ("A2", "B1", "B2"):
        pool_lv = by_level.get(lv) or []
        if not pool_lv:
            continue
        made_lv = 0
        for ti, (tid, title, prompt, ar, secs) in enumerate(tpl.SPEAKING):
            for k in range(max(1, per_level_speak // len(tpl.SPEAKING) + 1)):
                if made_lv >= per_level_speak or len(speaking) >= args.speaking:
                    break
                made_lv += 1
                p = pool_lv[(ti * 11 + k * 17) % len(pool_lv)]
                src = p["source"]
                scount[lv] += 1
                speaking.append({
                    "id": f"ms_{lv.lower()}_{scount[lv]:04d}", "level": lv, "topic": src.get("topic", "General"),
                    "mode": tpl.SMODE.get(tid, "monologue"),
                    "title": f"{title} ({lv}) · {p['title'][:40]} · {scount[lv]}",
                    "prompt": f"{prompt} Text: \"{p['title']}\".",
                    "ar": ar, "seconds": max(30, min(240, secs)),
                    "hints": ["Start with a sentence that names the topic", "Use three words from the text",
                              "Finish with a closing sentence"],
                    "source": {"title": src["title"], "author": src["author"], "url": src["url"],
                               "license": src["license"], "license_url": src["license_url"],
                               "attribution": src["attribution"]},
                })
    for ti, (tid, title, prompt, ar, words) in enumerate(tpl.WRITING):
        for k in range(max(1, args.writing // len(tpl.WRITING))):
            if len(writing) >= args.writing:
                break
            lv = ("A2", "B1", "B2")[k % 3]
            pool_lv = by_level.get(lv) or []
            if not pool_lv:
                continue
            p = pool_lv[(ti * 13 + k * 7) % len(pool_lv)]
            src = p["source"]
            scount["w" + lv] += 1
            writing.append({
                "id": f"mw_{lv.lower()}_{scount['w' + lv]:04d}", "level": lv, "topic": src.get("topic", "General"),
                "type": tpl.WTYPE.get(tid, "paragraph"),
                "title": f"{title} ({lv}) · {p['title'][:40]} · {scount['w' + lv]}",
                "prompt": f"{prompt} Text: \"{p['title']}\".",
                "ar": ar, "minutes": max(5, words // 12), "minWords": words, "maxWords": words + 60,
                "checklist": ["Answer every part of the task", "Use at least three words from the text",
                              "Check past tenses and articles", "Read it once aloud"],
                "source": {"title": src["title"], "author": src["author"], "url": src["url"],
                           "license": src["license"], "license_url": src["license_url"],
                           "attribution": src["attribution"]},
            })

    # Tatoeba: real everyday questions and chunk prompts
    tatoeba = [json.loads(l) for _, l in zip(range(400000), (SRC / "tatoeba-eng.jsonl").open(encoding="utf-8"))]
    seen_t: set[str] = set()
    add = 0
    tquota = {"A2": int(args.speaking * 0.12), "B1": int(args.speaking * 0.12), "B2": int(args.speaking * 0.12)}
    tgot = {"A2": 0, "B1": 0, "B2": 0}
    for row in tatoeba:
        if add >= args.speaking // 2:
            break
        t = row["text"].strip()
        if not t.endswith("?") or BAD.search(t) or len(t.split()) < 5 or len(t.split()) > 18:
            continue
        key = t.lower()
        if key in seen_t:
            continue
        seen_t.add(key)
        add += 1
        lv = "A2" if len(t.split()) <= 9 else ("B1" if len(t.split()) <= 13 else "B2")
        if tgot[lv] >= tquota[lv]:
            continue
        tgot[lv] += 1
        scount["t" + lv] += 1
        speaking.append({
            "id": f"ms_{lv.lower()}_q{scount['t' + lv]:04d}", "level": lv, "topic": "Everyday",
            "mode": "roleplay",
            "title": f"Answer: \"{t[:40]}\" ({lv} {scount['t' + lv]:04d})",
            "prompt": f"Someone asks you: \"{t}\" Answer out loud for 20-30 seconds, then say it again with one more detail.",
            "ar": "حد بيسألك السؤال ده. جاوب بصوت عالي ٢٠-٣٠ ثانية، وبعدين قوله تاني وتزيد تفصيلة.",
            "seconds": 40,
            "hints": ["Answer the question directly first", "Add one reason or detail", "Use a full sentence, not one word"],
            "source": {"title": "Tatoeba sentence", "author": "Tatoeba contributors", "url": f"https://tatoeba.org/en/sentences/show/{row['id']}",
                       "license": TATOEBA_LICENSE[0], "license_url": TATOEBA_LICENSE[1],
                       "attribution": f"Tatoeba · Tatoeba contributors · {TATOEBA_LICENSE[0]}"},
        })

    DATA.joinpath("reading-modern.json").write_text(json.dumps({"passages": reading}, ensure_ascii=False), encoding="utf-8")
    DATA.joinpath("listening-modern.json").write_text(json.dumps({"scripts": listening}, ensure_ascii=False), encoding="utf-8")
    DATA.joinpath("speaking-modern.json").write_text(json.dumps({"prompts": speaking}, ensure_ascii=False), encoding="utf-8")
    DATA.joinpath("writing-modern.json").write_text(json.dumps({"prompts": writing}, ensure_ascii=False), encoding="utf-8")
    print(f"wrote reading {len(reading)}, listening {len(listening)}, speaking {len(speaking)}, writing {len(writing)}")


BANK: dict[str, dict] = {}


def load_bank() -> None:
    for path in sorted(DATA.glob("vocab-*.json")):
        if path.name == "vocab-new.json":
            continue
        for w in json.loads(path.read_text(encoding="utf-8")).get("words", []):
            if (w.get("ar") or "").strip():
                BANK.setdefault(w["word"].lower(), w)


if __name__ == "__main__":
    load_bank()
    main()
