# ✨ Claude in the assistant (optional)

The assistant in the site works on its own. This folder adds an optional upgrade:
**Claude answers instead**. You can write in any wording or language, and it still
adds, moves and finishes your tasks, runs the timer, and so on.

How it works:

```
site (your browser) ──► this worker (Cloudflare, free) ──► Claude API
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

### 1) مفتاح Claude
1. ادخل **platform.claude.com** واعمل حساب (ده غير حساب claude.ai).
2. من **Billing** اشحن رصيد (بتدفع على قد استخدامك).
3. من **API Keys** دوس **Create Key** وانسخ المفتاح. متبعتهوش لحد ومتحطهوش في أي شات.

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
| `ANTHROPIC_API_KEY` | مفتاح Claude من خطوة 1 |
| `ALLOWED_EMAILS` | الإيميل اللي بتسجل بيه في الموقع (لو أكتر من واحد: افصل بينهم بفاصلة) |

بعدها دوس **Deploy** (أو Save).

### 4) انسخ الرابط وجرّبه
في صفحة الـ Worker هتلاقي رابطه، شكله كده: `https://weeklyquest-claude.اسمك.workers.dev`
افتحه في المتصفح. لو ظهر `"key":true` و`"users":true` يبقى كله تمام.

### 5) شغّله في الموقع
في الموقع: صورتك فوق ← **الإعدادات** ← **المساعد** ← علّم على **خلي Claude يرد** وحط الرابط ← **حفظ**.
افتح المساعد: هتلاقي اسمه بقى **✨ Claude**.

أي تعديل يتعمل بعد كده في فولدر `worker` على GitHub، Cloudflare هيرفعه لوحده.

### لو حاجة مش شغالة
- **الرابط بيكتب `"key":false` أو `"users":false`**: السر ده ناقص أو اسمه غلط في خطوة 3.
- **الـ Deploy فشل وفيه كلمة workers.dev subdomain**: افتح Workers & Pages واختار اسم (subdomain)، وبعدين اعمل Retry.
- **المساعد كتب "الحساب ده مش متضاف في ALLOWED_EMAILS"**: صلّح الإيميل في `ALLOWED_EMAILS`.
- **"Claude رجّع خطأ: … credit balance …"**: الرصيد خلص؛ اشحن من Billing.
- **الموقع على رابط غير `https://abdullahhassan-dev99.github.io`**: غيّر `ALLOWED_ORIGINS` في `worker/wrangler.toml`.

### التكلفة والموديل
- Cloudflare: الخطة المجانية كفاية (100 ألف طلب في اليوم).
- Claude: الموديل الافتراضي `claude-opus-5-5`، والتفكير على `low` عشان يرد بسرعة. الرسالة بتتكلف حوالي سنت لـ 3 سنت (أكتر لو المحادثة طويلة أو الطلب محتاج خطوات كتير). التعليمات الثابتة والمحادثة بيتحفظوا في الكاش، فالرسايل اللي ورا بعض بتبقى أرخص.
- عايز أرخص؟ غيّر `MODEL` في `worker/wrangler.toml` لـ `claude-haiku-5-5` (أرخص بكتير وأقل ذكاء) أو `claude-sonnet-5-5` (في النص). Cloudflare هيرفع التغيير لوحده.
- لو الموديل رفض طلب لأسباب الأمان، الـ API بيجرّب موديل بديل لوحده (server-side fallback).

---

## English

1. **Claude API key**: create one at platform.claude.com (API Keys), with credit in Billing.
2. **Deploy from the repo**: in the Cloudflare dashboard, Workers & Pages → Create → *Import a repository*, pick this repo, project name `weeklyquest-claude`, root directory `worker`, deploy command `npx wrangler deploy`. Later pushes that change `worker/` redeploy it.
3. **Secrets**: on the worker, Settings → Variables and Secrets: `ANTHROPIC_API_KEY` and `ALLOWED_EMAILS` (the email(s) you sign in to the site with, comma separated), both as *Secret*.
4. **Check**: open the worker's link; `"key":true` and `"users":true` mean it's ready.
5. **Turn it on**: in the site, Settings → Assistant → tick *Let Claude answer* and paste the link.

From a computer instead: `cd worker && npm install && npx wrangler login && npx wrangler deploy`, then `npx wrangler secret put ANTHROPIC_API_KEY` and `npx wrangler secret put ALLOWED_EMAILS`.

Settings in `wrangler.toml`: `MODEL` (default `claude-opus-5-5`; `claude-haiku-5-5` is far cheaper), `EFFORT` (`low` default; `medium`/`high` think more), `ALLOWED_ORIGINS` (the site's address).

Local run: put `ANTHROPIC_API_KEY=…` and `ALLOWED_EMAILS=…` in `.dev.vars`, then `npx wrangler dev`.

Files: `src/index.js` (sign-in check, limits, the Claude call), `src/prompt.js` (system prompt and tool definitions). The tools themselves run in the browser: `js/assistant-claude.js`.
