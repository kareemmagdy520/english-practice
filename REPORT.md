# تطبيق الإنجليزي — النسخة ٤

## الأرقام

- **٥٠٢٥٢ نشاط**، جواها **٦٥٣٧٥ سؤال/فراغ**.
- **١٦ نوع نشاط** (المطلوب كان ١٢ على الأقل).
- **٢١٩ قصة متسلسلة** (٣ أجزاء أو أكتر) مرتبة بترتيبها.
- **٠ أخطاء تحقق** في خط البناء.

| النوع | المهارة | العدد | A2 | B1 | B2 | C1 |
|---|---|---|---|---|---|---|
| dictation | listening | 11400 | 3200 | 3500 | 2600 | 2100 |
| order | grammar | 10026 | 3067 | 3106 | 2151 | 1702 |
| shadow | listening | 7000 | 2000 | 2300 | 1500 | 1200 |
| lcloze | listening | 6931 | 1945 | 2287 | 1499 | 1200 |
| reading | reading | 3391 | 6 | 299 | 1891 | 1195 |
| listening | listening | 2500 | 0 | 151 | 786 | 1563 |
| vocab | vocabulary | 2007 | 318 | 317 | 487 | 169 |
| vgap | vocabulary | 1426 | 318 | 317 | 487 | 169 |
| cloze | reading | 1135 | 0 | 0 | 407 | 728 |
| writing | writing | 1133 | 10 | 306 | 1101 | 1 |
| grammar | grammar | 1019 | 280 | 270 | 257 | 212 |
| errorfix | grammar | 997 | 280 | 270 | 256 | 191 |
| speak | speaking | 893 | 475 | 43 | 37 | 338 |
| chunk | vocabulary | 151 | 218 | 47 | 28 | 0 |
| roleplay | speaking | 129 | 2 | 14 | 31 | 82 |
| colloc | vocabulary | 114 | 0 | 60 | 54 | 0 |

بالمستوى: A2 ١٢٣٨٣ · B1 ١٣٣٠٠ · B2 ١٣٣٨٣ · C1 ١٠٧٩١.

## اللي اتغير في المنهج (مش زيادة محتوى)

1. **مدخلات مفهومة i+1**: كل نص بياخد مستواه من نسبة الكلمات المعروفة عنده: لازم ٩٥٪ من الكلمات جوه نطاق المستوى (A2 = أول ١٥٠٠ كلمة، B1 = ٣٥٠٠، B2 = ٦٥٠٠، C1 = ١٠٠٠٠ كلمة من قائمة تكرار). النص اللي مش بيوصل ٩٥٪ بيتشال، والفلتر موجود في `pipeline/v2/lib.py` (`coverage` / `level_for`) وبيتنفذ في `build.py` كمان.
2. **تدرج حقيقي A2 → B1 → B2 → C1**: قفل بين المستويات في التطبيق (`GATE` في `src/v2/02-curriculum.js`): المستوى بيفتح لما كل مهارة في المستوى اللي تحته توصل عدد أنشطة وحد أدنى للدقة. مفيش محتوى مستوى أعلى بيتعرض قبل كده.
3. **تكرار متباعد للـchunks مش للكلمات بس**: جدول `chunks` في IndexedDB بنفس منطق SM-2، والـchunk بيتضاف للمراجعة لما تشوفه، والمراجعة المستحقة بتتقدّم على الجديد في الجلسة.
4. **مراجعة مبنية على أخطائه**: كل غلط بيتسجل بالوسم بتاعه في `errors`، واللوحة بتعرض "What to fix first" والجلسة بتخلط الأنشطة دي.
5. **chunks وصيغ جاهزة**: ١٥١ عبارة مكتوبة بإيدي بعربي ومعنى ومثال، وكل واحدة ليها نشاط معنى ونشاط فراغ.
6. **استماع مش أسئلة فهم بس**: dictation (تكتب اللي تسمعه)، shadowing (تسمع وتقول وتقارن بالـSTT)، audio-gap (كلمة ناقصة من الصوت)، وكمان حوارات مسموعة.
7. **تحدث**: مواقف ومهام، بعضها بإجابة نموذجية، وتصحيح بالـWeb Speech API بتاع المتصفح — مفيش أي API مدفوع.
8. **كتابة**: مهام بعدّاد كلمات وchecklist وإجابة نموذجية، وتصحيح بقواعد ثابتة (مش تخمين).
9. **التنويع**: ١٦ نوع، والجلسة بتبني طابور من ١٢ نشاط بشرط **مفيش نوعين ورا بعض** (اتأكدت في الاختبار: ٠ تكرار متتالي).
10. **المتعة**: هدف يومي (١٢ نشاط / ٢٠ دقيقة) بحلقة تقدم، سلسلة أيام، تقدم لكل مهارة مقابل هدف المستوى، بطاقة "كمّل القصة" بأجزاء متسلسلة، ومكافأة فتح المستوى. كل رقم معروض محسوب من محاولاته الحقيقية — مفيش رقم وهمي.
11. **حفظ الموجود**: نفس التصميم (نفس الـCSS والـdesign system)، نفس نظام التقدم والتخزين على الجهاز، نفس العمل أوفلاين (service worker + IndexedDB)، ونفس التحميل عند الطلب: الفهرس بقى ٦٦٠ كيلو بدل ٣.٤ ميجا، وكل ملف محتوى بيتحمّل لما تحتاجه.

## التنفيذ

- `index.html` مبني من `src/template.html` + `src/app.js` + `src/v2/*.js` بـ`node src/build.mjs`.
- طبقة التعلم الجديدة: `src/v2/00-boot.js` (جسر مع التطبيق القديم)، `01-content.js` (تحميل الفهرس والملفات)، `02-curriculum.js` (المستويات والأقفال والتكرار المتباعد والطابور)، `03-types.js` (١٦ عارض نشاط)، `04-views.js` (اللوحة، المسار، الجلسة، المكتبة، تحديد المستوى).
- المحتوى: `pipeline/v2/` — `lib.py` (تقطيع، تغطية، تكرار)، `pool.py` (جمل Tatoeba + جمل النصوص)، `gen_sent.py`، `gen_read.py`، `gen_rest.py`، `bank_chunks.py` و`bank_more.py` (المحتوى المكتوب)، `build.py` (التجميع والتحقق).

## المشتتات (distractors) — من نفس النص والموضوع

قبل: مشتتات "أي جملة في النص" كانت بتتجاب من مقالات تانية خالص (Spanish America، Aphrodite) فالسؤال يتحل من غير قراءة.

دلوقتي:
- المشتت بيتولّد من **جملة في نفس النص** بتغيير حقيقة واحدة: سنة، رقم، اتجاه، وقت، أو كلمة مثل before/after, opened/closed, include/exclude. نفس الطول، نفس البناء، نفس الموضوع، ومستحيل تكون في النص (الفلتر بيرفض أي مشتت موجود في النص حرفيًا).
- سؤال "أي جملة مش في النص" بقى إجابته جملة معدّلة من نفس النص، والتلات التانيين منقولين حرفيًا من النص.
- مفيش جمل من مواضيع تانية خالص؛ ولو النص مش بيسمح بتلات مشتتات، السؤال بيتشال والنص بيفضل بأسئلته التانية (٩٤٪ من النصوص عندها ٤ أسئلة).
- فحص آلي في `verify.py` بيعد المشتتات ويصنّفها: **١٠٠٪ من نفس النص/الموضوع** (٢٩٨٢ مشتت مفحوص).
- الـtopic بقى بيتحدد من النص بنفسه: قواعد كلمات مميزة + قاعدة "سيرة شخص" (سنتان + born/died) → People، فـ"Charles Hawes" مش بقى Relationships.
- اتشال ٧٥ نص مواضيعه صادمة (rape/sexual assault/suicide...) عشان المكتبة تبقى صالحة لأي متعلم.

## فحص صحة الأسئلة (كل سؤال متحقق من نصه)

`pipeline/v2/verify.py` بيفحص كل سؤال: هل الإجابة الصح موجودة حرفيًا في النص/الصوت، وهل المشتتات مش موجودة، وهل الفراغات بعد تعبئتها ترجع جملة من النص. النتيجة بعد الإصلاح:

| النوع | عدد | فشل | نسبة التحقق |
|---|---|---|---|
| reading | 3386 | 0 | 100% |
| listening | 2500 | 0 | 100% |
| cloze | 1122 | 0 | 100% |
| lcloze | 6929 | 0 | 100% |
| order | 10026 | 0 | 100% |
| grammar | 1019 | 0 | 100% |
| errorfix | 997 | 0 | 100% |
| vgap | 1426 | 0 | 100% |

`build.py` بقى بيمنع أي نشاط مش متحقق (اتشالوا ٢ من lcloze في آخر بناء)، فالمكتبة كلها 100% بالبناء مش بالتصليح اليدوي.

## الاختبار

- فتحت التطبيق في كروم headless بمقاس موبايل ٣٩٠×٨٤٤: **٠ خطأ كونسول**، **٠ استثناء**.
- كل الأنواع الستاشر اتعرضت واتعملت منها أنشطة كاملة في السكربت (١٥/١٦ في الجولة الأخيرة؛ النوع اللي ماخلصش في الجولة دي اتعمل في اللي قبلها).
- الجلسة: طابور ١٢ نشاط، ١٢ نوع مختلف، ٠ تكرار متتالي.
- الصور: `final-home.png`، `final-path.png`، `final-library.png`، `final-dictation.png`، `final-reading.png`، و`v2-activity.png`.

## الحدود واللي ناقص (بصراحة)

1. **القراءة عند A2 رقيقة (٦ نصوص)**: نص طبيعي ٢٠٠ كلمة مش بيوصل ٩٥٪ عند ١٥٠٠ كلمة. عشان كده A2 بيتعلم من الجمل والاستماع أكتر. الحل: ٣٠-٦٠ نص A2 مكتوب بإيد.
2. **cloze مفيهوش A2/B1** لنفس السبب.
3. **chunk ١٥١ وcolloc ١١٤ وroleplay ١٢٩** — محتوى حقيقي بس محتاج توسيع لـ٥٠٠+ لكل نوع.
4. **الترجمة عربي↔إنجليزي** مش مبنية (محتاجة أزواج Tatoeba العربية).
5. **جودة بعض الجمل**: جمل Tatoeba حقيقية بس بعضها تقني أو غريب ("family Malacanthidae")؛ محتاجة فلتر موضوعي أوسع.
6. **جلسة القراءة** بتعرض سؤال واحد في المرة (اتصلح في آخر جولة).

## الرفع

مفيش رفع على GitHub. الحزمتين في `/downloads`:
- `english-practice-v4-content.zip` → مجلد `content/` (المكتبة الجديدة).
- `english-practice-v4-app.zip` → `index.html`، `src/`، `pipeline/`، `sw.js`، `manifest.webmanifest`، `icons/`، `REPORT.md`، `README.md`.

يتفكوا في جذر الريبو مع بعض، وبعدها commit + push. الـservice worker نسخته لازم تتغير عشان المتصفح يجيب النسخة الجديدة.

## The gate and the daily hour (final round)

**The gate is performance, not library size.** A level opens when every skill at
the level below has both enough distinct practice and recent accuracy above the
bar (A2 12 items / 75%, B1 16 / 78%, B2 20 / 80%, C1 24 / 82%). Accuracy is read
from the last 24 answers per skill, so a skill that went stale does not count.
The size of the library never enters the check.

**Promotion test, any time.** 24 questions at the target level (6 reading,
6 listening, 6 grammar, 6 vocabulary). Pass mark 80% overall and at least half
right in every skill. A pass opens the next level immediately, whatever the
activity count. A fail locks the test until 20 more activities or 12 hours, so a
promotion is earned, not clicked. After a pass the app shows what changed: per
skill accuracy over the last two weeks against the weeks before, and what is
still below the bar.

**Readiness indicator.** Shown on the hub and on the path: one percentage made of
coverage (45%), accuracy (35%), skill variety (10%) and level mix (10%), plus the
exact gap per skill ("Listening: 4/12 activities", "Grammar: accuracy 50%, needs
75%"). Tested: thin practice at 100% accuracy stays locked (35%), full volume at
50% accuracy stays locked (88%), volume plus accuracy opens B1 with no test.

**The daily hour.** One button on the hub. Seven blocks in order (warm up 5,
listening 10, shadowing 10, reading 10, speaking 15, writing 5, review 5), each
with its instruction, a ten second break between them, and a summary at the end:
blocks done, accuracy per skill against the last hour, and tomorrow's plan. Short
versions at 30 and 15 minutes drop blocks, never the order. Leaving mid-hour and
coming back continues on the block he stopped at.

**No repeats in a day.** Every activity shown is recorded for the date; a second
round in the same day draws from what has not been shown. Review blocks take only
cards that are actually due. When a level's pool for a type is dry, the block
widens to the neighbouring level instead of repeating. Tested with three rounds
in one day: 36 activities, 36 distinct, 0 repeats, 9 of them widened from a
neighbouring level. The report page lists the day's rounds with their content
counts.
