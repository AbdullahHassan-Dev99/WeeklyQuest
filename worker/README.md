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

### 1) مفتاح Claude
1. ادخل **platform.claude.com** واعمل حساب (ده غير حساب claude.ai).
2. من **Billing** اشحن رصيد (بتدفع على قد استخدامك).
3. من **API Keys** دوس **Create Key** وانسخ المفتاح. متبعتهوش لحد ومتحطهوش في أي شات.

### 2) حساب Cloudflare (مجاني)
1. اعمل حساب على **dash.cloudflare.com**.
2. افتح **Workers & Pages** مرة. لو طلب منك تختار اسم (subdomain)، اختار أي اسم.
3. انسخ الـ **Account ID** من نفس الصفحة (في الجنب).
4. من صورتك فوق: **My Profile → API Tokens → Create Token** ← اختار القالب **Edit Cloudflare Workers** ← في Account Resources اختار حسابك، وفي Zone Resources اختار **All zones** ← **Continue** ← **Create Token**. انسخ التوكن.

### 3) حط الأسرار في GitHub
في ريبو الموقع على GitHub: **Settings → Secrets and variables → Actions → New repository secret**. ضيف الأربعة دول:

| الاسم | القيمة |
|---|---|
| `CLOUDFLARE_API_TOKEN` | التوكن من خطوة 2 |
| `CLOUDFLARE_ACCOUNT_ID` | الـ Account ID |
| `ANTHROPIC_API_KEY` | مفتاح Claude من خطوة 1 |
| `ALLOWED_EMAILS` | الإيميل اللي بتسجل بيه في الموقع (لو أكتر من واحد: افصل بينهم بفاصلة) |

### 4) ارفع السيرفر
في الريبو: **Actions → Deploy Claude worker → Run workflow**. لما يخلص (دقيقة تقريباً)، افتحه وهتلاقي الرابط في الملخص، شكله كده:
`https://weeklyquest-claude.اسمك.workers.dev`

### 5) شغّله في الموقع
في الموقع: صورتك فوق ← **الإعدادات** ← **المساعد** ← علّم على **خلي Claude يرد** وحط الرابط ← **حفظ**.
افتح المساعد: هتلاقي اسمه بقى **✨ Claude**.

### لو حاجة مش شغالة
- **الـ Action فشل وفيه كلمة workers.dev subdomain**: افتح Workers & Pages في Cloudflare واختار اسم، وبعدين Run workflow تاني.
- **المساعد كتب "الحساب ده مش متضاف في ALLOWED_EMAILS"**: صلّح السر `ALLOWED_EMAILS` في GitHub وشغّل الـ Action تاني.
- **"Claude رجّع خطأ: … credit balance …"**: الرصيد خلص؛ اشحن من Billing.
- **الموقع على رابط غير `https://abdullahhassan-dev99.github.io`**: غيّر `ALLOWED_ORIGINS` في `worker/wrangler.toml`.

### التكلفة والموديل
- Cloudflare: الخطة المجانية كفاية (100 ألف طلب في اليوم).
- Claude: الموديل الافتراضي `claude-opus-5-5`، والتفكير على `low` عشان يرد بسرعة. الرسالة بتتكلف حوالي سنت لـ 3 سنت (أكتر لو المحادثة طويلة أو الطلب محتاج خطوات كتير). الإعدادات العامة والمحادثة بتتحفظ في الكاش، فالرسايل اللي ورا بعض بتبقى أرخص.
- عايز أرخص؟ غيّر `MODEL` في `worker/wrangler.toml` لـ `claude-haiku-5-5` (أرخص بكتير وأقل ذكاء) أو `claude-sonnet-5-5` (في النص)، واعمل push. الـ Action هيرفعه لوحده.
- لو الموديل رفض طلب لأسباب الأمان، الـ API بيجرّب موديل بديل تلقائي (server-side fallback).

---

## English

1. **Claude API key**: create one at platform.claude.com (API Keys), with credit in Billing.
2. **Cloudflare** (free): open Workers & Pages once (pick a workers.dev subdomain if asked), copy the Account ID, and create an API token from the **Edit Cloudflare Workers** template.
3. **GitHub secrets** (Settings → Secrets and variables → Actions): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ANTHROPIC_API_KEY`, `ALLOWED_EMAILS` (the email(s) you sign in to the site with, comma separated).
4. **Deploy**: Actions → *Deploy Claude worker* → Run workflow. The run summary shows the worker link. Later pushes that touch `worker/` redeploy it.
5. **Turn it on**: in the site, Settings → Assistant → tick *Let Claude answer* and paste the link.

Settings in `wrangler.toml`: `MODEL` (default `claude-opus-5-5`; `claude-haiku-5-5` is far cheaper), `EFFORT` (`low` default; `medium`/`high` think more), `ALLOWED_ORIGINS` (the site's address).

Local run: `npm install`, put `ANTHROPIC_API_KEY=…` and `ALLOWED_EMAILS=…` in `.dev.vars`, then `npx wrangler dev`.

Files: `src/index.js` (sign-in check, limits, the Claude call), `src/prompt.js` (system prompt and tool definitions). The tools themselves run in the browser: `js/assistant-claude.js`.
