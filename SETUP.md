# WeeklyQuest — Setup Guide

> ⚠️ **Upgrading an existing deployment?** Publish the new `firestore.rules` (Step 4) **before** using the new version.
> The new partner system stores the link in Firestore, so partners connected with the old version must reconnect once (enter the invite code again).

## 🛡️ Admin page

- Click the **WeeklyQuest** name at the top to open it (only works for the owner email set in `js/admin.js` → `OWNER_EMAIL` and in `firestore.rules` → `isSiteOwner()`; keep both the same).
- Shows every user's name, email, join date and progress; give roles (Member / Moderator / Admin), **Kick** (ban until Unban) or send a **Reset password** email.
- Passwords are never shown: Firebase only stores a one-way hash.
- Needs the latest `firestore.rules` published (Step 4), otherwise the page says "No access yet".

## 🚀 Getting Started

### Step 1: Create a Firebase Project

1. Go to [https://console.firebase.google.com](https://console.firebase.google.com)
2. Click **"Add project"** → give it a name (e.g. `weeklyquest`) → click through the setup
3. Disable Google Analytics if you don't need it (optional)

---

### Step 2: Enable Email/Password Authentication

1. In the Firebase console, click **Authentication** in the left sidebar
2. Click **"Get started"**
3. Under **Sign-in method**, click **Email/Password**
4. Toggle it **ON** → click **Save**

---

### Step 3: Create a Firestore Database

1. Click **Firestore Database** in the left sidebar
2. Click **"Create database"**
3. Choose **"Start in test mode"** (we'll secure it after)
4. Pick a region close to you → click **Enable**

---

### Step 4: Apply Security Rules

1. In Firestore → click **Rules** tab
2. Replace the default rules with the contents of `firestore.rules` in this project
3. Click **Publish**

---

### Step 5: Register a Web App & Get Config

1. Click the **gear icon** ⚙️ → **Project settings**
2. Scroll down to **"Your apps"** → click the **`</>`** (Web) icon
3. Enter an app nickname (e.g. `weeklyquest-web`) → click **Register app**
4. You'll see a code block like this:

```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123:web:abc"
};
```

5. Open `js/firebase-config.js` in this project
6. **Replace the placeholder values** with your actual config

---

### Step 6: Open the App

- Open `index.html` directly in a browser, **or**
- Use a local dev server (recommended to avoid CORS issues):

```bash
# If you have Node.js:
npx -y serve .

# Or Python:
python -m http.server 8080
```

Then visit `http://localhost:8080`

---

## 🎮 Features Overview

Everything below that has a number (XP, timer lengths, streak rules, reminders…) can be changed in **⚙️ Settings** (avatar menu).

### Tab 1 — Schedule
- Tasks with date, start/end time, priority, subject and notes — as a table, hourly timetable, or cards
- ▶ on a task starts a focus session for it; minutes studied show on the task
- **Exam boost:** if a subject has an exam soon, its tasks move up one priority level (and become Critical when the exam is very close). Days are configurable.
- XP per priority is configurable (defaults 10 / 25 / 50 / 100). A finished task keeps the XP it earned, even if you change settings later.

### Tab 2 — Study 🍅
- **Focus timer (Pomodoro):** focus / short break / long break, session dots, auto-start options, sound, XP per session. Keeps running across page reloads.
- Linked to a subject and a task, so the stats know what you studied
- **Log time manually** for study done away from the app
- **Daily goal** progress bar
- **Streak 🔥:** a day counts if you finish N tasks *or* study M minutes (both configurable). **Freezes** forgive missed days each week.
- **Exams countdown:** "3 days left", coloured by urgency
- **Subjects this week:** hours studied vs. each subject's weekly target (set in 📚 Subjects)

### Tab 3 — Week Review
- Weekly XP (tasks + focus sessions), stars, level, completion rate
- Benefits / Negative / Improvements notes, level progression, badges, day-by-day XP and study minutes

### Tab 4 — Stats 📊
- Study minutes per day (with table view), minutes per subject, best focus hour, and a GitHub-style heatmap (12 / 26 / 52 weeks)

### Tab 5 — Partner 🤝
- Weekly invite code; connecting links **both** of you (each sees the other)
- Partner's week XP, stars, tasks, study hours, streak, and **🟢 studying now** status (can be turned off)
- **👊 Nudge** your partner (cooldown configurable; they can disable receiving nudges)
- **🏁 Weekly challenge:** set your own target (hours, XP or tasks); your partner sees your progress
- Only connected partners can read your profile, tasks and study sessions. Subjects, exams and notes stay private.

### 🔔 Notifications
Enable from the avatar menu. Reminders for tasks starting soon, a daily study reminder, exam countdown days, timer end, and nudges.
They work while WeeklyQuest is open (a browser tab or the installed app) — there is no push server.

### 🌐 Arabic
Switch language from the avatar menu, the login screen, or Settings. The whole layout flips right-to-left.

---

## 🏆 Achievement Badges

| Badge | Requirement |
|---|---|
| 🗡️ First Quest | Complete 1 task |
| ⚔️ Warrior | Complete 10 tasks |
| 🛡️ Knight | Complete 50 tasks |
| 🔥 Critical Hit | Complete a Critical task |
| 🌟 On Fire | 3-day streak |
| 💫 Week Warrior | 7-day streak |
| 🌙 Unstoppable | 30-day streak |
| ⚡ Energized | Earn 500 XP total |
| 🌩️ Thunder Lord | Earn 5000 XP total |
| 🏆 Perfect Day | Complete all tasks in a day |
| 🍅 Focused | Finish a focus session |
| 📖 Bookworm | Study 10 hours |
| 🧠 Scholar | Study 50 hours |
| 👑 Royalty | Reach Level 5 |
| 🤝 Accountable | Connect with a partner |
| 🏷️ Organizer | Create 3 subjects |

---

## 📁 File Structure

```
├── index.html              # Main page
├── sw.js                   # Service worker (notifications on phones, installable app)
├── manifest.json, icon.svg # PWA metadata
├── css/style.css           # Styling (themes, glassmorphism, RTL)
├── js/
│   ├── firebase-config.js  # 🔑 Your Firebase config goes here
│   ├── app.js              # Auth, schedule, subjects, week review, wiring
│   ├── settings.js         # All configurable values + Settings window
│   ├── i18n.js             # English / Arabic text
│   ├── study.js            # Focus timer, exams, streak, subject targets
│   ├── stats.js            # Charts
│   ├── partner.js          # Partner link, nudges, challenge
│   ├── notify.js           # Notifications and reminders
│   ├── guide.js            # First-run guide, tab hints, header help
│   ├── assistant.js        # Built-in assistant (rule-based, works offline)
│   ├── assistant-kb.js     # Its answers about how the site works
│   ├── assistant-claude.js # Optional: Claude answers in the assistant (tools run here)
│   ├── attachments.js      # Files and links on tasks
│   ├── dates.js, store.js  # Shared helpers
├── worker/                 # Optional Cloudflare Worker that connects the assistant to Claude
├── firestore.rules         # Security rules for Firestore
└── SETUP.md                # This file
```

---

## ✨ Optional: let Claude answer in the assistant

The assistant works on its own. To have Claude answer instead (any wording, any
language, and it still edits your tasks), deploy the small worker in `worker/`
and paste its link in **Settings → Assistant**. Steps: [`worker/README.md`](worker/README.md).
