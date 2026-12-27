# خطوات الرفع — تحديث مكتبة تطبيق الإنجليزي

الحزمة `english-practice-update-2.zip` فيها الريبو كامل بعد التوسعة (ما عدا مجلد `.git`).

## اللي بيتغير في الريبو

| الملف/المجلد | المكان في الريبو | ملاحظة |
|---|---|---|
| `index.html` | الجذر | يستبدل الموجود (نفس التصميم، طبقة المحتوى بس اتغيرت) |
| `sw.js` | الجذر | يستبدل الموجود (نسخة v3: كاش للمحتوى) |
| `content/` | مجلد جديد في الجذر | ٢٦٠ ملف JSON — الفهرس + ملف لكل مستوى وموضوع |
| `pipeline/` | مجلد جديد في الجذر | سكربتات البناء والفحص والمصادر |
| `README.md` | الجذر | جديد |
| `REPORT.md` | الجذر | تقرير التوسعة |
| `manifest.webmanifest` + `icons/` | زي ما هي | مفيش تغيير |

## الطريقة ١ — git (أسرع وأضمن)

```bash
git clone https://github.com/kareemmagdy520/english-practice.git engp
cd engp
# انسخ محتويات الحزمة فوق الريبو (بعد فك الضغط في مجلد english-practice-update)
cp -R ../english-practice-update/. .
git add -A
git commit -m "Expand content library: 6630 activities from 59 real sources"
git push origin main
```

لو الـpush رفض بسبب التوكن: استخدم توكن fine-grained جديد بصلاحية **Contents: Read and write** على ريبو `english-practice` بس، ووقتها:

```bash
git push https://<TOKEN>@github.com/kareemmagdy520/english-practice.git main
```

## الطريقة ٢ — من غير git (رفع من المتصفح)

1. افتح https://github.com/kareemmagdy520/english-practice
2. **Add file → Upload files**.
3. اسحب من مجلد الحزمة: `index.html`، `sw.js`، `README.md`، `REPORT.md`، ومجلدي `content/` و`pipeline/` (GitHub بيحافظ على المجلدات لما تسحبها).
4. **Commit changes** (على `main`).
5. GitHub Pages بيعيد البناء في حوالي دقيقة.

## بعد الرفع — التأكد

1. افتح https://kareemmagdy520.github.io/english-practice/content/index.json
   لازم تلاقي: `"reading":60, "listening":44, "writing":54, "speaking":54, "vocab":587, "grammar":221`.
2. افتح التطبيق: https://kareemmagdy520.github.io/english-practice/
   اعمل refresh مرتين (أول مرة الـservice worker بيجيب النسخة الجديدة، تاني مرة بيستخدمها).
3. جرّب: مكتبة القراءة (لازم ٦٠ نص + فلتر مستويات)، نص واحد بأسئلته، محادثة استماع، مهمة كتابة، تدريب قواعد.
4. لو ظهرت نسخة قديمة: اقفل التاب وافتحه تاني، أو من إعدادات المتصفح امسح بيانات الموقع.

## ملاحظة عن التحديثات بعد كده

أي دفعة جديدة: ضيف ملف في `pipeline/data/` → `python3 pipeline/build.py` → ارفع `content/` بس. نسخة الفهرس بتتغير، والمتصفح بيجيب الملفات الجديدة لوحده.
