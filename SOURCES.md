# Sources and licences

Every activity carries its own attribution: title, author, licence and licence link, shown under the text in the app. Machine-readable: `MANIFEST.json`.

| source | what it gives | licence |
|---|---|---|
| Simple English Wikipedia (full dump) | reading, cloze and listening passages | CC BY-SA 4.0 |
| Project Gutenberg (books, public domain in the US) | literary reading passages and story arcs | public domain (US) |
| Tatoeba English sentences | dictation, shadowing, listening cloze, ordering, speaking prompts | CC BY 2.0 FR |
| google-10000-english | word frequency for levels and the word bank | public domain |
| Open English WordNet 2022 | English definitions | CC BY 4.0 |
| English Wiktionary | Arabic translations | CC BY-SA 4.0 |

## Counts (current build)

- dictation: 25376
- shadow: 15189
- lcloze: 15048
- speak: 11055
- order: 10841
- listening: 5627
- reading: 4732
- grammar: 2455
- writing: 2451
- errorfix: 2393
- cloze: 2374
- vocab: 2007
- vgap: 1425
- roleplay: 319
- chunk: 151
- colloc: 114
- roleplay_long: 1
- conversation: 1
- activities: 101559
- questions: 130923

Word levels come from the Tatoeba spoken corpus (12.95M tokens): A2 = top 1000, B1 to 2500, B2 to 5500, C1 beyond. Counts: {"A2": 341, "B1": 592, "B2": 591, "C1": 483}

Quality gates: library-wide near-duplicate filter (1362 dropped), every question checked against its own text (100% pass), sensitive topics removed (138 dropped), i+1 rule (95% known words per level).
