# Practice — English, every day

A single-page English practice app for one person, built to run on a phone
browser and install to the home screen. It works offline after the first visit,
keeps every answer on the device, and never shows a number it did not measure.

Live: https://kareemmagdy520.github.io/english-practice/

## What is in the app

| Skill | What a session does |
| --- | --- |
| Reading | A graded text, a glossary, comprehension questions |
| Listening | A two-voice conversation read by the device voice, then questions |
| Writing | A task (email, report, opinion, letter, story, summary), checked on-device by rules |
| Speaking | A timed prompt, speech-to-text metrics from what was actually said |
| Vocabulary | Spaced review (SM-2) of saved words plus a graded word bank |
| Grammar | Topic drills and mixed drills built from your own misses |

There is also a placement test, a session planner, and a progress page computed
only from recorded attempts.

## Layout

```
index.html            the app (design, router, progress, analytics)
content/              the library the app loads on demand
  index.json          manifest: counts, levels, topics, one row per activity
  reading/<LEVEL>-<topic>.json
  listening/<LEVEL>-<topic>.json
  writing/<LEVEL>-<topic>.json
  speaking/<LEVEL>-<topic>.json
  vocab/<LEVEL>.json  words for one level
  vocab/dict.json     compact word -> meaning map used for tap-to-define
  grammar/<LEVEL>.json
pipeline/             the content line
  build.py            validate the sources and emit content/
  data/*.json         the authored sources (one file per batch)
sw.js                 service worker: shell cache + content cache
```

The app fetches `content/index.json` first and then only the file that holds the
activity you opened. Fetched files are stored in IndexedDB (keyed by the
manifest version) and in the service worker cache, so the library keeps working
offline and updates when the version changes. Library size is therefore not a
loading cost: only the manifest is paid up front.

## Adding content

1. Write a new batch file in `pipeline/data/`, for example
   `pipeline/data/reading-b3.json` with `{"passages": [ ... ]}`.
   Batch files are merged by name: `reading*.json`, `listening*.json`,
   `writing*.json`, `speaking*.json`, `vocab*.json`, `grammar*.json`.
2. Run `python3 pipeline/build.py --check` to validate, then
   `python3 pipeline/build.py` to write `content/`.
3. Commit. GitHub Pages serves the new library; the manifest version changes, so
   cached chunks are refetched on next open.

### Quality gates

`build.py` refuses to build when:

- an id or a title repeats inside a skill
- a multiple-choice item does not have four distinct options, or its answer
  index is outside the options
- a question has no explanation, or the same question appears twice in the
  library
- two texts share 55% or more of their five-word phrasing (near-duplicate)
- a text falls far outside the word band for its CEFR level
- a vocabulary entry repeats a word, or lacks Arabic, a definition or an example
- a grammar item points at a topic that does not exist, or has no tags
- a writing task has no checklist or an impossible word range

Warnings (not failures) cover texts that are a little short for their level and
grammar items that ask you to choose a whole sentence rather than fill a blank.

### Item shapes

```jsonc
// reading
{"id":"r_b1_07","level":"B1","topic":"Work","title":"...","minutes":3,
 "text":"...","glossary":[{"w":"...","ar":"...","def":"..."}],
 "questions":[{"type":"mcq","q":"...","options":["","","",""],"answer":0,"explain":"..."},
              {"type":"tf","q":"...","answer":true,"explain":"..."},
              {"type":"short","q":"...","accept":["..."],"model":"...","explain":"..."}]}

// listening
{"id":"l_a2_05","level":"A2","topic":"Travel","title":"...","minutes":2,
 "lines":[{"who":"Clerk","text":"..."}],"questions":[...],"glossary":[...]}

// writing
{"id":"w_b1_04","level":"B1","topic":"Business","type":"email","title":"...",
 "prompt":"...","minWords":90,"maxWords":140,"checklist":["...","..."]}

// speaking
{"id":"s_b2_02","level":"B2","topic":"Law","mode":"Client meeting","title":"...",
 "prompt":"...","seconds":120,"hints":["...","..."]}

// vocabulary
{"word":"...","pos":"noun","level":"A2","ar":"...","def":"...","example":"...",
 "syn":[],"ant":[],"col":[],"fam":[]}

// grammar
{"id":"g_b1_31","level":"B1","topic":"present-perfect","tags":["present-perfect"],
 "q":"I ___ here since 2019.","options":["work","worked","have worked","am working"],
 "answer":2,"explain":"..."}
```

Topics are free text but the app groups the library by level first; keep the
existing topic names (`Daily life`, `Work`, `Business`, `Law`, `Money`,
`Travel`, `Health`, `Technology`, `Media`, `Cities`, `Science`, `Education`,
`Environment`, `Food`, `Sport`, `Culture`, `Relationships`, `Shopping`,
`Transport`, `Home`) so the library stays browsable.

## Deploying

The repository is a GitHub Pages site: pushing to `main` publishes it. No build
step runs on the server; `content/` is committed.
