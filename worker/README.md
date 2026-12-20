# ✨ AI in the assistant (optional): Gemini (free) or Claude

The assistant in the site works on its own. This folder adds an optional upgrade:
**a real AI answers instead**: **Google Gemini on its free tier** (default, no card needed)
or Claude (paid API key). Pick it with `PROVIDER` in `wrangler.toml`. You can write in any wording or language, and it still
adds, moves and finishes your tasks, runs the timer, and so on.

How it works:

```
site (your browser) ──► this worker (Cloudflare, free) ──► Gemini API (free) or Claude API
        ▲                 keeps the API key secret
        └── runs the actions Claude asks for (add task, start timer…)
```

- The API key lives only in the worker, never in the site.
- Only the accounts you list in `ALLOWED_EMAILS` can use it (the worker checks the Firebase sign-in).
- Only your site may call it (`ALLOWED_ORIGINS` in `wrangler.toml`).
- If the worker can't be reached or your credit runs out, the basic assistant answers.
- The worker stores nothing. Your messages and the tasks the assistant needs are sent to Claude so it can answer.

---

## الخطوات (بالعربي)

كله من المتصفح، ومش محتاج تنزّل أي برنامج.

### 1) مفتاح Gemini (ببلاش)
1. ادخل **https://aistudio.google.com/apikey** بحساب Google بتاعك.
2. دوس **Create API key** وانسخ المفتاح. مش محتاج كارت. متبعتهوش لحد ومتحطهوش في أي شات.
3. الحدود المجانية بتظهرلك في AI Studio (صفحة Rate limits). لو خلصت في يوم، المساعد العادي هيرد لحد اليوم اللي بعده.

> عايز Claude بدل Gemini؟ اعمل مفتاح من **platform.claude.com** (محتاج رصيد)، وغيّر `PROVIDER` في `worker/wrangler.toml` لـ `"claude"`، وحط المفتاح باسم `ANTHROPIC_API_KEY` في خطوة 3.

### 2) Cloudflare يرفع السيرفر من الريبو
1. اعمل حساب مجاني على **dash.cloudflare.com**.
2. ادخل **Workers & Pages** ← **Create** ← اختار **Import a repository** (ممكن تبقى مكتوبة Connect to Git).
3. وصّل حساب GitHub بتاعك واختار ريبو **WeeklyQuest**.
4. في الإعدادات اللي هتظهر:
   - **Project name**: `weeklyquest-claude` (لازم نفس الاسم بالظبط)
   - **Root directory** (أو Path): `worker`
   - **Deploy command**: `npx wrangler deploy` (غالباً هتلاقيها مكتوبة لوحدها)
   - سيب **Build command** فاضي
5. دوس **Deploy** واستنى دقيقة لحد ما يخلص.

### 3) ضيف السرين
افتح الـ Worker اللي اسمه **weeklyquest-claude** ← **Settings** ← **Variables and Secrets** ← **Add**. ضيف الاتنين دول، واختار النوع **Secret** لكل واحد:

| الاسم | القيمة |
|---|---|
| `GEMINI_API_KEY` | مفتاح Gemini من خطوة 1 |
| `ALLOWED_EMAILS` | الإيميل اللي بتسجل بيه في الموقع (لو أكتر من واحد: افصل بينهم بفاصلة) |

بعدها دوس **Deploy** (أو Save).

### 4) انسخ الرابط وجرّبه
في صفحة الـ Worker هتلاقي رابطه، شكله كده: `https://weeklyquest-claude.اسمك.workers.dev`
افتحه في المتصفح. لو ظهر `"key":true` و`"users":true` يبقى كله تمام.

### 5) شغّله في الموقع
في الموقع: صورتك فوق ← **الإعدادات** ← **المساعد** ← علّم على **خلي الـ AI يرد** وحط الرابط ← **حفظ**.
افتح المساعد: هتلاقي اسمه بقى **✨ AI**.

أي تعديل يتعمل بعد كده في فولدر `worker` على GitHub، Cloudflare هيرفعه لوحده.

### لو حاجة مش شغالة
- **الرابط بيكتب `"key":false` أو `"users":false`**: السر ده ناقص أو اسمه غلط في خطوة 3.
- **الـ Deploy فشل وفيه كلمة workers.dev subdomain**: افتح Workers & Pages واختار اسم (subdomain)، وبعدين اعمل Retry.
- **المساعد كتب "الحساب ده مش متضاف في ALLOWED_EMAILS"**: صلّح الإيميل في `ALLOWED_EMAILS`.
- **"الـ AI رجّع خطأ: … quota / RESOURCE_EXHAUSTED …"**: الحد المجاني بتاع Gemini خلص النهارده؛ استنى لبكرة (المساعد العادي بيرد في الوقت ده).
- **"الـ AI رجّع خطأ: … API key not valid …"**: مفتاح Gemini غلط؛ اعمل واحد جديد وحطه في `GEMINI_API_KEY`.
- **(لو بتستخدم Claude) "… credit balance …"**: الرصيد خلص؛ اشحن من Billing.
- **الموقع على رابط غير `https://abdullahhassan-dev99.github.io`**: غيّر `ALLOWED_ORIGINS` في `worker/wrangler.toml`.

### التكلفة والموديل
- Cloudflare: الخطة المجانية كفاية (100 ألف طلب في اليوم).
- Gemini: ببلاش في حدود الـ free tier. الموديل في `GEMINI_MODEL` (الافتراضي `gemini-3.8-flash`)، ولو مش متاح لمفتاحك السيرفر بيجرّب `gemini-flash-latest` وبعدين `gemini-2.5-flash` لوحده. في الـ free tier، Google ممكن تستخدم الرسايل في تحسين منتجاتها.
- Claude: الموديل الافتراضي `claude-opus-5-5`، والتفكير على `low` عشان يرد بسرعة. الرسالة بتتكلف حوالي سنت لـ 3 سنت (أكتر لو المحادثة طويلة أو الطلب محتاج خطوات كتير). التعليمات الثابتة والمحادثة بيتحفظوا في الكاش، فالرسايل اللي ورا بعض بتبقى أرخص.
- عايز أرخص؟ غيّر `MODEL` في `worker/wrangler.toml` لـ `claude-haiku-5-5` (أرخص بكتير وأقل ذكاء) أو `claude-sonnet-5-5` (في النص). Cloudflare هيرفع التغيير لوحده.
- لو الموديل رفض طلب لأسباب الأمان، الـ API بيجرّب موديل بديل لوحده (server-side fallback).

---

## English

1. **Gemini API key (free)**: create one at https://aistudio.google.com/apikey (no card). For Claude instead: a key from platform.claude.com and `PROVIDER = "claude"`.
2. **Deploy from the repo**: in the Cloudflare dashboard, Workers & Pages → Create → *Import a repository*, pick this repo, project name `weeklyquest-claude`, root directory `worker`, deploy command `npx wrangler deploy`. Later pushes that change `worker/` redeploy it.
3. **Secrets**: on the worker, Settings → Variables and Secrets: `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY` for Claude) and `ALLOWED_EMAILS` (the email(s) you sign in to the site with, comma separated), both as *Secret*.
4. **Check**: open the worker's link; `"key":true` and `"users":true` mean it's ready.
5. **Turn it on**: in the site, Settings → Assistant → tick *Let the AI answer* and paste the link.

From a computer instead: `cd worker && npm install && npx wrangler login && npx wrangler deploy`, then `npx wrangler secret put ANTHROPIC_API_KEY` and `npx wrangler secret put ALLOWED_EMAILS`.

Settings in `wrangler.toml`: `PROVIDER` (`gemini` default, or `claude`), `GEMINI_MODEL` (default `gemini-3.8-flash`, falls back to `gemini-flash-latest`, then `gemini-2.5-flash`), `MODEL` (default `claude-opus-5-5`; `claude-haiku-5-5` is far cheaper), `EFFORT` (`low` default; `medium`/`high` think more), `ALLOWED_ORIGINS` (the site's address).

Local run: put `ANTHROPIC_API_KEY=…` and `ALLOWED_EMAILS=…` in `.dev.vars`, then `npx wrangler dev`.

Files: `src/index.js` (sign-in check, limits, the Claude call), `src/gemini.js` (Gemini call: translates the chat and tools to Gemini's OpenAI-compatible API and back), `src/prompt.js` (system prompt and tool definitions). The tools themselves run in the browser: `js/assistant-claude.js`.
