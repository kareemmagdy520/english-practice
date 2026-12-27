#!/usr/bin/env python3
"""Fetch Simple English Wikipedia articles for a curated list of everyday topics.

Curated topics give the library real variety (food, animals, places, science, work)
instead of the alphabetical stubs an allpages walk hits. The cursor in
sources/wiki_topics_cursor.json means each run continues where the last one stopped.
"""
from __future__ import annotations
import argparse, json, re, subprocess, time, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "sources" / "raw"
SRC = ROOT / "sources"
API = "https://simple.wikipedia.org/w/api.php"
UA = "english-practice-app/1.0 (personal study project)"

TOPICS = """Banana Apple Orange Bread Milk Water Rain Snow Sun Moon Earth Mars Jupiter Saturn Ocean Desert
Forest Mountain River Nile Pyramid Egypt Cairo France Germany Japan China India Brazil Canada Australia
Football Basketball Tennis Swimming Cycling Boxing Chess Music Guitar Piano Painting Cinema Theatre Cheese
Rice Tea Coffee Sugar Salt Honey Potato Tomato Onion Chicken Fish Sheep Cow Horse Cat Dog Elephant Lion
Tiger Monkey Whale Shark Eagle Butterfly Bee Ant Spider Tree Flower Rose Grass Mushroom Doctor Nurse
Teacher Student School University Library Museum Hospital Bank Money Tax Insurance Law Police Court
Prison Army War Peace Election Government President King Queen Parliament Constitution Democracy
Electricity Magnet Gravity Light Sound Heat Energy Petroleum Coal Iron Gold Silver Copper Glass Paper
Plastic Wood Cement Engine Train Bus Car Bicycle Aeroplane Ship Rocket Satellite Internet Computer
Telephone Television Radio Camera Newspaper Book Poetry Novel Language Mathematics Algebra Geometry
Physics Chemistry Biology Medicine Vaccine Virus Bacteria Heart Brain Blood Bone Skin Sleep Dream Memory
Emotion Happiness Fear Anger Friendship Family Marriage Child Birthday Christmas Ramadan Holiday
Tourism Hotel Restaurant Cooking Weather Climate Pollution Recycling Farm Wheat Cotton Factory Market
Shop Company Interview Job Salary Meeting Email Software Website Password Security Privacy
Photography Footballer Cricket Rugby Golf Running Yoga Dancing Singing Orchestra Violin Drum Flute
Painting Sculpture Architecture Bridge Road Railway Airport Harbour Port Tunnel Dam Windmill
Solar energy Nuclear power Hydroelectricity Telescope Microscope Laboratory Experiment Atom Molecule
Cell DNA Evolution Species Ecosystem Rainforest Savanna Tundra Glacier Volcano Earthquake Flood Drought
Storm Hurricane Tornado Monsoon Season Spring Summer Autumn Winter Temperature Thermometer
Ancient Egypt Roman Empire Greece Middle Ages Renaissance Industrial Revolution World War I
World War II Cold War United Nations European Union Africa Asia Europe North America South America
Antarctica Pacific Ocean Atlantic Ocean Mediterranean Sea Red Sea Sahara Amazon River Himalayas
Nile River Sahara Desert Mount Everest London Paris New York City Tokyo Beijing Moscow Istanbul
Alexandria Giza Luxor Aswan Suez Canal Abu Simbel""".split()

def get(params: dict) -> dict:
    url = API + "?" + urllib.parse.urlencode(params)
    for attempt in (1, 2):
        raw = subprocess.run(["curl", "-s", "-L", "--max-time", "30", "-H", f"User-Agent: {UA}", url],
                             capture_output=True, text=True).stdout
        if raw.strip().startswith("{"):
            try:
                return json.loads(raw)
            except Exception:
                pass
        time.sleep(8)
    return {}

def slug(t: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")[:60]

def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-add", type=int, default=45)
    args = ap.parse_args()
    cur_path = SRC / "wiki_topics_cursor.json"
    state = json.loads(cur_path.read_text(encoding="utf-8")) if cur_path.exists() else {"i": 0}
    i = state.get("i", 0)
    added = 0
    while i < len(TOPICS) and added < args.max_add:
        title = TOPICS[i]
        i += 1
        path = RAW / f"wiki-{slug(title)}.txt"
        if path.exists():
            continue
        d = get({"action": "query", "prop": "extracts", "explaintext": "1", "exlimit": "1",
                 "titles": title, "format": "json", "formatversion": "2", "redirects": "1"})
        for page in (d.get("query") or {}).get("pages", []):
            text = (page.get("extract") or "").strip()
            if len(text.split()) < 150:
                continue
            path.write_text(text, encoding="utf-8")
            added += 1
            print(f"+ {title} ({len(text.split())} words)", flush=True)
        time.sleep(1.8)
    cur_path.write_text(json.dumps({"i": i}), encoding="utf-8")
    total = len(list(RAW.glob("wiki-*.txt")))
    print(f"added {added}, cursor {i}/{len(TOPICS)}, {total} wiki files on disk")

if __name__ == "__main__":
    main()
