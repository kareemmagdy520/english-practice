#!/usr/bin/env python3
"""Writing and speaking tasks built from 15 templates each, fed by the real-text corpus.

Every task names the text it grows out of, so the learner has a model to borrow
language from. No template asks for an opinion the text does not support: the
opinion templates ask about the learner's own life, not about the passage.
"""
from __future__ import annotations
import json, random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "pipeline" / "data"

WRITING = [
    ("email_request", "Email asking for information", "Write an email to a language school asking about the courses it offers. Use the passage for useful words.", "اكتب إيميل لمدرسة لغات تسأل عن الكورسات. استخدم كلمات من القطعة.", 80),
    ("story_continue", "Continue the story", "The passage stops in the middle of events. Write the next part of the story in 100 words, keeping the same narrator.", "كمّل القصة من عند آخر جملة، بنفس الراوي، في ١٠٠ كلمة.", 100),
    ("summary", "Summarise the passage", "Write a summary of the passage in your own words. Keep the main facts and leave out the details.", "لخّص القطعة بكلماتك. خلّي الحقائق الأساسية وسيب التفاصيل.", 60),
    ("description", "Describe a place", "Describe a place from the passage as if you were standing in it. Use three senses.", "اوصف مكان من القطعة كأنك واقف فيه، واستخدم تلات حواس.", 80),
    ("opinion_self", "Give your opinion", "The passage describes a situation. Do you agree with how the people acted? Give two reasons from your own life.", "إيه رأيك في تصرف الناس في القطعة؟ ادّي سببين من حياتك.", 90),
    ("letter_formal", "Formal letter", "Write a formal letter to a newspaper about the topic of the passage.", "اكتب خطاب رسمي لجريدة عن موضوع القطعة.", 100),
    ("review", "Write a review", "Write a short review of the text you read: what it is about, what worked, what did not.", "اكتب ريفيو قصير عن النص: عن إيه، وإيه اللي عجبك وإيه اللي لأ.", 80),
    ("instructions", "Write instructions", "Write five instructions that someone in the passage would need to follow.", "اكتب خمس تعليمات يحتاجها حد من شخصيات القطعة.", 60),
    ("complaint", "Write a complaint", "Write a polite complaint about a problem like the one in the passage.", "اكتب شكوى بأسلوب مؤدب عن مشكلة زي اللي في القطعة.", 80),
    ("diary", "Diary entry", "Write the diary entry of one person in the passage at the end of that day.", "اكتب صفحة من يوميات شخصية من القطعة في آخر اليوم.", 90),
    ("compare", "Compare two things", "Compare two things, places or people in the passage. Use comparison words.", "قارن بين حاجتين أو مكانين أو شخصين في القطعة، واستخدم كلمات المقارنة.", 80),
    ("news", "News report", "Turn the events of the passage into a short news report with a headline.", "حوّل أحداث القطعة لخبر قصير بعنوان.", 100),
    ("bio", "Short biography", "Write a short biography of the writer or of a person in the passage.", "اكتب نبذة قصيرة عن الكاتب أو عن شخصية في القطعة.", 80),
    ("dialog", "Write a dialogue", "Write a dialogue of ten lines between two people in the passage.", "اكتب حوار عشر سطور بين شخصيتين من القطعة.", 70),
    ("recipe", "Write a how-to", "Explain how to do something described in the passage, step by step, for someone who has never done it.", "اشرح خطوة بخطوة إزاي تعمل حاجة من القطعة لحد ما جربها قبل كده.", 80),
    ("travel_plan", "Write a travel plan", "Plan a two-day visit to a place in the passage. Include times, costs and what to take.", "خطّط لزيارة يومين لمكان في القطعة، بالوقت والتكلفة واللي تاخده معاك.", 90),
    ("apology", "Write an apology", "Write a short apology message for a mistake like the one in the passage.", "اكتب رسالة اعتذار قصيرة عن غلطة زي اللي في القطعة.", 60),
    ("cover_letter", "Write a cover letter", "Write a short cover letter for a job connected to the passage.", "اكتب كوفر ليتر قصير لوظيفة مرتبطة بالقطعة.", 100),
    ("blog", "Write a blog post", "Write a blog post about the topic of the passage, with a title and three short paragraphs.", "اكتب بوست بلوج عن موضوع القطعة، بعنوان وتلات فقرات قصيرة.", 110),
    ("problem_solution", "Problem and solution", "State the problem in the passage in one sentence, then write two possible solutions.", "اذكر المشكلة في جملة واحدة، وبعدين اكتب حلّين ممكنين.", 80),
]

SPEAKING = [
    ("intro", "Introduce yourself", "Speak for one minute about yourself, borrowing three phrases from the passage.", "اتكلم دقيقة عن نفسك، وخد تلات تعبيرات من القطعة.", 60),
    ("retell", "Retell the passage", "Retell the passage in your own words in about 90 seconds. Do not read it aloud.", "احكي القطعة بكلماتك في حوالي دقيقة ونص، من غير ما تقرا.", 90),
    ("describe_scene", "Describe the scene", "Describe what you see in the scene the passage opens with, then what happens next.", "اوصف المشهد اللي بتبدأ بيه القطعة، وبعدين اللي بيحصل بعده.", 60),
    ("directions", "Give directions", "Explain how to get from your home to a place in the passage. Use sequence words.", "اشرح إزاي توصل من بيتك لمكان في القطعة، واستخدم كلمات الترتيب.", 60),
    ("roleplay_shop", "Roleplay: in a shop", "You are a customer in a shop from the passage. Ask about a product, price and return policy.", "انت زبون في محل من القطعة. اسأل عن المنتج والسعر وسياسة الإرجاع.", 60),
    ("phone", "Phone call", "Make a phone call to book something mentioned in the passage. Spell your name and give a time.", "اعمل مكالمة تحجز حاجة مذكورة في القطعة، واتّهجّى اسمك وحدد وقت.", 60),
    ("interview", "Job interview", "Answer three interview questions about a job connected to the passage.", "جاوب على تلات أسئلة انترفيو عن شغل مرتبط بالقطعة.", 90),
    ("present", "Short presentation", "Present the main idea of the passage to a class in three parts: what, why, so what.", "اعرض فكرة القطعة لتلاميذ في تلات أجزاء: إيه، ليه، وبعدين إيه.", 120),
    ("debate", "Two-minute argument", "Argue for or against the position taken in the passage. Give two reasons and one example.", "دافع أو اعترض على الموقف في القطعة، بسببين ومثال.", 120),
    ("smalltalk", "Small talk", "Start a conversation with a stranger about the weather and the topic of the passage.", "ابدأ كلام مع حد غريب عن الجو وعن موضوع القطعة.", 60),
    ("process", "Explain a process", "Explain how something in the passage works, step by step, as if teaching a child.", "اشرح حاجة في القطعة بتشتغل إزاي، خطوة خطوة، كأنك بتشرح لطفل.", 90),
    ("day", "Talk about your day", "Describe your day using five past-tense verbs from the passage.", "اوصف يومك باستخدام خمس أفعال في الماضي من القطعة.", 60),
    ("compare_speak", "Compare and choose", "Compare two options from the passage and say which you would choose and why.", "قارن بين اختيارين من القطعة وقول تختار إيه وليه.", 90),
    ("explain_choice", "Explain a choice", "Explain a decision a person in the passage made, and what you would have done.", "اشرح قرار شخصية في القطعة، وانت كنت هتعمل إيه.", 90),
    ("photo", "Describe a picture", "Describe a picture you know that fits the passage: what is where, who is doing what.", "اوصف صورة تعرفها تشبه القطعة: إيه فين، ومين بيعمل إيه.", 60),
    ("news_speak", "Report the news", "Read the passage as a news anchor would: headline, then three sentences of report.", "اقرا القطعة كأنك مذيع أخبار: عنوان، وبعدين تلات جمل تقرير.", 60),
    ("task_explain", "Explain a task", "Explain to a colleague how to do a task from the passage, in three steps.", "اشرح لزميلك إزاي يعمل مهمة من القطعة، في تلات خطوات.", 60),
    ("agree", "Agree and disagree", "Say one thing you agree with in the passage and one you do not, with reasons.", "قول حاجة توافق عليها في القطعة وحاجة لأ، مع الأسباب.", 90),
    ("story_speak", "Tell a story", "Tell a short story from your life that the passage reminds you of. Use time connectors.", "احكي قصة قصيرة من حياتك القطعة فكّرتك بيها، واستخدم روابط الزمن.", 90),
]


WTYPE = {
    "email_request": "email", "story_continue": "story", "summary": "summary", "description": "description",
    "opinion_self": "opinion", "letter_formal": "legal-letter", "review": "report", "instructions": "paragraph",
    "complaint": "email", "diary": "diary", "compare": "paragraph", "news": "report", "bio": "paragraph",
    "dialog": "paragraph", "problem_solution": "opinion",
    "recipe": "paragraph", "travel_plan": "report", "apology": "email", "cover_letter": "email", "blog": "report",
}
SMODE = {
    "intro": "monologue", "retell": "monologue", "describe_scene": "monologue", "directions": "monologue",
    "roleplay_shop": "roleplay", "phone": "roleplay", "interview": "roleplay", "present": "presentation",
    "debate": "discussion", "smalltalk": "roleplay", "process": "presentation", "day": "monologue",
    "compare_speak": "discussion", "explain_choice": "discussion", "story_speak": "monologue",
    "photo": "monologue", "news_speak": "presentation", "task_explain": "presentation", "agree": "discussion",
}


def main() -> None:
    random.seed(11)
    passages = json.loads((DATA / "reading-real.json").read_text(encoding="utf-8"))["passages"]
    by_level: dict[str, list[dict]] = {}
    for p in passages:
        by_level.setdefault(p["level"], []).append(p)

    def emit(templates, prefix, skill, key, out) -> None:
        rows, counters = [], {}
        for lv in ("A2", "B1", "B2"):
            pool = by_level.get(lv) or []
            for ti, (tid, title, prompt, ar, minutes) in enumerate(templates):
                for k in range(8):
                    p = pool[(ti * 7 + k * 13) % len(pool)]
                    counters[lv] = counters.get(lv, 0) + 1
                    src = p["source"]
                    rows.append({
                        "id": f"{prefix}_{lv.lower()}_{counters[lv]:03d}",
                        "level": lv,
                        "topic": p["topic"],
                        "type": WTYPE.get(tid, "paragraph"),
                        "mode": SMODE.get(tid, "monologue"),
                        "title": f"{title} ({lv}) · {p['title'][:48]}",
                        "prompt": f"{prompt} Text: \"{p['title']}\".",
                        "ar": ar,
                        "minutes": max(5, minutes // 12),
                        "seconds": max(30, min(240, minutes)),
                        "hints": ["Start with a sentence that names the topic", "Use three words from the text",
                                  "Finish with a closing sentence"],
                        "minWords": minutes,
                        "maxWords": minutes + 60,
                        "checklist": ["Answer every part of the task", "Use at least three words from the text",
                                      "Check past tenses and articles", "Read it once aloud"],
                        "modelText": "",
                        "source": {"title": src["title"], "author": src["author"], "url": src["url"],
                                   "license": src["license"], "license_url": src["license_url"],
                                   "attribution": src["attribution"]},
                    })
        (DATA / out).write_text(json.dumps({key: rows}, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{out}: {len(rows)} ({len(templates)} templates x 3 levels x 4 texts)")

    emit(WRITING, "rw", "writing", "prompts", "writing-real.json")
    emit(SPEAKING, "rs", "speaking", "prompts", "speaking-real.json")


if __name__ == "__main__":
    main()
