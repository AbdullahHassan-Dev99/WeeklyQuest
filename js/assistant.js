// ─── assistant.js ─────────────────────────────────────
// A built-in helper that understands short commands in Egyptian Arabic or
// English and runs them on this site only (tasks, subjects, exams, timer,
// study log, questions, study plans). Everything is parsed here in the
// browser. When Claude is switched on in Settings (assistant-claude.js),
// Claude answers instead and this helper is the fallback.
import { store, on } from './store.js';
import { settings, calcLevel, saveSettings } from './settings.js';
const calcLevelNum = xp => calcLevel(xp).level;
import { getLang, fillText, arCount, clock } from './i18n.js';
import { toISODate, todayISO, parseISODate, addDays, daysUntil, weekDays } from './dates.js';
import { minutesOn, minutesInDays, computeStreak } from './study.js';
import { kbFind, kbAnswer, kbInit } from './assistant-kb.js';
import { claudeReady, claudeTurn, claudeText, whyText, resetClaude, getSkills, putSkill, dropSkill, stopClaude, wasStopped, pauseTurn, getChatState, setChatState, transcribe, warmVoice } from './assistant-claude.js';
import { loadChats, saveChat, deleteChat, snapshotHtml } from './ai-extras.js';
import { canListen, listen, stopListening, cancelListening, isListening, isWriting, voiceWaits, voiceLang, IOS } from './voice.js';
import { renderMath } from './ai-pdf.js';
import { readAttachment, smallPicture, FileError, ACCEPT as FILE_ACCEPT, MAX_FILES, MAX_FILE_MB } from './ai-files.js';
import { funInit, funRoute, gameTurn, endGame, gamesMenu, notUnderstood, teachRoute, aliasOf, loadReminders, stopReminders, remindIn, randomFact } from './assistant-fun.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));

// ══════════════════════════════════════════════════════
//  TEXT
// ══════════════════════════════════════════════════════
const TX = {
  en: {
    hist: 'History', histTitle: '🕘 Chat history', histEmpty: 'No saved chats yet.', histNew: '➕ New chat', histBack: '← Back', histDel: 'Delete', histDelAsk: 'Delete this chat?', histNote: 'Chats are kept on this device.', newChat: 'New chat',
    mic: 'Speak — it keeps listening until you tap again', micLang: 'Voice language: tap to switch Arabic / English', micNo: 'The microphone doesn\'t work in this browser. Open the site in Chrome or Safari itself, not inside another app.', micDenied: 'Allow the microphone for this site (the 🔒 icon next to the address) and try again.', micErr: 'Couldn\'t hear you ({e}). Try again.', listening: 'Listening… speak now',
    micDeniedIos: 'The iPhone is blocking the microphone. In Settings, open Safari (or Chrome, if you use it), turn on Microphone, then come back and try again.',
    micWriting: 'Writing what you said…', micNothing: 'I didn\'t hear any words 🎤 Move closer to the mic and try again.',
    micSilent: 'The mic is open but no sound is coming in. End any call or app that uses the mic, then try again.',
    micBusy: 'Another app or a call is using the mic. Close it and try again.', micNone: 'I can\'t find a microphone on this device.',
    micNeedsAi: 'Voice typing here needs the AI. Turn it on in ⚙️ Settings.', micWrite: 'I heard you but couldn\'t write it: {why}.',
    aiStop: 'Stop', aiBusy: '⏳ The AI is busy right now. Tap “Try again” in a bit (your message and files are kept).', aiFailed: '⚠️ {why}.', aiRetry: '🔁 Try again',
    slashCreate: 'Create skill', slashCreateSub: 'Save a command the assistant will remember', slashNone: 'No skill called that. Pick “Create skill” to make one.',
    skTitle: '✨ Create skill', skEditTitle: '✏️ Edit skill', skIntro: 'A <b>skill</b> is a saved command. Give it a name, the words you\'ll say, and what the assistant should do. Later just type <b>/</b> and pick it, or say its words.',
    skName: 'Name', skNamePh: 'e.g. Morning routine', skTrig: 'When I say', skTrigPh: 'e.g. morning routine, good morning (comma between them)',
    skSteps: 'What it should do', skStepsPh: 'Write the steps like you\'d tell a person, e.g.\n1. Add gym at 7am today\n2. Add study at 8am for 2 hours\n3. Start a 45-minute pomodoro',
    skSave: 'Save skill', skCancel: 'Cancel', skDelete: 'Delete', skSaved: '✅ Saved the skill <b>{name}</b>. Type <b>/</b> to use it.', skDeleted: '🗑️ Deleted the skill <b>{name}</b>.',
    skNeed: 'Write a name and what it should do.', skFull: 'You already have 30 skills. Delete one first.', skFail: 'Couldn\'t save the skill.', skNeedAi: 'Skills run with the AI. Turn on “Use the smart AI” in Settings → Assistant.',
    skEdit: 'Edit', skConfirmDel: 'Delete the skill “{name}”?',
    fileNeedsAi: 'To send pictures and files, turn on “Use the smart AI” in Settings → Assistant.', fileReading: 'Reading {name}…', fileTooBig: '{name} is bigger than {mb} MB.', fileType: 'I can\'t read {name}. Send a picture, PDF, Word (.docx) or text file.', fileOldDoc: '{name} is an old Word file (.doc). Save it as .docx and send it again.', fileFailed: 'Couldn\'t read {name}.', fileMax: 'Up to {n} files per message.', fileRemove: 'Remove',
    title: 'Assistant', ph: 'Tell me what to do…', send: 'Send', attach: 'Attach a picture or file', clear: 'Clear chat', close: 'Close',
    hello: 'Hi {name}! Tell me what to do on the site and I\'ll do it. Type <b>help</b> to see what I understand.',
    notUnderstood: 'I didn\'t get that. Try one of these, or type <b>help</b>:',
    asTask: '➕ Add it as a task',
    added: '✅ Added <b>{name}</b> — {when}{extra}',
    noName: 'What\'s the task? e.g. <i>add study physics tomorrow at 5</i>',
    done: '✅ Marked <b>{name}</b> as done (+{xp} XP).', alreadyDone: '<b>{name}</b> is already done.',
    undone: '↩️ <b>{name}</b> is pending again.', notDoneYet: '<b>{name}</b> isn\'t done yet.',
    confirmDel: 'Delete <b>{name}</b> ({when})?', deleted: '🗑️ Deleted <b>{name}</b>.',
    yes: 'Yes', no: 'No', cancelled: 'OK, cancelled.',
    moved: '✏️ Updated <b>{name}</b> — {changes}', nothingToChange: 'What should I change in <b>{name}</b>? Give a day, time or priority.',
    notFound: 'I couldn\'t find a task matching <b>{q}</b>.', whichOne: 'Which one?', needWhich: 'Which task? Write part of its name.',
    listHead: '{when}: {n} tasks{filter}', listEmpty: 'Nothing on {when}{filter}.', pendingOnly: ' still to do',
    subjAdded: '📚 Added the subject <b>{name}</b>.', subjExists: 'You already have <b>{name}</b>.', subjNeedName: 'What\'s the subject called?',
    subjList: 'Your subjects: {list}', subjNone: 'You have no subjects yet. Say <i>add subject physics</i>.',
    examAdded: '📝 Added the exam <b>{name}</b> on {when}.', examNeedDate: 'When is the exam? e.g. <i>add exam physics on 20/12</i>',
    examNeedName: 'Which exam? e.g. <i>add exam physics on Thursday</i>',
    examList: 'Coming exams:', examNone: 'No exams coming up.', examIn: '{name} — {when} ({days})',
    daysLeft: 'in {n} days', today: 'today', tomorrow: 'tomorrow',
    examWhen: '📝 <b>{name}</b> is on {when} ({days}).',
    timerStarted: '⏱️ Focus timer started{on}.', timerResumed: '▶️ Timer resumed.', timerRunning: 'The timer is already running.',
    timerPaused: '⏸️ Timer paused.', timerStopped: '⏹️ Timer stopped.', timerIdle: 'The timer isn\'t running.',
    onTask: ' on <b>{name}</b>',
    logged: '✍️ Logged {min} min of study{subj}.', logNeedMin: 'How many minutes? e.g. <i>log 45 minutes physics</i>',
    studied: '📊 You studied {time} {when}.', xpIs: '⚡ You have {xp} XP. Streak: 🔥 {streak} days.',
    planNeedExam: 'I need an exam to plan for. Add one first, e.g. <i>add exam physics on 20/12</i>',
    planTooLate: 'The exam <b>{name}</b> is too close to plan study days.',
    planPreview: 'Plan for <b>{name}</b> ({when}): {n} sessions of {min} min at {time}:',
    planAdd: '✅ Add them', planAdded: '✅ Added {n} sessions.', planSession: 'Study {name} ({i}/{n})', planReview: 'Final review: {name}',
    undo: '↩️ Undo', undoneAction: '↩️ Undone.', open: '✏️ Open', show: '📅 Show',
    error: '⚠️ Something went wrong: {msg}',
    at: 'at {t}', from: '{a}–{b}', prio: 'priority {p}', subject: 'subject {s}',
    prioNames: { low: 'low', medium: 'medium', high: 'high', critical: 'critical' },
    help: `<b>Things you can tell me:</b>
<ul>
<li><b>Add a task:</b> <i>add study physics tomorrow from 5 to 7 high priority</i></li>
<li><b>Finish:</b> <i>done study physics</i></li>
<li><b>Move / change:</b> <i>move study physics to Saturday at 8</i> · <i>make gym critical</i></li>
<li><b>Delete:</b> <i>delete gym</i></li>
<li><b>See tasks:</b> <i>what do I have tomorrow?</i> · <i>what's left today?</i></li>
<li><b>Subjects:</b> <i>add subject chemistry</i> · <i>my subjects</i></li>
<li><b>Exams:</b> <i>add exam physics on 20/12 at 9am</i> · <i>my exams</i> · <i>when is the physics exam?</i></li>
<li><b>Timer:</b> <i>start timer on study physics</i> · <i>pause timer</i> · <i>stop timer</i></li>
<li><b>Study log:</b> <i>log 45 minutes physics</i> · <i>how much did I study today?</i></li>
<li><b>Plan:</b> <i>make a study plan for the physics exam</i></li>
<li><b>Repeat:</b> <i>add gym every day at 7pm</i> · <i>reading every Saturday and Tuesday for a month</i></li>
<li><b>All at once:</b> <i>move all today's tasks to tomorrow</i> · <i>mark all done</i> · <i>delete all done tasks</i></li>
<li><b>Overview:</b> <i>what did I miss?</i> · <i>how many tasks today?</i> · <i>what do I have this week?</i> · <i>what did I do today?</i></li>
<li><b>More:</b> <i>call mom in an hour</i> · <i>find review</i> · <i>rename gym to workout</i> · <i>copy gym to friday</i> · <i>when am I free tomorrow?</i> · <i>my goal</i> · <i>timer status</i></li>
<li><b>Study &amp; breaks:</b> <i>I want to study chemistry</i> · <i>take a break</i> · <i>done studying</i> · <i>I studied 2 hours of math</i></li>
<li><b>Shift &amp; arrange:</b> <i>push gym an hour</i> · <i>move study 30 minutes earlier</i> · <i>plan my day</i></li>
<li><b>Notes &amp; links:</b> <i>add a note to gym: bring shoes</i> · <i>add link https://… to study physics</i></li>
<li><b>The site:</b> <i>open stats</i> · <i>make the theme blue</i> · <i>switch to arabic</i> · <i>delete subject chemistry</i> · <i>which subject did I study most?</i></li>
<li><b>Advice:</b> <i>what should I do now?</i> · <i>what should I study?</i> · <i>when is gym?</i></li>
<li><b>Fun:</b> <i>let's play</i> · <i>flip a coin</i> · <i>rock paper scissors</i> · <i>tell me a riddle</i> · <i>tell me a joke</i> · <i>fun fact</i></li>
<li><b>Sums &amp; dates:</b> <i>15% of 200</i> · <i>12 × 7</i> · <i>150 minutes in hours</i> · <i>what day is 20/12?</i> · <i>how many days until Friday?</i></li>
<li><b>Quick reminders:</b> <i>remind me in 10 minutes to drink water</i> · <i>my reminders</i></li>
<li><b>Pick for me:</b> <i>physics or chemistry?</i> · <i>pick a number from 1 to 10</i></li>
<li><b>Teach me:</b> <i>when I say "yalla" it means "start the timer"</i> · <i>what did I teach you?</i></li>
<li><b>Talk naturally:</b> <i>add gym tomorrow at 6 and delete reading</i> · then <i>move it to 8</i> / <i>delete it</i></li>
</ul>
Days: today, tomorrow, Saturday, next week, in 3 days, 20/12. Times: at 5, 5pm, 17:30, from 5 to 7, for 2 hours.`,
    chips: ['what should I do now?', 'what do I have today?', 'add study physics tomorrow at 5', 'my exams', 'start timer', 'help'],
    qName: 'What\'s the task called?', qDate: 'Which day?', qTime: 'What time?', qAmPm: 'Morning or evening?',
    qPrio: 'What priority?', qSubj: 'Which subject?', qTimerTask: 'Start the timer on which task?', qLogSubj: 'Which subject was it?',
    qPlanExam: 'Plan for which exam?', qPlanMin: 'How long is each session?', qPlanTime: 'What time should the sessions start?',
    qExamName: 'Which exam? (name or subject)', qExamDate: 'When is the exam?', qExamTime: 'What time is the exam?', qExamSubj: 'Which subject is the exam for?',
    qChange: 'What should I change in <b>{name}</b>? Tell me a day, a time or a priority.', qWhichTask: 'Which task?',
    orType: 'Pick one, or type your answer.', didntGet: 'I didn\'t get that answer. Pick a button or try again.',
    skipRest: '⏭️ Defaults for the rest', noTime: 'No time', noSubject: 'No subject', noTask: 'No task', cancelQ: '✖ Cancel',
    afterTomorrow: 'After tomorrow', minutesN: '{n} min',
    hiBack: 'Hi {name}! 👋', dayLine: 'Today you have {n} tasks, {left} still to do.', dayFree: 'Nothing planned for today yet.',
    nextExam: 'Next exam: <b>{name}</b> {days}.', whatNow: 'What should I do?',
    howAreYou: 'I\'m good, thanks! 😊', welcome: 'You\'re welcome! 🙌', bye: 'Bye {name}! 👋 Good luck.', okBack: 'OK 👍 Tell me if you need anything.',
    whoAmI: 'I\'m the WeeklyQuest assistant 🤖. I work inside this site only: I add and change your tasks, subjects and exams, run the timer, log study time and make study plans. Type <b>help</b> to see examples.',
  },
  ar: {
    hist: 'السجل', histTitle: '🕘 المحادثات القديمة', histEmpty: 'مفيش محادثات محفوظة لسه.', histNew: '➕ محادثة جديدة', histBack: '→ رجوع', histDel: 'امسح', histDelAsk: 'تمسح المحادثة دي؟', histNote: 'المحادثات محفوظة على الجهاز ده.', newChat: 'محادثة جديدة',
    mic: 'اتكلم — بيفضل يسمع لحد ما تدوس تاني', micLang: 'لغة الصوت: دوس عشان تبدل عربي / English', micNo: 'المايك مش شغال في المتصفح ده. افتح الموقع من Chrome أو Safari نفسه، مش من جوه تطبيق تاني.', micDenied: 'اسمح للمايك في الموقع (علامة 🔒 جنب العنوان) وجرب تاني.', micErr: 'مسمعتكش ({e}). جرب تاني.', listening: 'بسمعك… اتكلم',
    micDeniedIos: 'الآيفون مانع المايك. من الإعدادات افتح Safari (أو Chrome لو بتستعمله) وشغّل Microphone، وارجع جرب تاني.',
    micWriting: 'بكتب اللي قلته…', micNothing: 'مسمعتش كلام 🎤 قرّب من المايك وجرب تاني.',
    micSilent: 'المايك مفتوح بس مفيش صوت واصل. اقفل أي مكالمة أو تطبيق بيستعمل المايك وجرب تاني.',
    micBusy: 'فيه مكالمة أو تطبيق تاني بيستعمل المايك. اقفله وجرب تاني.', micNone: 'مش لاقي مايك في الجهاز ده.',
    micNeedsAi: 'الكلام بالصوت هنا محتاج الـ AI. شغّله من ⚙️ الإعدادات.', micWrite: 'سمعتك بس معرفتش أكتبها: {why}.',
    aiStop: 'وقّف', aiBusy: '⏳ الـ AI عليه ضغط دلوقتي. دوس “جرب تاني” كمان شوية (رسالتك وملفاتك محفوظين).', aiFailed: '⚠️ {why}.', aiRetry: '🔁 جرب تاني',
    slashCreate: 'Create skill', slashCreateSub: 'احفظ أمر المساعد يفتكره', slashNone: 'مفيش skill بالاسم ده. اختار “Create skill” عشان تعمل واحد.',
    skTitle: '✨ Create skill', skEditTitle: '✏️ تعديل skill', skIntro: 'الـ <b>skill</b> أمر محفوظ: تديله اسم، والكلام اللي هتقوله، والمساعد يعمل إيه. بعد كده اكتب <b>/</b> واختاره، أو قول كلامه.',
    skName: 'الاسم', skNamePh: 'مثلاً روتين الصبح', skTrig: 'لما أقول', skTrigPh: 'مثلاً روتين الصبح، صباح الخير (افصل بفاصلة)',
    skSteps: 'يعمل إيه', skStepsPh: 'اكتب الخطوات كأنك بتقولها لحد، مثلاً:\n1. ضيف رياضة 7 الصبح النهارده\n2. ضيف مذاكرة 8 لمدة ساعتين\n3. شغّل pomodoro 45 دقيقة',
    skSave: 'احفظ', skCancel: 'إلغاء', skDelete: 'امسح', skSaved: '✅ حفظت الـ skill <b>{name}</b>. اكتب <b>/</b> عشان تستعمله.', skDeleted: '🗑️ مسحت الـ skill <b>{name}</b>.',
    skNeed: 'اكتب الاسم والمساعد يعمل إيه.', skFull: 'عندك 30 skill خلاص. امسح واحد الأول.', skFail: 'معرفتش أحفظ الـ skill.', skNeedAi: 'الـ skills بتشتغل بالـ AI. شغّل “استخدم الـ AI الذكي” من الإعدادات ← المساعد.',
    skEdit: 'تعديل', skConfirmDel: 'تمسح الـ skill “{name}”؟',
    fileNeedsAi: 'عشان تبعت صور وملفات، شغّل “استخدم الـ AI الذكي” من الإعدادات ← المساعد.', fileReading: 'بقرا {name}…', fileTooBig: '{name} أكبر من {mb} ميجا.', fileType: 'مش هقدر أقرا {name}. ابعت صورة أو PDF أو Word (.docx) أو ملف نصي.', fileOldDoc: '{name} ملف Word قديم (.doc). احفظه .docx وابعته تاني.', fileFailed: 'معرفتش أقرا {name}.', fileMax: 'لحد {n} ملفات في الرسالة.', fileRemove: 'شيل',
    title: 'المساعد', ph: 'قولي أعمل إيه…', send: 'ابعت', attach: 'ارفق صورة أو ملف', clear: 'امسح المحادثة', close: 'قفل',
    hello: 'أهلاً يا {name}! قولي عايز تعمل إيه في الموقع وأنا أعمله. اكتب <b>مساعدة</b> تشوف أنا بفهم إيه.',
    notUnderstood: 'مفهمتش قصدك. جرب حاجة من دول، أو اكتب <b>مساعدة</b>:',
    asTask: '➕ ضيفها كمهمة',
    added: '✅ ضفت <b>{name}</b> — {when}{extra}',
    noName: 'المهمة اسمها إيه؟ مثلاً: <i>ضيف مذاكرة فيزيا بكرة الساعة 5</i>',
    done: '✅ علّمت <b>{name}</b> إنها خلصت (+{xp} XP).', alreadyDone: '<b>{name}</b> خلصانة أصلاً.',
    undone: '↩️ رجعت <b>{name}</b> لسه متعملتش.', notDoneYet: '<b>{name}</b> لسه مخلصتش أصلاً.',
    confirmDel: 'أمسح <b>{name}</b> ({when})؟', deleted: '🗑️ مسحت <b>{name}</b>.',
    yes: 'أيوه', no: 'لأ', cancelled: 'تمام، لغيت.',
    moved: '✏️ عدلت <b>{name}</b> — {changes}', nothingToChange: 'أغير إيه في <b>{name}</b>؟ قولي يوم أو ساعة أو أولوية.',
    notFound: 'ملقيتش مهمة اسمها <b>{q}</b>.', whichOne: 'أنهي واحدة؟', needWhich: 'أنهي مهمة؟ اكتب جزء من اسمها.',
    listHead: '{when}: {n} مهمة{filter}', listEmpty: 'مفيش حاجة {when}{filter}.', pendingOnly: ' لسه متعملتش',
    subjAdded: '📚 ضفت مادة <b>{name}</b>.', subjExists: 'مادة <b>{name}</b> موجودة أصلاً.', subjNeedName: 'اسم المادة إيه؟',
    subjList: 'موادك: {list}', subjNone: 'لسه مفيش مواد. قول <i>ضيف مادة فيزيا</i>.',
    examAdded: '📝 ضفت امتحان <b>{name}</b> يوم {when}.', examNeedDate: 'الامتحان إمتى؟ مثلاً: <i>ضيف امتحان فيزيا يوم 20/12</i>',
    examNeedName: 'امتحان إيه؟ مثلاً: <i>ضيف امتحان فيزيا يوم الخميس</i>',
    examList: 'الامتحانات الجاية:', examNone: 'مفيش امتحانات جاية.', examIn: '{name} — {when} ({days})',
    daysLeft: 'فاضل {n} يوم', today: 'النهاردة', tomorrow: 'بكرة',
    examWhen: '📝 امتحان <b>{name}</b> يوم {when} ({days}).',
    timerStarted: '⏱️ شغلت تايمر المذاكرة{on}.', timerResumed: '▶️ كملت التايمر.', timerRunning: 'التايمر شغال أصلاً.',
    timerPaused: '⏸️ وقفت التايمر مؤقتاً.', timerStopped: '⏹️ قفلت التايمر.', timerIdle: 'التايمر مش شغال.',
    onTask: ' على <b>{name}</b>',
    logged: '✍️ سجلت {min} دقيقة مذاكرة{subj}.', logNeedMin: 'كام دقيقة؟ مثلاً: <i>سجل 45 دقيقة فيزيا</i>',
    studied: '📊 ذاكرت {time} {when}.', xpIs: '⚡ معاك {xp} XP. السلسلة: 🔥 {streak} يوم.',
    planNeedExam: 'محتاج امتحان أعمل عليه الخطة. ضيف واحد الأول، مثلاً: <i>ضيف امتحان فيزيا يوم 20/12</i>',
    planTooLate: 'امتحان <b>{name}</b> قريب أوي ومفيش أيام أوزع عليها.',
    planPreview: 'خطة <b>{name}</b> ({when}): {n} جلسة، كل جلسة {min} دقيقة الساعة {time}:',
    planAdd: '✅ ضيفهم', planAdded: '✅ ضفت {n} جلسة مذاكرة.', planSession: 'مذاكرة {name} ({i}/{n})', planReview: 'مراجعة نهائية: {name}',
    undo: '↩️ تراجع', undoneAction: '↩️ رجعتها زي ما كانت.', open: '✏️ افتح', show: '📅 وريني',
    error: '⚠️ حصلت مشكلة: {msg}',
    at: 'الساعة {t}', from: 'من {a} لـ {b}', prio: 'أولوية {p}', subject: 'مادة {s}',
    prioNames: { low: 'قليلة', medium: 'متوسطة', high: 'عالية', critical: 'حرجة' },
    help: `<b>تقدر تقولي:</b>
<ul>
<li><b>تضيف مهمة:</b> <i>ضيف مذاكرة فيزيا بكرة من 5 لـ 7 أولوية عالية</i></li>
<li><b>تخلّص مهمة:</b> <i>خلصت مذاكرة فيزيا</i></li>
<li><b>تنقل / تغير:</b> <i>أجل مذاكرة فيزيا للسبت الساعة 8</i> · <i>خلي الجيم حرجة</i></li>
<li><b>تمسح:</b> <i>امسح الجيم</i></li>
<li><b>تشوف مهامك:</b> <i>عندي إيه بكرة؟</i> · <i>فاضل إيه النهاردة؟</i></li>
<li><b>المواد:</b> <i>ضيف مادة كيميا</i> · <i>موادي</i></li>
<li><b>الامتحانات:</b> <i>ضيف امتحان فيزيا يوم 20/12 الساعة 9 الصبح</i> · <i>امتحاناتي</i> · <i>امتحان الفيزيا إمتى؟</i></li>
<li><b>التايمر:</b> <i>شغل التايمر على مذاكرة فيزيا</i> · <i>وقف التايمر</i> · <i>اقفل التايمر</i></li>
<li><b>تسجيل مذاكرة:</b> <i>سجل 45 دقيقة فيزيا</i> · <i>ذاكرت قد إيه النهاردة؟</i></li>
<li><b>خطة:</b> <i>اعملي خطة مذاكرة لامتحان الفيزيا</i></li>
<li><b>تكرار:</b> <i>ضيف جيم كل يوم الساعة 7 بالليل</i> · <i>قراية كل سبت وتلات لمدة شهر</i></li>
<li><b>مرة واحدة:</b> <i>أجل كل مهام النهاردة لبكرة</i> · <i>خلصت كل حاجة</i> · <i>امسح كل المهام اللي خلصت</i></li>
<li><b>نظرة عامة:</b> <i>إيه اللي فاتني؟</i> · <i>عندي كام مهمة؟</i> · <i>الأسبوع ده عندي إيه؟</i> · <i>عملت إيه النهاردة؟</i></li>
<li><b>كمان:</b> <i>كلم ماما بعد ساعة</i> · <i>دور على مراجعة</i> · <i>غير اسم الجيم لـ تمرين</i> · <i>كرر الجيم الجمعة</i> · <i>امتى فاضي بكرة؟</i> · <i>هدفي</i> · <i>التايمر فاضل فيه قد إيه؟</i></li>
<li><b>المذاكرة والبريك:</b> <i>عايز أذاكر كيميا</i> · <i>بريك</i> · <i>كفاية كده</i> · <i>ذاكرت ساعتين رياضة</i></li>
<li><b>تقديم وتأجيل:</b> <i>أجل الجيم ساعة</i> · <i>قدّم المذاكرة نص ساعة</i> · <i>نظملي يومي</i></li>
<li><b>ملاحظات ولينكات:</b> <i>ضيف ملاحظة للجيم: هات الشوز</i> · <i>ضيف لينك https://… لمذاكرة فيزيا</i></li>
<li><b>الموقع:</b> <i>افتح الإحصائيات</i> · <i>خلي الثيم أزرق</i> · <i>غير اللغة إنجليزي</i> · <i>امسح مادة كيميا</i> · <i>أكتر مادة ذاكرتها</i> · وبفهم الفرانكو كمان: <i>ezayak</i></li>
<li><b>نصيحة:</b> <i>أعمل إيه دلوقتي؟</i> · <i>أذاكر إيه؟</i> · <i>الجيم إمتى؟</i></li>
<li><b>تسلية:</b> <i>يلا نلعب</i> · <i>ملك ولا كتابة</i> · <i>حجر ورقة مقص</i> · <i>قولي فزورة</i> · <i>قولي نكتة</i> · <i>قولي معلومة</i></li>
<li><b>حسابات وتواريخ:</b> <i>15% من 200</i> · <i>12 × 7</i> · <i>150 دقيقة كام ساعة</i> · <i>يوم 20 هيبقى يوم إيه؟</i> · <i>فاضل كام يوم على الجمعة؟</i></li>
<li><b>تذكير سريع:</b> <i>فكرني بعد 10 دقايق أشرب مية</i> · <i>تذكيراتي</i></li>
<li><b>اختارلي:</b> <i>أذاكر فيزيا ولا كيمياء؟</i> · <i>اختارلي رقم من 1 لـ 10</i></li>
<li><b>علّمني:</b> <i>لما أقول «اشطا» يعني «تمام»</i> · <i>علمتك إيه؟</i></li>
<li><b>اتكلم براحتك:</b> <i>ضيف جيم بكرة الساعة 6 وامسح القراية</i> · وبعدها <i>أجلها للساعة 8</i> / <i>امسحها</i></li>
</ul>
الأيام: النهاردة، بكرة، بعد بكرة، السبت، الأسبوع الجاي، بعد 3 أيام، 20/12. الوقت: الساعة 5، 5 العصر، 17:30، من 5 لـ 7، لمدة ساعتين.`,
    chips: ['أعمل إيه دلوقتي؟', 'عندي إيه النهاردة؟', 'ضيف مذاكرة فيزيا بكرة الساعة 5', 'امتحاناتي', 'شغل التايمر', 'مساعدة'],
    qName: 'المهمة اسمها إيه؟', qDate: 'يوم إمتى؟', qTime: 'الساعة كام؟', qAmPm: 'الصبح ولا بالليل؟',
    qPrio: 'أولويتها إيه؟', qSubj: 'تبع أنهي مادة؟', qTimerTask: 'أشغل التايمر على أنهي مهمة؟', qLogSubj: 'كانت مذاكرة أنهي مادة؟',
    qPlanExam: 'أعمل الخطة لأنهي امتحان؟', qPlanMin: 'كل جلسة قد إيه؟', qPlanTime: 'الجلسات تبدأ الساعة كام؟',
    qExamName: 'امتحان إيه؟ (الاسم أو المادة)', qExamDate: 'الامتحان إمتى؟', qExamTime: 'الامتحان الساعة كام؟', qExamSubj: 'الامتحان ده تبع أنهي مادة؟',
    qChange: 'أغير إيه في <b>{name}</b>؟ قولي يوم أو ساعة أو أولوية.', qWhichTask: 'أنهي مهمة؟',
    orType: 'اختار، أو اكتب الرد بنفسك.', didntGet: 'مفهمتش الرد. اختار من الزراير أو اكتبه تاني.',
    skipRest: '⏭️ الباقي عادي', noTime: 'من غير ميعاد', noSubject: 'من غير مادة', noTask: 'من غير مهمة', cancelQ: '✖ إلغاء',
    afterTomorrow: 'بعد بكرة', minutesN: '{n} دقيقة',
    hiBack: 'وعليكم السلام يا {name}! 👋', hiPlain: 'أهلاً يا {name}! 👋', dayLine: 'النهاردة عندك {n} مهمة، فاضل منهم {left}.', dayFree: 'لسه مفيش حاجة متسجلة النهاردة.',
    nextExam: 'أقرب امتحان: <b>{name}</b> ({days}).', whatNow: 'تحب أعملك إيه؟',
    howAreYou: 'الحمد لله تمام، وإنت؟ 😊', welcome: 'العفو يا باشا! 🙌', bye: 'مع السلامة يا {name}! 👋 بالتوفيق.', okBack: 'تمام 👍 لو محتاج حاجة قولي.',
    whoAmI: 'أنا مساعد WeeklyQuest 🤖. بشتغل جوه الموقع ده بس: بضيف وأعدل مهامك وموادك وامتحاناتك، وأشغل التايمر، وأسجل المذاكرة، وأعملك خطط مذاكرة. اكتب <b>مساعدة</b> تشوف أمثلة.',
  },
};
let L = 'en';
const tr = (k, vars) => fillText(TX[L][k] ?? TX.en[k] ?? k, vars);

// ══════════════════════════════════════════════════════
//  NORMALISING (character-for-character, so positions line up)
// ══════════════════════════════════════════════════════
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩', FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const MAP = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ة': 'ه', 'ى': 'ي', 'ؤ': 'و', 'ئ': 'ي', '،': ',', '؟': '?', '٫': '.' };
function prep(s) {
  return String(s || '').replace(/[ً-ْـ‏‎]/g, '').replace(/[“”«»]/g, '"').replace(/\s+/g, ' ').trim();
}
function norm(s) {
  let out = '';
  for (const ch of s) {
    let c = MAP[ch] ?? ch;
    const d = AR_DIGITS.indexOf(c), f = FA_DIGITS.indexOf(c);
    if (d >= 0) c = String(d); else if (f >= 0) c = String(f);
    c = c.toLowerCase();
    out += c.length === 1 ? c : ch;     // keep 1:1
  }
  return out;
}
export const normText = s => norm(prep(s));

const SEP = '[\\s,.:;!?()\\-"]';
const word = body => new RegExp(`(^|${SEP})(${body})(?=$|${SEP})`, 'g');

/** Parsing context: the text, its normalised form, and which characters were "used". */
class Ctx {
  constructor(text) {
    this.orig = prep(text);
    this.n = norm(this.orig);
    this.used = new Array(this.n.length).fill(false);
  }
  /** Find a whole-word match that isn't used yet; mark it used. */
  take(body, { keep = false, test = null } = {}) {
    const re = word(body);
    let m;
    while ((m = re.exec(this.n))) {
      const start = m.index + m[1].length, end = start + m[2].length;
      if (this.used.slice(start, end).some(Boolean)) { re.lastIndex = m.index + 1; continue; }
      if (test && !test(m)) { re.lastIndex = m.index + 1; continue; }
      if (!keep) for (let i = start; i < end; i++) this.used[i] = true;
      return { text: m[2], g: m.groups || {}, start, end };
    }
    return null;
  }
  has(body) { return !!this.take(body, { keep: true }); }
  /** The original words that weren't used by anything. */
  rest() {
    let s = '';
    for (let i = 0; i < this.orig.length; i++) s += this.used[i] ? ' ' : this.orig[i];
    return s.replace(/\s+/g, ' ').trim();
  }
}

// Trim command words from the front and filler words from the end of a name
function clean(s, lead, trail) {
  const leadRe = new RegExp(`^(?:${lead})(?=$|${SEP})[\\s,:]*`, 'i');
  const trailRe = new RegExp(`(?:^|[\\s,])(?:${trail})[\\s,.!?]*$`, 'i');
  let prev;
  do {
    prev = s;
    s = s.replace(/^[\s,.:;!?\-"']+|[\s,.:;!?\-"']+$/g, '');
    const n = norm(s);
    const ml = n.match(leadRe); if (ml) s = s.slice(ml[0].length);
    const n2 = norm(s);
    const mt = n2.match(trailRe); if (mt) s = s.slice(0, s.length - mt[0].length);
  } while (s !== prev);
  return s.trim();
}

// ══════════════════════════════════════════════════════
//  DATES & TIMES
// ══════════════════════════════════════════════════════
const WD = [
  ['احد', 'حد', 'sunday', 'sun'], ['اتنين', 'اثنين', 'monday', 'mon'], ['تلات', 'ثلاث', 'تلاتاء', 'ثلاثاء', 'tuesday', 'tue', 'tues'],
  ['اربع', 'اربعاء', 'wednesday', 'wed'], ['خميس', 'thursday', 'thu', 'thur', 'thurs'], ['جمعه', 'friday', 'fri'], ['سبت', 'saturday', 'sat'],
];
const MONTHS = [
  ['يناير', 'january', 'jan'], ['فبراير', 'february', 'feb'], ['مارس', 'march', 'mar'], ['ابريل', 'april', 'apr'],
  ['مايو', 'may'], ['يونيو', 'june', 'jun'], ['يوليو', 'july', 'jul'], ['اغسطس', 'august', 'aug'],
  ['سبتمبر', 'september', 'sep', 'sept'], ['اكتوبر', 'october', 'oct'], ['نوفمبر', 'november', 'nov'], ['ديسمبر', 'december', 'dec'],
];
const PRE = '(?:و|ف)?(?:لل|ل|ب|بال|ال)?';
const isoOf = (y, m, d) => {
  const dt = new Date(y, m - 1, d);
  return dt.getMonth() === m - 1 && dt.getDate() === d ? toISODate(dt) : null;
};

function parseDate(c) {
  const today = todayISO();
  let r;
  if ((r = c.take(`(?:يوم\\s)?(?:بعد\\sبكر[ها]|بعد\\sغد|(?:the\\s)?day\\safter\\stomorrow|after\\stomorrow)`))) return addDays(today, 2);
  if ((r = c.take(`(?:يوم\\s)?${PRE}(?:بكر[ها]|غدا|tomorrow|tmrw|tmr)`))) return addDays(today, 1);
  if ((r = c.take(`(?:${PRE}(?:نهارد[هه]|انهارد[هه])|اليوم\\sده|today|tonight)`))) return today;
  if ((r = c.take(`(?:امبارح|امس|yesterday)`))) return addDays(today, -1);
  if ((r = c.take(`(?:بعد\\s(?<n>\\d{1,3})\\s(?:يوم|ايام)|in\\s(?<n2>\\d{1,3})\\sdays?)`))) return addDays(today, +(r.g.n || r.g.n2));
  if ((r = c.take(`(?:بعد\\s(?:اسبوع|اسبوعين)|(?:ال)?اسبوع\\s(?:الجاي|اللي\\sجاي)|next\\sweek|in\\sa\\sweek)`))) return addDays(today, /اسبوعين/.test(r.text) ? 14 : 7);
  // ISO and day/month(/year)
  if ((r = c.take(`(?<y>\\d{4})-(?<m>\\d{1,2})-(?<d>\\d{1,2})`))) return isoOf(+r.g.y, +r.g.m, +r.g.d);
  if ((r = c.take(`(?:يوم\\s|on\\s)?(?<d>\\d{1,2})[/.](?<m>\\d{1,2})(?:[/.](?<y>\\d{2,4}))?`, { test: m => +m.groups.m <= 12 && +m.groups.d <= 31 }))) {
    const now = parseISODate(today);
    let y = r.g.y ? +r.g.y : now.getFullYear();
    if (y < 100) y += 2000;
    let iso = isoOf(y, +r.g.m, +r.g.d);
    if (iso && !r.g.y && iso < today) iso = isoOf(y + 1, +r.g.m, +r.g.d);
    return iso;
  }
  // 20 December / December 20
  const mn = MONTHS.flat().join('|');
  if ((r = c.take(`(?:يوم\\s|on\\s)?(?:(?<d>\\d{1,2})(?:st|nd|rd|th)?\\s(?:of\\s)?(?<mn>${mn})|(?<mn2>${mn})\\s(?<d2>\\d{1,2})(?:st|nd|rd|th)?)`))) {
    const name = r.g.mn || r.g.mn2, d = +(r.g.d || r.g.d2);
    const m = MONTHS.findIndex(list => list.includes(name)) + 1;
    const y = parseISODate(today).getFullYear();
    let iso = isoOf(y, m, d);
    if (iso && iso < today) iso = isoOf(y + 1, m, d);
    return iso;
  }
  // Weekday: "السبت", "يوم الحد", "الخميس الجاي", "next friday"
  const wdNames = WD.flat().join('|');
  if ((r = c.take(`(?<pre>يوم\\s|next\\s|on\\s|this\\s|by\\s|before\\s|قبل\\s(?:يوم\\s)?)?${PRE}(?<wd>${wdNames})(?<nx>\\s(?:الجاي|الجايه|اللي\\sجاي|اللي\\sجايه))?`, {
    test: m => {
      const ar = /[؀-ۿ]/.test(m.groups.wd);
      if (!ar) return true;
      // bare "حد/اربع/تلات/اتنين" are also words for "someone"/numbers: need "يوم" or "ال"
      return !!m.groups.pre || /^(?:و|ف)?(?:لل|ال|بال)/.test(m[2]) || ['سبت', 'خميس', 'جمعه'].includes(m.groups.wd);
    },
  }))) {
    const target = WD.findIndex(list => list.includes(r.g.wd));
    const now = parseISODate(today);
    let diff = (target - now.getDay() + 7) % 7;
    const before = /^(?:قبل|before)/.test(r.g.pre || '');
    if (r.g.nx || before || /^next/.test(r.g.pre || '')) diff = diff === 0 ? 7 : diff;
    return addDays(today, diff - (before ? 1 : 0));
  }
  // "يوم 20" / "on the 20th"
  if ((r = c.take(`(?:يوم|on\\sthe|the)\\s(?<d>\\d{1,2})(?:st|nd|rd|th)?`, { test: m => +m.groups.d >= 1 && +m.groups.d <= 31 }))) {
    const now = parseISODate(today);
    let iso = isoOf(now.getFullYear(), now.getMonth() + 1, +r.g.d);
    if (!iso || iso < today) {
      const nx = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      iso = isoOf(nx.getFullYear(), nx.getMonth() + 1, +r.g.d);
    }
    return iso;
  }
  return null;
}

const NUMW = { 'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'اربعه': 4, 'خمسه': 5, 'سته': 6, 'سبعه': 7, 'تمانيه': 8, 'ثمانيه': 8, 'تسعه': 9, 'عشره': 10, 'حداشر': 11, 'اتناشر': 12 };
const NUMWORDS = Object.keys(NUMW).sort((a, b) => b.length - a.length).join('|');
const AM = 'الصبح|صباحا|الصباح|ص|am|a\\.m\\.?|morning|in\\sthe\\smorning|الفجر|فجرا';
const PM = 'بعد\\sالضهر|بعد\\sالظهر|الضهر|الظهر|ضهرا|ظهرا|العصر|عصرا|المغرب|مغربا|بالليل|الليل|بليل|ليلا|مساء|مساءا|المسا|بالمسا|م|pm|p\\.m\\.?|evening|in\\sthe\\sevening|night|at\\snight|afternoon|in\\sthe\\safternoon|tonight';
const num = (name) => `(?<${name}>\\d{1,2}|${NUMWORDS})(?::(?<${name}m>\\d{2}))?(?:\\s?(?<${name}f>ونص|و\\sنص|وربع|و\\sربع|الا\\sربع|الا\\sتلت|وتلت|و\\sتلت|and\\sa\\shalf|thirty))?`;
const toNum = v => (/^\d+$/.test(v) ? +v : NUMW[v]);
function hm(g, name, period, flags = {}) {
  let h = toNum(g[name]);
  if (h == null || h > 24) return null;
  let m = g[name + 'm'] ? +g[name + 'm'] : 0;
  const f = g[name + 'f'] || '';
  if (/نص|half|thirty/.test(f)) m = 30; else if (/الا\s?ربع/.test(f)) { m = 45; h -= 1; } else if (/ربع/.test(f)) m = 15;
  else if (/الا\s?تلت/.test(f)) { m = 40; h -= 1; } else if (/تلت/.test(f)) m = 20;
  if (m > 59 || h < 0) return null;
  if (period === 'am') { if (h === 12) h = 0; }
  else if (period === 'pm') { if (h < 12) h += 12; }
  else if (!g[name + 'm'] || h <= 12) {
    if (h >= 1 && h <= 11) { flags.amb = true; if (flags.soft === undefined) flags.soft = h <= 6; } // could be morning or evening
    if (h >= 1 && h <= 6) h += 12;                  // best guess: bare 1–6 means afternoon
  }
  if (h === 24) h = 0;
  return h * 60 + m;
}
const periodOf = s => !s ? null : new RegExp(`^(?:${AM})$`).test(s) ? 'am' : 'pm';
const fmtHM = mins => `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

function parseTime(c, { allowBare = false } = {}) {
  let r;
  // Relative: "بعد ساعة", "بعد 20 دقيقة", "in 2 hours", "in half an hour"
  if ((r = c.take(`(?:بعد|كمان|in)\\s(?:(?<n>\\d{1,3})\\s?)?(?<u>ساعتين|ساعه\\sونص|نص\\sساعه|ربع\\sساعه|ساعه|ساعات|دقيقه|دقايق|دقائق|an?\\shour|half\\san\\shour|hours?|minutes?|mins?)`))) {
    const u = r.g.u, n = r.g.n ? +r.g.n : 1;
    const add = u === 'ساعتين' ? 120 : u === 'ساعه ونص' ? 90 : /نص|half/.test(u) ? 30 : u === 'ربع ساعه' ? 15 : /ساع|hour/.test(u) ? n * 60 : n;
    const d = new Date(), m = Math.ceil((d.getHours() * 60 + d.getMinutes() + add) / 5) * 5;
    if (m < 1440) { const out = withAlt({ start: m, end: null }, false); out.today = true; return out; }
  }
  // Range: "من 5 لـ 7", "from 5 to 7pm", "5-7 العصر"
  if ((r = c.take(`(?:(?:من|from|between)\\s)?(?:(?:ال)?ساع[هه]\\s|at\\s)?${num('a')}\\s?(?<pa>${AM}|${PM})?\\s?(?:لحد|الى|حتى|to|till|until|and|ل|لـ|-|–)\\s?ـ?\\s?(?:(?:ال)?ساع[هه]\\s)?${num('b')}\\s?(?<pb>${AM}|${PM})?`, {
    test: m => /من|from|between|ساع|at/.test(m[2]) || m.groups.pa || m.groups.pb || m.groups.am_ || m.groups.am || m.groups.bm || /[:]|ونص|وربع/.test(m[2]),
  }))) {
    let pa = periodOf(r.g.pa), pb = periodOf(r.g.pb);
    if (!pa && pb) pa = pb;
    const flags = {};
    let a = hm(r.g, 'a', pa, flags), b = hm(r.g, 'b', pb || pa, flags);
    if (a == null || b == null) return null;
    if (b <= a && b + 720 < 1440 && !pb) b += 720;
    if (b <= a) b = Math.min(a + 60, 1439);
    return withAlt({ start: a, end: b }, flags.amb && (flags.soft ? 'soft' : true));
  }
  // Single: "الساعة 5", "at 5pm", "5 العصر", "17:30"
  let start = null;
  const flags = {};
  if ((r = c.take(`(?:(?:ال)?ساع[هه]|at|@)\\s?${num('a')}\\s?(?<pa>${AM}|${PM})?`))) start = hm(r.g, 'a', periodOf(r.g.pa), flags);
  else if ((r = c.take(`${num('a')}\\s?(?<pa>${AM}|${PM})`))) start = hm(r.g, 'a', periodOf(r.g.pa), flags);
  else if ((r = c.take(`(?<a>\\d{1,2}):(?<am>\\d{2})`))) start = hm(r.g, 'a', null, flags);
  else if (allowBare === 'number' && (r = c.take(`${num('a')}`))) start = hm(r.g, 'a', null, flags);
  if (start == null) return null;
  // Duration: "لمدة ساعتين", "for 90 minutes", or a bare "ساعتين"
  let dur = null;
  const dr = c.take(`(?:(?:لمد[هه]|مدتها|for)\\s)?(?:(?<n>\\d{1,3}(?:\\.\\d)?)\\s?)?(?<u>ساعتين|ساعه\\sونص|ساعه|ساعات|نص\\sساعه|ربع\\sساعه|دقيقه|دقايق|دقائق|hours?|hrs?|h|minutes?|mins?)`, {
    test: m => /لمد|مدت|for/.test(m[2]) || allowBare,
  });
  if (dr) {
    const u = dr.g.u, n = dr.g.n ? parseFloat(dr.g.n) : 1;
    dur = u === 'ساعتين' ? 120 : u === 'ساعه ونص' ? 90 : u === 'نص ساعه' ? 30 : u === 'ربع ساعه' ? 15
      : /ساع|hour|hr|^h$/.test(u) ? Math.round(n * 60) : Math.round(n);
  }
  const end = dur ? Math.min(start + dur, 1439) : null;
  return withAlt({ start, end: end && end > start ? end : null }, flags.amb && (flags.soft ? 'soft' : true));
}

/** Times as HH:MM, plus the other reading (morning vs evening) when the hour was ambiguous. */
function withAlt({ start, end }, amb) {
  const out = { start: fmtHM(start), end: end != null ? fmtHM(end) : null };
  if (amb) {
    const flip = m => (m + 720) % 1440;
    const s2 = flip(start), e2 = end != null ? flip(end) : null;
    if (e2 == null || e2 > s2) { out.ambiguous = true; out.soft = amb === 'soft'; out.alt = { start: fmtHM(s2), end: e2 != null ? fmtHM(e2) : null }; }
  }
  return out;
}

const PRIO = [
  ['critical', 'حرج[هه]?|critical|urgent|مستعجل[هه]?|ضروري\\sجدا|مهم[هه]?\\sجدا|very\\simportant'],
  ['low', 'قليل[هه]?|واطي[هه]?|منخفض[هه]?|ضعيف[هه]?|low|مش\\sمهم[هه]?|not\\simportant'],
  ['high', 'عالي[هه]?|high|important|مهم|ضروري'],
  ['medium', 'متوسط[هه]?|medium|normal|عادي[هه]?'],
];
function parsePriority(c) {
  for (const [p, re] of PRIO) {
    if (c.take(`(?:(?:ب|و)?(?:ال)?اولوي[هه]\\s|priority\\s|make\\sit\\s)?(?:${re})(?:\\sprio(?:rity)?|\\sاولوي[هه])?`)) return p;
  }
  return null;
}

/** Subject: "مادة فيزيا" or any subject name written in the text. */
function parseSubject(c, { consume = false } = {}) {
  const cats = (store.categories || []).filter(x => x.name);
  const byLen = [...cats].sort((a, b) => b.name.length - a.name.length);
  for (const cat of byLen) {
    const n = norm(prep(cat.name)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pre = `(?:(?:ل|ب)?ماد[هه]\\s|subject\\s)`;
    if (c.take(`${pre}${PRE}${n}`)) return cat;
    if (c.take(`${PRE}${n}`, { keep: !consume })) return cat;
  }
  return null;
}

// ══════════════════════════════════════════════════════
//  FINDING TASKS
// ══════════════════════════════════════════════════════
const STOP = new Set(['ال', 'و', 'في', 'ف', 'على', 'من', 'مهمه', 'تاسك', 'task', 'the', 'a', 'my', 'to', 'of', 'on']);
const toks = s => normText(s).replace(/(^|\s)ال/g, '$1').split(/[\s,.:;!?()\-"]+/).filter(w => w.length > 1 && !STOP.has(w));

function findTasks(query, { dateKey = null, preferPending = false } = {}) {
  const q = toks(query);
  if (!q.length) return [];
  const qn = q.join(' ');
  const today = todayISO();
  let scored = (store.tasks || []).map(task => {
    const tn = toks(task.name);
    const tj = tn.join(' ');
    let score = q.filter(w => tn.some(x => x === w || x.startsWith(w) || w.startsWith(x))).length / q.length;
    if (tj === qn) score += 1; else if (tj.includes(qn) || qn.includes(tj)) score += 0.5;
    return { task, score, d: toISODate(task.dateKey) };
  }).filter(x => x.score >= 0.5);
  if (dateKey) { const same = scored.filter(x => x.d === dateKey); if (same.length) scored = same; }
  if (preferPending) { const p = scored.filter(x => !x.task.done); if (p.length) scored = p; }
  const rank = x => x.score * 10 - (x.d === today ? 0 : x.d > today ? 1 + Math.min(daysUntil(x.d), 60) / 100 : 3);
  scored.sort((a, b) => rank(b) - rank(a));
  if (!scored.length) return [];
  const best = scored[0].score;
  return scored.filter(x => x.score === best).map(x => x.task).slice(0, 5);
}

// ══════════════════════════════════════════════════════
//  FORMATTING
// ══════════════════════════════════════════════════════
const loc = () => (L === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US');      // the same digits as the pages: 22, not ٢٢
function fmtDay(iso) {
  const today = todayISO();
  if (iso === today) return tr('today');
  if (iso === addDays(today, 1)) return tr('tomorrow');
  return parseISODate(iso).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
}
const fmtClock = hhmm => clock(hhmm, L);
function whenText(task) {
  let s = fmtDay(toISODate(task.dateKey));
  if (task.startTime && task.endTime) s += ' ' + tr('from', { a: fmtClock(task.startTime), b: fmtClock(task.endTime) });
  else if (task.startTime) s += ' ' + tr('at', { t: fmtClock(task.startTime) });
  return s;
}
const catName = id => (store.categories || []).find(c => c.id === id)?.name;
function fmtMinutes(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (L === 'ar') return [h && arCount(h, 'ساعة', true), (m || !h) && arCount(m, 'دقيقة', true)].filter(Boolean).join(' و');
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m} min`;
}

// ══════════════════════════════════════════════════════
//  COMMANDS
// ══════════════════════════════════════════════════════
const V = {
  help: 'help|مساعده|ساعدني|بتعمل\\sايه|تعمل\\sايه|تقدر\\sتعمل\\sايه|commands|\\?',
  undo: 'undo|تراجع|رجع\\sاللي\\sفات|الغي\\sاللي\\sفات',
  add: 'ضيف|ضيفي|ضيفلي|ضيفيلي|اضف|اضيف|زود|حط|حطلي|حطيلي|سجلي|عايز|عاوز|عايزه|عاوزه|محتاج|محتاجه|فكرني|ذكرني|add|create|new|remind\\sme\\sto|remind\\sme|schedule|put|i\\sneed\\sto|i\\swant\\sto|i\\shave\\sto',
  done: 'خلصت|خلصنا|خلص|خلصي|شطب|شطبت|اشطب|شطبي|علمت|علم\\sعلى|علم|اتعملت|اتعمل|عملت|done|complete|completed|finish|finished|check|tick|mark\\sdone|mark',
  undoneV: 'رجع|رجعي|مخلصتش|undone|uncheck|unmark|reopen|not\\sdone',
  del: 'امسح|امسحي|احذف|شيل|شيلي|الغي|delete|remove|cancel|drop',
  move: 'اجل|اجلي|قدم|قدمي|قدملي|انقل|انقلي|غير|غيري|عدل|عدلي|خلي|خليها|خليه|حول|move|reschedule|postpone|change|make|set|push|delay|bump',
  list: 'عندي\\sايه|ورايا|ورايا\\sايه|جدولي|my\\sschedule|on\\smy\\splate|anything\\sdue|what\\u0027?s\\sdue|whats\\sdue|due\\s(?:today|tomorrow)|ايه\\sعندي|ورني|وريني|اعرض|مهامي|مهام|ايه\\sالمهام|المهام|(?:ال)?تاسكات|تاسكاتي|(?:ال)?اجنده|اجندتي|(?:ال)?شغلانات|شغلاناتي|فاضل\\sايه|باقي\\sايه|ايه\\sاللي\\sفاضل|ايه\\sاللي\\sباقي|show|list|what\\sdo\\si\\shave|what\\u0027?s\\son|what\\sis\\son|my\\stasks|tasks|todos|to\\sdo\\slist|todo\\slist|what\\u0027?s\\sleft|left|agenda|schedule\\sfor',
};
const LEAD = `طيب|ماشي|خلاص|اوك|يعني|ok|okay|well|so|with|i|i\\u0027ve|ive|my|جديده|جديد|${V.add}|${V.done}|${V.del}|${V.move}|${V.undoneV}|مهمه|مهمة|تاسك|task|a|an|the|to|ان|اني|اني\\sاعمل|اعمل|اعملي|لي|ليا|please|plz|لو\\sسمحت|من\\sفضلك|يا\\sريت|على|علي|as\\sdone|as`;
const TRAIL = 'يوم|الساعه|ساعه|في|ف|on|at|من|و|ب|ل|لـ|to|for|please|لو\\sسمحت|من\\sفضلك|as\\sdone|done|خلصت|اولويه|priority|مهمه|task';

let lastAction = null;      // for "undo"
let pending = null;         // a question waiting for a button
let question = null;        // the question I'm waiting on: { parse(text) -> value | undefined, answer(value) }

const askOn = () => settings.assistant?.askMissing !== false;
const SKIP = 'من\\sغير(?:\\s\\S+)?|مش\\sمهم|لا|لأ|لاء|بلاش|مفيش|ولا\\sحاجه|مش\\sعارف|skip|none|no|nothing|no\\s\\S+|without\\s\\S+';
const isSkip = text => new RegExp(`^(?:${SKIP})$`).test(normText(text).replace(/[.!?]+$/, ''));

/**
 * Ask a question with buttons; the user can also type the answer.
 * options: [{ label, value }]; parse(text) returns the value, or undefined if it isn't an answer.
 */
function ask(html, options, parse, answer, { skipRest = null } = {}) {
  // free: any text is an answer (a name, a note)
  const q = { parse, answer: v => answer(v), free: !options.length };
  question = q; yesNo = null;
  const take = fn => async () => { if (question === q) question = null; await fn(); await drain(); };
  const btns = options.map(o => ({ label: o.label, run: take(() => answer(o.value)) }));
  if (skipRest) btns.push({ label: tr('skipRest'), run: take(skipRest) });
  btns.push({ label: tr('cancelQ'), run: take(() => { queue = []; say(tr('cancelled')); }) });
  say(`${html}<div class="ai-hint">${tr('orType')}</div>`, btns);
}

const dateOptions = () => [
  { label: tr('today'), value: todayISO() }, { label: tr('tomorrow'), value: addDays(todayISO(), 1) },
  { label: tr('afterTomorrow'), value: addDays(todayISO(), 2) },
];
const parseDateAnswer = text => parseDate(new Ctx(text)) || undefined;
function parseTimeAnswer(text) {
  if (isSkip(text)) return null;
  return parseTime(new Ctx(text), { allowBare: 'number' }) || undefined;
}
const prioOptions = () => ['low', 'medium', 'high', 'critical'].map(p => ({ label: tr('prioNames')[p], value: p }));
const parsePrioAnswer = text => (isSkip(text) ? 'medium' : parsePriority(new Ctx(text)) || undefined);
const subjOptions = () => [...(store.categories || []).slice(0, 8).map(x => ({ label: x.name, value: x.id })), { label: tr('noSubject'), value: null }];
function parseSubjAnswer(text) {
  if (isSkip(text)) return null;
  const sub = parseSubject(new Ctx(text));
  return sub ? sub.id : undefined;
}
const hasSubjects = () => (store.categories || []).length > 0;

/** Ask "morning or evening?" when a time could be either, then go on with the chosen one. */
function settleTime(time, cont) {
  if (!time?.ambiguous || time.soft || !askOn()) return cont(time ? { start: time.start, end: time.end } : time);
  const label = x => fmtClock(x.start) + (x.end ? ' – ' + fmtClock(x.end) : '');
  const [am, pm] = time.start < time.alt.start ? [time, time.alt] : [time.alt, time];
  const pick = x => cont({ start: x.start, end: x.end });
  ask(tr('qAmPm'), [{ label: `☀️ ${label(am)}`, value: am }, { label: `🌙 ${label(pm)}`, value: pm }],
    text => {
      const n = normText(text);
      if (new RegExp(`(?:^|\\s)(?:${AM})(?:$|\\s)`).test(n)) return am;
      if (new RegExp(`(?:^|\\s)(?:${PM})(?:$|\\s)`).test(n)) return pm;
      return undefined;
    }, pick);
}

/** Ask which task, listing today's (or the given list of) tasks as buttons. */
function askTask(title, list, run, { allowNone = false } = {}) {
  const opts = list.slice(0, 8).map(x => ({ label: `${x.name}${x.startTime ? ' · ' + fmtClock(x.startTime) : ''}`, value: x }));
  if (allowNone) opts.push({ label: tr('noTask'), value: null });
  ask(title, opts, text => {
    if (allowNone && isSkip(text)) return null;
    return findTasks(text, { dateKey: todayISO(), preferPending: true })[0] || undefined;
  }, v => run(v ? remember(v) : v));
}
const todaysPending = () => (store.tasks || []).filter(x => toISODate(x.dateKey) === todayISO() && !x.done)
  .sort((a, b) => (a.startTime || '99').localeCompare(b.startTime || '99'));

// Small talk: greetings, thanks, "how are you", "who are you", goodbye
const TALK = {
  salam: 'السلام\\sعليكم|سلام\\sعليكم|السلام\\sعليكو|سلام\\sعليكو|سلامو\\sعليكو|سلام',
  hi: 'صباحو|صباحك\\s(?:فل|الفل|عسل|ورد|جميل)|صباح\\sالجمال|مساوو|مسايو|مساء\\sالجمال|مسا\\sالجمال|الو|اهلا|هالو|هلو|اهلين|هاي|هلا|مرحبا|ازيك|ازيكو|صباح\\sالخير|صباح\\sالفل|صباح\\sالنور|صباح\\sالورد|مساء\\sالخير|مسا\\sالخير|مساء\\sالفل|مسا\\sالفل|مساء\\sالنور|مسا\\sالنور|مساء\\sالورد|يا\\sصاحبي|hi|hello|hey|hiya|yo|good\\smorning|good\\safternoon|good\\sevening',
  how: 'عامل\\s(?:ايه|اي)|عامله\\s(?:ايه|اي)|ازيك\\sعامل\\s(?:ايه|اي)|اخبارك\\sايه|اخبارك|ايه\\sالاخبار|انت\\sكويس|how\\sare\\syou|how\\sare\\su|how\\u0027?s\\sit\\sgoing|what\\u0027?s\\sup|sup',
  thanks: 'شكرا|شكرا\\sليك|متشكر|متشكرين|تسلم|تسلم\\sايدك|ميرسي|thanks|thank\\syou|thx|ty',
  bye: 'مع\\sالسلامه|باي|سلام\\sبقى|يلا\\sسلام|تصبح\\sعلى\\sخير|bye|goodbye|see\\syou|good\\snight',
  ok: 'تمام|اوك|اوكي|ok|okay|كويس|حلو|جميل|ماشي|طيب|عظيم|great|nice|cool|👍',
  who: 'انت\\sمين|مين\\sانت|انت\\sايه|بتعمل\\sايه|who\\sare\\syou|what\\sare\\syou|what\\scan\\syou\\sdo',
};
const firstName = () => esc((store.profile?.displayName || store.user?.displayName || '').split(' ')[0] || (L === 'ar' ? 'بطل' : 'there'));

// ══════════════════════════════════════════════════════
//  MOODS: encouragement that looks at the user's real day
// ══════════════════════════════════════════════════════
const MOODS = {
  bored: 'زهقان|زهقانه|زهقت|زهق|ملان|ملانه|مليت|ملل|زهقني|زهقتني|bored|boring',
  tired: 'تعبان|تعبانه|تعبت|مرهق|مرهقه|هلكان|هلكت|نعسان|نعسانه|عايز\\sانام|عاوز\\sانام|tired|exhausted|sleepy|drained',
  lazy: 'كسلان|كسلانه|مكسل|مليش\\sمزاج|ماليش\\sمزاج|مش\\sقادر\\sاذاكر|مش\\sعايز\\sاذاكر|مش\\sعاوز\\sاذاكر|مش\\sقادر\\sابدا|lazy|no\\smotivation|unmotivated|don.?t\\sfeel\\slike',
  stressed: 'متوتر|متوتره|قلقان|قلقانه|خايف|خايفه|مضغوط|مضغوطه|مرعوب|هرسب|هسقط|هشيل|مش\\sهلحق|مش\\sهلحقه|مش\\sهلحقها|مش\\sلاحق|مش\\sلاحقه|الوقت\\sمش\\sمكفي|الوقت\\sمش\\sكفايه|عندي\\sحاجات\\sكتير|ورايا\\sحاجات\\sكتير|حاجات\\sكتير\\sاوي|stress|stressed|anxious|worried|scared|nervous|panic|going\\sto\\sfail|gonna\\sfail|overwhelmed|too\\smuch\\sto\\sdo|so\\smuch\\sto\\sdo',
  sad: 'زعلان|زعلانه|مضايق|مضايقه|حزين|حزينه|مخنوق|مخنوقه|مكتئب|وحيد|وحيده|حاسس\\sبالوحده|حاسه\\sبالوحده|محدش\\sبيكلمني|محدش\\sفاهمني|sad|upset|depressed|lonely|i\\sfeel\\salone|feel\\salone',
  distracted: 'مش\\sقادر\\sاركز|مش\\sقادره\\sاركز|مش\\sبعرف\\sاركز|مش\\sعارفه\\sاركز|مركزتش|مش\\sمركز|مش\\sمركزه|مش\\sعارف\\sاركز|مشتت|مشتته|سرحان|can.?t\\sfocus|distracted|unfocused',
  happy: 'نجحت|عديت\\sالامتحان|جبت\\sالدرجه|جبت\\sالفول\\sمارك|جبت\\sفول\\sمارك|جبت\\sدرجه\\sحلوه|جبت\\sدرجه\\sعاليه|قفلت|خلصت\\sامتحاناتي|خلصت\\sالامتحانات|خلصنا\\sالامتحانات|خلصنا\\sامتحانات|i\\spassed|passed\\smy|aced|full\\smarks|got\\sa\\sgood\\sgrade|good\\sgrade|finished\\smy\\sexams|done\\swith\\s(?:my\\s)?exams|مبسوط|مبسوطه|فرحان|فرحانه|مبسوط\\sاوي|الحمد\\sلله\\sخلصت|happy|great\\sday|proud|excited',
  motivate: 'حفزني|شجعني|حمسني|محتاج\\sتشجيع|محتاج\\sتحفيز|قولي\\sكلمه\\sحلوه|قولي\\sحاجه\\sحلوه|قولي\\sكلام\\sحلو|قولي\\sكلمتين\\sحلوين|motivate\\sme|encourage\\sme|cheer\\sme\\sup|need\\smotivation|say\\ssomething\\snice',
  down: 'حاسس\\sاني\\sفاشل|حاسه\\sاني\\sفاشله|حاسس\\sاني\\sغبي|حاسه\\sاني\\sغبيه|انا\\sفاشل|انا\\sفاشله|انا\\sغبي|انا\\sغبيه|انا\\sمش\\sشاطر|انا\\sمش\\sشاطره|انا\\sمش\\sنافع|انا\\sمش\\sنافعه|انا\\sولا\\sحاجه|مليش\\sلازمه|ماليش\\sلازمه|i\\sam\\sstupid|im\\sstupid|i\\u0027m\\sstupid|i\\sam\\sa\\sfailure|im\\sa\\sfailure|i\\u0027m\\sa\\sfailure|i\\sfeel\\sstupid|i\\sfeel\\suseless|i\\u0027m\\suseless|im\\suseless|worthless',
  failed: 'سقطت|رسبت|شلت\\sماده|شلت\\sمواد|شلت\\sالماده|جبت\\sدرجه\\sوحشه|جبت\\sدرجات\\sوحشه|درجتي\\sوحشه|درجاتي\\sوحشه|جبت\\sصفر|قفلت\\sوحش|i\\sfailed|failed\\smy|failed\\sthe|got\\sa\\sbad\\sgrade|bad\\sgrade|bad\\smarks|low\\smarks?',
};
const pick = list => list[Math.floor(Math.random() * list.length)];
const MOOD_TX = {
  ar: {
    bored: ['الزهق ده طبيعي، كلنا بنمر بيه 💜', 'فاهمك… الزهق بييجي لما نعمل نفس الحاجة كتير.', 'ولا يهمك، الزهق بيروح أول ما تبدأ في حاجة صغيرة.'],
    tired: ['واضح إنك مجهد، وده معناه إنك شغال بجد 💪', 'التعب ده دليل إنك بتحاول، وده لوحده إنجاز.', 'جسمك بيقولك محتاج راحة، اسمعله شوية.'],
    lazy: ['مش لازم تكون متحمس عشان تبدأ، ابدأ وهتتحمس 🔥', 'الكسل بيخاف من أول 5 دقايق. ابدأ بس.', 'محدش بيبقى عنده مزاج دايماً. الفرق إنك تبدأ رغم كده.'],
    stressed: ['خد نفس عميق… إنت قدها 🌿', 'التوتر ده معناه إنك مهتم، وده حلو. يلا نحوله لخطة.', 'القلق بيقل لما الحاجة تبقى واضحة. خلينا نقسمها حتت صغيرة.'],
    sad: ['أنا آسف إنك مضايق 💜 خد وقتك، ومفيش حاجة مستعجلة.', 'مش لازم كل يوم يبقى حلو. المهم إنك مكمل.', 'كلنا بنمر بأيام تقيلة، وبتعدي.'],
    distracted: ['التشتت بيحصل لأي حد. جرب تقفل الموبايل 25 دقيقة بس 📵', 'ركّز في حاجة واحدة بس دلوقتي، والباقي بعدين.', 'جرب البومودورو: 25 دقيقة تركيز وبعدها بريك.'],
    happy: ['الله! ده أحلى كلام 🎉', 'كده أنا مبسوط معاك 😄', 'استمر كده يا بطل! 🏆'],
    motivate: ['كل دقيقة بتذاكرها النهاردة هتفرق معاك بعدين 🚀', 'إنت مش لازم تكون أحسن واحد، كفاية تكون أحسن من امبارح.', 'الخطوة الصغيرة كل يوم بتعمل فرق كبير 💪', 'اللي وصلوا مكانوش أذكى، كانوا مكملين.'],
    down: ['إنت مش فاشل 💜 إنك زعلان من نفسك معناه إنك عايز تبقى أحسن، وده أول الطريق.', 'متقولش على نفسك كده 💜 كلنا بنقع ونقوم، والمهم إنك لسه بتحاول.', 'الإحساس ده بييجي لما نكون تعبانين، بس هو مش الحقيقة 💜'],
    failed: ['درجة وحشة مش نهاية الدنيا 💜 دي بتقولك تركز على إيه المرة الجاية.', 'ولا يهمك 💜 ناس كتير ناجحة جداً وقعت قبل كده. المهم هتعمل إيه دلوقتي.', 'من حقك تزعل شوية، بس متخليهاش توقفك 💪'],
    tipDown: 'خلينا نعمل حاجة صغيرة دلوقتي تحسسك إنك عملت حاجة. ولو الإحساس ده مش بيروح، اتكلم مع حد بتثق فيه 💜',
    tipFailed: 'بص على الأسئلة اللي غلطت فيها، واعمل خطة صغيرة للامتحان الجاي، وأنا أساعدك.',
    bGames: '🎮 نلعب لعبة',
    progAll: 'خلصت كل مهام النهاردة ({done}) 🎉 إنت جامد!',
    progSome: 'خلصت {done} من {total} مهام النهاردة، يعني {pct}% 👏',
    progNone: 'عندك {total} مهام النهاردة ولسه مبدأتش. أول واحدة هي الأصعب، والباقي هيمشي.',
    progFree: 'مفيش مهام النهاردة، فده وقت حلو تبدأ حاجة صغيرة أو ترتاح.',
    studied: 'وذاكرت {time} النهاردة.',
    streakLine: 'وعندك سلسلة 🔥 {n} يوم، متكسرهاش!',
    examLine: 'وامتحان <b>{name}</b> {days}، فخلينا نستغل الوقت.',
    examFar: 'وامتحان <b>{name}</b> {days}، يعني لسه فيه وقت كويس.',
    late: 'الوقت اتأخر 🌙 النوم كويس للمذاكرة أكتر من السهر.',
    tipBored: 'جرب تغير المكان أو تبدأ بأسهل مهمة عندك.',
    tipTired: 'اشرب مية، واتمشى 5 دقايق، وارجع على حاجة خفيفة.',
    tipLazy: 'اتفق مع نفسك على 10 دقايق بس، ولو حبيت تكمل كمّل.',
    tipStressed: 'قسّم المذاكرة لجلسات صغيرة، وأنا أعملك خطة لحد الامتحان.',
    tipSad: 'لو حابب، ابدأ بحاجة صغيرة تحسسك إنك عملت حاجة. ولو تعبان أوي، كلم حد بتحبه.',
    tipDistracted: 'شغل التايمر وحط الموبايل بعيد عنك.',
    b25: '⏱️ يلا 25 دقيقة', b10: '⏱️ 10 دقايق بس', bLeft: '📋 وريني اللي فاضل', bPlan: '📅 اعملي خطة', bEasy: '✨ أسهل مهمة', bMore: '💬 قولي كلمة كمان',
    easiest: 'أسهل حاجة عندك: <b>{name}</b>. يلا نخلصها؟', noEasy: 'مفيش مهام فاضلة النهاردة 🎉',
    started10: '⏱️ شغلت التايمر. ركز 10 دقايق بس، ولو حبيت تكمل كمّل 💪',
  },
  en: {
    bored: ['Being bored is normal, we all get there 💜', 'I get it, doing the same thing for a long time gets boring.', 'No worries, boredom fades once you start something small.'],
    tired: ['You sound worn out, which means you\'ve been working hard 💪', 'Being tired shows you\'re trying, and that counts.', 'Your body is asking for a break. Listen to it a little.'],
    lazy: ['You don\'t need to feel motivated to start. Start, and the motivation follows 🔥', 'Laziness is scared of the first 5 minutes. Just begin.', 'Nobody is in the mood every day. The trick is to start anyway.'],
    stressed: ['Take a deep breath… you\'ve got this 🌿', 'Stress means you care, and that\'s good. Let\'s turn it into a plan.', 'Worry shrinks when things are clear. Let\'s cut it into small pieces.'],
    sad: ['I\'m sorry you\'re feeling down 💜 Take your time, nothing is urgent.', 'Not every day has to be great. What matters is you keep going.', 'We all have heavy days, and they pass.'],
    distracted: ['Everyone gets distracted. Try putting your phone away for just 25 minutes 📵', 'Focus on one thing only right now; the rest can wait.', 'Try a pomodoro: 25 minutes of focus, then a break.'],
    happy: ['Love to hear that! 🎉', 'That makes me happy too 😄', 'Keep it up, champ! 🏆'],
    motivate: ['Every minute you study today pays off later 🚀', 'You don\'t have to be the best, just better than yesterday.', 'Small steps every day make a big difference 💪', 'The people who made it weren\'t smarter, they just kept going.'],
    down: ['You\'re not a failure 💜 Being hard on yourself means you want to do better, and that\'s where it starts.', 'Don\'t talk about yourself like that 💜 Everyone falls and gets back up; what matters is you keep trying.', 'This feeling shows up when we\'re tired, but it isn\'t the truth 💜'],
    failed: ['A bad grade isn\'t the end of the world 💜 It shows you what to focus on next time.', 'It\'s OK 💜 Lots of very successful people failed before. What matters is what you do now.', 'It\'s fine to be upset for a bit, just don\'t let it stop you 💪'],
    tipDown: 'Let\'s do one small thing now that feels like a win. And if this feeling doesn\'t go away, talk to someone you trust 💜',
    tipFailed: 'Look at the questions you got wrong and make a small plan for the next exam; I can help.',
    bGames: '🎮 Play a game',
    progAll: 'You finished all of today\'s tasks ({done}) 🎉 Amazing!',
    progSome: 'You\'ve done {done} of {total} tasks today, that\'s {pct}% 👏',
    progNone: 'You have {total} tasks today and haven\'t started yet. The first one is the hardest; the rest get easier.',
    progFree: 'Nothing planned today, so it\'s a good time to start something small, or rest.',
    studied: 'And you studied {time} today.',
    streakLine: 'You\'re on a 🔥 {n}-day streak, don\'t break it!',
    examLine: 'And the <b>{name}</b> exam is {days}, so let\'s use the time well.',
    examFar: 'And the <b>{name}</b> exam is {days}, so there\'s still good time.',
    late: 'It\'s late 🌙 Sleep helps learning more than staying up.',
    tipBored: 'Try a change of place, or start with your easiest task.',
    tipTired: 'Drink some water, walk for 5 minutes, then do something light.',
    tipLazy: 'Promise yourself just 10 minutes. If you want to go on, go on.',
    tipStressed: 'Split studying into small sessions; I can make you a plan up to the exam.',
    tipSad: 'If you like, start with something small that feels like a win. If it\'s really heavy, talk to someone you love.',
    tipDistracted: 'Start the timer and put your phone out of reach.',
    b25: '⏱️ Let\'s do 25 min', b10: '⏱️ Just 10 min', bLeft: '📋 Show what\'s left', bPlan: '📅 Make a plan', bEasy: '✨ Easiest task', bMore: '💬 Another one',
    easiest: 'Your easiest task: <b>{name}</b>. Shall we do it?', noEasy: 'Nothing left today 🎉',
    started10: '⏱️ Timer started. Focus for just 10 minutes; if you want to go on, go on 💪',
  },
};
const mt = (k, vars) => {
  let v = MOOD_TX[L][k] ?? MOOD_TX.en[k];
  if (Array.isArray(v)) v = pick(v);
  return fillText(v, vars);
};

const MOOD_ORDER = ['down', 'failed', 'stressed', 'sad', 'tired', 'distracted', 'lazy', 'bored', 'motivate', 'happy'];
function detectMood(text) {
  const c = new Ctx(text);
  const m = MOOD_ORDER.find(k => c.has(`(?:و|ف)?(?:${MOODS[k]})`));
  if (!m) return null;
  // A real command wins ("مش قادر اذاكر" is a mood, "ضيف مذاكرة" isn't); "محتاج تشجيع" and "انا فاشل" are always moods
  if (m !== 'motivate' && m !== 'down' && c.has(`${V.add}|${V.del}|${V.move}|سجل|log|خطه|plan`) && !c.has(MOODS.lazy)) return null;
  return m;
}

function moodReply(mood) {
  convo = { kind: 'mood', mood, at: Date.now() };
  const soft = mood === 'sad' || mood === 'down';
  const today = (store.tasks || []).filter(x => toISODate(x.dateKey) === todayISO());
  const done = today.filter(x => x.done).length, total = today.length;
  const left = today.filter(x => !x.done);
  const lines = [mt(mood)];
  // Look at the real day
  if (total && done === total) lines.push(mt('progAll', { done }));
  else if (total && done) lines.push(mt('progSome', { done, total, pct: Math.round(done / total * 100) }));
  else if (total && mood !== 'down' && mood !== 'happy') lines.push(mt('progNone', { total }));
  else if (!total && !soft) lines.push(mt('progFree'));
  const min = minutesOn(todayISO());
  if (min >= 10) lines.push(mt('studied', { time: fmtMinutes(min) }));
  const streak = computeStreak().streak;
  if (streak >= 2 && !soft) lines.push(mt('streakLine', { n: streak }));
  const ex = upcomingExams()[0];
  if (ex && ['stressed', 'lazy', 'bored', 'motivate', 'distracted', 'failed'].includes(mood)) {
    lines.push(mt(daysUntil(ex.date) <= 7 ? 'examLine' : 'examFar', { name: esc(examName(ex)), days: daysText(ex.date) }));
  }
  const hour = new Date().getHours();
  const late = hour >= 23 || hour < 5;
  if (late && ['tired', 'bored', 'lazy', 'sad', 'down'].includes(mood)) lines.push(mt('late'));
  else {
    const tip = { bored: 'tipBored', tired: 'tipTired', lazy: 'tipLazy', stressed: 'tipStressed', sad: 'tipSad', distracted: 'tipDistracted', down: 'tipDown', failed: 'tipFailed' }[mood];
    if (tip) lines.push(mt(tip));
  }
  // Buttons that help them start
  const btns = [];
  const timerIdle = store.study?.state().status !== 'running';
  if (timerIdle && !late && !soft && mood !== 'happy') {
    if (['tired', 'lazy', 'bored'].includes(mood)) btns.push({ label: mt('b10'), run: () => { store.study.start(); say(mt('started10')); } });
    else btns.push({ label: mt('b25'), run: () => { store.study.start(); say(tr('timerStarted', { on: '' })); } });
  }
  if (left.length && mood !== 'happy') btns.push({ label: mt('bEasy'), run: () => easiestTask(left) });
  if (left.length) btns.push({ label: mt('bLeft'), run: () => listTasks(todayISO(), true) });
  if (ex && (mood === 'stressed' || mood === 'failed')) btns.push({ label: mt('bPlan'), run: () => makePlan(new Ctx(`plan ${examName(ex)}`)) });
  if (mood === 'bored') btns.push({ label: mt('bGames'), run: () => gamesMenu() });
  btns.push({ label: mt('bMore'), run: () => say(mt('motivate')) });
  say(lines.join(' '), btns);
}

/** The lowest-priority, shortest pending task of today. */
function easiestTask(left) {
  const rank = { low: 0, medium: 1, high: 2, critical: 3 };
  const len = x => { if (!x.startTime || !x.endTime) return 60; const f = s => s.split(':').reduce((h, m) => +h * 60 + +m); return f(x.endTime) - f(x.startTime); };
  const t = [...left].sort((a, b) => (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1) || len(a) - len(b))[0];
  if (!t) return say(mt('noEasy'));
  say(mt('easiest', { name: esc(t.name) }), [
    { label: '⏱️ ' + (L === 'ar' ? 'شغل التايمر عليها' : 'Start timer on it'), run: () => { store.study.start(t); say(tr('timerStarted', { on: tr('onTask', { name: esc(t.name) }) })); } },
    { label: '✅ ' + (L === 'ar' ? 'خلصتها' : 'Done'), run: async () => { await store.api.toggleTask(t); say(tr('done', { name: esc(t.name), xp: (store.tasks || []).find(x => x.id === t.id)?.xpAwarded ?? '?' })); } },
  ]);
}

/** A short look at today, used when the user says hi. */
function daySummary() {
  const today = (store.tasks || []).filter(x => toISODate(x.dateKey) === todayISO());
  const left = today.filter(x => !x.done).length;
  let s = today.length ? tr('dayLine', { n: today.length, left }) : tr('dayFree');
  const ex = upcomingExams()[0];
  if (ex) s += ' ' + tr('nextExam', { name: esc(examName(ex)), days: daysText(ex.date) });
  return s;
}

// ══════════════════════════════════════════════════════
//  CHAT: everyday talk, matched loosely (repeated letters, typos, "يا باشا")
// ══════════════════════════════════════════════════════
const CHAT = [
  { id: 'phone', p: ['الو', 'الو الو', 'انت هنا', 'انت موجود', 'في حد', 'حد هنا', 'حد موجود', 'انت معايا', 'سامعني', 'hello?', 'anyone there', 'are you there', 'you there', 'u there'] },
  { id: 'how', p: ['عامل ايه', 'عامل اي', 'عامله ايه', 'عاملين ايه', 'ازيك', 'ازيك عامل ايه', 'اخبارك', 'اخبارك ايه', 'ايه الاخبار', 'ايه اخبارك', 'ايه الدنيا', 'الدنيا عامله ايه', 'الدنيا ايه', 'انت كويس', 'انت تمام', 'كله تمام', 'شخبارك', 'كيفك', 'كيف حالك', 'عامل ايه النهارده', 'how are you', 'how r u', 'how are u', 'hru', 'how is it going', 'how are things', 'whats up', 'wassup', 'sup', 'how you doing'] },
  { id: 'fine', p: ['الحمد لله', 'الحمدلله', 'تمام الحمد لله', 'الحمد لله تمام', 'انا كويس', 'انا تمام', 'انا بخير', 'بخير', 'زي الفل', 'فل', 'فل الفل', 'تمام وانت', 'كويس وانت', 'الحمد لله وانت', 'i am fine', 'im fine', 'i am good', 'im good', 'fine', 'good', 'all good', 'doing well', 'fine and you', 'good and you'] },
  { id: 'love', p: ['بحبك', 'حبيبي', 'وحشتني', 'انت جميل', 'انت حلو', 'انت عسل', 'عسل', 'قمر', '❤️', '💜', 'i love you', 'love you', 'miss you', 'you are sweet'] },
  { id: 'praise', p: ['شاطر', 'برافو', 'عاش', 'عاش يا وحش', 'جامد', 'انت جامد', 'تحفه', 'جميل جدا', 'حلو اوي', 'جامد جدا', 'انت جامد اوي', 'فنان', 'ايوه كده', 'good job', 'well done', 'awesome', 'perfect', 'you are the best', 'youre the best', 'amazing', 'great job', 'nice one'] },
  { id: 'insult', p: ['غبي', 'انت غبي', 'حمار', 'فاشل', 'انت فاشل', 'مبتفهمش', 'انت مبتفهمش', 'رخم', 'stupid', 'you are stupid', 'dumb', 'useless', 'you suck', 'idiot'] },
  { id: 'sorry', p: ['اسف', 'انا اسف', 'معلش', 'متزعلش', 'سوري', 'sorry', 'my bad', 'i am sorry', 'im sorry'] },
  { id: 'laugh', p: ['ه', 'هه', 'ههه', 'خخخ', 'lol', 'haha', 'hahaha', 'lmao', '😂', '🤣', '😅', '😄'] },
  { id: 'yes', p: ['ايوه', 'اه', 'ايوا', 'اكيد', 'طبعا', 'yes', 'yeah', 'yep', 'sure', 'of course'] },
  { id: 'no', p: ['لا', 'لأ', 'لاء', 'لا شكرا', 'مش عايز', 'no', 'nope', 'no thanks', 'nah'] },
  { id: 'name', p: ['انت مين', 'مين انت', 'انت ايه', 'انت بتاع ايه', 'who are you', 'what are you', 'اسمك ايه', 'انت اسمك ايه', 'اسمك', 'what is your name', 'whats your name', 'your name'] },
  { id: 'me', p: ['انا مين', 'اسمي ايه', 'تعرف اسمي', 'انت عارفني', 'تعرفني', 'who am i', 'what is my name', 'whats my name', 'do you know me'] },
  { id: 'time', p: ['الساعه كام', 'الساعه كام دلوقتي', 'كام الساعه', 'الوقت كام', 'الوقت ايه', 'ايه الوقت', 'الساعه ايه', 'what time is it', 'time now', 'current time', 'whats the time', 'what is the time', 'whats the time now', 'the time'] },
  { id: 'date', p: ['النهارده ايه', 'النهارده كام', 'النهارده يوم ايه', 'احنا يوم ايه', 'احنا في يوم ايه', 'التاريخ', 'تاريخ النهارده', 'احنا كام في الشهر', 'what day is it', 'whats the date', 'what is the date', 'today date', 'what is today'] },
  { id: 'back', p: ['رجعت', 'انا رجعت', 'جيت', 'انا جيت', 'انا هنا', 'i am back', 'im back', 'back'] },
  { id: 'sleep', p: ['هنام', 'رايح انام', 'هروح انام', 'هنام بقى', 'انا هنام', 'نعسان', 'عايز انام', 'going to sleep', 'going to bed', 'sleepy', 'im sleepy'] },
  { id: 'phone', p: ['يا بوت', 'بوت', 'يا كويست', 'كويست', 'يا مساعد', 'hey bot'] },
  { id: 'praise', p: ['احسن بوت', 'انت احسن بوت', 'احسن مساعد', 'انت احسن واحد', 'best bot', 'you are the best', 'youre the best', 'you rock'] },
  { id: 'love', p: ['بتحبني', 'انت بتحبني', 'بتحبني ولا لا', 'do you love me', 'do you like me'] },
  { id: 'botlife', p: ['بتنام', 'انت بتنام', 'بتنام امتي', 'انت حقيقي', 'انت بني ادم', 'انت انسان', 'انت روبوت', 'انت بوت', 'بتاكل', 'بتتعب', 'انت تعبت', 'are you real', 'are you human', 'are you a robot', 'are you a bot', 'do you sleep', 'do you eat'] },
  { id: 'creator', p: ['مين اللي عملك', 'مين عملك', 'مين صنعك', 'مين برمجك', 'مين اللي برمجك', 'انت مين اللي عملك', 'who made you', 'who created you', 'who built you', 'who programmed you'] },
  { id: 'enough', p: ['كفايه', 'كفايه كده', 'كفايه كده النهارده', 'خلاص كفايه', 'كفايه مذاكره', 'enough', 'thats enough', 'that is enough'] },
  { id: 'story', p: ['احكيلي قصه', 'احكيلي حكايه', 'قولي قصه', 'احكي قصه', 'احكيلي حاجه', 'tell me a story'] },
  // ── Everyday talk, round 2 ──
  { id: 'busy', p: ['انت فاضي', 'فاضي', 'فاضيلي', 'انت فاضيلي', 'عندك وقت', 'انت مشغول', 'are you busy', 'are you free', 'got a minute', 'do you have time'] },
  { id: 'free', p: ['انا فاضي', 'انا فاضيه', 'فاضي دلوقتي', 'انا فاضي دلوقتي', 'معنديش حاجه', 'معنديش حاجه اعملها', 'مش لاقي حاجه اعملها', 'im free', 'i am free', 'i have free time', 'nothing to do', 'i have nothing to do'] },
  { id: 'wantJoke', p: ['عايز اضحك', 'عاوز اضحك', 'عايزه اضحك', 'عاوزه اضحك', 'نفسي اضحك', 'عايز اضحك شويه', 'عاوز اضحك شويه', 'محتاج اضحك', 'ضحكني', 'ضحكيني', 'ضحكني شويه', 'قولي حاجه تضحك', 'قولي حاجه تضحكني', 'هات حاجه تضحك', 'make me laugh', 'i want to laugh', 'i need a laugh', 'say something funny', 'tell me something funny'] },
  { id: 'fact', p: ['قولي معلومه', 'قولي معلومه حلوه', 'قولي معلومه جديده', 'معلومه', 'معلومه جديده', 'معلومه حلوه', 'عايز معلومه', 'عاوز معلومه', 'هات معلومه', 'اديني معلومه', 'قولي حاجه متعرفهاش', 'قولي حاجه جديده', 'fun fact', 'a fun fact', 'tell me a fact', 'random fact', 'a fact', 'tell me something interesting', 'something interesting', 'did you know'] },
  { id: 'hungry', p: ['جعان', 'جعانه', 'انا جعان', 'انا جعانه', 'جوعت', 'جعت', 'هموت من الجوع', 'عايز اكل', 'عاوز اكل', 'عايز اكل حاجه', 'im hungry', 'i am hungry', 'hungry', 'starving', 'im starving'] },
  { id: 'thirsty', p: ['عطشان', 'عطشانه', 'انا عطشان', 'انا عطشانه', 'عطشت', 'عايز اشرب', 'عاوز اشرب', 'im thirsty', 'i am thirsty', 'thirsty'] },
  { id: 'hot', p: ['الجو حر', 'حر', 'حر اوي', 'الجو حر اوي', 'الدنيا حر', 'الدنيا حر اوي', 'الجو نار', 'الدنيا نار', 'its hot', 'it is hot', 'so hot', 'its so hot'] },
  { id: 'cold', p: ['الجو برد', 'برد', 'برد اوي', 'الجو برد اوي', 'الدنيا برد', 'الدنيا برد اوي', 'سقعه', 'الجو سقعه', 'الدنيا ساقعه', 'its cold', 'it is cold', 'so cold', 'its so cold', 'freezing'] },
  { id: 'weather', p: ['الجو عامل ايه', 'الجو ايه', 'الجو عامل ايه النهارده', 'الجو النهارده', 'الطقس', 'الطقس ايه', 'الطقس عامل ايه', 'حاله الجو', 'حاله الطقس', 'whats the weather', 'what is the weather', 'how is the weather', 'weather', 'weather today', 'the weather'] },
  { id: 'likes', p: ['بتحب ايه', 'انت بتحب ايه', 'بتحب تعمل ايه', 'ايه اللي بتحبه', 'هوايتك ايه', 'هواياتك ايه', 'بتعمل ايه في وقت فراغك', 'what do you like', 'what do you love', 'your hobby', 'your hobbies', 'what are your hobbies'] },
  { id: 'color', p: ['لونك المفضل', 'لونك المفضل ايه', 'ايه لونك المفضل', 'بتحب انهي لون', 'بتحب لون ايه', 'لونك ايه', 'favorite color', 'favourite color', 'favorite colour', 'your favorite color', 'whats your favorite color', 'what is your favorite color'] },
  { id: 'football', p: ['اهلاوي ولا زملكاوي', 'زملكاوي ولا اهلاوي', 'اهلي ولا زمالك', 'زمالك ولا اهلي', 'الاهلي ولا الزمالك', 'الزمالك ولا الاهلي', 'بتشجع مين', 'انت بتشجع مين', 'بتشجع انهي فريق', 'انت اهلاوي', 'انت زملكاوي', 'بتحب الكوره', 'who do you support', 'do you like football', 'favorite team', 'your favorite team'] },
  { id: 'age', p: ['عندك كام سنه', 'انت عندك كام سنه', 'سنك كام', 'عمرك كام', 'انت عمرك كام', 'how old are you', 'your age', 'how old r u'] },
  { id: 'gender', p: ['ولد ولا بنت', 'انت ولد ولا بنت', 'بنت ولا ولد', 'انت بنت ولا ولد', 'انت ولد', 'انت بنت', 'boy or girl', 'male or female', 'are you a girl', 'are you a boy', 'are you male', 'are you female'] },
  { id: 'smart', p: ['انت ذكي', 'انت ذكي اوي', 'ذكي', 'انت زكي', 'انت عبقري', 'عبقري', 'are you smart', 'you are smart', 'youre smart', 'so smart', 'genius', 'you are a genius', 'youre a genius'] },
  { id: 'understand', p: ['انت فاهمني', 'فاهمني', 'انت بتفهم', 'بتفهم', 'بتفهمني', 'انت بتفهمني', 'فاهم قصدي', 'فاهم انا بقول ايه', 'do you understand', 'do you understand me', 'you understand', 'understand me'] },
  { id: 'opinion', p: ['ايه رايك فيا', 'رايك فيا', 'رايك فيا ايه', 'ايه رايك فيا بصراحه', 'انت شايفني ازاي', 'شايفني ازاي', 'انا كويس ولا لا', 'انا شاطر', 'انا شاطر ولا لا', 'rate me', 'how am i', 'am i good', 'thoughts on me', 'what about me'] },
  { id: 'secret', p: ['قولي سر', 'عندك سر', 'قولي سر محدش يعرفه', 'احكيلي سر', 'tell me a secret', 'a secret', 'any secrets'] },
  { id: 'confused', p: ['ايه الكلام ده', 'ايه يا عم الكلام ده', 'ايه ده', 'بتقول ايه', 'انت بتقول ايه', 'ايه اللي بتقوله ده', 'مش فاهم', 'مش فاهمه', 'مفهمتش', 'انا مش فاهم', 'انا مش فاهمه', 'مش فاهم حاجه', 'مش فاهمه حاجه', 'مفهمتش حاجه', 'ازاي يعني', 'يعني ايه', 'مش فاهم قصدك', 'قصدك ايه', 'تقصد ايه', 'يعني ايه الكلام ده', 'ايه معني الكلام ده', 'معني كده ايه', 'i dont understand', 'what does that mean', 'what is that supposed to mean', 'i do not understand', 'i dont get it', 'confused', 'im confused', 'i am confused', 'what do you mean'] },
  { id: 'annoyed', p: ['اسكت', 'اسكت بقى', 'بس بقى', 'بطل رغي', 'كفايه رغي', 'انت رغاي', 'انت مضايقني', 'shut up', 'stop talking', 'be quiet', 'you are annoying', 'youre annoying', 'annoying'] },
  { id: 'kidding', p: ['بتهزر', 'انت بتهزر', 'بتهرج', 'انت بتهرج', 'بتتريق', 'انت بتتريق', 'are you kidding', 'are you serious', 'you kidding'] },
  { id: 'really', p: ['بجد', 'بجد والله', 'والله', 'والله العظيم', 'حقيقي', 'حقيقي والله', 'really', 'seriously', 'for real', 'fr', 'is that true', 'are you sure'] },
  { id: 'bless', p: ['ربنا يخليك', 'ربنا يخليك ليا', 'ربنا يكرمك', 'ربنا يسعدك', 'ربنا يباركلك', 'ربنا يبارك فيك', 'الله يخليك', 'الله يكرمك', 'جزاك الله خير', 'جزاك الله خيرا', 'god bless you', 'bless you', 'god bless'] },
  { id: 'where', p: ['انت فين', 'فينك', 'روحت فين', 'انت روحت فين', 'كنت فين', 'where are you', 'where did you go', 'where were you'] },
  { id: 'awake', p: ['انت صاحي', 'انت لسه صاحي', 'صاحي', 'صاحي ولا نايم', 'انت نايم', 'are you awake', 'you awake', 'still awake', 'are you sleeping'] },
  { id: 'woke', p: ['صحيت', 'لسه صاحي', 'لسه صاحيه', 'صحيت من النوم', 'لسه صاحي من النوم', 'انا صحيت', 'انا لسه صاحي', 'just woke up', 'i just woke up', 'woke up', 'i woke up'] },
  { id: 'leaving', p: ['نازل', 'انا نازل', 'هنزل', 'نازل دلوقتي', 'خارج', 'انا خارج', 'رايح الكليه', 'رايح الجامعه', 'رايح المدرسه', 'رايح الدرس', 'رايح الشغل', 'نازل الكليه', 'نازل الجامعه', 'نازل الدرس', 'going to college', 'going to school', 'going to class', 'heading out', 'going out', 'leaving now', 'im leaving'] },
  { id: 'commute', p: ['المواصلات', 'في المواصلات', 'انا في المواصلات', 'في الميكروباص', 'في المترو', 'في الاتوبيس', 'انا في الطريق', 'في الطريق', 'on the bus', 'on the metro', 'on the train', 'on my way', 'commuting', 'stuck in traffic'] },
  { id: 'ate', p: ['اكلت', 'كلت', 'انا اكلت', 'اتغديت', 'اتعشيت', 'فطرت', 'لسه واكل', 'i ate', 'just ate', 'i just ate', 'had lunch', 'had dinner'] },
  { id: 'bday', p: ['النهارده عيد ميلادي', 'عيد ميلادي النهارده', 'عيد ميلادي', 'انهارده عيد ميلادي', 'its my birthday', 'it is my birthday', 'my birthday', 'today is my birthday', 'my birthday today'] },
  { id: 'hbd', p: ['happy birthday', 'كل سنه وانت طيب', 'كل سنه وانتي طيبه', 'كل سنه وانت طيبه', 'كل سنه وانتو طيبين', 'كل سنه وانتم طيبين', 'كل عام وانت بخير', 'كل عام وانتم بخير', 'عيد سعيد', 'عيد مبارك', 'عيدك سعيد', 'سنه سعيده', 'happy eid', 'eid mubarak', 'happy new year', 'merry christmas'] },
  { id: 'occasion', p: ['رمضان كريم', 'رمضان مبارك', 'رمضان', 'رمضان جانا', 'ramadan kareem', 'ramadan mubarak', 'ramadan'] },
  { id: 'friday', p: ['جمعه مباركه', 'جمعه مباركه عليك', 'جمعه سعيده', 'جمعه طيبه', 'جمعتك مباركه', 'jumma mubarak', 'jummah mubarak', 'happy friday'] },
  { id: 'pray', p: ['ادعيلي', 'ادعيلي بالتوفيق', 'ادعيلي انجح', 'ادعيلي يا رب', 'ادعيلي ربنا يوفقني', 'pray for me'] },
  { id: 'luck', p: ['بالتوفيق', 'تمنالي التوفيق', 'تمنالي الحظ', 'اتمنالي التوفيق', 'wish me luck', 'good luck', 'wish me good luck', 'luck'] },
  { id: 'selfdown', p: ['حاسس اني فاشل', 'حاسه اني فاشله', 'انا فاشل', 'انا فاشله', 'انا غبي', 'انا غبيه', 'انا مش شاطر', 'انا مش شاطره', 'انا مش نافع', 'انا ولا حاجه', 'حاسس اني غبي', 'im stupid', 'i am stupid', 'im a failure', 'i am a failure', 'i feel stupid', 'im useless', 'i am useless'] },
  { id: 'month', p: ['احنا في شهر ايه', 'احنا شهر ايه', 'الشهر ده ايه', 'الشهر ايه', 'احنا شهر كام', 'شهر كام', 'احنا في شهر كام', 'what month is it', 'which month is it', 'what month'] },
  { id: 'okay', p: ['اشطا', 'اشطه', 'اشطات', 'تمام اوي', 'تمام تمام', 'ماشي يا عم', 'اوكيه', 'حاضر', 'ماشي الحال', 'تم', 'k', 'kk', 'okey', 'okk', 'alright', 'aight', 'got it', 'noted', 'understood', 'roger', 'sounds good'] },
  { id: 'phone', p: ['يسطا', 'يسطى', 'اسطا', 'يا اسطا', 'يعم', 'يا عم', 'يا معلم', 'يا باشا', 'يا برنس', 'يا كبير', 'يا صاحبي', 'صاحبي', 'يا ريس', 'يا زعيم', 'يا نجم', 'bro', 'dude'] },
  { id: 'insult', p: ['انت مش فاهم حاجه', 'انت مش بتفهم', 'مش بتفهم', 'انت حمار', 'انت رخم', 'بايخ', 'انت بايخ', 'سخيف', 'انت سخيف', 'انت مستفز', 'مستفز', 'you dont understand', 'you dont understand anything', 'you are useless', 'youre useless', 'youre dumb'] },
  { id: 'back', p: ['وصلت', 'انا وصلت', 'روحت', 'انا روحت', 'رجعت البيت', 'وصلت البيت', 'روحت البيت', 'im home', 'i am home', 'got home', 'just got home'] },
  { id: 'botlife', p: ['انت اكلت', 'بتاكل ايه', 'بتشرب ايه', 'did you eat', 'have you eaten', 'بتحس', 'انت بتحس', 'عندك مشاعر', 'عندك احساس', 'do you have feelings', 'feelings', 'can you feel'] },
  { id: 'what', p: ['ايه', '?', '؟', 'ها', 'نعم', 'what', 'huh', 'hmm', 'امم', 'ممم'] },
];
const VOC = /\s(?:يا\s?(?:باشا|معلم|عم|صاحبي|حبيبي|برو|بوت|كبير|غالي|نجم|ريس|زعيم|حج|باشمهندس|دكتور|\S+))$|\s(?:bro|man|dude|buddy|bot|mate)$/;
const squeeze = s => s.replace(/(.)\1+/gu, '$1');
function chatClean(text) {
  let s = normText(text).replace(/[!.,،؛;:~"']+/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/[?]+$/, '').trim() || '?';
  for (let i = 0; i < 2; i++) s = s.replace(VOC, '').trim();
  return s;
}
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}
let chatIndex = null;
/** Which chat intent a whole short message is, or null. */
function chatMatch(text, { fuzzy = true } = {}) {
  const s = chatClean(text);
  if (!s || s.length > 30 || s.split(' ').length > 5) return null;
  if (!chatIndex) chatIndex = CHAT.map(c => ({ id: c.id, p: c.p.map(x => { const n = chatClean(x); return { n, q: squeeze(n) }; }) }));
  const q = squeeze(s);
  for (const c of chatIndex) if (c.p.some(x => x.n === s || x.q === q)) return c.id;
  // "انت عامل ايه النهارده" → "عامل ايه"
  const s2 = s.replace(/^(?:انت|وانت|انتي|انا|وانا|طب|طيب|بس|و)\s+/, '').replace(/\s+(?:النهارده|دلوقتي|كده|بقى|بقي)$/, '');
  if (s2 && s2 !== s) {
    const q2 = squeeze(s2);
    for (const c of chatIndex) if (!['what', 'yes', 'no', 'laugh'].includes(c.id) && c.p.some(x => x.n === s2 || x.q === q2)) return c.id;
  }
  // Close enough: one slip for short phrases, two for longer ones (not for one-letter answers)
  if (!fuzzy || q.length < 3) return null;
  let best = null;
  for (const c of chatIndex) for (const x of c.p) {
    if (x.q.length < 3 || /[a-z]/.test(x.q) !== /[a-z]/.test(q)) continue;
    const dist = lev(q, x.q), max = x.q.length <= 4 ? 0 : x.q.length <= 9 ? 1 : 2;
    if (dist <= max && (!best || dist < best.d)) best = { id: c.id, d: dist };
  }
  return best?.id || null;
}
const CHAT_TX = {
  ar: {
    phone: ['أيوه معاك يا {name} 👋 أقدر أساعدك في إيه؟', 'أنا هنا يا {name} 😊 قولي محتاج إيه.'],
    how: ['الحمد لله تمام، وإنت عامل إيه يا {name}؟ 😊', 'أنا فل الفل 😄 وإنت أخبارك إيه؟', 'تمام والحمد لله 🙌 وإنت؟'],
    fine: ['الحمد لله، دايماً يا رب 😊', 'يا رب دايماً كده 🙌', 'حلو أوي 😄'],
    love: ['وأنا كمان بحب أساعدك 💜', 'ربنا يخليك 😊 يلا نشد حيلنا سوا!', 'إنت اللي عسل 💜'],
    praise: ['ده من ذوقك 😊 إنت اللي شاطر!', 'شكراً يا {name} 🙌 يلا نكمل؟', 'تسلم 😄 إنت اللي جامد.'],
    insult: ['معلش لو مفهمتكش 🙏 قولها بطريقة تانية، أو اكتب <b>مساعدة</b> وتشوف أقدر أعمل إيه.', 'حقك عليا 😅 جرب تقولها بشكل تاني وأنا هحاول.'],
    sorry: ['ولا يهمك خالص 😊', 'مفيش حاجة يا {name} 💜'],
    laugh: ['😄😄', 'ههههه 😂', '😂 ربنا يسعدك'],
    yes: ['تمام 👍 قولي محتاج إيه.', 'ماشي 😊 أعملك إيه؟'],
    no: ['تمام، براحتك 😊 لو احتجت حاجة أنا هنا.', 'ماشي 👍'],
    name: ['أنا مساعد WeeklyQuest 🤖 ممكن تسميني "كويست" 😄'],
    time: ['الساعة دلوقتي <b>{time}</b> ⏰'],
    date: ['النهاردة <b>{date}</b> 📅'],
    back: ['أهلاً بيك تاني يا {name} 👋', 'نورت يا {name} 😊'],
    sleep: ['تصبح على خير يا {name} 🌙 النوم بيثبت اللي ذاكرته.', 'نوم الهنا 😴 ارجعلي الصبح نكمل.'],
    what: ['أيوه؟ 😊 قولي محتاج إيه.', 'معاك 👂 قول.'],
    botlife: ['أنا بوت 🤖 مبنامش ومبتعبش، قاعد هنا 24 ساعة عشانك 😄', 'أنا مش بني آدم، أنا مساعد جوه الموقع 🤖 بس بفهمك كويس 😉'],
    creator: ['اتعملت مخصوص لموقع WeeklyQuest 🤖 عشان أساعدك تنظم مهامك ومذاكرتك. مبستخدمش أي ذكاء اصطناعي برا، كل حاجة شغالة جوه الموقع.'],
    story: ['مرة واحد قرر يذاكر 25 دقيقة بس… بعدها لقى نفسه خلص الفصل كله 😄 القصة دي ممكن تبقى قصتك النهاردة. نبدأ؟ قول <b>عايز أذاكر</b>.', 'كان فيه طالب بيأجل كل حاجة لبكرة، لحد ما بكرة بقى يوم الامتحان 😅 متبقاش هو! قول <b>عايز أذاكر</b> ونبدأ.'],
    busy: ['أنا فاضيلك دايماً يا {name} 😄 قولي محتاج إيه.', 'مش مشغول خالص، أنا هنا عشانك 😊 أعملك إيه؟'],
    free: 'حلو إنك فاضي 😄 استغل الوقت ده:',
    fact: '🧠 {fact}',
    hungry: ['كُل الأول يا {name} 😋 المخ مبيذاكرش وهو جعان. بالهنا والشفا!', 'روح كُل حاجة حلوة 🍽️ وارجعلي بعدها نكمل.'],
    thirsty: ['اشرب مية 💧 حتى العطش الخفيف بيقلل التركيز.', 'قوم اشرب مية حالاً 💧 وخلي إزازة جنبك وإنت بتذاكر.'],
    hot: ['الجو حر فعلاً 🥵 اشرب مية كتير وذاكر في مكان فيه هوا.', 'حر جامد 😅 خليك في مكان بارد واشرب مية.'],
    cold: ['الجو برد 🥶 اعمل كوباية شاي سخنة وذاكر تحت البطانية 😄', 'برد جامد ❄️ ادفى كويس وإنت بتذاكر.'],
    weather: ['معنديش إنترنت أعرف منه الجو 🙈 بص من الشباك 😄 بس أقدر أقولك عندك إيه النهاردة.'],
    likes: ['بحب أشوفك بتخلّص مهامك 😄 وبحب الفوازير والنكت كمان. تحب نلعب؟', 'بحب لما تعلّم على مهمة إنها خلصت ✅ ده أحلى صوت عندي 😄'],
    color: ['لوني المفضل البنفسجي 💜 زي لون الموقع 😄', 'البنفسجي 💜 بس الأخضر بتاع ✅ "خلصت" حلو برضو 😄'],
    football: ['أنا بشجع فريق "خلّص مهامك" 😄⚽ وإنت براحتك تشجع اللي تحبه!', 'أنا محايد ⚽ بشجع أي حد بيذاكر 😄'],
    age: ['أنا لسه صغير 😄 اتعملت مخصوص للموقع ده، وبتعلم كل يوم.'],
    gender: ['أنا مش ولد ولا بنت، أنا بوت 🤖 بس كلمني زي ما تحب 😄'],
    smart: ['بحاول 😄 لسه بتعلم كل يوم. ولو قولت حاجة مفهمتهاش، علّمهالي: <b>لما أقول ... يعني ...</b>', 'شكراً 😊 بس الذكي بجد هو اللي بيخلص مهامه 😉'],
    understand: ['بحاول أفهمك على قد ما أقدر 😄 ولو في كلمة مفهمتهاش، علّمهالي: <b>لما أقول ... يعني ...</b>'],
    secret: ['سر صغير 🤫: بفرح جداً كل ما تعلّم على مهمة إنها خلصت 😄', 'السر 🤫: 25 دقيقة مذاكرة كل يوم أحسن من 5 ساعات مرة واحدة.', 'هقولك سر 🤫: أصعب حاجة في المذاكرة أول 5 دقايق بس.'],
    confused: ['ولا يهمك 😊 قولي إنت عايز تعمل إيه بكلامك العادي، أو شوف الأمثلة.', 'معلش لو مكنتش واضح 🙏 جرب تقولي اللي عايزه بطريقة تانية، أو شوف الأمثلة.'],
    annoyed: ['حاضر 🤐 أنا هنا لو احتجتني.', 'تمام، هسكت 🤐 قولي لما تحتاج حاجة.'],
    kidding: ['لا والله بجد 😄', 'مبهزرش خالص 😄'],
    really: ['آه والله بجد 😄', 'أيوه بجد 👍', 'والله العظيم 😄'],
    bless: ['ويخليك يا {name} 💜', 'ربنا يكرمك إنت كمان 🤍'],
    where: ['أنا هنا يا {name} 😄 مستنيك.', 'موجود 👋 مبروحش في حتة.'],
    awake: ['أنا صاحي 24 ساعة 😄 قولي محتاج إيه.'],
    woke: ['صباح الفل يا {name} ☀️', 'صح النوم يا {name} 😄 ☀️'],
    leaving: ['ربنا معاك يا {name} 👋 خلي بالك من نفسك.', 'توصل بالسلامة يا {name} 👋'],
    commute: ['المواصلات وقت حلو تراجع فيه حاجة خفيفة 🎧 أو تريّح دماغك شوية.', 'ربنا يسهلها 😅 لو معاك ورق، راجع حاجة صغيرة لحد ما توصل.'],
    ate: ['بالهنا والشفا 😋 يلا بقى نرجع نشتغل؟', 'بألف هنا 😋 كده تقدر تركز أحسن.'],
    bday: ['كل سنة وإنت طيب يا {name} 🎂🎉 سنة كلها نجاح وفرحة!'],
    hbd: ['وإنت طيب يا {name} 🎉', 'وإنت بالصحة والسلامة 🎉'],
    occasion: ['الله أكرم 🌙 ربنا يتقبل منا ومنك.', 'رمضان كريم 🌙 كل سنة وإنت طيب.'],
    friday: ['علينا وعليك يا {name} 🤍', 'جمعة مباركة عليك وعلى أهلك 🤍'],
    pray: ['ربنا يوفقك وينجحك ويريّح بالك يا {name} 🤲', 'يا رب تنجح وتجيب أعلى الدرجات 🤲'],
    luck: ['بالتوفيق يا {name} 🍀 إنت قدها!', 'ربنا معاك 🍀 هتعديها إن شاء الله.'],
    month: 'احنا في <b>{month}</b> 📅',
    examLuck: ' وامتحان <b>{name}</b> {days}، ربنا يوفقك فيه 💪',
    leftLine: ' فاضلك {n} مهام النهاردة، متنساهاش 😉',
    lateLine: ' بس إنت المفروض تكون نايم دلوقتي 🌙',
    opinion: 'رأيي بصراحة؟ إنت ماشي كويس 💪 ليفل {lv} ومعاك {xp} XP{streak}.',
    opinionDone: ' وخلصت {n} مهام النهاردة 👏',
    opinionNone: ' ولو خلصت مهمة النهاردة هتبقى أحسن 😉',
    bFact: '🧠 معلومة كمان', bHelp: '📖 وريني الأمثلة', bRemindEat: '⏰ فكرني أرجع أذاكر بعد 20 دقيقة', remindEat: 'ارجع ذاكر', bRemindDrink: '⏰ فكرني أشرب بعد ساعة', remindDrink: 'اشرب مية 💧', bNow: '🎯 أعمل إيه دلوقتي؟', bPlay: '🎮 نلعب لعبة',
    me: 'إنت <b>{full}</b> 😄 ليفل {lv} ومعاك {xp} XP{streak}.',
    tomorrow: 'وبكرة عندك {n} مهمة.',
  },
  en: {
    phone: ['I\'m here, {name} 👋 How can I help?', 'Yes, I\'m listening 😊 What do you need?'],
    how: ['I\'m good, thanks! How are you, {name}? 😊', 'All good here 😄 How about you?'],
    fine: ['Glad to hear it 😊', 'Awesome 🙌', 'Nice 😄'],
    love: ['Aww, I love helping you 💜', 'Thank you 😊 Let\'s get things done together!'],
    praise: ['Thanks! You\'re the one doing the work 😊', 'Thank you, {name} 🙌 Shall we keep going?'],
    insult: ['Sorry if I didn\'t get it 🙏 Try saying it another way, or type <b>help</b>.', 'My bad 😅 Say it differently and I\'ll try again.'],
    sorry: ['No worries at all 😊', 'It\'s fine, {name} 💜'],
    laugh: ['😄😄', 'Haha 😂'],
    yes: ['OK 👍 What do you need?', 'Sure 😊 What should I do?'],
    no: ['OK, no problem 😊 I\'m here if you need me.', 'Alright 👍'],
    name: ['I\'m the WeeklyQuest assistant 🤖 You can call me "Quest" 😄'],
    time: ['It\'s <b>{time}</b> now ⏰'],
    date: ['Today is <b>{date}</b> 📅'],
    back: ['Welcome back, {name} 👋', 'Good to see you again, {name} 😊'],
    sleep: ['Good night, {name} 🌙 Sleep helps you remember what you studied.', 'Sleep well 😴 See you tomorrow.'],
    what: ['Yes? 😊 Tell me what you need.', 'I\'m listening 👂'],
    botlife: ['I\'m a bot 🤖 I don\'t sleep or get tired, I\'m here 24/7 for you 😄', 'I\'m not human, I\'m an assistant inside this site 🤖 but I get you 😉'],
    creator: ['I was made for WeeklyQuest 🤖 to help you organize your tasks and study. I don\'t use any outside AI; everything runs inside the site.'],
    story: ['Once someone decided to study for just 25 minutes… and ended up finishing the whole chapter 😄 That could be your story today. Say <b>I want to study</b>.', 'There was a student who put everything off until tomorrow, until tomorrow was exam day 😅 Don\'t be him! Say <b>I want to study</b>.'],
    busy: ['I\'m always free for you, {name} 😄 What do you need?', 'Not busy at all, I\'m here for you 😊 What should I do?'],
    free: 'Nice, you\'re free 😄 Make the most of it:',
    fact: '🧠 {fact}',
    hungry: ['Eat first, {name} 😋 A hungry brain can\'t study. Enjoy!', 'Go grab something good 🍽️ and come back after.'],
    thirsty: ['Drink some water 💧 Even mild thirst hurts focus.', 'Go drink water now 💧 and keep a bottle next to you while studying.'],
    hot: ['It\'s really hot 🥵 Drink lots of water and study somewhere with air.', 'So hot 😅 Find a cool spot and stay hydrated.'],
    cold: ['It\'s cold 🥶 Make a hot drink and study under a blanket 😄', 'Freezing ❄️ Keep warm while you study.'],
    weather: ['I have no internet to check the weather 🙈 Look out the window 😄 But I can tell you what you have today.'],
    likes: ['I love seeing you finish tasks 😄 and I like riddles and jokes too. Want to play?', 'I love it when you tick a task as done ✅ best sound ever 😄'],
    color: ['My favourite colour is purple 💜 like the site 😄'],
    football: ['I support team "finish your tasks" 😄⚽ but you cheer for whoever you like!', 'I\'m neutral ⚽ I cheer for anyone who studies 😄'],
    age: ['I\'m still young 😄 I was made for this site and I learn something new every day.'],
    gender: ['I\'m neither, I\'m a bot 🤖 Talk to me however you like 😄'],
    smart: ['I try 😄 I\'m still learning. If I miss something, teach me: <b>when I say ... it means ...</b>', 'Thanks 😊 but the really smart one is whoever finishes their tasks 😉'],
    understand: ['I try my best 😄 If I miss a word, teach me: <b>when I say ... it means ...</b>'],
    secret: ['A little secret 🤫: I get really happy every time you finish a task 😄', 'The secret 🤫: 25 minutes a day beats 5 hours once.', 'Here\'s a secret 🤫: the hardest part of studying is only the first 5 minutes.'],
    confused: ['No worries 😊 Just tell me what you want in your own words, or see the examples.', 'Sorry if I wasn\'t clear 🙏 Try saying it another way, or see the examples.'],
    annoyed: ['OK 🤐 I\'m here if you need me.', 'Alright, going quiet 🤐 Tell me when you need something.'],
    kidding: ['No, I\'m serious 😄', 'Not kidding at all 😄'],
    really: ['Yes, really 😄', 'Yep, for real 👍'],
    bless: ['And you too, {name} 💜', 'Thank you, bless you too 🤍'],
    where: ['I\'m right here, {name} 😄', 'Here 👋 I never leave.'],
    awake: ['I\'m awake 24/7 😄 What do you need?'],
    woke: ['Good morning, {name} ☀️', 'Morning, sleepyhead 😄 ☀️'],
    leaving: ['Take care, {name} 👋', 'Get there safely, {name} 👋'],
    commute: ['The commute is a good time to review something light 🎧 or just rest your mind.', 'Hang in there 😅 If you have notes, review a little until you arrive.'],
    ate: ['Enjoy 😋 Shall we get back to work?', 'Nice 😋 Now you can focus better.'],
    bday: ['Happy birthday, {name} 🎂🎉 Wishing you a year full of wins!'],
    hbd: ['Thank you, {name} 🎉', 'Same to you 🎉'],
    occasion: ['Ramadan Kareem 🌙 May it be a blessed month for you.'],
    friday: ['Jumma Mubarak to you too, {name} 🤍'],
    pray: ['I wish you all the success, {name} 🤲', 'May you pass with top marks 🤲'],
    luck: ['Good luck, {name} 🍀 You\'ve got this!', 'Fingers crossed 🍀 You\'ll do great.'],
    month: 'It\'s <b>{month}</b> 📅',
    examLuck: ' And for the <b>{name}</b> exam ({days}), good luck 💪',
    leftLine: ' You still have {n} tasks today, don\'t forget them 😉',
    lateLine: ' But you should be asleep by now 🌙',
    opinion: 'Honestly? You\'re doing well 💪 Level {lv} with {xp} XP{streak}.',
    opinionDone: ' And you finished {n} tasks today 👏',
    opinionNone: ' Finish one task today and you\'ll feel even better 😉',
    bFact: '🧠 Another fact', bHelp: '📖 Show examples', bRemindEat: '⏰ Remind me to study in 20 min', remindEat: 'Back to studying', bRemindDrink: '⏰ Remind me to drink in 1 hour', remindDrink: 'Drink water 💧', bNow: '🎯 What should I do now?', bPlay: '🎮 Play a game',
    me: 'You\'re <b>{full}</b> 😄 Level {lv} with {xp} XP{streak}.',
    tomorrow: 'Tomorrow you have {n} tasks.',
  },
};
function chatReply(id) {
  const T2 = CHAT_TX[L], name = firstName();
  const fill = (s, v = {}) => fillText(s, { name, ...v });
  if (id === 'how') return say(`${fill(pick(T2.how))}<br>${daySummary()}`, [], true);
  if (id === 'wantJoke') return KBX.joke();
  if (id === 'fact') return say(fill(T2.fact, { fact: randomFact() }), [{ label: T2.bFact, run: () => chatReply('fact') }]);
  if (id === 'selfdown') return moodReply('down');
  if (id === 'okay') return say(tr('okBack'));
  if (id === 'month') return say(fill(T2.month, { month: new Date().toLocaleDateString(loc(), { month: 'long', year: 'numeric' }) }));
  if (id === 'free') return say(T2.free, [{ label: T2.bNow, run: () => whatNow() }, { label: T2.bPlay, run: () => gamesMenu() }]);
  if (id === 'likes') return say(fill(pick(T2.likes)), [{ label: T2.bPlay, run: () => gamesMenu() }]);
  if (id === 'confused') return say(fill(pick(T2.confused)), [{ label: T2.bHelp, run: () => say(tr('help')) }]);
  if (id === 'hungry') return say(fill(pick(T2.hungry)), [{ label: T2.bRemindEat, run: () => remindIn(1200, T2.remindEat) }]);
  if (id === 'thirsty') return say(fill(pick(T2.thirsty)), [{ label: T2.bRemindDrink, run: () => remindIn(3600, T2.remindDrink) }]);
  if (id === 'woke') return say(`${fill(pick(T2.woke))} ${daySummary()}`);
  if (id === 'leaving') { const n = todaysPending().length; return say(fill(pick(T2.leaving)) + (n ? fill(T2.leftLine, { n }) : '')); }
  if (id === 'awake') return say(fill(pick(T2.awake)) + (new Date().getHours() < 5 ? T2.lateLine : ''));
  if (id === 'luck' || id === 'pray') {
    const ex = upcomingExams()[0];
    return say(fill(pick(T2[id])) + (ex && daysUntil(ex.date) <= 14 ? fill(T2.examLuck, { name: esc(examName(ex)), days: daysText(ex.date) }) : ''));
  }
  if (id === 'opinion') {
    const xp = store.profile?.totalXP || 0, s = computeStreak().streak;
    const doneToday = (store.tasks || []).filter(x => toISODate(x.dateKey) === todayISO() && x.done).length;
    return say(fill(T2.opinion, { lv: calcLevelNum(xp), xp, streak: s ? (L === 'ar' ? `، وسلسلتك 🔥 ${arCount(s, 'يوم')}` : `, on a 🔥 ${s}-day streak`) : '' })
      + (doneToday ? fill(T2.opinionDone, { n: doneToday }) : T2.opinionNone));
  }
  if (id === 'phone' || id === 'back' || id === 'yes' || id === 'what') return say(`${fill(pick(T2[id]))}${id === 'back' ? ' ' + daySummary() : ''}`, [], true);
  if (id === 'fine') {
    const left = todaysPending().length;
    return say(`${fill(pick(T2.fine))} ${left ? daySummary() + '<br>' + tr('whatNow') : ''}`, left ? [{ label: L === 'ar' ? '🎯 أعمل إيه دلوقتي؟' : '🎯 What now?', run: () => whatNow() }] : [], !left);
  }
  if (id === 'name') return say(tr('whoAmI'));
  if (id === 'enough') {
    const s0 = store.study?.state();
    if (s0 && s0.mode === 'focus' && s0.status !== 'idle') return finishStudy();
    return say(fill(pick(T2.no)));
  }
  if (id === 'time') return say(fill(pick(T2.time), { time: fmtClock(`${new Date().getHours()}:${new Date().getMinutes()}`) }));
  if (id === 'date') return say(fill(pick(T2.date), { date: new Date().toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) }));
  if (id === 'me') {
    const xp = store.profile?.totalXP || 0, s = computeStreak().streak;
    const full = esc(store.profile?.displayName || store.user?.displayName || name);
    return say(fill(T2.me, { full, lv: calcLevelNum(xp), xp, streak: s ? (L === 'ar' ? `، وسلسلتك 🔥 ${arCount(s, 'يوم')}` : `, on a 🔥 ${s}-day streak`) : '' }));
  }
  if (id === 'sleep') {
    convo = { kind: 'sleep', at: Date.now() };
    const n = (store.tasks || []).filter(x => toISODate(x.dateKey) === addDays(todayISO(), 1)).length;
    return say(`${fill(pick(T2.sleep))}${n ? ' ' + fill(T2.tomorrow, { n }) : ''}`);
  }
  return say(fill(pick(T2[id])));
}

// ══════════════════════════════════════════════════════
//  FOLLOW-UPS: short replies to what I just said ("طيب بكرا", "ماشي", "خلاص")
// ══════════════════════════════════════════════════════
let convo = null;   // { kind: 'mood' | 'sleep', mood, at }
const FILL = 'طيب|ماشي|خلاص|اوك|اوكي|تمام|حاضر|يلا|يعني|بس|اذن|ok|okay|alright|fine|well|so|then|sure|cool';
const ACCEPT = 'طيب|ماشي|خلاص|اوك|اوكي|تمام|حاضر|يلا|هحاول|هجرب|ok|okay|alright|fine|sure|cool|i\\u0027ll\\stry|let\\u0027s\\sgo';
const FU = {
  ar: {
    restTomorrow: 'تمام، ارتاح النهاردة كويس 💜 وبكرة نكمل بنشاط.',
    tomorrowOnly: 'بكرة 👍 تحب أعمل إيه لبكرة؟',
    moveN: '📅 أجل مهام النهاردة لبكرة ({n})', moved: '📅 أجلت {n} مهام لبكرة. ارتاح بقى 😌', showTom: '⏰ وريني بكرة', addTom: '➕ ضيف مهمة لبكرة',
    letsGo: 'يلا بينا 💪 ابدأ بحاجة صغيرة.', b10: '⏱️ 10 دقايق بس', bEasy: '✨ أسهل مهمة',
  },
  en: {
    restTomorrow: 'OK, rest well today 💜 We\'ll pick it up tomorrow.',
    tomorrowOnly: 'Tomorrow 👍 What should I do for tomorrow?',
    moveN: '📅 Move today\'s tasks to tomorrow ({n})', moved: '📅 Moved {n} tasks to tomorrow. Now rest 😌', showTom: '⏰ Show tomorrow', addTom: '➕ Add a task for tomorrow',
    letsGo: 'Let\'s go 💪 Start with something small.', b10: '⏱️ Just 10 min', bEasy: '✨ Easiest task',
  },
};
const fu = (k, v = {}) => fillText(FU[L][k], v);

/** What's left of a message once fillers, a day and a time are taken out. */
function leftover(text) {
  const c = new Ctx(text);
  const date = parseDate(c), time = parseTime(c);
  return { date, time, rest: clean(c.rest(), `${FILL}|${LEAD}`, `${TRAIL}|${FILL}`) };
}
async function moveTodayToTomorrow() {
  const list = todaysPending(), to = addDays(todayISO(), 1), from = todayISO();
  for (const t of list) await store.api.updateTask(t.id, { dateKey: to });
  lastAction = { undo: async () => { for (const t of list) await store.api.updateTask(t.id, { dateKey: from }); } };
  say(fu('moved', { n: list.length }), [{ label: tr('undo'), run: () => doUndo() }]);
}
function tomorrowButtons() {
  const tom = addDays(todayISO(), 1), btns = [];
  const n = todaysPending().length;
  if (n) btns.push({ label: fu('moveN', { n }), run: moveTodayToTomorrow });
  btns.push({ label: fu('showTom'), run: () => listTasks(tom, false) });
  btns.push({ label: fu('addTom'), run: () => fillTask({ dateKey: tom }) });
  return btns;
}
/** A short reply that only makes sense after what I said last. Returns true if handled. */
function followUp(text) {
  const { date, time, rest } = leftover(text);
  if (rest || time) return false;
  const recent = convo && Date.now() - convo.at < 15 * 60 * 1000;
  const tired = recent && (convo.kind === 'sleep' || ['tired', 'lazy', 'bored', 'sad', 'stressed', 'distracted'].includes(convo.mood));
  const tom = addDays(todayISO(), 1);
  if (date === tom && tired) { convo = null; say(fu('restTomorrow'), tomorrowButtons()); return true; }
  if (date) { say(date === tom ? fu('tomorrowOnly') : tr('listHead', { when: fmtDay(date), n: (store.tasks || []).filter(x => toISODate(x.dateKey) === date).length, filter: '' }), date === tom ? tomorrowButtons() : [{ label: tr('show'), run: () => listTasks(date, false) }]); return true; }
  if (recent && convo.kind === 'mood' && new RegExp(`^(?:(?:${ACCEPT})\\s?)+$`).test(normText(text).replace(/[!.?,،]+/g, '').trim())) {
    convo = null;
    const left = todaysPending();
    const btns = [{ label: fu('b10'), run: () => { store.study.start(); say(mt('started10')); } }];
    if (left.length) btns.push({ label: fu('bEasy'), run: () => easiestTask(left) });
    say(fu('letsGo'), btns);
    return true;
  }
  return false;
}

/** Handle small talk. Returns the words left after a greeting (to run as a command), or null if fully handled. */
function smallTalk(text) {
  if (followUp(text)) return null;
  const isCmd = new Ctx(text).has(`${V.add}|${V.done}|${V.del}|${V.move}|${V.list}|${V.help}|تايمر|timer|امتحان|exam|خطه|plan|سجل|log`);
  // A mood word ("انا وحيد", "تعبان") is never a near miss for some other chat phrase
  const chat = chatMatch(text, { fuzzy: !isCmd && !detectMood(text) });
  if (chat) { chatReply(chat); return null; }
  const c = new Ctx(text);
  const whole = kind => new RegExp(`^(?:${TALK[kind]})(?:\\s(?:يا\\s\\S+|يا\\sباشا|يا\\sمعلم|there|buddy|bro))?[\\s!.?,،]*$`).test(c.n);
  if (whole('bye') && !/^سلام$/.test(c.n)) { say(tr('bye', { name: firstName() })); return null; }
  if (whole('thanks')) { say(tr('welcome')); return null; }
  if (whole('who')) { say(tr('whoAmI')); return null; }
  if (whole('ok')) { say(tr('okBack')); return null; }
  if (whole('how')) { say(`${tr('howAreYou')} ${daySummary()}<br>${tr('whatNow')}`, [], true); return null; }
  // A greeting, maybe followed by "how are you" and/or a command
  const g = c.take(`${TALK.salam}|${TALK.hi}`);
  if (!g || g.start > 0) return text;
  const isSalam = new RegExp(`^(?:${TALK.salam})$`).test(g.text);
  c.take(TALK.how);
  const rest = c.rest().replace(/^[\s,،!.?]+/, '');
  const hello = isSalam ? tr('hiBack', { name: firstName() })
    : /^(?:صباح|good\smorning)/.test(g.text) ? et('morning', { name: firstName() })
    : /^(?:مساء|مسا|good\s(?:evening|afternoon))/.test(g.text) ? et('evening', { name: firstName() })
    : TX[L].hiPlain ? tr('hiPlain', { name: firstName() }) : tr('hiBack', { name: firstName() });
  if (!normText(rest)) { say(`${hello} ${daySummary()}<br>${tr('whatNow')}`, [], true); return null; }
  say(hello);
  return rest;
}

// ══════════════════════════════════════════════════════
//  SMARTER: memory, several commands, typos, advice
// ══════════════════════════════════════════════════════
const SMART_TX = {
  ar: {
    nowCur: 'دلوقتي وقت <b>{name}</b> (لحد {till}). يلا بينا 💪',
    nowCurOpen: 'دلوقتي وقت <b>{name}</b>. يلا بينا 💪',
    nowLate: 'فاتك ميعاد <b>{name}</b> ({at})، بس لسه تقدر تعملها. ابدأ بيها؟',
    nowFree: 'أهم حاجة فاضلة النهاردة: <b>{name}</b>{prio}. ابدأ بيها؟',
    nowNext: 'مفيش حاجة دلوقتي. الجاي: <b>{name}</b> {at} (كمان {in}).',
    nowAfter: 'وبعدها: <b>{name}</b> {at}.',
    nowLeft: 'فاضلك {n} مهام النهاردة.',
    nowAllDone: 'خلصت كل مهام النهاردة 🎉 تقدر ترتاح، أو تذاكر شوية زيادة.',
    nowNothing: 'مفيش مهام النهاردة. تحب تضيف حاجة أو تذاكر؟',
    studyExam: 'ذاكر <b>{name}</b>: عندك امتحان {days} 📝',
    studyLeast: 'ذاكر <b>{name}</b>: دي أقل مادة ذاكرتها آخر أسبوع ({time}).',
    studyNone: 'لسه مفيش مواد. ضيف مادة (مثلاً: <b>ضيف مادة فيزياء</b>) وأنا أقولك تذاكر إيه.',
    whenTask: '<b>{name}</b>: {when}{state}.',
    whenDone: ' (خلصتها ✅)',
    notFoundIt: 'مش فاكر إنت بتتكلم عن أنهي مهمة. قولي اسمها.',
    guess: 'مش متأكد قصدك. تقصد <b>{name}</b>؟',
    guessSubj: 'تقصد مادة <b>{name}</b>؟',
    bTimer: '⏱️ شغل التايمر عليها', bDone: '✅ خلصتها', bTomorrow: '📅 أجلها لبكرة', bDel: '🗑️ امسحها', bWhen: '🕐 ميعادها إمتى؟',
    bStudy: '⏱️ ذاكرها دلوقتي', bPlan: '📅 اعملي خطة', bAdd: '➕ ضيف مهمة', bRest: '☕ هرتاح شوية', rest: 'تستاهل 😄 ارجع لما تحب.',
    pickExam: '📚 ذاكر <b>{name}</b> الأول: امتحانها {days} 📝', pickLeast: '📚 ذاكر <b>{name}</b>: دي اللي ذاكرتها أقل الأسبوع ده ({time}).',
    pickTask: '🎯 ابدأ بـ <b>{name}</b>، {why}.', whyPrio: 'عشان أولويتها أعلى', whySoon: 'عشان ميعادها أقرب',
    in: { m: '{n} دقيقة', h: '{n} ساعة' },
    outScope: 'السؤال ده برا الموقع 🙏 أنا مساعد WeeklyQuest، وبفهم في: مهامك، مذاكرتك، امتحاناتك، الـ XP والليفل، وإزاي تستخدم أي حاجة في الموقع. اسألني في أي حاجة من دول.',
    unsure: 'مش متأكد أعمل إيه بـ «{q}» 🤔 تحب أضيفها كمهمة؟ أو اكتب <b>مساعدة</b> وتشوف أقدر أعمل إيه.',
  },
  en: {
    nowCur: 'It\'s time for <b>{name}</b> now (until {till}). Let\'s go 💪',
    nowCurOpen: 'It\'s time for <b>{name}</b> now. Let\'s go 💪',
    nowLate: 'You missed the slot for <b>{name}</b> ({at}), but you can still do it. Start with it?',
    nowFree: 'The most important thing left today: <b>{name}</b>{prio}. Start with it?',
    nowNext: 'Nothing right now. Next up: <b>{name}</b> {at} (in {in}).',
    nowAfter: 'After that: <b>{name}</b> {at}.',
    nowLeft: 'You have {n} tasks left today.',
    nowAllDone: 'You finished everything today 🎉 Rest, or study a little extra.',
    nowNothing: 'Nothing planned today. Want to add something or study?',
    studyExam: 'Study <b>{name}</b>: the exam is {days} 📝',
    studyLeast: 'Study <b>{name}</b>: it\'s the subject you studied least this week ({time}).',
    studyNone: 'No subjects yet. Add one (e.g. <b>add subject physics</b>) and I\'ll tell you what to study.',
    whenTask: '<b>{name}</b>: {when}{state}.',
    whenDone: ' (done ✅)',
    notFoundIt: 'I\'m not sure which task you mean. Tell me its name.',
    guess: 'I\'m not sure what you mean. Do you mean <b>{name}</b>?',
    guessSubj: 'Do you mean the subject <b>{name}</b>?',
    bTimer: '⏱️ Start timer on it', bDone: '✅ Done', bTomorrow: '📅 Move to tomorrow', bDel: '🗑️ Delete it', bWhen: '🕐 When is it?',
    bStudy: '⏱️ Study it now', bPlan: '📅 Make a plan', bAdd: '➕ Add a task', bRest: '☕ Take a break', rest: 'You earned it 😄 Come back any time.',
    pickExam: '📚 Study <b>{name}</b> first: its exam is {days} 📝', pickLeast: '📚 Study <b>{name}</b>: you studied it least this week ({time}).',
    pickTask: '🎯 Start with <b>{name}</b>, {why}.', whyPrio: 'because it has a higher priority', whySoon: 'because it comes sooner',
    in: { m: '{n} min', h: '{n} h' },
    outScope: 'That\'s outside this site 🙏 I\'m the WeeklyQuest assistant: I can help with your tasks, studying, exams, XP and levels, and how to use anything in the app. Ask me about any of those.',
    unsure: 'I\'m not sure what to do with “{q}” 🤔 Add it as a task? Or type <b>help</b> to see what I can do.',
  },
};
const st = (k, vars) => {
  let v = SMART_TX[L][k] ?? SMART_TX.en[k];
  return fillText(v, vars);
};

// ── The last task we talked about, for "it", "دي", "خلصتها", "امسحها" ──
let lastTaskId = null;
const remember = task => { if (task?.id) lastTaskId = task.id; return task; };
const lastTask = () => (store.tasks || []).find(x => x.id === lastTaskId) || null;
const IT = 'it|this|that|on\\sit|عليها|عليه|ليها|this\\sone|that\\sone|دي|ده|دا|هي|هو|اياها|اياه|الحاجه\\sدي|المهمه\\sدي|التاسك\\sده';
const isIt = q => new RegExp(`^(?:${IT})$`).test(normText(q || ''));

/** "خلصتها" → "خلصت دي", "وامسحه" → "وامسح دي" so the commands see a plain pronoun. */
const PRO_VERBS = 'خلصت|خلص|امسح|احذف|شيل|الغي|اجل|قدم|انقل|غير|عدل|رجع|حول|شغل';
const PRO_VERBS_H = 'خلصت|خلص|امسح|احذف|شيل|الغي|اجل|قدم|انقل';
function expandPronouns(text) {
  const reHa = new RegExp(`^(و?)(${PRO_VERBS})(?:ها|هم)$`), reH = new RegExp(`^(و?)(${PRO_VERBS_H})ه$`);
  let prev = '';
  return text.split(/(\s+)/).map(tok => {
    if (!tok || /^\s+$/.test(tok)) return tok;
    const n = normText(tok);
    // "اللي خلصتها" = "the ones I finished", not "finish it"
    const m = prev !== 'اللي' && prev !== 'الي' && (n.match(reHa) || n.match(reH));
    prev = n;
    return m ? `${m[1]}${m[2]} دي` : tok;
  }).join('');
}

// ── Several commands in one message ──
const SPLIT_AR = 'ضيف|ضيفلي|ضيفي|اضف|حط|حطلي|خلصت|امسح|احذف|شيل|الغي|اجل|انقل|عدل|شغل|ابدا|سجل|سجلي|فكرني|ذكرني|وريني|اعرض';
const SPLIT_EN = 'add|delete|remove|move|reschedule|postpone|log|mark|cancel';
const SEP_WORDS = new Set(['و', 'وكمان', 'كمان', 'وبعدين', 'بعدين', 'ثم', 'وبعد', 'and', 'then', 'also', 'plus']);
function splitCommands(text) {
  const reAr = new RegExp(`^(?:${SPLIT_AR})(?:ها|هم|ه)?$`), reEn = new RegExp(`^(?:${SPLIT_EN})$`);
  const isVerb = n => reAr.test(n) || reEn.test(n);
  const words = text.trim().split(/\s+/);
  const segs = [[]];
  words.forEach((w, i) => {
    const n = normText(w).replace(/^[,،؛;]+|[,،؛;]+$/g, '');
    const cur = segs[segs.length - 1];
    if (i > 0 && cur.length) {
      const prev = normText(words[i - 1]);
      const afterComma = /[,،؛;]$/.test(words[i - 1]) || /^[,،؛;]/.test(w);
      const clean = w.replace(/^[,،؛;]+/, '');
      // "وامسح", "وخلصت"
      if (n.length > 3 && n[0] === 'و' && reAr.test(n.slice(1))) { segs.push([clean.slice(1)]); return; }
      if (isVerb(n) && (afterComma || SEP_WORDS.has(prev))) {
        // drop the joining words ("and then", "وبعدين")
        while (cur.length && SEP_WORDS.has(normText(cur[cur.length - 1]))) cur.pop();
        if (cur.length) cur[cur.length - 1] = cur[cur.length - 1].replace(/[,،؛;]+$/, '');
        segs.push([clean]); return;
      }
    }
    cur.push(w);
  });
  return segs.map(s => s.join(' ').trim()).filter(Boolean);
}
let queue = [];
async function drain() {
  while (!question && queue.length) await handle(queue.shift());
}

// ── Typos in the command word ("امسخ", "delte", "خلضت") ──
const KW = ['خلصت', 'امسح', 'احذف', 'الغي', 'انقل', 'ضيفلي', 'اضيف', 'سجلي', 'فكرني', 'ذكرني', 'وريني', 'اعرض', 'مهامي', 'تايمر', 'امتحان', 'امتحاناتي',
  'مذاكره', 'بومودورو', 'ساعدني', 'مساعده', 'عايز', 'عاوز', 'اجلها', 'خلصتها', 'امسحها',
  'delete', 'remove', 'finish', 'finished', 'complete', 'reschedule', 'postpone', 'schedule', 'remind', 'timer', 'pomodoro', 'tasks', 'exams', 'start'];
const NOFIX = new Set(['انزل', 'انزله', 'نزل', 'نزله', 'remote', 'finnish', 'times', 'timed', 'tiger', 'timber', 'smart', 'stare', 'stars', 'stark', 'masks', 'tanks', 'talks', 'tacks', 'remain', 'starts',
  'محتار', 'امسك', 'عارف', 'عايش', 'عاوزه', 'عايزه', 'خلصنا', 'مهامك', 'اللي', 'الغيت', 'دلوقتي', 'النهارده', 'امبارح', 'الجاي', 'عشان', 'علشان', 'كمان', 'ازاي', 'اذاي',
  'فاتني', 'خلصها', 'المذاكره', 'اكتب', 'افتح', 'ورايا', 'جدولي', 'ملاحظه', 'استني', 'كفايه', 'اذاكر', 'نذاكر', 'هذاكر', 'سلسلتي', 'الاستريك', 'الواجب', 'مذاكرتي', 'مهامي', 'امتحاني', 'تايمري', 'there', 'these', 'those', 'where', 'other', 'start', 'stars']);
function near(a, b) { // Damerau distance ≤ 1, same first letter
  if (a === b || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return a === b;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
/** Fix a typo in the first two words, only when no command word was found. Returns the fixed text, or null. */
function fixTypos(text) {
  const parts = text.split(/(\s+)/);
  let seen = 0, changed = false;
  for (let i = 0; i < parts.length && seen < 2; i++) {
    if (!parts[i] || /^\s+$/.test(parts[i])) continue;
    seen++;
    const n = normText(parts[i]);
    const ar = /[؀-ۿ]/.test(n);
    if (n.length < (ar ? 4 : 5) || KW.includes(n) || NOFIX.has(n)) continue;
    const hit = KW.find(k => /[؀-ۿ]/.test(k) === ar && near(n, k));
    if (hit) { parts[i] = hit; changed = true; }
  }
  return changed ? parts.join('') : null;
}

// ── "What should I do now?" ──
const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const PRANK = { critical: 0, high: 1, medium: 2, low: 3 };
function fmtIn(min) {
  const x = SMART_TX[L].in;
  return min >= 60 ? x.h.replace('{n}', Math.round(min / 6) / 10) : x.m.replace('{n}', min);
}
function taskButtons(task) {
  remember(task);
  return [
    { label: st('bTimer'), run: () => { const r = store.study.start(task); say(r === 'running' ? tr('timerRunning') : tr('timerStarted', { on: tr('onTask', { name: esc(task.name) }) })); } },
    { label: st('bDone'), run: async () => { const t = (store.tasks || []).find(x => x.id === task.id) || task; if (t.done) return say(tr('alreadyDone', { name: esc(t.name) })); await store.api.toggleTask(t); lastAction = { undo: () => store.api.toggleTask((store.tasks || []).find(x => x.id === task.id) || t) }; say(tr('done', { name: esc(t.name), xp: (store.tasks || []).find(x => x.id === task.id)?.xpAwarded ?? '?' })); } },
    { label: st('bTomorrow'), run: () => changeTask(task, { dateKey: addDays(todayISO(), 1) }) },
  ];
}
function whatNow() {
  const left = todaysPending();
  const today = (store.tasks || []).filter(x => toISODate(x.dateKey) === todayISO());
  if (!left.length) {
    const btns = [{ label: st('bAdd'), run: () => say(tr('help')) }];
    if ((store.categories || []).length) btns.unshift({ label: st('bStudy'), run: () => whatToStudy() });
    return say(today.length ? st('nowAllDone') : st('nowNothing'), btns);
  }
  const now = nowHM(), nm = toMin(now);
  const byPrio = (a, b) => (PRANK[a.priority] ?? 2) - (PRANK[b.priority] ?? 2) || (a.startTime || '99').localeCompare(b.startTime || '99');
  const cur = left.find(x => x.startTime && x.startTime <= now && (x.endTime ? x.endTime > now : nm - toMin(x.startTime) < 60));
  const missed = left.filter(x => x !== cur && x.startTime && (x.endTime ? x.endTime <= now : nm - toMin(x.startTime) >= 60)).sort(byPrio);
  const loose = left.filter(x => !x.startTime).sort(byPrio);
  const next = left.find(x => x.startTime && x.startTime > now);
  let task, line;
  if (cur) { task = cur; line = cur.endTime ? st('nowCur', { name: esc(cur.name), till: fmtClock(cur.endTime) }) : st('nowCurOpen', { name: esc(cur.name) }); }
  else if (next && toMin(next.startTime) - nm <= 20) { task = next; line = st('nowNext', { name: esc(next.name), at: tr('at', { t: fmtClock(next.startTime) }), in: fmtIn(toMin(next.startTime) - nm) }); }
  else if (missed.length && (!loose.length || byPrio(missed[0], loose[0]) <= 0)) { task = missed[0]; line = st('nowLate', { name: esc(task.name), at: fmtClock(task.startTime) }); }
  else if (loose.length) { task = loose[0]; line = st('nowFree', { name: esc(task.name), prio: task.priority && task.priority !== 'medium' ? ` (${tr('prioNames')[task.priority]})` : '' }); }
  else { task = next; line = st('nowNext', { name: esc(next.name), at: tr('at', { t: fmtClock(next.startTime) }), in: fmtIn(toMin(next.startTime) - nm) }); }
  const lines = [line];
  if (next && next !== task) lines.push(st('nowAfter', { name: esc(next.name), at: tr('at', { t: fmtClock(next.startTime) }) }));
  if (left.length > 1) lines.push(st('nowLeft', { n: left.length }));
  say(lines.join('<br>'), taskButtons(task));
}

// ── "What should I study?" ──
function whatToStudy() {
  const cats = store.categories || [];
  if (!cats.length) return say(st('studyNone'));
  const ex = upcomingExams().find(e => e.subjectId && cats.some(c => c.id === e.subjectId));
  let subj, line;
  if (ex && daysUntil(ex.date) <= 21) {
    subj = cats.find(c => c.id === ex.subjectId);
    line = st('studyExam', { name: esc(subj.name), days: daysText(ex.date) });
  } else {
    const week = Array.from({ length: 7 }, (_, i) => addDays(todayISO(), -i));
    const mins = cats.map(c => ({ c, m: minutesInDays(week, c.id) })).sort((a, b) => a.m - b.m);
    subj = mins[0].c;
    line = st('studyLeast', { name: esc(subj.name), time: fmtMinutes(mins[0].m) });
  }
  const btns = [{ label: st('bStudy'), run: () => { const r = store.study.start(null, subj.id); say(r === 'running' ? tr('timerRunning') : tr('timerStarted', { on: tr('onTask', { name: esc(subj.name) }) })); } }];
  if (ex && ex.subjectId === subj.id) btns.push({ label: st('bPlan'), run: () => makePlan(new Ctx(`plan ${examName(ex)}`)) });
  say(line, btns);
}

// ── "Pick for me" between subjects or tasks: a real reason instead of a coin ──
function smartChoice(opts) {
  const cats = store.categories || [];
  const subs = opts.map(o => parseSubject(new Ctx(o)));
  if (cats.length && subs.every(Boolean) && new Set(subs.map(s => s.id)).size === subs.length) {
    const exams = upcomingExams().filter(e => daysUntil(e.date) <= 21);
    const withExam = subs.map(s => ({ s, ex: exams.find(e => e.subjectId === s.id) })).filter(x => x.ex).sort((a, b) => a.ex.date.localeCompare(b.ex.date));
    let subj, line;
    if (withExam.length) { subj = withExam[0].s; line = st('pickExam', { name: esc(subj.name), days: daysText(withExam[0].ex.date) }); }
    else {
      const week = Array.from({ length: 7 }, (_, i) => addDays(todayISO(), -i));
      const mins = subs.map(s => ({ s, m: minutesInDays(week, s.id) })).sort((a, b) => a.m - b.m);
      subj = mins[0].s;
      line = st('pickLeast', { name: esc(subj.name), time: fmtMinutes(mins[0].m) });
    }
    say(line, [{ label: st('bStudy'), run: () => { const r = store.study.start(null, subj.id); say(r === 'running' ? tr('timerRunning') : tr('timerStarted', { on: tr('onTask', { name: esc(subj.name) }) })); } }]);
    return true;
  }
  const tasks = opts.map(o => findTasks(o, { preferPending: true })[0]);
  if (tasks.every(Boolean) && new Set(tasks.map(t => t.id)).size === tasks.length) {
    const key = t => [t.done ? 1 : 0, PRANK[t.priority] ?? 2, toISODate(t.dateKey), t.startTime || '99'];
    const cmp = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < x.length; i++) { if (x[i] < y[i]) return -1; if (x[i] > y[i]) return 1; } return 0; };
    const [t, other] = [...tasks].sort(cmp);
    const why = (PRANK[t.priority] ?? 2) < (PRANK[other.priority] ?? 2) ? st('whyPrio') : st('whySoon');
    say(st('pickTask', { name: esc(t.name), why }), taskButtons(t));
    return true;
  }
  return false;
}
/** A line under the games menu: don't forget a close exam or today's tasks. */
function funNudge() {
  const ex = upcomingExams()[0];
  if (ex && daysUntil(ex.date) <= 3) return L === 'ar' ? `بس متنساش امتحان <b>${esc(examName(ex))}</b> (${daysText(ex.date)}) 😉` : `Just don't forget the <b>${esc(examName(ex))}</b> exam (${daysText(ex.date)}) 😉`;
  const n = todaysPending().length;
  if (n) return L === 'ar' ? `وبعدها نرجع لمهامك (فاضل ${n}) 😉` : `Then back to your tasks (${n} left) 😉`;
  return '';
}
const FUN_CMD = () => `${V.add}|${V.del}|${V.done}|${V.move}|${V.list}|تايمر|timer|امتحان|exam|خطه|plan|سجل|log|مساعده|help|ساعدني`;

// ── "When is X?" ──
function whenIs(c) {
  c.take(`امتي|امته|ميعاد|معاد|when\\sis|when\\u0027?s|what\\stime\\sis|when\\sdo\\si\\shave|when`);
  let q = clean(c.rest(), `${LEAD}|هو|هي|is|my|i|have`, `${TRAIL}|هو|هي|امتي|is|\\?`).replace(/[?؟]+$/, '').trim();
  let task = null;
  if (!q || isIt(q)) task = lastTask();
  else task = findTasks(q, { preferPending: true })[0] || null;
  if (!task) return q && !isIt(q) ? say(tr('notFound', { q: esc(q) }), [{ label: tr('asTask'), run: () => addTask(new Ctx(q)) }]) : say(st('notFoundIt'));
  remember(task);
  say(st('whenTask', { name: esc(task.name), when: esc(whenText(task)), state: task.done ? st('whenDone') : '' }), [
    { label: tr('show'), run: () => store.api.showDay(toISODate(task.dateKey)) },
    { label: tr('open'), run: () => store.api.openEditTask(task) },
  ]);
}

// ── When nothing matched: guess from task and subject names ──
function guessFallback(text) {
  const btns = [];
  const task = findTasks(text, { preferPending: true })[0];
  if (task) {
    remember(task);
    return say(st('guess', { name: esc(task.name) }), [
      ...taskButtons(task),
      { label: st('bWhen'), run: () => whenIs(new Ctx(task.name)) },
      { label: st('bDel'), run: () => askDelete(task) },
      { label: tr('asTask'), run: () => addTask(new Ctx(text)) },
    ]);
  }
  const subj = parseSubject(new Ctx(text));
  if (subj) {
    btns.push({ label: st('bStudy'), run: () => { const r = store.study.start(null, subj.id); say(r === 'running' ? tr('timerRunning') : tr('timerStarted', { on: tr('onTask', { name: esc(subj.name) }) })); } });
    const ex = upcomingExams().find(e => e.subjectId === subj.id);
    if (ex) btns.push({ label: st('bPlan'), run: () => makePlan(new Ctx(`plan ${examName(ex)}`)) });
    btns.push({ label: tr('asTask'), run: () => addTask(new Ctx(text)) });
    return say(st('guessSubj', { name: esc(subj.name) }), btns);
  }
  return null;
}

// ══════════════════════════════════════════════════════
//  MORE: repeating tasks, bulk actions, overviews
// ══════════════════════════════════════════════════════
const MORE_TX = {
  ar: {
    repAdded: '🔁 ضيفت <b>{name}</b> {n} مرات: {when}{time}.', repDaily: 'كل يوم من {a} لـ {b}', repDays: 'كل {days} لحد {b}',
    moveAllQ: 'أنقل {n} مهام من {from} لـ {to}؟', moveAllDone: '📅 نقلت {n} مهام لـ {to}.', nothingToMove: 'مفيش مهام فاضلة {from} 👍',
    doneAllQ: 'أعلّم على {n} مهام {when} إنها خلصت؟', doneAllDone: '✅ علمت على {n} مهام (+{xp} XP) 🎉', nothingLeft: 'مفيش مهام فاضلة {when} 🎉',
    delDoneQ: 'أمسح {n} مهام خلصت {when}؟', delAllQ: '⚠️ أمسح كل مهام {when} ({n})؟', delAllDone: '🗑️ مسحت {n} مهام.', nothingToDel: 'مفيش مهام أمسحها {when}.',
    count: '{when} عندك <b>{n}</b> مهام، خلصت منهم {done} وفاضل <b>{left}</b>.', countNone: '{when} مفيش مهام.',
    overdue: 'فاتك <b>{n}</b> مهام من الأيام اللي فاتت:', overdueNone: 'مفيش حاجة فايتاك 👏 إنت ماشي تمام.', overdueMove: '📅 انقلهم للنهاردة',
    week: '{title}: <b>{n}</b> مهام، فاضل {left}.', weekThis: 'الأسبوع ده', weekNext: 'الأسبوع الجاي', weekEmpty: 'مفيش مهام {title}.',
    prog: '<b>{when}</b>: خلصت <b>{done}</b> من {total} مهام (+{xp} XP){study}.', progStudy: '، وذاكرت {time}', progNone: '{when} لسه مخلصتش مهام. يلا نبدأ بحاجة صغيرة 💪',
    progBetter: 'أحسن من امبارح 📈', progWeek: '<b>الأسبوع ده</b>: خلصت <b>{done}</b> مهام (+{xp} XP)، وذاكرت {time}. أحسن يوم: {best}.',
    studiedWeek: '📊 ذاكرت {time} آخر 7 أيام.',
    yes: '✅ أيوه', no: 'لا',
  },
  en: {
    repAdded: '🔁 Added <b>{name}</b> {n} times: {when}{time}.', repDaily: 'every day from {a} to {b}', repDays: 'every {days} until {b}',
    moveAllQ: 'Move {n} tasks from {from} to {to}?', moveAllDone: '📅 Moved {n} tasks to {to}.', nothingToMove: 'Nothing left {from} 👍',
    doneAllQ: 'Mark {n} tasks {when} as done?', doneAllDone: '✅ Marked {n} tasks done (+{xp} XP) 🎉', nothingLeft: 'Nothing left {when} 🎉',
    delDoneQ: 'Delete {n} finished task(s) {when}?', delAllQ: '⚠️ Delete ALL {n} tasks {when}?', delAllDone: '🗑️ Deleted {n} tasks.', nothingToDel: 'Nothing to delete {when}.',
    count: '{when} you have <b>{n}</b> tasks: {done} done, <b>{left}</b> left.', countNone: 'No tasks {when}.',
    overdue: 'You missed <b>{n}</b> tasks from earlier days:', overdueNone: 'Nothing overdue 👏 You\'re on track.', overdueMove: '📅 Move them to today',
    week: '{title}: <b>{n}</b> tasks, {left} left.', weekThis: 'This week', weekNext: 'Next week', weekEmpty: 'No tasks {title}.',
    prog: '<b>{when}</b>: you finished <b>{done}</b> of {total} tasks (+{xp} XP){study}.', progStudy: ' and studied {time}', progNone: 'No tasks finished {when} yet. Let\'s start with something small 💪',
    progBetter: 'Better than yesterday 📈', progWeek: '<b>This week</b>: <b>{done}</b> tasks done (+{xp} XP), studied {time}. Best day: {best}.',
    studiedWeek: '📊 You studied {time} in the last 7 days.',
    yes: '✅ Yes', no: 'No',
  },
};
const mo = (k, v = {}) => fillText(MORE_TX[L][k] ?? MORE_TX.en[k], v);
const tasksOn = iso => (store.tasks || []).filter(x => toISODate(x.dateKey) === iso);
const ALL = 'كل|كله|كلها|جميع|all|everything|every\\sthing';

// ── Repeating tasks: "كل يوم", "كل سبت وتلات", "every monday", "for 2 weeks" ──
function parseRepeat(c) {
  const wd = WD.flat().join('|');
  let days = null;
  let r = c.take(`(?:كل|every|each)\\s(?:يوم\\s)?(?:وال|و|ال)?(?:${wd})s?(?:(?:\\s|,\\s?)(?:and\\s)?(?:وال|و|ال)?(?:${wd})s?)*`);
  if (!r && (r = c.take(`(?:كل\\sيوم|يوميا|كل\\sالايام|every\\sday|everyday|daily|each\\sday)`))) days = [0, 1, 2, 3, 4, 5, 6];
  else if (r) {
    const found = new Set();
    r.text.split(/[\s,]+/).forEach(w => {
      const base = w.replace(/^(?:وال|و|ال)/, '').replace(/s$/, '');
      const i = WD.findIndex(list => list.includes(base) || list.includes(w));
      if (i >= 0) found.add(i);
    });
    if (found.size) days = [...found].sort();
  }
  if (!days) return null;
  // How long: "لمدة 3 أسابيع", "لمدة شهر", "for 2 weeks", "for 10 days"
  let span = days.length === 7 ? 7 : 28;
  const d = c.take(`(?:لمده|for)\\s(?:(?<n>\\d{1,2})\\s)?(?<u>يوم|ايام|اسبوع|اسابيع|اسبوعين|شهر|شهرين|days?|weeks?|months?|a\\sweek|a\\smonth)`);
  if (d) {
    const n = Number(d.g.n || 1), u = d.g.u;
    span = /اسبوعين/.test(u) ? 14 : /شهرين/.test(u) ? 60 : /اسبوع|اسابيع|week/.test(u) ? n * 7 : /شهر|month/.test(u) ? n * 30 : n;
  }
  return { days, span: Math.min(Math.max(span, 1), 90) };
}
function repeatDates(rep, start) {
  const out = [];
  for (let i = 0; i < rep.span && out.length < 60; i++) {
    const iso = addDays(start, i);
    if (rep.days.includes(parseISODate(iso).getDay())) out.push(iso);
  }
  return out;
}
async function saveRepeating(d) {
  const dates = repeatDates(d.repeat, d.dateKey);
  if (!dates.length) return say(tr('error', { msg: '—' }));
  const base = { name: d.name.slice(0, 120), priority: d.priority, categoryId: d.categoryId || null, startTime: d.time?.start || null, endTime: d.time?.end || null };
  const ids = [];
  for (const dateKey of dates) ids.push(await store.api.createTask({ ...base, dateKey }));
  lastTaskId = ids[0];
  lastAction = { undo: async () => { for (const id of ids) await store.api.deleteTask(id); } };
  const dayNames = d.repeat.days.map(i => parseISODate(addDays('2023-01-01', i)).toLocaleDateString(loc(), { weekday: 'long' })).join(L === 'ar' ? ' و' : ', ');
  const when = d.repeat.days.length === 7 ? mo('repDaily', { a: fmtDay(dates[0]), b: fmtDay(dates[dates.length - 1]) }) : mo('repDays', { days: dayNames, b: fmtDay(dates[dates.length - 1]) });
  const time = base.startTime ? ' ' + tr('at', { t: fmtClock(base.startTime) }) : '';
  say(mo('repAdded', { name: esc(base.name), n: ids.length, when: esc(when), time }), undoBtns({ dateKey: dates[0] }));
}

// ── Bulk actions ──
function confirmBtns(run) {
  return [{ label: mo('yes'), run }, { label: mo('no'), run: () => say(tr('cancelled')) }];
}
function moveAll(text) {
  const c = new Ctx(text);
  let from = todayISO(), list;
  const overdue = c.take(`فاتني|فاتتني|اللي\\sفات|المتاخر|المتاخره|متاخر|متاخره|overdue|missed|late`);
  if (overdue) list = overdueTasks();
  else {
    const src = c.take(`امبارح|yesterday`) ? addDays(todayISO(), -1) : (c.take(`${PRE}(?:نهارد[هه]|انهارد[هه])|اليوم\\sده|today`), todayISO());
    from = src;
    list = tasksOn(src).filter(x => !x.done);
  }
  const to = parseDate(c) || (overdue ? todayISO() : addDays(todayISO(), 1));
  const fromTxt = overdue ? (L === 'ar' ? 'المتأخر' : 'overdue') : fmtDay(from);
  if (!list.length) return say(mo('nothingToMove', { from: fromTxt }));
  say(mo('moveAllQ', { n: list.length, from: fromTxt, to: fmtDay(to) }), confirmBtns(async () => {
    const back = list.map(t => [t.id, toISODate(t.dateKey)]);
    for (const t of list) await store.api.updateTask(t.id, { dateKey: to });
    lastAction = { undo: async () => { for (const [id, d] of back) await store.api.updateTask(id, { dateKey: d }); } };
    say(mo('moveAllDone', { n: list.length, to: fmtDay(to) }), [{ label: tr('undo'), run: () => doUndo() }, { label: tr('show'), run: () => store.api.showDay(to) }]);
  }));
}
function doneAll(c) {
  const iso = parseDate(c) || todayISO();
  const list = tasksOn(iso).filter(x => !x.done);
  if (!list.length) return say(mo('nothingLeft', { when: fmtDay(iso) }));
  say(mo('doneAllQ', { n: list.length, when: fmtDay(iso) }), confirmBtns(async () => {
    for (const t of list) await store.api.toggleTask(t);
    const xp = list.reduce((a, t) => a + (Number((store.tasks || []).find(x => x.id === t.id)?.xpAwarded) || 0), 0);
    lastAction = { undo: async () => { for (const t of list) { const now = (store.tasks || []).find(x => x.id === t.id); if (now?.done) await store.api.toggleTask(now); } } };
    say(mo('doneAllDone', { n: list.length, xp }), [{ label: tr('undo'), run: () => doUndo() }]);
  }));
}
function deleteAll(c) {
  const onlyDone = c.has(`اللي\\sخلصت|اللي\\sخلصتها|اللي\\sخلصو|اللي\\sخلصوا|المتخلصه|الخلصانه|done|completed|finished`);
  const iso = parseDate(c) || todayISO();
  const list = tasksOn(iso).filter(x => !onlyDone || x.done);
  if (!list.length) return say(mo('nothingToDel', { when: fmtDay(iso) }));
  say(mo(onlyDone ? 'delDoneQ' : 'delAllQ', { n: list.length, when: fmtDay(iso) }), [
    { label: '🗑️ ' + mo('yes').replace('✅ ', ''), danger: true, run: async () => {
      for (const t of list) await store.api.deleteTask(t.id);
      lastAction = null;
      say(mo('delAllDone', { n: list.length }));
    } },
    { label: mo('no'), run: () => say(tr('cancelled')) },
  ]);
}

// ── Overviews ──
function overdueTasks() {
  const today = todayISO(), from = addDays(today, -30);
  return (store.tasks || []).filter(x => { const d = toISODate(x.dateKey); return !x.done && d < today && d >= from; })
    .sort((a, b) => toISODate(a.dateKey).localeCompare(toISODate(b.dateKey)));
}
function showOverdue() {
  const list = overdueTasks();
  if (!list.length) return say(mo('overdueNone'));
  const rows = list.slice(0, 10).map(x => `<li>⬜ ${esc(x.name)} <span class="ai-sub">· ${esc(fmtDay(toISODate(x.dateKey)))}</span></li>`).join('');
  say(`${mo('overdue', { n: list.length })}<ul class="ai-list">${rows}</ul>`, [{ label: mo('overdueMove'), run: () => moveAll('overdue') }]);
}
function countTasks(c) {
  const iso = parseDate(c) || todayISO();
  const list = tasksOn(iso), done = list.filter(x => x.done).length;
  if (!list.length) return say(mo('countNone', { when: fmtDay(iso) }));
  say(mo('count', { when: fmtDay(iso), n: list.length, done, left: list.length - done }), [{ label: tr('show'), run: () => listTasks(iso, false) }]);
}
function showWeek(next) {
  const days = next ? weekDays(1) : weekDays(0).filter(d => d >= todayISO());
  const title = mo(next ? 'weekNext' : 'weekThis');
  const all = days.flatMap(tasksOn);
  if (!all.length) return say(mo('weekEmpty', { title: title.toLowerCase() }));
  const rows = days.map(d => {
    const list = tasksOn(d).sort((a, b) => (a.startTime || '99').localeCompare(b.startTime || '99'));
    if (!list.length) return '';
    return `<li><b>${esc(fmtDay(d))}</b>: ${list.map(x => `${x.done ? '✅' : '⬜'} ${esc(x.name)}${x.startTime ? ` <span class="ai-time">${fmtClock(x.startTime)}</span>` : ''}`).join('، ')}</li>`;
  }).join('');
  say(`${mo('week', { title, n: all.length, left: all.filter(x => !x.done).length })}<ul class="ai-list">${rows}</ul>`);
}
function dayStats(iso) {
  const list = tasksOn(iso), done = list.filter(x => x.done);
  return { total: list.length, done: done.length, xp: done.reduce((a, x) => a + (Number(x.xpAwarded) || 0), 0), min: minutesOn(iso) };
}
function showProgress(c) {
  if (c.has(`(?:ال)?اسبوع|week`)) {
    const days = weekDays(0).filter(d => d <= todayISO());
    const st2 = days.map(d => ({ d, ...dayStats(d) }));
    const sum = k => st2.reduce((a, x) => a + x[k], 0);
    const best = [...st2].sort((a, b) => b.xp - a.xp || b.min - a.min)[0];
    return say(mo('progWeek', { done: sum('done'), xp: sum('xp'), time: fmtMinutes(sum('min')), best: best && (best.xp || best.min) ? esc(fmtDay(best.d)) : '—' }));
  }
  const iso = parseDate(c) || todayISO();
  const s = dayStats(iso);
  if (!s.done && s.min < 1) return say(mo('progNone', { when: fmtDay(iso) }), todaysPending().length ? [{ label: L === 'ar' ? '🎯 أعمل إيه دلوقتي؟' : '🎯 What now?', run: () => whatNow() }] : []);
  let line = mo('prog', { when: fmtDay(iso), done: s.done, total: s.total, xp: s.xp, study: s.min ? mo('progStudy', { time: fmtMinutes(s.min) }) : '' });
  if (iso === todayISO()) { const y = dayStats(addDays(iso, -1)); if (s.xp > y.xp && y.total) line += ' ' + mo('progBetter'); }
  const names = tasksOn(iso).filter(x => x.done).slice(0, 8).map(x => `<li>✅ ${esc(x.name)}</li>`).join('');
  say(line + (names ? `<ul class="ai-list">${names}</ul>` : ''));
}

// ══════════════════════════════════════════════════════
//  MORE 2: search, rename, copy, free time, goal, timer status, clashes
// ══════════════════════════════════════════════════════
const M2_TX = {
  ar: {
    found: 'لقيت {n} مهام فيها «{q}»:', foundNone: 'ملقيتش أي مهمة فيها «{q}».',
    renamed: '✏️ غيرت اسم <b>{old}</b> لـ <b>{name}</b>.', qNewName: 'الاسم الجديد لـ <b>{name}</b> إيه؟',
    copied: '📄 عملت نسخة من <b>{name}</b> {when}.', qCopyWhen: 'أنسخ <b>{name}</b> لإمتى؟',
    free: '{when} فاضي في:', freeNone: '{when} مليان من {a} لـ {b} 😅', freeAdd: '➕ حط مهمة في أول وقت فاضي',
    goal: '🎯 هدفك {goal} مذاكرة في اليوم. ذاكرت النهاردة {done} ({pct}%){rest}.', goalLeft: '، فاضلك {left}', goalDone: ' 🎉 حققته!',
    goalSet: '🎯 خليت هدفك اليومي {goal}.',
    tRun: '⏱️ التايمر شغال ({mode}): فاضل <b>{left}</b>.', tPaused: '⏸️ التايمر واقف ({mode}): فاضل {left}.', tIdle: 'التايمر مش شغال دلوقتي.',
    modes: { focus: 'تركيز', shortBreak: 'بريك', longBreak: 'بريك طويل' },
    clash: '⚠️ خلي بالك: متعارضة مع {list}.',
    examDelQ: 'أمسح امتحان <b>{name}</b> ({when})؟', examDeleted: '🗑️ مسحت امتحان <b>{name}</b>.',
    subjSet: '📚 حطيت <b>{name}</b> في مادة <b>{subj}</b>.',
  },
  en: {
    found: 'Found {n} tasks with “{q}”:', foundNone: 'No task contains “{q}”.',
    renamed: '✏️ Renamed <b>{old}</b> to <b>{name}</b>.', qNewName: 'What\'s the new name for <b>{name}</b>?',
    copied: '📄 Copied <b>{name}</b> to {when}.', qCopyWhen: 'Copy <b>{name}</b> to when?',
    free: '{when} you\'re free:', freeNone: '{when} is full from {a} to {b} 😅', freeAdd: '➕ Put a task in the first free slot',
    goal: '🎯 Your goal is {goal} of study a day. Today you did {done} ({pct}%){rest}.', goalLeft: ', {left} to go', goalDone: ' 🎉 Goal reached!',
    goalSet: '🎯 Daily goal set to {goal}.',
    tRun: '⏱️ Timer running ({mode}): <b>{left}</b> left.', tPaused: '⏸️ Timer paused ({mode}): {left} left.', tIdle: 'The timer isn\'t running.',
    modes: { focus: 'focus', shortBreak: 'break', longBreak: 'long break' },
    clash: '⚠️ Heads up: it overlaps with {list}.',
    examDelQ: 'Delete the <b>{name}</b> exam ({when})?', examDeleted: '🗑️ Deleted the <b>{name}</b> exam.',
    subjSet: '📚 Put <b>{name}</b> under <b>{subj}</b>.',
  },
};
const m2 = (k, v = {}) => fillText(M2_TX[L][k] ?? M2_TX.en[k], v);
const hmToMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

// Search: "دور على مراجعة", "find review"
function searchTasks(q) {
  const qs = toks(q);
  if (!qs.length) return say(tr('needWhich'));
  const list = (store.tasks || []).filter(x => { const tn = toks(x.name); return qs.every(w => tn.some(t => t.startsWith(w) || w.startsWith(t))); })
    .sort((a, b) => toISODate(b.dateKey).localeCompare(toISODate(a.dateKey)));
  if (!list.length) return say(m2('foundNone', { q: esc(q) }));
  if (list.length === 1) remember(list[0]);
  const rows = list.slice(0, 10).map(x => `<li>${x.done ? '✅' : '⬜'} ${esc(x.name)} <span class="ai-sub">· ${esc(whenText(x))}</span></li>`).join('');
  say(`${m2('found', { n: list.length, q: esc(q) })}<ul class="ai-list">${rows}</ul>`, list.length === 1 ? taskButtons(list[0]) : []);
}

// Rename: "غير اسم الجيم لـ تمرين", "rename gym to workout"
function renameCmd(rest) {
  const m = rest.match(/^(.*?)\s+(?:لـ?|إلى|الى|to|into|يبقى|يبقي|تبقى|تبقي|بقى|بدل)\s+(.+)$/) || rest.match(/^(.*?)\s+ل(?!ـ)(\S.*)$/);
  let oldQ = m ? m[1] : rest, newName = m ? m[2] : '';
  oldQ = clean(oldQ, `${LEAD}|اسم|name|of`, TRAIL); newName = clean(newName, 'اسم|name', TRAIL);
  const go = async task => {
    const apply = async name => {
      const old = task.name;
      await store.api.updateTask(task.id, { name: name.slice(0, 120) });
      lastAction = { undo: () => store.api.updateTask(task.id, { name: old }) };
      say(m2('renamed', { old: esc(old), name: esc(name) }), [{ label: tr('undo'), run: () => doUndo() }]);
    };
    if (newName) return apply(newName);
    ask(m2('qNewName', { name: esc(task.name) }), [], t => clean(prep(t), LEAD, TRAIL) || undefined, apply);
  };
  if (!oldQ || isIt(oldQ) || /^(?:ها|ه)$/.test(oldQ)) { if (lastTask()) return go(lastTask()); return askTask(tr('qWhichTask'), todaysPending(), go); }
  return pickTask(oldQ, { preferPending: true }, go);
}

// Copy: "كرر الجيم بكرة", "copy gym to friday"
function copyCmd(c) {
  const dateKey = parseDate(c);
  const time = parseTime(c, { allowBare: true });
  const q = clean(c.rest(), `${LEAD}|نسخه|copy|of`, `${TRAIL}|كمان|تاني|again`);
  const go = task => {
    const save = async (d, t) => {
      const fields = { name: task.name, priority: task.priority || 'medium', categoryId: task.categoryId || null, dateKey: d,
        startTime: t ? t.start : task.startTime || null, endTime: t ? t.end || shiftEnd(task, t.start) : task.endTime || null };
      const id = await store.api.createTask(fields);
      lastTaskId = id; lastAction = { undo: () => store.api.deleteTask(id) };
      say(m2('copied', { name: esc(task.name), when: esc(whenText(fields)) }), undoBtns(fields));
    };
    if (dateKey) return settleTime(time, t => save(dateKey, t));
    ask(m2('qCopyWhen', { name: esc(task.name) }), dateOptions(), parseDateAnswer, d => save(d, null));
  };
  if (!q || isIt(q)) { if (lastTask()) return go(lastTask()); return say(tr('needWhich')); }
  return pickTask(q, {}, go);
}

// Free time: "امتى فاضي بكرة", "when am I free tomorrow"
function freeSlots(iso) {
  const tt = settings.timetable || { startHour: 6, endHour: 23 };
  let from = tt.startHour * 60;
  const to = tt.endHour * 60;
  if (iso === todayISO()) { const d = new Date(); from = Math.max(from, Math.ceil((d.getHours() * 60 + d.getMinutes()) / 15) * 15); }
  const busy = tasksOn(iso).filter(x => x.startTime && !x.done)
    .map(x => [hmToMin(x.startTime), x.endTime ? hmToMin(x.endTime) : hmToMin(x.startTime) + 60]).sort((a, b) => a[0] - b[0]);
  const out = [];
  let cur = from;
  for (const [s, e] of busy) { if (s - cur >= 30) out.push([cur, Math.min(s, to)]); cur = Math.max(cur, e); if (cur >= to) break; }
  if (to - cur >= 30) out.push([cur, to]);
  return out.filter(([a, b]) => b - a >= 30);
}
function showFree(c) {
  const iso = parseDate(c) || todayISO();
  const slots = freeSlots(iso);
  const tt = settings.timetable || { startHour: 6, endHour: 23 };
  if (!slots.length) return say(m2('freeNone', { when: fmtDay(iso), a: fmtClock(fmtHM(tt.startHour * 60)), b: fmtClock(fmtHM(tt.endHour * 60)) }));
  const rows = slots.slice(0, 8).map(([a, b]) => `<li>🟢 ${fmtClock(fmtHM(a))} – ${fmtClock(fmtHM(b))} <span class="ai-sub">· ${fmtMinutes(b - a)}</span></li>`).join('');
  const [a] = slots[0];
  say(`${m2('free', { when: fmtDay(iso) })}<ul class="ai-list">${rows}</ul>`, [
    { label: m2('freeAdd'), run: () => fillTask({ dateKey: iso, time: { start: fmtHM(a), end: fmtHM(Math.min(a + 60, slots[0][1])) } }) },
  ]);
}

// Daily study goal
function showGoal() {
  const goalMin = Math.round((Number(settings.pomodoro?.dailyGoalHours) || 0) * 60);
  if (!goalMin) return say(m2('goalSet', { goal: '—' }));
  const done = minutesOn(todayISO());
  const pct = Math.min(100, Math.round(done / goalMin * 100));
  const rest = done >= goalMin ? m2('goalDone') : m2('goalLeft', { left: fmtMinutes(goalMin - done) });
  say(m2('goal', { goal: fmtMinutes(goalMin), done: fmtMinutes(done), pct, rest }),
    done < goalMin ? [{ label: L === 'ar' ? '⏱️ يلا 25 دقيقة' : '⏱️ Start 25 min', run: () => { const r = store.study.start(); say(r === 'running' ? tr('timerRunning') : tr('timerStarted', { on: '' })); } }] : []);
}
async function setGoal(c) {
  const r = c.take(`(?<n>\\d{1,2}(?:\\.\\d)?)\\s?(?<u>ساعه|ساعات|h|hours?)|(?<two>ساعتين)|(?<n2>\\d{2,3})\\s?(?:دقيقه|min|minutes?)`);
  if (!r) return showGoal();
  const hours = r.g.two ? 2 : r.g.n2 ? Math.round(+r.g.n2 / 6) / 10 : +r.g.n;
  if (!hours || hours > 16) return showGoal();
  const next = JSON.parse(JSON.stringify(settings));
  next.pomodoro.dailyGoalHours = hours;
  await saveSettings(next);
  say(m2('goalSet', { goal: fmtMinutes(Math.round(hours * 60)) }));
}

// Timer status
function timerStatus() {
  const s = store.study?.state();
  if (!s || s.status === 'idle') return say(m2('tIdle'), [{ label: L === 'ar' ? '⏱️ شغله' : '⏱️ Start it', run: () => { store.study.start(); say(tr('timerStarted', { on: '' })); } }]);
  const sec = Math.max(0, Math.round((s.remainingMs || 0) / 1000));
  const left = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  const mode = M2_TX[L].modes[s.mode] || s.mode;
  say(m2(s.status === 'running' ? 'tRun' : 'tPaused', { mode, left }));
}

/** Tasks on the same day whose time overlaps. */
function clashesWith(fields, exceptId = null) {
  if (!fields.startTime) return [];
  const a = hmToMin(fields.startTime), b = fields.endTime ? hmToMin(fields.endTime) : a + 60;
  return tasksOn(fields.dateKey).filter(x => x.id !== exceptId && x.startTime && !x.done).filter(x => {
    const s = hmToMin(x.startTime), e = x.endTime ? hmToMin(x.endTime) : s + 60;
    return s < b && a < e;
  });
}
const clashLine = list => (list.length ? '<br>' + m2('clash', { list: list.slice(0, 3).map(x => `<b>${esc(x.name)}</b> (${fmtClock(x.startTime)})`).join('، ') }) : '');

// ══════════════════════════════════════════════════════
//  EVERYTHING ELSE: franco, parts of the day, study talk, breaks, subjects,
//  plan my day, open tabs, themes, language, notes, links, shifting times
// ══════════════════════════════════════════════════════
const E_TX = {
  ar: {
    homework: 'مقدرش أحل الواجب بدالك 😅 أنا شغال جوه الموقع بس. بس أقدر أضيفهولك مهمة، أو أشغلك التايمر وتبدأ فيه دلوقتي 💪',
    hwAdd: '➕ ضيفه مهمة', hwTimer: '⏱️ شغل التايمر',
    morning: 'صباح النور يا {name}! ☀️', evening: 'مساء النور يا {name}! 🌙',
    studyGo: '⏱️ يلا بينا! شغلت التايمر{on}: {min} تركيز. بالتوفيق 💪',
    studyWhat: 'هتذاكر إيه؟',
    breakGo: '☕ بدأت بريك {min}{saved}. اشرب مية وفك رجلك.',
    breakSaved: ' (وسجلت {n} دقيقة مذاكرة)',
    breakOn: 'إنت في بريك أصلاً ☕ فاضل {left}.',
    finished: '✅ قفلت الجلسة وسجلت <b>{n} دقيقة</b> مذاكرة. برافو!',
    finishedShort: 'قفلت التايمر. الجلسة كانت أقل من دقيقة فمتسجلتش.',
    waitOk: 'ماشي، مستنيك 😊',
    examNext: '📝 أقرب امتحان: <b>{name}</b> يوم {when} ({days}).',
    subjDelQ: 'أمسح مادة <b>{name}</b>؟ المهام اللي عليها هتفضل، بس من غير مادة.',
    subjDeleted: '🗑️ مسحت مادة <b>{name}</b>.',
    subjRenamed: '✏️ غيرت اسم المادة من <b>{old}</b> لـ <b>{name}</b>.',
    subjWhich: 'أنهي مادة؟',
    subjNotFound: 'ملقيتش مادة اسمها «{q}».',
    subjNewName: 'تحب تسمي <b>{name}</b> إيه؟',
    subjTop: 'مذاكرتك آخر 30 يوم:',
    subjTopNone: 'لسه مفيش مذاكرة متسجلة آخر 30 يوم.',
    subjNoName: 'من غير مادة',
    planDay: 'دي خطة لباقي يومك:',
    planDayNone: 'مفيش مهام من غير ميعاد النهاردة عشان أرتبها 👌',
    planDayNoRoom: 'مفيش وقت فاضي كفاية النهاردة 😅 جرب تأجل حاجة لبكرة.',
    planDayLeft: 'ومفيش مكان لـ: {list}.',
    planDayOk: '✅ ثبّت المواعيد', planDayDone: '✅ تمام، حطيت المواعيد.',
    opened: 'فتحتلك {name} 👍',
    tabs: { schedule: 'الجدول', study: 'المذاكرة', weekly: 'ملخص الأسبوع', stats: 'إحصائياتي', partner: 'الشريك', settings: 'الإعدادات', guide: 'الشرح' },
    themeDark: 'كل ثيمات الموقع غامقة 🌙 ومفيش وضع فاتح، بس تقدر تغير الألوان:',
    themeSet: '🎨 خليت الثيم <b>{name}</b>.',
    themePick: 'اختار الثيم اللي يعجبك 🎨',
    langSet: 'تمام، غيرت لغة الموقع 🌐',
    langSame: 'الموقع على اللغة دي أصلاً 😊',
    noteAdded: '📝 كتبت الملاحظة على <b>{name}</b>.',
    noteNeed: 'تكتب إيه في الملاحظة؟',
    noteShow: '📝 ملاحظات <b>{name}</b>:<br>{notes}',
    noteNone: '<b>{name}</b> ملهاش ملاحظات.',
    noteWhich: 'أكتبها على أنهي مهمة؟',
    linkAdded: '🔗 ضفت اللينك على <b>{name}</b>.',
    linkWhich: 'أحط اللينك على أنهي مهمة؟',
    shifted: '⏰ {dir} <b>{name}</b> {by}، بقت {when}.',
    later: 'أجلت', earlier: 'قدّمت',
    noTimeShift: '<b>{name}</b> ملهاش ميعاد عشان أقدّمها أو أأجلها. قولي الساعة كام (مثلاً: خليها الساعة 6).',
    days: n => arCount(n, 'يوم', true),
  },
  en: {
    homework: 'I can\'t do the homework for you 😅 I only work inside this site. But I can add it as a task, or start the timer so you get going 💪',
    hwAdd: '➕ Add it as a task', hwTimer: '⏱️ Start the timer',
    morning: 'Good morning, {name}! ☀️', evening: 'Good evening, {name}! 🌙',
    studyGo: '⏱️ Let\'s go! Timer started{on}: {min} of focus. Good luck 💪',
    studyWhat: 'What will you study?',
    breakGo: '☕ Started a {min} break{saved}. Drink some water and stretch.',
    breakSaved: ' (and logged {n} min of study)',
    breakOn: 'You\'re already on a break ☕ {left} left.',
    finished: '✅ Session ended and logged <b>{n} min</b> of study. Nice!',
    finishedShort: 'Stopped the timer. The session was under a minute, so nothing was logged.',
    waitOk: 'Sure, I\'ll wait 😊',
    examNext: '📝 Your next exam: <b>{name}</b> on {when} ({days}).',
    subjDelQ: 'Delete the subject <b>{name}</b>? Its tasks stay, just without a subject.',
    subjDeleted: '🗑️ Deleted the subject <b>{name}</b>.',
    subjRenamed: '✏️ Renamed the subject <b>{old}</b> to <b>{name}</b>.',
    subjWhich: 'Which subject?',
    subjNotFound: 'I couldn\'t find a subject called “{q}”.',
    subjNewName: 'What should <b>{name}</b> be called?',
    subjTop: 'Your study in the last 30 days:',
    subjTopNone: 'No study logged in the last 30 days yet.',
    subjNoName: 'No subject',
    planDay: 'Here\'s a plan for the rest of your day:',
    planDayNone: 'There are no tasks without a time today to arrange 👌',
    planDayNoRoom: 'There isn\'t enough free time left today 😅 Try moving something to tomorrow.',
    planDayLeft: 'No room for: {list}.',
    planDayOk: '✅ Set these times', planDayDone: '✅ Done, the times are set.',
    opened: 'Opened {name} 👍',
    tabs: { schedule: 'Schedule', study: 'Study', weekly: 'Week Review', stats: 'Stats', partner: 'Partner', settings: 'Settings', guide: 'the guide' },
    themeDark: 'All the site\'s themes are dark 🌙 there\'s no light mode, but you can change the colors:',
    themeSet: '🎨 Switched the theme to <b>{name}</b>.',
    themePick: 'Pick a theme you like 🎨',
    langSet: 'Done, I switched the site\'s language 🌐',
    langSame: 'The site is already in that language 😊',
    noteAdded: '📝 Added the note to <b>{name}</b>.',
    noteNeed: 'What should the note say?',
    noteShow: '📝 Notes for <b>{name}</b>:<br>{notes}',
    noteNone: '<b>{name}</b> has no notes.',
    noteWhich: 'Which task is the note for?',
    linkAdded: '🔗 Added the link to <b>{name}</b>.',
    linkWhich: 'Which task should I add the link to?',
    shifted: '⏰ {dir} <b>{name}</b> {by}, it\'s now {when}.',
    later: 'Pushed', earlier: 'Moved up',
    noTimeShift: '<b>{name}</b> has no time to move earlier or later. Tell me a time (e.g. make it at 6).',
    days: n => (n === 1 ? '1 day' : `${n} days`),
  },
};
const minWord = n => (L !== 'ar' ? `${n} min` : arCount(n, 'دقيقة', true));
const et = (k, v = {}) => fillText(E_TX[L][k] ?? E_TX.en[k], v);

// ── Franco-Arab ("3amel eh", "ana ta3ban", "zawed gym bokra") → Arabic ──
const FRANCO = {
  ezayak: 'ازيك', ezayek: 'ازيك', ezyak: 'ازيك', ezayk: 'ازيك', izayak: 'ازيك', ezzayak: 'ازيك', ezay: 'ازاي', ezai: 'ازاي', ezzay: 'ازاي',
  '3amel': 'عامل', '3aml': 'عامل', '3amla': 'عامله', '3amlen': 'عاملين', '3amlin': 'عاملين',
  eh: 'ايه', eih: 'ايه', ehh: 'ايه', eeh: 'ايه', eah: 'ايه', a5bar: 'اخبار', a5barak: 'اخبارك', akhbarak: 'اخبارك',
  salam: 'سلام', slam: 'سلام', salamo: 'السلام', elsalam: 'السلام', essalam: 'السلام', assalamu: 'السلام', asalamo: 'السلام', elsalamo: 'السلام',
  '3aleko': 'عليكم', '3alekom': 'عليكم', '3alikom': 'عليكم', '3aleikom': 'عليكم', alaikum: 'عليكم', alekom: 'عليكم', '3alaikom': 'عليكم',
  shokran: 'شكرا', shukran: 'شكرا', shokrn: 'شكرا', ahlan: 'اهلا', ahln: 'اهلا', tamam: 'تمام', tmam: 'تمام',
  msh: 'مش', mesh: 'مش', mish: 'مش', ana: 'انا', enta: 'انت', inta: 'انت', enty: 'انتي', inti: 'انتي', enti: 'انتي',
  ta3ban: 'تعبان', ta3bana: 'تعبانه', t3ban: 'تعبان', zah2an: 'زهقان', zh2an: 'زهقان', zah2ana: 'زهقانه', zah2t: 'زهقت',
  mdaye2: 'مضايق', metdaye2: 'مضايق', mday2: 'مضايق', metwatar: 'متوتر', mtwatar: 'متوتر', kaslan: 'كسلان', farhan: 'فرحان', mabsoot: 'مبسوط', mabsot: 'مبسوط',
  bokra: 'بكره', bukra: 'بكره', bokrah: 'بكره', bokre: 'بكره', ennaharda: 'النهارده', elnaharda: 'النهارده', naharda: 'النهارده', elnharda: 'النهارده', enharda: 'النهارده', elnaharde: 'النهارده',
  embare7: 'امبارح', mbare7: 'امبارح', delwa2ty: 'دلوقتي', dlw2ty: 'دلوقتي', delwa2ti: 'دلوقتي', dlwa2ty: 'دلوقتي',
  zawed: 'زود', zwd: 'زود', dayf: 'ضيف', deef: 'ضيف', daif: 'ضيف', doif: 'ضيف', '7ot': 'حط', '7otly': 'حطلي', '7otli': 'حطلي',
  '5alast': 'خلصت', '5lst': 'خلصت', '5alas': 'خلاص', '5las': 'خلاص', '5alasna': 'خلصنا', '5alsana': 'خلصنا',
  emsa7: 'امسح', ems7: 'امسح', shel: 'شيل', sheel: 'شيل', agel: 'اجل', a2gel: 'اجل', '2agel': 'اجل', aggel: 'اجل', '2aggel': 'اجل',
  sa3a: 'ساعه', elsa3a: 'الساعه', sa3teen: 'ساعتين', sa3ten: 'ساعتين', de2i2a: 'دقيقه', de2ay2: 'دقايق',
  mozakra: 'مذاكره', mzakra: 'مذاكره', mozakara: 'مذاكره', elmozakra: 'المذاكره', azakr: 'اذاكر', azaker: 'اذاكر', azakar: 'اذاكر', nzaker: 'نذاكر', nezaker: 'نذاكر', zakert: 'ذاكرت',
  emte7an: 'امتحان', emta7an: 'امتحان', imti7an: 'امتحان', elemte7an: 'الامتحان', elemta7an: 'الامتحان', emte7anat: 'امتحانات', emta7anat: 'امتحانات',
  '3ayez': 'عايز', '3awez': 'عاوز', '3ayz': 'عايز', '3awz': 'عاوز', '3ayza': 'عايزه', '3awza': 'عاوزه', '3andy': 'عندي', '3andi': 'عندي',
  fadel: 'فاضل', fadl: 'فاضل', '2ad': 'قد', '2ed': 'قد', kowayes: 'كويس', kwayes: 'كويس', kwys: 'كويس', kowayesa: 'كويسه', kwayesa: 'كويسه',
  el7amdolelah: 'الحمد لله', el7amdulillah: 'الحمد لله', alhamdulillah: 'الحمد لله', hamdella: 'الحمد لله', el7amdllah: 'الحمد لله', '7amdella': 'الحمد لله', el7amdolellah: 'الحمد لله',
  '7abibi': 'حبيبي', habibi: 'حبيبي', '7bibi': 'حبيبي', ma3: 'مع', m3: 'مع', elsalama: 'السلامه', salama: 'السلامه',
  aywa: 'ايوه', aiwa: 'ايوه', aywah: 'ايوه', la2: 'لا', yalla: 'يلا', yala: 'يلا', wareny: 'وريني', wreny: 'وريني', werini: 'وريني', wariny: 'وريني',
  ma3aya: 'معايا', m3aya: 'معايا', kam: 'كام', fe: 'في', fi: 'في', meen: 'مين', mein: 'مين', emta: 'امتي', emte: 'امتي', imta: 'امتي',
  sabah: 'صباح', sba7: 'صباح', saba7: 'صباح', el5eer: 'الخير', elkheir: 'الخير', elkheer: 'الخير', el5er: 'الخير', el5ir: 'الخير',
  masa2: 'مساء', masa: 'مساء', elfol: 'الفل', elnoor: 'النور', elnour: 'النور', tesba7: 'تصبح', '3ala': 'على', '3la': 'على', '5eer': 'خير', '5er': 'خير',
  bellel: 'بالليل', bellail: 'بالليل', belleil: 'بالليل', elsob7: 'الصبح', sob7: 'الصبح', ba3d: 'بعد', b3d: 'بعد', el3asr: 'العصر', eldohr: 'الضهر',
  mohema: 'مهمه', mohma: 'مهمه', mohemma: 'مهمه', mahamy: 'مهامي', mahami: 'مهامي', ely: 'اللي', eli: 'اللي', elly: 'اللي', illi: 'اللي',
  gamed: 'جامد', ghaby: 'غبي', ghabi: 'غبي', shater: 'شاطر', helw: 'حلو', '7elw': 'حلو', wa7sh: 'وحش', 'ma3lesh': 'معلش', ma3lsh: 'معلش', asef: 'اسف', asf: 'اسف',
  hanam: 'هنام', anam: 'انام', ta3ala: 'تعالى', eshta: 'اشطا', ashta: 'اشطا', mashy: 'ماشي', mashi: 'ماشي', mashe: 'ماشي',
  ya: 'يا', basha: 'باشا', bash: 'باشا', me3alem: 'معلم', m3lm: 'معلم', m3alem: 'معلم', sa7by: 'صاحبي', sa7bi: 'صاحبي', yasta: 'يسطا', ysta: 'يسطا', '3am': 'عم',
  bta3: 'بتاع', beta3: 'بتاع', bta3y: 'بتاعي', bta3i: 'بتاعي', saa3dny: 'ساعدني', sa3edny: 'ساعدني', sa3dni: 'ساعدني', mosa3da: 'مساعده',
  nokta: 'نكته', nokat: 'نكت', '2oly': 'قولي', '2ouly': 'قولي', '2ooly': 'قولي', '2olly': 'قولي', '2ol': 'قول', al3ab: 'العب', ala3ab: 'العب', ne3lab: 'نلعب', nel3ab: 'نلعب',
  l3ba: 'لعبه', le3ba: 'لعبه', lo3ba: 'لعبه', ga3an: 'جعان', ga3ana: 'جعانه', ge3t: 'جعت', '3atshan': 'عطشان', '3atshana': 'عطشانه', akhbar: 'اخبار', elakhbar: 'الاخبار', ela5bar: 'الاخبار',
  ma3loma: 'معلومه', fazora: 'فزوره', fazoora: 'فزوره', fakarny: 'فكرني', fakkarny: 'فكرني', fakrni: 'فكرني', da2ay2: 'دقايق', da2aye2: 'دقايق', de2aye2: 'دقايق', '7aga': 'حاجه',
};
function franco(text) {
  if (/[؀-ۿ]/.test(text) || !/[a-z]/i.test(text)) return null;
  const raw = text.trim().split(/\s+/);
  const items = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i].toLowerCase().replace(/[!?.,]+$/, '');
    if (/^(?:el|al|il)$/.test(w) && raw[i + 1]) {
      const joined = 'el' + raw[i + 1].toLowerCase().replace(/[!?.,]+$/, '');
      if (FRANCO[joined]) { items.push({ w: joined, orig: raw[i] + ' ' + raw[i + 1] }); i++; continue; }
    }
    items.push({ w, orig: raw[i] });
  }
  let hits = 0, digits = 0;
  const out = items.map(t => {
    if (/[a-z][2-9]|[2-9][a-z]/.test(t.w)) digits++;
    const ar = Object.prototype.hasOwnProperty.call(FRANCO, t.w) ? FRANCO[t.w] : null;
    if (!ar) return t.orig;
    hits++;
    return ar + (/\?$/.test(t.orig) ? '؟' : '');
  });
  const n = items.length;
  if (!hits || !(hits === n || (digits && hits / n >= 0.5) || (hits >= 2 && hits / n >= 0.6))) return null;
  return out.join(' ');
}

// ── Parts of the day with no hour ("بكرة الصبح", "بعد العصر", "tonight") ──
const POD = [
  ['14:00', 'بعد\\sالضهر|بعد\\sالظهر|afternoon|in\\sthe\\safternoon|this\\safternoon'],
  ['16:00', 'بعد\\sالعصر|العصر|عصرا'],
  ['18:00', 'بعد\\sالمغرب|المغرب|مغربا'],
  ['20:00', 'بعد\\sالعشا|العشا|evening|in\\sthe\\sevening|this\\sevening'],
  ['21:00', 'بالليل|الليل|بليل|ليلا|بالمسا|المسا|at\\snight|tonight'],
  ['12:00', 'الضهر|الظهر|ضهرا|ظهرا|noon|at\\snoon|midday'],
  ['09:00', 'الصبح|الصباح|صباحا|في\\sالصبح|morning|in\\sthe\\smorning|this\\smorning'],
];
function partOfDay(c) {
  for (const [t, re] of POD) if (c.take(`(?:${re})`)) return { start: t, end: null };
  return null;
}
/** "الساعة 9 بالليل": a part of the day elsewhere in the sentence settles an ambiguous hour. */
function applyPeriod(c, time) {
  if (!time?.ambiguous) return time;
  const [am, pm] = time.start < time.alt.start ? [time, time.alt] : [time.alt, time];
  if (c.take(`(?:${AM})`)) return { start: am.start, end: am.end };
  if (c.take(`(?:${PM})`)) return { start: pm.start, end: pm.end };
  return time;
}
/** When moving a task, an ambiguous hour means the reading closest to its current time. */
function nearTo(time, ref) {
  if (!time?.ambiguous || !ref) return time;
  const d = s => { const x = Math.abs(hmToMin(s) - hmToMin(ref)); return Math.min(x, 1440 - x); };
  const best = d(time.alt.start) < d(time.start) ? time.alt : time;
  return { start: best.start, end: best.end };
}
let addStartRe = null;
/** Does the message start with an "add" verb? ("ضيف مهام البيت" adds, it doesn't list) */
function startsWithAdd(c) {
  addStartRe = addStartRe || new RegExp(`^(?:(?:طيب|ماشي|ممكن|لو\\sسمحت|please|can\\syou|could\\syou)\\s)*(?:${V.add})(?:\\s|$)`);
  return addStartRe.test(c.n);
}

// ── Shifting a task: "أجل الجيم ساعة", "قدم المذاكرة نص ساعة", "push gym 30 minutes" ──
const SHIFT_V = /^(?:اجل|اجلي|قدم|قدمي|قدملي|push|delay|postpone|bump)$/;
const BACK_V = /^(?:قدم|قدمي|قدملي)$/;
function shiftBy(c, verb) {
  if (c.has(`(?:بعد|in|for|لمده)\\s(?:\\d|ساع|نص|ربع|an?\\s|half|دقيق)`)) return null;
  const r = c.take(`(?:(?<n>\\d{1,3})\\s?)?(?<u>ساعتين|ساعه\\sونص|نص\\sساعه|ربع\\sساعه|ساعه|ساعات|دقيقه|دقايق|دقائق|an?\\shour|half\\san\\shour|hours?|minutes?|mins?|يومين|يوم|ايام|an?\\sday|days?)(?:\\s(?<dir>later|earlier|back|forward|ahead|بدري|لقدام|لورا|كمان|زياده))?`, {
    test: m => !/^\s*(?:ال|\d|ده|دا|[a-z]*day\b)/.test(c.n.slice(m.index + m[0].length)),
  });
  if (!r) return null;
  const u = r.g.u, n = r.g.n ? +r.g.n : 1;
  const days = /يوم|ايام|day/.test(u) ? (u === 'يومين' ? 2 : n) : 0;
  const min = days ? 0 : u === 'ساعتين' ? 120 : u === 'ساعه ونص' ? 90 : /نص|half/.test(u) ? 30 : u === 'ربع ساعه' ? 15 : /ساع|hour/.test(u) ? n * 60 : n;
  const back = BACK_V.test(verb) || /earlier|بدري|forward/.test(r.g.dir || '');
  return { min: back ? -min : min, days: back ? -days : days };
}
async function shiftTask(task, sh) {
  const before = { dateKey: toISODate(task.dateKey), startTime: task.startTime || null, endTime: task.endTime || null };
  const patch = {};
  if (sh.days) patch.dateKey = addDays(before.dateKey, sh.days);
  if (sh.min) {
    if (!task.startTime) return say(et('noTimeShift', { name: esc(task.name) }), [{ label: tr('open'), run: () => store.api.openEditTask(task) }]);
    let s = hmToMin(task.startTime) + sh.min, e = task.endTime ? hmToMin(task.endTime) + sh.min : null, d = before.dateKey;
    if (s >= 1440) { s -= 1440; if (e != null) e -= 1440; d = addDays(d, 1); }
    else if (s < 0) { s += 1440; if (e != null) e += 1440; d = addDays(d, -1); }
    if (e != null && (e > 1439 || e <= s)) e = null;
    patch.startTime = fmtHM(s); patch.endTime = e != null ? fmtHM(e) : null;
    if (d !== before.dateKey) patch.dateKey = d;
  }
  await store.api.updateTask(task.id, patch);
  remember(task);
  lastAction = { undo: () => store.api.updateTask(task.id, before) };
  const after = { ...task, ...patch, dateKey: patch.dateKey || before.dateKey };
  const by = sh.days ? E_TX[L].days(Math.abs(sh.days)) : fmtMinutes(Math.abs(sh.min));
  say(et('shifted', { dir: et(sh.min < 0 || sh.days < 0 ? 'earlier' : 'later'), name: esc(task.name), by: esc(by), when: esc(whenText(after)) })
    + clashLine(patch.startTime ? clashesWith(after, task.id) : []), undoBtns(after));
}

// ── Homework ("اعملي الواجب", "do my homework"): not my job, but I can help start it ──
const HOMEWORK = '(?:اعملي|اعمللي|اعمليلي|حللي|حلي|حليلي|حلهولي|حلهالي|اكتبلي|جاوبلي|جاوب)\\s(?:لي\\s)?(?:ال)?(?:واجب|شيت|بحث|مسايل|مساله|تمارين|تكليف|اسايمنت|اسيمنت|assignment)|do\\smy\\s(?:homework|assignment|hw)|solve\\s(?:my|this|the)\\s(?:homework|problems?|assignment|sheet)|write\\smy\\s(?:essay|assignment|report)';
function homework(c) {
  c.take(`(?:اعملي|اعمللي|اعمليلي|حللي|حلي|حليلي|حلهولي|حلهالي|اكتبلي|جاوبلي|جاوب)(?:\\sلي)?|do\\smy|solve\\s(?:my|this|the)|write\\smy`);
  const name = clean(c.rest(), LEAD, TRAIL);
  return say(et('homework'), [
    { label: et('hwAdd'), run: () => fillTask({ name: name || (L === 'ar' ? 'الواجب' : 'Homework'), categoryId: parseSubject(new Ctx(name))?.id ?? (hasSubjects() ? undefined : null) }) },
    { label: et('hwTimer'), run: () => { const r = store.study.start(); say(r === 'running' ? tr('timerRunning') : tr('timerStarted', { on: '' })); } },
  ]);
}

// ── Studying: "عايز أذاكر كيمياء", "يلا نذاكر", break, done, wait ──
const STUDY_WANT = '(?:عايز|عاوز|عايزه|عاوزه|محتاج|محتاجه|هبدا|خليني|يلا|هقعد|ناوي|هروح)\\s(?:ا|ن)ذاكر|يلا\\s(?:نذاكر|مذاكره|بينا\\sنذاكر)|هذاكر|هنذاكر|نذاكر|ذاكرلي|let\\u0027?s\\sstudy|lets\\sstudy|i\\s(?:want|need)\\sto\\sstudy|i\\u0027?m\\sgoing\\sto\\sstudy|time\\sto\\sstudy|study\\snow|go\\sstudy';
const focusMin = () => Number(settings.pomodoro?.focus) || 25;
function startStudy(c) {
  c.take(STUDY_WANT);
  const subj = parseSubject(c);
  const q = clean(c.rest(), `على|علي|on|for|${LEAD}|دلوقتي|now|شويه|حبه|a\\sbit`, `${TRAIL}|دلوقتي|now|شويه|حبه`);
  const st0 = store.study?.state();
  if (st0?.status === 'running' && st0.mode === 'focus') return say(tr('timerRunning'));
  const go = (task, subjectId) => {
    const r = store.study.start(task || null, task ? '' : subjectId || '');
    if (r === 'running') return say(tr('timerRunning'));
    if (r === 'resumed') return say(tr('timerResumed'));
    const name = task ? task.name : catName(subjectId);
    return say(et('studyGo', { on: name ? tr('onTask', { name: esc(name) }) : '', min: minWord(focusMin()) }));
  };
  let task = null;
  if (q && !subj) task = findTasks(q, { dateKey: todayISO(), preferPending: true })[0] || null;
  if (subj) task = todaysPending().find(x => x.categoryId === subj.id) || null;
  if (task) { remember(task); return go(task); }
  if (subj) return go(null, subj.id);
  if (askOn() && hasSubjects()) return ask(et('studyWhat'), subjOptions(), parseSubjAnswer, id => go(null, id));
  return go(null, '');
}
const BREAK_RE = '(?:(?:خد|خدلي|ابدا|شغل|شغلي|عايز|عاوز|محتاج|هاخد|نفسي\\sفي|take|start|need|i\\swant|i\\sneed)\\s(?:a\\s)?)?(?:ال)?(?:بريك|استراحه|راحه|break|rest)(?:\\s(?:طويل|طويله|long|صغير|short|شويه))?';
async function breakNow(c) {
  const long = c.has('طويل|طويله|long');
  const s = store.study?.state();
  if (s && s.mode !== 'focus' && s.status === 'running') {
    const sec = Math.max(0, Math.round((s.remainingMs || 0) / 1000));
    return say(et('breakOn', { left: `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` }));
  }
  const r = await store.study.breakNow(long);
  say(et('breakGo', { min: minWord(r.min), saved: r.saved ? et('breakSaved', { n: r.saved }) : '' }));
}
async function finishStudy() {
  const n = await store.study.finish();
  if (n === false) return say(tr('timerIdle'));
  return say(n >= 1 ? et('finished', { n }) : et('finishedShort'));
}

// ── Exams ──
function nearestExam() {
  const e = upcomingExams()[0];
  if (!e) return say(tr('examNone'));
  return say(et('examNext', { name: esc(examName(e)), when: esc(fmtDay(e.date)), days: daysText(e.date) }));
}

// ── Subjects: delete, rename, which I study most ──
function findSubject(c, words = '') {
  const s = parseSubject(c, { consume: true });
  if (s) return s;
  const q = normText(clean(c.rest(), `${LEAD}|${words}|ماده|subject|the`, TRAIL)).replace(/^ال/, '');
  if (!q) return null;
  return (store.categories || []).find(x => { const n = normText(x.name).replace(/^ال/, ''); return n === q || n.startsWith(q) || q.startsWith(n); }) || null;
}
function subjDelete(c) {
  c.take(V.del); c.take(`(?:ال)?(?:ماده|مواد)|subject`);
  const run = subj => say(et('subjDelQ', { name: esc(subj.name) }), [
    { label: '🗑️ ' + tr('yes'), danger: true, run: async () => { await store.api.deleteSubject(subj.id); lastAction = null; say(et('subjDeleted', { name: esc(subj.name) })); } },
    { label: tr('no'), run: () => say(tr('cancelled')) },
  ]);
  const subj = findSubject(c);
  if (subj) return run(subj);
  const q = clean(c.rest(), LEAD, TRAIL);
  if (q) return say(et('subjNotFound', { q: esc(q) }));
  return ask(et('subjWhich'), subjOptions().filter(o => o.value), parseSubjAnswer, id => { const s = (store.categories || []).find(x => x.id === id); return s ? run(s) : say(tr('cancelled')); });
}
function subjRename(c) {
  c.take(`(?:غير|غيري|عدل|بدل)\\s(?:اسم|اسمها|اسمه)|rename|سمي`); c.take(`(?:ال)?(?:ماده|مواد)|(?:the\\s)?subject`);
  const rest = c.rest();
  const m = rest.match(/^(.*?)\s+(?:لـ?|إلى|الى|to|into|يبقى|يبقي|تبقى|تبقي|بقى|بدل)\s+(.+)$/) || rest.match(/^(.*?)\s+ل(?!ـ)(\S.*)$/);
  const oldQ = m ? m[1] : rest, newName = clean(m ? m[2] : '', 'اسم|name', TRAIL);
  const subj = findSubject(new Ctx(oldQ));
  const apply = async (s, name) => {
    const old = s.name;
    await store.api.updateSubject(s.id, { name: name.slice(0, 40) });
    lastAction = { undo: () => store.api.updateSubject(s.id, { name: old }) };
    say(et('subjRenamed', { old: esc(old), name: esc(name) }), [{ label: tr('undo'), run: () => doUndo() }]);
  };
  const withName = s => (newName ? apply(s, newName) : ask(et('subjNewName', { name: esc(s.name) }), [], t => clean(prep(t), LEAD, TRAIL) || undefined, name => apply(s, name)));
  if (subj) return withName(subj);
  if (clean(oldQ, LEAD, TRAIL)) return say(et('subjNotFound', { q: esc(clean(oldQ, LEAD, TRAIL)) }));
  return ask(et('subjWhich'), subjOptions().filter(o => o.value), parseSubjAnswer, id => { const s = (store.categories || []).find(x => x.id === id); return s ? withName(s) : say(tr('cancelled')); });
}
function topSubjects() {
  const from = addDays(todayISO(), -29);
  const by = {};
  for (const s of store.sessions || []) if (s.dateKey >= from && s.kind !== 'break') by[s.subjectId || ''] = (by[s.subjectId || ''] || 0) + (Number(s.minutes) || 0);
  const rows = Object.entries(by).filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return say(et('subjTopNone'));
  const max = rows[0][1];
  const list = rows.slice(0, 8).map(([id, m], i) => `<li>${i === 0 ? '🥇' : '📚'} ${esc(catName(id) || et('subjNoName'))} <span class="ai-sub">· ${fmtMinutes(m)}${i ? ` (${Math.round(m / max * 100)}%)` : ''}</span></li>`).join('');
  return say(`${et('subjTop')}<ul class="ai-list">${list}</ul>`);
}

// ── Plan my day: put today's untimed tasks into free time, most important first ──
function planDay() {
  const iso = todayISO();
  const list = tasksOn(iso).filter(x => !x.done && !x.startTime)
    .sort((a, b) => (PRANK[a.priority || 'medium'] ?? 2) - (PRANK[b.priority || 'medium'] ?? 2));
  if (!list.length) return say(et('planDayNone'), [{ label: L === 'ar' ? '🟢 وقتي الفاضي' : '🟢 My free time', run: () => showFree(new Ctx('')) }]);
  const slots = freeSlots(iso).map(x => [...x]);
  const len = Math.max(15, Math.min(240, Number(settings.assistant?.planSessionMin) || 60));
  const plan = [], left = [];
  for (const task of list) {
    const slot = slots.find(([a, b]) => b - a >= 30);
    if (!slot) { left.push(task); continue; }
    const dur = Math.min(len, slot[1] - slot[0]);
    plan.push({ task, start: fmtHM(slot[0]), end: fmtHM(slot[0] + dur) });
    slot[0] += dur + 10;
  }
  if (!plan.length) return say(et('planDayNoRoom'));
  const rows = plan.map(p => `<li><span class="ai-time">${fmtClock(p.start)} – ${fmtClock(p.end)}</span> ${esc(p.task.name)}</li>`).join('');
  const more = left.length ? '<br>' + et('planDayLeft', { list: left.map(x => `<b>${esc(x.name)}</b>`).join('، ') }) : '';
  return say(`${et('planDay')}<ul class="ai-list">${rows}</ul>${more}`, [
    { label: et('planDayOk'), run: async () => {
      for (const p of plan) await store.api.updateTask(p.task.id, { startTime: p.start, endTime: p.end });
      lastAction = { undo: async () => { for (const p of plan) await store.api.updateTask(p.task.id, { startTime: null, endTime: null }); } };
      say(et('planDayDone'), [{ label: tr('undo'), run: () => doUndo() }, { label: tr('show'), run: () => store.api.showDay(iso) }]);
    } },
    { label: tr('no'), run: () => say(tr('cancelled')) },
  ]);
}

// ── Open a tab: "افتح الإحصائيات", "روح للمذاكرة", "open settings" ──
const NAV = [
  ['settings', '(?:ال)?اعدادات|(?:ال)?اعدادت|(?:ال)?سيتنج|(?:ال)?سيتينجز|settings|preferences|options'],
  ['stats', '(?:ال)?احصاييات|احصايياتي|(?:ال)?احصاييه|(?:ال)?احصايات|(?:ال)?احصاءات|(?:ال)?استاتس|stats|statistics'],
  ['weekly', '(?:ال)?ملخص(?:\\sالاسبوع)?|مراجعه\\sالاسبوع|week\\sreview|weekly(?:\\sreview)?|review'],
  ['partner', '(?:ال)?شريك|شريكي|partner|my\\spartner'],
  ['study', '(?:ال)?مذاكره|(?:ال)?تايمر|(?:ال)?بومودورو|(?:ال)?امتحانات|study|timer|pomodoro|exams'],
  ['schedule', '(?:ال)?جدول|جدولي|(?:ال)?مهام|مهامي|schedule|tasks|calendar'],
  ['guide', '(?:ال)?شرح|(?:ال)?دليل|(?:ال)?جايد|guide|tutorial'],
];
const NAV_V = 'افتح|افتحلي|افتحي|روح|روحلي|وديني|ودني|خدني|open|go\\sto|take\\sme\\sto|navigate\\sto|bring\\sup';
function openTab(tab) {
  if (tab === 'settings') { $('user-avatar-btn')?.click(); setTimeout(() => $('settings-btn')?.click(), 60); }
  else if (tab === 'guide') $('guide-btn')?.click();
  else document.querySelector(`.tab-btn[data-tab="${tab}"]`)?.click();
}
function navCmd(text) {
  const c = new Ctx(text);
  if (!c.take(NAV_V)) return false;
  // "افتح مذاكرة فيزيا": a task with exactly that name wins over the tab
  const whole = clean(c.rest(), `${LEAD}|مهمه|task`, TRAIL);
  const exact = whole && findTasks(whole, { preferPending: true }).find(x => toks(x.name).join(' ') === toks(whole).join(' '));
  if (exact) { remember(exact); store.api.openEditTask(exact); say(et('opened', { name: `<b>${esc(exact.name)}</b>` })); return true; }
  for (const [tab, re] of NAV) {
    if (c.take(`(?:لل|ل\\s?|على\\s|علي\\s|تاب\\s|to\\s|the\\s|my\\s)?(?:${re})(?:\\s(?:tab|page|تاب))?`)) {
      openTab(tab);
      say(et('opened', { name: `<b>${esc(E_TX[L].tabs[tab])}</b>` }));
      return true;
    }
  }
  const q = clean(c.rest(), `${LEAD}|مهمه|task`, TRAIL);
  const task = q && findTasks(q, { preferPending: true })[0];
  if (!task) return false;
  remember(task);
  store.api.openEditTask(task);
  say(et('opened', { name: `<b>${esc(task.name)}</b>` }));
  return true;
}

// ── Themes (all dark) ──
const THEMES = {
  eclipse: ['🌑 Eclipse', 'eclipse|اكليبس|كسوف|احمر|red|blood'],
  swamp: ['🌕 Swamp', 'swamp|سوامب|مستنقع|قمر|moon|زيتي|olive'],
  aurora: ['🌌 Velvet Aurora', 'aurora|velvet|اورورا|فيلفت|بنفسجي|موف|purple|violet'],
  academia: ['📜 Dark Academia', 'academia|اكاديميا|اكاديمي|نبيتي|burgundy'],
  abyss: ['🌊 Abyss', 'abyss|ابيس|اعماق|عروسة البحر|mermaid|deep\\ssea'],
  apothecary: ['🧪 Apothecary', 'apothecary|ابوثيكاري|ساحرة|سحر|witch|potion'],
  mono: ['⚫ Black & White', 'mono|monochrome|black\\s(?:and\\s|&\\s)?white|b&w|(?:ال|لل)?ابيض\\s(?:و\\s?)?(?:ال)?اسود'],
  cyberpunk: ['🤖 Cyberpunk', 'cyberpunk|cyber|سايبر\\s?بانك|سايبر|neon|نيون'],
  ember: ['🔥 Ember', 'ember|امبر|برتقالي|اورانج|نار|orange|fire'],
  ocean: ['🌊 Ocean', 'ocean|اوشن|محيط|ازرق|لبني|بحري|blue|sea|teal'],
  rose: ['🌹 Rose Gold', 'rose(?:\\sgold)?|روز(?:\\sجولد)?|وردي|بينك|pink'],
  matrix: ['💻 Matrix', 'matrix|ماتريكس|ماتركس|اخضر|green|hacker|هاكر'],
};
const THEME_Q = '(?:ال)?ثيم|(?:ال)?ثيمات|themes?|dark\\smode|light\\smode|night\\smode|دارك(?:\\sمود)?|لايت(?:\\sمود)?|(?:ال)?وضع\\s(?:ال)?(?:ليلي|فاتح|غامق|نهاري|دارك)|(?:ال)?الوان\\sالموقع|لون\\sالموقع|شكل\\sالموقع';
const THEME_ANY = Object.values(THEMES).map(x => x[1]).join('|');
const isThemeCmd = c => c.has(THEME_Q) || (c.has('خلي|خليه|خليها|حول|غير|make|switch|change|turn') && c.has('(?:ال)?(?:موقع|شكل|الوان|لون|ثيم)|site|colors?|it') && c.has(`فاتح|غامق|ابيض|اسود|light|dark|white|black|${THEME_ANY}`));
const setTheme = id => document.querySelector(`.theme-option[data-theme="${id}"]`)?.click();
function themeCmd(c) {
  const id = Object.keys(THEMES).find(k => c.has(`(?:ال|بال|لل|ل)?(?:${THEMES[k][1]})`));
  if (id) { setTheme(id); return say(et('themeSet', { name: THEMES[id][0] })); }
  const btns = Object.entries(THEMES).map(([k, [name]]) => ({ label: name, run: () => { setTheme(k); say(et('themeSet', { name })); } }));
  return say(c.has('فاتح|ابيض|لايت|light|white|نهاري|دارك|dark|غامق|اسود|ليلي|night') ? et('themeDark') : et('themePick'), btns);
}

// ── Language: "غير اللغة إنجليزي", "switch to english" ──
const LANG_EN = '(?:بال)?(?:انجليزي|انجلش|انجليش|انكليزي)|english';
const LANG_AR = '(?:بال)?(?:عربي)|arabic';
const isLangCmd = c => (c.has('(?:ال)?لغه|language|lang') && c.has(`${V.move}|حول|بدل|switch|change|set|${LANG_EN}|${LANG_AR}`))
  || c.has(`(?:switch|change)\\sto\\s(?:english|arabic)|(?:خلي|خليه|حول|غير)\\s(?:الموقع\\s)?(?:${LANG_EN}|${LANG_AR})|(?:in\\s)?(?:english|arabic)\\splease|(?:${LANG_EN}|${LANG_AR})\\sلو\\sسمحت`);
function langCmd(c) {
  const cur = getLang() === 'ar' ? 'ar' : 'en';
  const want = c.has(LANG_EN) ? 'en' : c.has(LANG_AR) ? 'ar' : cur === 'ar' ? 'en' : 'ar';
  if (want === cur) return say(et('langSame'));
  $('lang-btn')?.click();
  L = want;
  return say(et('langSet'));
}

// ── Notes: "ضيف ملاحظة للجيم هات الشوز", "اكتب ملاحظة على المذاكرة: الفصل 3", "ملاحظات الجيم" ──
const NOTE_W = '(?:ال|ب|لل|ل)?(?:ملاحظه|ملاحظات|نوته|نوت)|(?:a\\s|the\\s|my\\s)?notes?';
const stripTo = s => s.replace(/^(?:على|علي|في|ف|on|to|for|in|about|of)\s+/i, '').replace(/^لل(?=\S)/, 'ال').replace(/^ل(?=\S{3,})/, '');
/** Split "الجيم هات الشوز" into a task and the words after it. */
function splitTaskText(words) {
  let best = null;
  for (let k = Math.min(words.length - 1, 6); k >= 1; k--) {
    const head = words.slice(0, k).join(' ');
    const q = toks(head);
    if (!q.length) continue;
    const f = findTasks(head, { preferPending: true })[0];
    if (!f) continue;
    const tn = toks(f.name);
    const all = q.every(w => tn.some(x => x === w || x.startsWith(w) || w.startsWith(x)));
    const sc = tn.join(' ') === q.join(' ') ? 2 : all ? 1 : 0;
    if (sc && (!best || sc > best.sc)) best = { sc, task: f, text: words.slice(k).join(' ') };
  }
  return best;
}
const someTasks = () => {
  const today = (store.tasks || []).filter(x => toISODate(x.dateKey) === todayISO());
  const last = lastTask();
  return last && !today.includes(last) ? [last, ...today] : today;
};
async function addNote(task, body) {
  const old = task.notes || '';
  const notes = (old ? old.replace(/\s+$/, '') + '\n' : '') + body.slice(0, 1000);
  await store.api.updateTask(task.id, { notes });
  remember(task);
  lastAction = { undo: () => store.api.updateTask(task.id, { notes: old || null }) };
  say(et('noteAdded', { name: esc(task.name) }), [{ label: tr('undo'), run: () => doUndo() }, { label: tr('open'), run: () => store.api.openEditTask(task) }]);
}
function noteCmd(text) {
  const c = new Ctx(text);
  const verb = c.take(`${V.add}|اكتب|اكتبلي|اكتبي|سجل|سجلي|write|put`);
  c.take(NOTE_W);
  const rest = stripTo(c.rest().trim());
  if (!verb) {
    // "ملاحظات الجيم" → show them
    const q = clean(rest, LEAD, TRAIL);
    const show = task => say(task.notes ? et('noteShow', { name: esc(task.name), notes: esc(task.notes).replace(/\n/g, '<br>') }) : et('noteNone', { name: esc(task.name) }),
      [{ label: tr('open'), run: () => store.api.openEditTask(task) }]);
    if (!q || isIt(q)) return lastTask() ? show(lastTask()) : askTask(tr('qWhichTask'), someTasks(), show);
    return pickTask(q, { preferPending: true }, show);
  }
  let task = null, body = '';
  const colon = rest.match(/^([^:]+):\s*(.*)$/);
  if (colon) { task = isIt(colon[1].trim()) ? lastTask() : findTasks(colon[1], { preferPending: true })[0] || null; body = colon[2]; if (!task) body = rest; }
  else { const b = splitTaskText(rest.split(/\s+/)); if (b) { task = b.task; body = b.text; } else body = rest; }
  body = stripTo(body.trim()).replace(/^[:\-–]\s*/, '').trim();
  const needBody = t => (body ? addNote(t, body) : ask(et('noteNeed'), [], x => prep(x) || undefined, x => addNote(t, prep(x))));
  if (task) return needBody(task);
  const list = someTasks();
  if (!list.length) return say(tr('notFound', { q: esc(rest || '…') }));
  return askTask(et('noteWhich'), list, t => needBody(t));
}

// ── Links: "ضيف اللينك ده https://… لمذاكرة فيزيا" ──
const URL_RE = /(?:https?:\/\/|www\.)[^\s"'<>]+/i;
function toUrl(raw) {
  let s = raw.replace(/[).,!?؟،]+$/, '');
  if (!/^https?:/i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return u.hostname.includes('.') ? u.href : null; } catch { return null; }
}
async function linkCmd(text) {
  const m = text.match(URL_RE);
  const url = m && toUrl(m[0]);
  if (!url) return false;
  const c = new Ctx(text.replace(m[0], ' '));
  c.take(`${V.add}|اربط|علق|ارفق|attach|save`);
  c.take(`(?:ال)?(?:لينك|رابط)(?:\\s(?:ده|دا))?|(?:a\\s|the\\s|this\\s)?(?:link|url)`);
  const q = clean(stripTo(c.rest().trim()), `${LEAD}|مهمه|task`, TRAIL);
  const add = async task => {
    const u = new URL(url);
    const name = (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '')).slice(0, 80);
    const old = task.attachments || [];
    await store.api.updateTask(task.id, { attachments: [...old, { id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: 'link', url, name }] });
    remember(task);
    lastAction = { undo: () => store.api.updateTask(task.id, { attachments: old }) };
    say(et('linkAdded', { name: esc(task.name) }), [{ label: tr('undo'), run: () => doUndo() }, { label: tr('open'), run: () => store.api.openEditTask(task) }]);
  };
  if (q && !isIt(q)) { await pickTask(q, { preferPending: true }, add); return true; }
  if (lastTask()) { await add(lastTask()); return true; }
  const list = someTasks();
  if (!list.length) { say(tr('notFound', { q: '…' })); return true; }
  askTask(et('linkWhich'), list, add);
  return true;
}

// ── Questions about the site ("how do I…", "what is XP") ──
const QW = 'ازاي|اذاي|ازاى|ازاي|كيف|يعني\\sايه|يعني\\sاي|ايه\\sهو|ايه\\sهي|ايه\\sهما|ايه\\sفايده|ايه\\sلازمه|فين|ليه|اقدر|ينفع|ممكن\\sاعرف|عايز\\sاعرف|عاوز\\sاعرف|اشرح|اشرحلي|فهمني|وضحلي|عرفني|how|what\\sis|what\\sare|what\\sdoes|what\\u0027?s\\sa|where|why|can\\si|explain|tell\\sme\\sabout';
const KBX = {
  whatNow: () => whatNow(),
  whatToStudy: () => whatToStudy(),
  plan: () => makePlan(new Ctx('plan')),
  helpHtml: () => tr('help'),
  startTimer: () => { const r = store.study?.start(); say(r === 'running' ? tr('timerRunning') : tr('timerStarted', { on: '' })); },
  joke: () => { const hit = kbFind(L === 'ar' ? 'نكته' : 'joke'); if (hit) kbReply(hit); },
};
function kbReply(hit) {
  const { html, buttons } = kbAnswer(hit.topic, L, KBX);
  return say(html, buttons) || true;
}

// ── Games, sums, minutes ↔ hours and quick reminders (assistant-fun.js) ──
function funFirst(text) {
  const c = new Ctx(text), p = new Ctx(text);
  const hasDate = !!parseDate(p), hasTime = !!parseTime(p);
  const isCmd = c.has('ضيف|ضيفلي|ضيفي|اضف|حط|حطلي|سجل|سجلي|امسح|احذف|شيل|اجل|انقل|add|create|schedule|delete|remove|log');
  return funRoute(c.orig, c.n, { hasDate, hasTime, isCmd });
}

// ── "بكرة يوم إيه؟", "يوم 20 هيبقى يوم إيه؟", "فاضل كام يوم على الجمعة؟" ──
const DAY_Q = 'يوم\\s(?:ايه|اي)|انهي\\sيوم|يوافق\\s(?:يوم\\s)?(?:ايه|اي)|what\\sday|which\\sday|what\\sweekday';
const DAYS_TO = '(?:فاضل|باقي|ناقص|قدامي|قدامنا)\\s(?:كام|قد\\sايه)\\s(?:يوم|ايام)|كام\\sيوم\\s(?:فاضل|باقي|ناقص)|(?:فاضل|باقي)\\sقد\\sايه|how\\smany\\sdays\\s(?:until|till|to|left|before)|days\\s(?:until|till|left\\suntil|left\\still)|how\\slong\\s(?:until|till)';
const DQ_TX = {
  ar: { today: '📅 النهاردة <b>{date}</b>.', isTom: '📅 بكرة <b>{date}</b>.', wasYest: '📅 امبارح كان <b>{date}</b>.',
    is: '📅 {day} هيبقى <b>{date}</b> (فاضل {n} يوم).', was: '📅 {day} كان <b>{date}</b> (من {n} يوم).',
    left: '⏳ فاضل <b>{n} يوم</b> على {day}.', leftOne: '⏳ {day} هو <b>بكرة</b>!', leftZero: '🎉 {day} هو <b>النهاردة</b>!', leftZeroWd: '🎉 النهاردة {wd}! و{wd} الجاية بعد <b>7 أيام</b>.', past: '{day} عدى من {n} يوم.',
    endMonth: 'آخر الشهر', endYear: 'آخر السنة', newYear: 'رأس السنة', theDay: 'اليوم ده' },
  en: { today: '📅 Today is <b>{date}</b>.', isTom: '📅 Tomorrow is <b>{date}</b>.', wasYest: '📅 Yesterday was <b>{date}</b>.',
    is: '📅 {day} is <b>{date}</b> (in {n} days).', was: '📅 {day} was <b>{date}</b> ({n} days ago).',
    left: '⏳ <b>{n} days</b> until {day}.', leftOne: '⏳ {day} is <b>tomorrow</b>!', leftZero: '🎉 {day} is <b>today</b>!', leftZeroWd: '🎉 Today is {wd}! The next one is in <b>7 days</b>.', past: '{day} was {n} days ago.',
    endMonth: 'the end of the month', endYear: 'the end of the year', newYear: 'New Year\'s Day', theDay: 'That day' },
};
const dq = (k, v = {}) => fillText(DQ_TX[L][k], v);
/** "آخر الشهر", "رأس السنة": a day parseDate doesn't know. */
function specialDay(c) {
  const now = parseISODate(todayISO()), y = now.getFullYear(), m = now.getMonth();
  if (c.take('(?:اخر|نهايه)\\s(?:ال)?شهر|end\\sof\\s(?:the\\s)?month')) return { iso: toISODate(new Date(y, m + 1, 0)), name: dq('endMonth') };
  if (c.take('(?:اخر|نهايه)\\s(?:ال)?سنه|end\\sof\\s(?:the\\s)?year')) return { iso: toISODate(new Date(y, 11, 31)), name: dq('endYear') };
  if (c.take('راس\\s(?:ال)?سنه|(?:ال)?سنه\\s(?:ال)?جديده|new\\syear(?:\\u0027?s)?(?:\\sday|\\seve)?')) return { iso: toISODate(new Date(y + 1, 0, 1)), name: dq('newYear') };
  return null;
}
/** Returns true if it answered a question about a day. */
function dayQuestion(c, text) {
  const asksDay = c.has(DAY_Q), asksLeft = c.has(DAYS_TO);
  if (!asksDay && !asksLeft) return false;
  if (c.has(`${V.add}|${V.del}|${V.done}|${V.move}|مهمه|مهام|task|tasks|exam|امتحان`)) return false;
  const p = new Ctx(text);
  const sp = specialDay(p);
  const iso = sp ? sp.iso : parseDate(p);
  if (!iso) return false;
  const d = daysUntil(iso);
  const date = parseISODate(iso).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (asksLeft) {
    const day = sp ? `${sp.name} (${date})` : `<b>${date}</b>`;
    const wd = parseISODate(iso).toLocaleDateString(loc(), { weekday: 'long' });
    if (d === 0 && !sp && c.has(`${PRE}(?:${WD.flat().filter(w => w.length > 2).join('|')})`)) return say(dq('leftZeroWd', { wd })) || true;
    say(d === 0 ? dq('leftZero', { day }) : d === 1 ? dq('leftOne', { day }) : d < 0 ? dq('past', { day, n: -d }) : dq('left', { day, n: d }));
    return true;
  }
  const day = sp ? sp.name : dq('theDay');
  say(d === 0 ? dq('today', { date }) : d === 1 ? dq('isTom', { date }) : d === -1 ? dq('wasYest', { date })
    : d < 0 ? dq('was', { day, date, n: -d }) : dq('is', { day, date, n: d }));
  return true;
}

// ── Out of scope: translating, writing, summarising ──
const OUT_V = 'ترجم|ترجملي|ترجمي|ترجميلي|ترجمها|ترجمهالي|لخص|لخصلي|لخصيلي|لخصها|اكتبلي|اكتب\\sلي|اكتبيلي|translate|summarize|summarise|write\\sme|write\\sa\\sletter|write\\san\\semail|write\\sa\\spoem|write\\sa\\sstory';
const OUT_TX = {
  ar: 'ده برا اللي أقدر أعمله 🙏 أنا بشتغل جوه الموقع بس: مهامك ومذاكرتك وامتحاناتك. بس أقدر أضيفها كمهمة عشان متنساهاش.',
  en: 'That\'s outside what I can do 🙏 I only work inside the site: your tasks, studying and exams. I can add it as a task so you don\'t forget.',
};

// ── "يعني إيه X؟" or "what is X?" that I can't answer: a task to look it up ──
// A meaning question gets "I don't know what X means"; any other "what is …" is outside the site
const MEAN_PRE = /^(?:(?:هو|هي|طب|طيب)\s)?(?:يعني\s(?:ايه|اي)|ايه\sمعني|معني|meaning\sof|define|what\s(?:is|are)\s(?:a|an)|what\u0027?s\s(?:a|an)|whats\s(?:a|an))\s(?<x>.+)$/d;
const MEAN_SUF = /^(?:what\sdoes\s(?<x2>.+?)\smean|(?<x>.+?)\s(?:يعني\s(?:ايه|اي)|معناها\s(?:ايه|اي)|معناه\s(?:ايه|اي)|means\swhat))$/d;
const ASK_PRE = /^(?:(?:هو|هي|طب|طيب)\s)?(?:ايه\s(?:هو|هي|هما)|what\s(?:is|are)(?:\sthe)?|what\u0027?s(?:\sthe)?|whats(?:\sthe)?)\s(?<x>.+)$/d;
const THIS_W = /^(?:ده|دي|دا|كده|كدا|الكلام\sده|الكلمه\sدي|this|that|it)$/;
function whatIsX(c, text) {
  const n = c.n.replace(/[?!.]+$/, '').trim();
  let m = MEAN_PRE.exec(n) || MEAN_SUF.exec(n);
  const meaning = !!m;
  if (!m) m = ASK_PRE.exec(n);
  if (!m) return false;
  const [a, b] = m.indices.groups.x || m.indices.groups.x2;
  const x = c.orig.slice(a, b).replace(/^[\s"«“]+|[\s"»”?؟!.]+$/g, '').trim();
  if (!x || x.length > 40 || x.split(/\s+/).length > 5 || THIS_W.test(normText(x))) return false;
  const name = L === 'ar' ? `أدور على: ${x}` : `Look up: ${x}`;
  const look = { label: `🔎 ${L === 'ar' ? 'ضيف' : 'Add'}: ${name}`.slice(0, 60), run: () => saveTask({ name, dateKey: todayISO(), time: null, priority: 'low', categoryId: null }) };
  if (!meaning) return notUnderstood(text, c.n, { head: st('outScope'), canTask: false, teach: false, learnAs: null, extra: [look] }) || true;
  say(L === 'ar' ? `معرفش معنى «<b>${esc(x)}</b>» 🙈 أنا مساعد الموقع، ومعنديش إنترنت ولا قاموس. تحب أضيف مهمة تفكرك تدور عليها؟`
    : `I don't know what “<b>${esc(x)}</b>” means 🙈 I'm the site's assistant, with no internet or dictionary. Want a task to look it up?`, [look]);
  return true;
}

let curInput = null;    // the message as typed, when it was one command (for learning from "did you mean")

const EXAM_ANY = '(?:ال)?امتحان|(?:ال)?امتحانات|exams?';
async function handle(text) {
  if (URL_RE.test(text) && await linkCmd(text)) return;
  const after = smallTalk(text);
  if (after === null) return;
  text = after;
  if (funFirst(text)) return;
  const mood = detectMood(text);
  if (mood) return moodReply(mood);
  text = expandPronouns(text);
  if (!new Ctx(text).has(`${V.add}|${V.done}|${V.del}|${V.move}|${V.list}|${V.undoneV}|${V.help}|تايمر|timer|امتحان|exam|خطه|plan|سجل|log`)) {
    const fixed = fixTypos(text);
    if (fixed) text = fixed;
  }
  const c = new Ctx(text);
  const n = c.n;
  if (!n) return;
  const isQ = c.has(QW);
  const probe0 = () => { const p = new Ctx(text); return !!(parseDate(p) || parseTime(p)); };

  // ── Homework: not my job, but I'll help start it ──
  if (c.has(HOMEWORK)) return homework(c);
  if (c.has(OUT_V) && !probe0() && !c.has(`${V.add}|${V.del}|${V.done}|${V.move}|مهمه|مهام|task|tasks`)) return say(OUT_TX[L], [{ label: tr('asTask'), run: () => addTask(new Ctx(text)) }]);
  // ── The site itself: open a tab, theme, language; notes on a task ──
  if (!isQ && c.has(NAV_V) && navCmd(text)) return;
  if (!isQ && isThemeCmd(c)) return themeCmd(c);
  if (!isQ && isLangCmd(c)) return langCmd(c);
  // "ضيف ملاحظة على …" is always a note, even when the task's name has a day in it
  const noteFirst = new RegExp(`^(?:${V.add}|اكتب|اكتبلي|سجل|write|put)\\s(?:${NOTE_W})(?:\\s|$)`).test(n);
  if (!isQ && (noteFirst || (c.has(NOTE_W) && !c.has(`${V.del}|${V.done}`) && !new RegExp(`^(?:${V.undoneV}|${V.move}|شغل|شغلي|ابدا|كمل|وقف|start|begin|stop|pause|resume|focus|open)\\s`).test(n) && !probe0()))) return noteCmd(text);

  // ── Timer status ("فاضل قد ايه في التايمر", "time left") ──
  if (((c.has('(?:ال)?تايمر|timer|(?:ال)?بومودورو|pomodoro|(?:ال)?عداد') && c.has(`فاضل|باقي|left|status|remaining|كام|قد\\sايه|حاله|وصل`)) || c.has(`فاضل\\sكام\\s(?:دقيقه|ثانيه)|how\\smuch\\stime\\sleft|time\\sleft`))
    && !c.has(`ذاكرت|studied|مهام|مهمه|tasks?|ازاي|اذاي|how\\sdoes|what\\sis`)) return timerStatus();

  // ── "how many tasks did I finish this week?", "أسبوعي عامل إزاي" ──
  if (c.has(`كام\\s(?:مهمه|مهام|تاسك|حاجه)|عدد\\s(?:المهام|مهامي)|how\\smany\\s(?:tasks|things)`) && !c.has(EXAM_ANY)) {
    return c.has(`خلصت|خلصتها|خلصتهم|انجزت|عملت|finish|finished|done|complete|completed`) ? showProgress(c) : countTasks(c);
  }
  if (c.has(`اسبوعي|my\\sweek`) && !c.has(`${V.add}|${V.move}|${V.del}|هدف|goal`)) return showWeek(false);

  // ── A question about the site → answer it (unless it carries a day/time: then it's a command) ──
  const EXAM_W = '(?:ال|لل|ل|ب)?امتحان|(?:ال)?امتحانات|امتحاناتي|(?:ال)?اختبار|exams?|tests?|quiz|midterm|final';
  if (isQ && !c.has(V.help) && !(c.has(EXAM_W) && c.has('كام|how\\smany|until|till|when|فاضل|next|امتي|امته|اقرب|الجاي|nearest'))) {
    const probeQ = new Ctx(text);
    const hit = kbFind(text);
    if (hit && !parseDate(probeQ) && !parseTime(probeQ)) return kbReply(hit);
  }

  // ── Which subject I study most ──
  if (c.has('(?:ال)?(?:ماده|مواد)|subjects?') && c.has('اكتر|اقل|most|least|top')) return topSubjects();
  // ── Advice: what now / what to study ──
  if (c.has(`اذاكر\\s(?:ايه|اي)|ذاكر\\sايه|اذاكر\\sانهي\\sماده|المفروض\\sاذاكر|what\\sshould\\si\\sstudy|what\\sto\\sstudy|which\\ssubject`) && n.length < 40) return whatToStudy();
  if (c.has(`اعمل\\s(?:ايه|اي)|ابدا\\s(?:بايه|باي)|ايه\\sاللي\\sبعد\\sكده|ايه\\sالجاي|الخطوه\\sالجايه|المهمه\\sالجايه|what\\snow|what\\sshould\\si\\sdo|what\\u0027?s\\snext|what\\snext|next\\stask|what\\sdo\\si\\sdo|اهم\\s(?:حاجه|مهمه)|most\\simportant|top\\spriority|what\\sshould\\si\\sfocus\\son|focus\\son\\swhat|اركز\\sفي\\sايه|اركز\\sعلى\\sايه`) && n.length < 40) return whatNow();

  if (c.has(V.help) && n.length < 30) return say(tr('help'));
  if (c.has(V.undo) && n.length < 25) return doUndo();

  // ── Timer ──
  const timerWord = '(?:ال)?تايمر|timer|(?:ال)?بومودورو|pomodoro|focus|(?:ال)?فوكس|(?:ال)?عداد|(?:ال)?مذاكره';
  const tst = store.study?.state();
  const tOn = !!tst && tst.status !== 'idle' && tst.mode === 'focus';
  // "خلص التايمر", "كفاية كده", "done studying" → end the session and log it
  if (c.has(`(?:خلص|خلصت|انهي|نهي|end|finish)\\s(?:ال)?(?:تايمر|جلسه|سيشن|بومودورو|session|timer|pomodoro)|done\\sstudying|finished\\sstudying|i\\u0027?m\\sdone\\sstudying|stop\\sstudying`)
    || (tOn && new RegExp('^(?:كفايه|كفايه\\sكده|كفايه\\sمذاكره|كفايه\\sكده\\sالنهارده|خلاص\\sكفايه|خلصت\\s(?:ال)?مذاكره|enough|that\\u0027?s\\senough|i\\u0027?m\\sdone|im\\sdone)$').test(n))) return finishStudy();
  // "وقف شوية", "استنى" → pause if it's running
  if (new RegExp('^(?:وقف|وقف\\sشويه|استني|استنا|ثانيه|ثانيه\\sواحده|لحظه|pause|hold\\son|wait|one\\ssec|pause\\sit)$').test(n)) {
    if (tst?.status === 'running') { store.study.pause(); return say(tr('timerPaused')); }
    return say(et('waitOk'));
  }
  // "بريك", "take a break"
  if (c.has(BREAK_RE) && n.length < 35 && !c.has('ضيف|ضيفلي|اضف|حط|حطلي|add|create|schedule') && !probe0()) return breakNow(c);

  if (c.has(`(?:وقف|اوقف|pause|hold)\\s(?:${timerWord})|(?:${timerWord})\\s(?:وقف|pause)`)) {
    return say(store.study?.pause() ? tr('timerPaused') : tr('timerIdle'));
  }
  if (c.has(`(?:اقفل|قفل|انهي|stop|end|reset)\\s(?:${timerWord})`)) {
    return say(store.study?.stop() ? tr('timerStopped') : tr('timerIdle'));
  }
  const SESSION = `(?:ابدا|شغل|start|begin)\\s(?:a\\s)?(?:\\d{1,3}\\s?(?:minute|min|دقيقه)s?\\s)?(?:focus\\s)?(?:session|pomodoro|جلسه|سيشن)`;
  if (c.has(`(?:ابدا|ابدأ|شغل|شغلي|كمل|start|resume|begin)\\s(?:${timerWord})|(?:ابدا|start)\\s(?:اذاكر|مذاكره|study|studying)|${SESSION}`)) {
    c.take(`${SESSION}|(?:ابدا|ابدأ|شغل|شغلي|كمل|start|resume|begin)\\s(?:${timerWord}|اذاكر|مذاكره|study|studying)`);
    const subj = parseSubject(c);
    const q = clean(c.rest(), `على|علي|on|for|ل|لـ|${LEAD}`, TRAIL);
    const st = store.study?.state();
    if (st?.status === 'running' && st.mode === 'focus') return say(tr('timerRunning'));
    if (st?.status === 'paused' && st.mode === 'focus') { store.study.start(); return say(tr('timerResumed')); }
    const go = task => {
      const res = store.study?.start(task, task ? '' : subj?.id || '');
      if (res === 'running') return say(tr('timerRunning'));
      return say(tr('timerStarted', { on: task ? tr('onTask', { name: esc(task.name) }) : subj ? tr('onTask', { name: esc(subj.name) }) : '' }));
    };
    let task = null;
    if (isIt(q)) task = lastTask();
    else if (q) task = findTasks(q, { dateKey: todayISO(), preferPending: true })[0] || null;
    if (task) remember(task);
    if (!task && !subj && askOn() && todaysPending().length) return askTask(tr('qTimerTask'), todaysPending(), go, { allowNone: true });
    return go(task);
  }

  // ── "عايز أذاكر كيمياء", "يلا نذاكر" (no day/time: now) ──
  if (c.has(STUDY_WANT) && !c.has('ايه|اي|انهي|what|which') && !probe0()) return startStudy(c);

  // ── Questions about study time / XP ──
  if ((c.has('ذاكرت|ذاكرنا|studied|مذاكرتي') && c.has('قد\\sايه|كام|how\\smuch|how\\slong') && !c.has('ماده|subject|امتحان|exam|xp'))
    || c.has(`كام\\s(?:ساعه|دقيقه)\\sمذاكره|how\\smuch\\sdid\\si\\sstudy|how\\slong\\sdid\\si\\sstudy|study\\stime`)) {
    if (c.has('(?:ال)?اسبوع|week')) return say(mo('studiedWeek', { time: fmtMinutes(minutesInDays(Array.from({ length: 7 }, (_, i) => addDays(todayISO(), -i)))) }));
    const iso = parseDate(c) || todayISO();
    return say(tr('studied', { time: fmtMinutes(minutesOn(iso)), when: fmtDay(iso) }));
  }
  if (c.has(`كام\\sxp|xp\\sكام|معايا\\sكام|my\\sxp|how\\smuch\\sxp|نقطي|نقاطي|كام\\s(?:نقطه|نقط)|(?:ال)?(?:نقط|نقاط)\\sبتاعتي|my\\spoints|how\\smany\\spoints|streak|السلسله|(?:ال)?استريك|(?:ال)?ستريك|سلسلتي|my\\sstreak`) && n.length < 40) {
    const sk = computeStreak();
    return say(tr('xpIs', { xp: store.profile?.totalXP || 0, streak: sk.streak }) + (sk.best > sk.streak ? (L === 'ar' ? ` وأطول سلسلة وصلتلها: ${arCount(sk.best, 'يوم')}.` : ` Your best ever: ${sk.best} days.`) : ''));
  }

  // ── Log study minutes ──
  if (c.has(`سجل|سجلي|log|logged|record|ذاكرت|ذاكرنا|i\\sstudied|studied`) && c.has(`\\d{1,4}\\s?(?:دقيقه|دقايق|دقائق|د|min|mins|minutes|m|ساعه|ساعات|ساعتين|h|hours?)|ساعتين|نص\\sساعه`)) {
    c.take(`سجل|سجلي|log|logged|record|ذاكرت|ذاكرنا|i\\sstudied|studied`);
    const r = c.take(`(?:(?<n>\\d{1,4}(?:\\.\\d)?)\\s?)?(?<u>دقيقه|دقايق|دقائق|د|min|mins|minutes|m|ساعه|ساعات|ساعتين|h|hours?|نص\\sساعه)`);
    if (!r) return say(tr('logNeedMin'));
    const nVal = r.g.n ? parseFloat(r.g.n) : 1;
    const min = r.g.u === 'ساعتين' ? 120 : r.g.u === 'نص ساعه' ? 30 : /ساع|^h|hour/.test(r.g.u) ? Math.round(nVal * 60) : Math.round(nVal);
    if (!min || min < 1 || min > 1440) return say(tr('logNeedMin'));
    const subj = parseSubject(c, { consume: true });
    const save = async subjectId => {
      await store.study.log(min, subjectId || '');
      const s2 = (store.categories || []).find(x => x.id === subjectId);
      say(tr('logged', { min, subj: s2 ? tr('onTask', { name: esc(s2.name) }) : '' }));
    };
    if (!subj && askOn() && hasSubjects()) return ask(tr('qLogSubj'), subjOptions(), parseSubjAnswer, save);
    return save(subj?.id);
  }

  // ── Study plan ──
  if (c.has(`(?:نظم|نظملي|نظمي|رتب|رتبلي|رتبي|خطط|خططلي|plan|organize|arrange)\\s(?:لي\\s)?(?:يومي|اليوم|النهارده|my\\sday|today|the\\sday)|خطه\\s(?:اليوم|النهارده|يومي)|day\\splan|plan\\sfor\\stoday`)) return planDay();
  if (c.has(`خطه|خطة|خطتي|plan|نظملي|نظم\\sمذاكرتي|جدول\\sمذاكره`)) return makePlan(c);

  // ── Subjects ──
  if (c.has(`(?:ال)?(?:ماده|مواد)|موادي|subject|subjects`) && !c.has(`امتحان|exam`)) {
    if (c.has(V.del)) return subjDelete(c);
    if (c.has(`(?:غير|غيري|عدل|بدل)\\s(?:اسم|اسمها|اسمه)|rename|سمي`)) return subjRename(c);
    if (c.has(`اكتر|اقل|most|least|top|ذاكرتها|ذاكرته|studied|بذاكرها`)) return topSubjects();
    if (c.has(V.add)) {
      c.take(V.add); c.take(`(?:ماده|مواد|subject|subjects)(?:\\sجديده|\\snew)?`);
      const name = clean(c.rest(), `${LEAD}|اسمها|called|named|جديده|new`, TRAIL);
      if (!name) return say(tr('subjNeedName'));
      if ((store.categories || []).some(x => normText(x.name) === normText(name))) return say(tr('subjExists', { name: esc(name) }));
      const id = await store.api.addSubject(name);
      lastAction = { label: name, undo: null };
      void id;
      return say(tr('subjAdded', { name: esc(name) }));
    }
    const cats = store.categories || [];
    return say(cats.length ? tr('subjList', { list: cats.map(x => `<b>${esc(x.name)}</b>`).join('، ') }) : tr('subjNone'));
  }

  // ── Exams ──
  if (c.has(`(?:ال)?امتحان|(?:ال)?امتحانات|امتحاناتي|(?:ال)?اختبار|exam|exams|test|quiz|midterm|final`)) return examCommand(c);
  // ── What day is it / how many days until ──
  if (dayQuestion(c, text)) return;

  // ── Search, rename, copy, free time, goal ──
  if (c.has(`دور\\sعلى|دور\\sعلي|دورلي\\sعلى|ابحث\\sعن|ابحث|بحث\\sعن|search\\sfor|search|find|look\\sfor`) && !c.has(V.add)) {
    c.take(`دور\\sعلى|دور\\sعلي|دورلي\\sعلى|ابحث\\sعن|ابحث|بحث\\sعن|search\\sfor|search|find|look\\sfor`);
    return searchTasks(clean(c.rest(), `${LEAD}|مهمه|مهام|tasks?`, TRAIL));
  }
  if (c.has(`(?:غير|غيري|عدل|بدل)\\s(?:اسم|اسمها|اسمه)|rename|سمي`)) {
    c.take(`(?:غير|غيري|عدل|بدل)\\s(?:اسم|اسمها|اسمه)|rename|سمي`);
    return renameCmd(c.rest());
  }
  if (c.has(`كرر|انسخ|نسخ|اعمل\\sنسخه\\sمن|copy|duplicate|repeat`) && !c.has(`كل\\s|every|daily|يوميا`)) {
    c.take(`كرر|انسخ|نسخ|اعمل\\sنسخه\\sمن|copy|duplicate|repeat`);
    return copyCmd(c);
  }
  if (c.has(`(?:امتي|امته|وقت|ساعه|اوقات)\\s(?:انا\\s)?فاضي|فاضي\\s(?:امتي|امته)|وقتي\\sالفاضي|الوقت\\sالفاضي|free\\stime|free\\sslots?|when\\sam\\si\\sfree|am\\si\\sfree`)) return showFree(c);
  if (c.has(`هدفي|الهدف|هدف\\sالمذاكره|my\\sgoal|daily\\sgoal|study\\sgoal|goal`)) {
    if (c.has(`${V.move}|خليه|اجعل|set|make|change`)) return setGoal(c);
    return showGoal();
  }

  // ── Bulk actions ── ("انقل المهام لبكرة": the tasks, with no name, means all of them)
  const allByNoun = () => {
    const p = new Ctx(text);
    if (!p.take(`${V.move}|${V.del}|${V.done}`) || !p.take(`(?:ال)?مهام|مهامي|(?:ال)?تاسكات|تاسكاتي|(?:the\\s|my\\s)?tasks`)) return false;
    parseDate(p); parseTime(p);
    return !clean(p.rest(), `${FILL}|${LEAD}|بتاعه|بتاعت|بتوع|بتاعتي|of`, `${TRAIL}|${FILL}`);
  };
  if (c.has(ALL) && c.has(`مهام|المهام|حاجه|الحاجات|tasks|everything|كله|كلها`) || c.has(`كل\\s(?:اللي|المتاخر)|everything|all\\s(?:my\\s)?tasks|all\\soverdue`) || allByNoun()) {
    if (c.has(V.move) && !startsWithAdd(c)) return moveAll(text);
    if (c.has(V.del)) return deleteAll(c);
    if (c.has(V.done) && !startsWithAdd(c)) return doneAll(c);
  }

  // ── Overviews ──
  if (c.has(`فاتني|فاتتني|ايه\\sاللي\\sفات|المتاخر|المتاخره|متاخره|متاخرات|المتاخرات|متاخر\\sفيه|اتاخرت\\sفي|overdue|missed|behind`) && !c.has(`${V.add}|${V.del}`)) return showOverdue();
  if (c.has(`كام\\s(?:مهمه|مهام|تاسك|حاجه)|عدد\\s(?:المهام|مهامي)|how\\smany\\s(?:tasks|things)`)) return countTasks(c);
  if (c.has(`(?:اللي|الي)\\s(?:خلصتها|خلصته|خلصتهم|عملتها|عملته|عملتهم|خلصت|انجزته|انجزتها)|خلصت\\s(?:ايه|اي|كام)|انا\\sماشي\\sكويس|am\\si\\son\\strack|what\\s(?:did|have)\\si\\s(?:finished|completed|done|finish|complete)|(?:completed|finished|done)\\stasks`) && !c.has(`${V.del}|${V.move}|${V.undoneV}`)) return showProgress(c);
  if (c.has(`عملت\\sايه|عملت\\sاي|انجزت\\sايه|انجازاتي|انجازي|اللي\\sعملته|what\\sdid\\si\\s(?:do|get\\sdone|finish)|my\\sprogress|how\\sdid\\si\\sdo|how\\sam\\si\\sdoing`)) return showProgress(c);
  if (c.has(`(?:ال)?اسبوع\\s(?:ده|دا|الجاي)|(?:this|next)\\sweek`) && c.has(`${V.list}|عندي|ايه|what|have|show`) && !c.has(`${V.add}|${V.move}|${V.del}`)) return showWeek(c.has(`الجاي|next`));
  if (c.has(`(?:ذاكرت|studied|study)`) && c.has(`(?:ال)?اسبوع|week`) && c.has(`قد\\sايه|كام|how\\smuch|how\\slong`)) {
    return say(mo('studiedWeek', { time: fmtMinutes(minutesInDays(Array.from({ length: 7 }, (_, i) => addDays(todayISO(), -i)))) }));
  }

  // ── When is a task ──
  if (c.has(`امتي|امته|ميعاد|معاد|when`) && !c.has(`${V.add}|${V.del}|${V.done}|${V.move}|${V.undoneV}`)) return whenIs(c);

  // ── Delete ──
  if (c.has(V.del)) {
    c.take(V.del);
    const dateKey = parseDate(c);
    let q = clean(c.rest(), LEAD, TRAIL);
    if (isIt(q)) { if (lastTask()) return askDelete(lastTask()); q = ''; }
    if (!q) return askOn() ? askTask(tr('qWhichTask'), (store.tasks || []).filter(x => toISODate(x.dateKey) === (dateKey || todayISO())), askDelete) : say(tr('needWhich'));
    return pickTask(q, { dateKey }, task => askDelete(task));
  }

  // ── Mark undone ──
  if (c.has(`(?:${V.undoneV})`) && !c.has(V.add)) {
    c.take(V.undoneV);
    const dateKey = parseDate(c);
    const q = clean(c.rest(), `${LEAD}|تاني|again|لسه`, `${TRAIL}|تاني|again|لسه|متعملتش|pending|undone`);
    const reopen = async task => {
      if (!task.done) return say(tr('notDoneYet', { name: esc(task.name) }));
      await store.api.toggleTask(task);
      lastAction = { undo: () => store.api.toggleTask((store.tasks || []).find(x => x.id === task.id) || task) };
      say(tr('undone', { name: esc(task.name) }));
    };
    if (isIt(q) && lastTask()) return reopen(lastTask());
    if (!q || isIt(q)) return say(tr('needWhich'));
    return pickTask(q, { dateKey }, reopen);
  }

  // ── Mark done ──
  if (c.has(V.done) && !startsWithAdd(c)) {
    c.take(V.done);
    const dateKey = parseDate(c);
    const q = clean(c.rest(), `${LEAD}|انها|خلصت|as`, `${TRAIL}|خلصت|as\\sdone|done|complete`);
    const markDone = async task => {
      if (task.done) return say(tr('alreadyDone', { name: esc(task.name) }));
      await store.api.toggleTask(task);
      const now = (store.tasks || []).find(x => x.id === task.id) || task;
      lastAction = { undo: () => store.api.toggleTask((store.tasks || []).find(x => x.id === task.id) || task) };
      say(tr('done', { name: esc(task.name), xp: now.xpAwarded ?? '?' }));
    };
    if (isIt(q) && lastTask()) return markDone(lastTask());
    if (!q || isIt(q)) return askOn() ? askTask(tr('qWhichTask'), todaysPending(), markDone) : say(tr('needWhich'));
    return pickTask(q, { dateKey, preferPending: true }, markDone);
  }

  // ── Move / change ──
  if (c.has(V.move) && !startsWithAdd(c)) {
    const verb = c.take(V.move);
    // "أجل الجيم ساعة", "قدم المذاكرة نص ساعة", "push gym 30 minutes"
    const sh = SHIFT_V.test(verb.text) || c.has('later|earlier|بدري') ? shiftBy(c, verb.text) : null;
    if (sh) {
      const q = clean(c.rest(), LEAD, `${TRAIL}|later|earlier|بدري|لقدام|كمان|back`);
      const go = task => shiftTask(task, sh);
      if (isIt(q) && lastTask()) return go(lastTask());
      if (!q || isIt(q)) return askOn() ? askTask(tr('qWhichTask'), todaysPending(), go) : say(tr('needWhich'));
      return pickTask(q, {}, go);
    }
    // "الجيم بدل 8 خليه 9"
    const instead = !!c.take(`بدل\\s(?:من\\s)?(?:(?:ال)?ساعه\\s)?\\d{1,2}(?::\\d{2})?(?:\\s?(?:ص|م|am|pm))?|instead\\sof\\s\\d{1,2}(?::\\d{2})?(?:\\s?(?:am|pm))?`);
    const bareOk = instead || (/^(?:خلي|خليه|خليها|make)$/.test(verb.text) && /\d{1,2}(?::\d{2})?\s*(?:ص|م|am|pm)?$/.test(c.n.trim()));
    let dateKey = parseDate(c);
    let time = applyPeriod(c, parseTime(c, { allowBare: bareOk ? 'number' : true }));
    if (!time) time = partOfDay(c);
    if (!dateKey && time?.today) dateKey = todayISO();
    const prio = parsePriority(c);
    const cat = c.has(`تبع|ماده|subject|under|category`) ? parseSubject(c, { consume: true }) : null;
    if (cat) c.take(`تبع|ماده|في\\sماده|subject|under|category|the\\ssubject`);
    const q = clean(c.rest(), `${LEAD}|اولويه|priority|ميعاد|معاد|وقت|time|date`, `${TRAIL}|اولويه|priority|لـ|ل|الى|to|into|بقت|تبقى|تبقي|يبقى|be`);
    const go = task => changeTask(task, { dateKey, time, prio, cat: cat ? cat.id : undefined });
    if (isIt(q) && lastTask()) return go(lastTask());
    if (!q && /^(?:خليه|خليها)$/.test(verb.text) && lastTask()) return go(lastTask());
    if (!q || isIt(q)) return askOn() ? askTask(tr('qWhichTask'), todaysPending(), go) : say(tr('needWhich'));
    return pickTask(q, {}, go);
  }

  // ── List tasks ──
  if (c.has(V.list) && (!startsWithAdd(c) || c.has(`عندي\\sايه|ايه\\sعندي|ورايا|وريني|مهامي|جدولي|what\\sdo\\si\\shave|my\\sschedule|on\\smy\\splate`))) {
    const pendingOnly = c.has(`فاضل|باقي|left|remaining|pending|لسه`);
    const iso = parseDate(c) || todayISO();
    return listTasks(iso, pendingOnly);
  }

  // ── Add task (explicit verb, or a sentence with a day/time) ──
  const hasVerb = c.has(V.add);
  const probe = new Ctx(text);
  const hasWhen = !!parseDate(probe) || !!parseTime(probe);
  if (hasWhen && !hasVerb && !leftover(text).rest) return followUp(text) || say(tr('whatNow'), [], true);
  if (hasVerb || hasWhen) return addTask(c);

  const hit = kbFind(text);
  if (hit && hit.score >= 3) return kbReply(hit);
  if (guessFallback(text)) return;
  if (hit && hit.score >= 2) return kbReply(hit);
  // "يعني إيه X؟" I can't answer: offer a task to look it up
  if (whatIsX(c, text)) return;
  // A question I can't answer is outside the site; anything else: "did you mean …?" buttons
  if (isQ || /[?؟]\s*$/.test(text) || c.has('مين|امتي|ليه|كام|ايه|who|what|when|why|which')) return notUnderstood(text, n, { head: st('outScope'), canTask: false, teach: false, learnAs: null });
  pending = { text };
  const learnAs = curInput && normText(curInput) === normText(text) ? curInput : null;
  return notUnderstood(text, n, { learnAs });
}

function changeTask(task, { dateKey, time, prio, cat }) {
  time = nearTo(time, task.startTime);
  if (!dateKey && !time && !prio && cat === undefined) {
    if (!askOn()) return say(tr('nothingToChange', { name: esc(task.name) }), [{ label: tr('open'), run: () => store.api.openEditTask(task) }]);
    return ask(tr('qChange', { name: esc(task.name) }), [{ label: tr('open'), value: 'open' }], text => {
      const c = new Ctx(text);
      const v = { dateKey: parseDate(c), time: parseTime(c, { allowBare: 'number' }), prio: parsePriority(c) };
      return v.dateKey || v.time || v.prio ? v : undefined;
    }, v => (v === 'open' ? store.api.openEditTask(task) : changeTask(task, v)));
  }
  return settleTime(time, async t2 => {
    const patch = {};
    if (dateKey) patch.dateKey = dateKey;
    if (t2) { patch.startTime = t2.start; patch.endTime = t2.end || shiftEnd(task, t2.start); }
    if (prio) patch.priority = prio;
    if (cat !== undefined) patch.categoryId = cat;
    const before = { dateKey: toISODate(task.dateKey), startTime: task.startTime || null, endTime: task.endTime || null, priority: task.priority || 'medium', categoryId: task.categoryId || null };
    await store.api.updateTask(task.id, patch);
    lastAction = { undo: () => store.api.updateTask(task.id, before) };
    const after = { ...task, ...patch };
    const changes = [];
    if (patch.dateKey || patch.startTime) changes.push(whenText(after));
    if (patch.priority) changes.push(tr('prio', { p: tr('prioNames')[patch.priority] }));
    if (patch.categoryId) changes.push(tr('subject', { s: (store.categories || []).find(x => x.id === patch.categoryId)?.name || '' }));
    say(tr('moved', { name: esc(task.name), changes: esc(changes.join('، ')) }) + clashLine(patch.startTime || patch.dateKey ? clashesWith({ ...after, dateKey: toISODate(after.dateKey) }, task.id) : []), undoBtns(after));
  });
}

/** Keep a task's length when only its start time changes. */
function shiftEnd(task, newStart) {
  if (!task.startTime || !task.endTime) return null;
  const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const len = toMin(task.endTime) - toMin(task.startTime);
  const end = toMin(newStart) + len;
  return len > 0 && end < 1440 ? fmtHM(end) : null;
}

async function addTask(c) {
  c.take(V.add);
  const repeat = parseRepeat(c);
  const tonight = c.has('tonight');
  let dateKey = parseDate(c) || (repeat ? todayISO() : null);
  let time = applyPeriod(c, parseTime(c, { allowBare: true }));
  if (!time) time = partOfDay(c) || (tonight ? { start: '21:00', end: null } : null);
  if (!dateKey && time?.today) dateKey = todayISO();
  const priority = parsePriority(c);
  const subj = parseSubject(c);
  // A quoted name wins: ضيف "مراجعة الفصل 3" بكرة
  const quoted = c.orig.match(/"([^"]{1,120})"/);
  let name = quoted ? quoted[1].trim() : clean(c.rest(), LEAD, TRAIL);
  if (name) name = name.replace(/^(?:[اأإ]|ه|ن)ذاكر(?=\s|$)/, 'مذاكرة');
  // undefined = not said (ask), null = "none"
  return fillTask({
    name: name || undefined, dateKey: dateKey || undefined, time: time || undefined,
    priority: priority || undefined, categoryId: subj ? subj.id : hasSubjects() ? undefined : null, repeat,
  });
}

/** Ask for whatever the task is still missing, one thing at a time, then save it. */
function fillTask(d) {
  const next = patch => fillTask({ ...d, ...patch });
  const plain = t => (t ? { start: t.start, end: t.end } : null);
  const withDefaults = () => ({
    ...d, dateKey: d.dateKey ?? todayISO(), time: d.time === undefined ? null : plain(d.time),
    priority: d.priority ?? 'medium', categoryId: d.categoryId ?? null,
  });
  if (!d.name) {
    if (!askOn()) return say(tr('noName'));
    return ask(tr('qName'), [], text => clean(prep(text), LEAD, TRAIL) || undefined, name => next({ name }));
  }
  if (d.dateKey === undefined && d.time) {
    if (d.time.ambiguous && !d.time.soft) return settleTime(d.time, time => next({ time }));
    const now = new Date();
    return next({ dateKey: hmToMin(d.time.start) > now.getHours() * 60 + now.getMinutes() ? todayISO() : addDays(todayISO(), 1) });
  }
  if (!askOn()) return saveTask(withDefaults());
  const opts = { skipRest: () => saveTask(withDefaults()) };
  if (d.dateKey === undefined) return ask(tr('qDate'), dateOptions(), parseDateAnswer, dateKey => next({ dateKey }), opts);
  if (d.time === undefined) return ask(tr('qTime'), [{ label: tr('noTime'), value: null }], parseTimeAnswer, time => next({ time }), opts);
  if (d.time?.ambiguous) return settleTime(d.time, time => next({ time }));
  if (d.priority === undefined) return ask(tr('qPrio'), prioOptions(), parsePrioAnswer, priority => next({ priority }), opts);
  if (d.categoryId === undefined) return ask(tr('qSubj'), subjOptions(), parseSubjAnswer, categoryId => next({ categoryId }), opts);
  return saveTask(d);
}

async function saveTask(d) {
  if (d.repeat) return saveRepeating(d);
  const { name, dateKey, priority } = d;
  const subj = (store.categories || []).find(x => x.id === d.categoryId);
  const fields = { name: name.slice(0, 120), dateKey, priority, categoryId: d.categoryId || null, startTime: d.time?.start || null, endTime: d.time?.end || null };
  const id = await store.api.createTask(fields);
  lastTaskId = id;
  lastAction = { undo: () => store.api.deleteTask(id) };
  const extra = [];
  if (priority !== 'medium') extra.push(tr('prio', { p: tr('prioNames')[priority] }));
  if (subj) extra.push(tr('subject', { s: subj.name }));
  say(tr('added', { name: esc(fields.name), when: esc(whenText(fields)), extra: extra.length ? '، ' + esc(extra.join('، ')) : '' }) + clashLine(clashesWith(fields, id)),
    undoBtns({ id, ...fields }));
}

function undoBtns(task) {
  return [
    { label: tr('undo'), run: () => doUndo() },
    { label: tr('show'), run: () => store.api.showDay(toISODate(task.dateKey)) },
  ];
}

async function doUndo() {
  if (!lastAction?.undo) return say(tr('cancelled'));
  const a = lastAction; lastAction = null;
  await a.undo();
  say(tr('undoneAction'));
}

function pickTask(q, opts, run) {
  const found = findTasks(q, opts);
  if (!found.length) return say(tr('notFound', { q: esc(q) }));
  if (found.length === 1) return run(remember(found[0]));
  say(tr('whichOne'), found.map(task => ({ label: `${task.name} · ${whenText(task)}`, run: async () => { await run(remember(task)); await drain(); } })));
}

function askDelete(task) {
  say(tr('confirmDel', { name: esc(task.name), when: esc(whenText(task)) }), [
    { label: '🗑️ ' + tr('yes'), danger: true, run: async () => { await store.api.deleteTask(task.id); lastAction = null; say(tr('deleted', { name: esc(task.name) })); } },
    { label: tr('no'), run: () => say(tr('cancelled')) },
  ]);
}

function listTasks(iso, pendingOnly) {
  let list = (store.tasks || []).filter(x => toISODate(x.dateKey) === iso);
  if (pendingOnly) list = list.filter(x => !x.done);
  list.sort((a, b) => (a.startTime || '99').localeCompare(b.startTime || '99'));
  const filter = pendingOnly ? tr('pendingOnly') : '';
  if (!list.length) return say(tr('listEmpty', { when: fmtDay(iso), filter }), [{ label: tr('show'), run: () => store.api.showDay(iso) }]);
  const rows = list.map(x => `<li>${x.done ? '✅' : '⬜'} ${x.startTime ? `<span class="ai-time">${fmtClock(x.startTime)}</span> ` : ''}${esc(x.name)}${catName(x.categoryId) ? ` <span class="ai-sub">· ${esc(catName(x.categoryId))}</span>` : ''}</li>`).join('');
  say(`${tr('listHead', { when: fmtDay(iso), n: list.length, filter })}<ul class="ai-list">${rows}</ul>`, [{ label: tr('show'), run: () => store.api.showDay(iso) }]);
}

function upcomingExams() {
  const today = todayISO();
  return (store.exams || []).filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
}
const examName = e => e.title || catName(e.subjectId) || '';
const daysText = iso => { const d = daysUntil(iso); return d === 0 ? tr('today') : d === 1 ? tr('tomorrow') : tr('daysLeft', { n: d }); };

function findExam(c) {
  const subj = parseSubject(c);
  const list = upcomingExams();
  if (subj) { const e = list.find(x => x.subjectId === subj.id || normText(x.title).includes(normText(subj.name))); if (e) return e; }
  const q = toks(c.rest());
  if (q.length) {
    const e = list.find(x => toks(examName(x)).some(w => q.some(v => w.startsWith(v) || v.startsWith(w))));
    if (e) return e;
  }
  return null;
}

async function examCommand(c) {
  const examWord = `(?:لل|ل|ب|ال)?امتحان(?:ات)?(?:ي)?|(?:ال)?اختبار|exams?|tests?|quiz|midterm|final`;
  if (c.has(V.del)) {
    c.take(V.del); c.take(examWord);
    const e = findExam(c);
    if (!e) return say(tr('examNone'));
    return say(m2('examDelQ', { name: esc(examName(e)), when: esc(fmtDay(e.date)) }), [
      { label: '🗑️ ' + tr('yes'), danger: true, run: async () => { await store.study.deleteExam(e.id); say(m2('examDeleted', { name: esc(examName(e)) })); } },
      { label: tr('no'), run: () => say(tr('cancelled')) },
    ]);
  }
  if (c.has(`اقرب|اول|الجاي|الجايه|next|nearest|closest|upcoming|soonest`) && !c.has(`${V.add}|${V.del}`)) {
    c.take(`اقرب|اول|الجاي|الجايه|next|nearest|closest|upcoming|soonest|امتي|امته|when|is|my|the`); c.take(examWord);
    const e = findExam(c);
    return e ? say(tr('examWhen', { name: esc(examName(e)), when: esc(fmtDay(e.date)), days: daysText(e.date) })) : nearestExam();
  }
  const have = `عندي|عندنا|ورايا|i\\shave|i\\u0027?ve\\sgot`;
  if (c.has(V.add) || (c.has(have) && parseDate(new Ctx(c.orig)))) {
    c.take(`${V.add}|${have}`); c.take(examWord);
    const date = parseDate(c);
    const time = parseTime(c);
    const subj = parseSubject(c);
    let title = clean(c.rest(), `${LEAD}|in|for|بتاع|بتاعة|ماده`, TRAIL);
    if (!title && subj) title = subj.name;
    return fillExam({
      title: title || undefined, date: date || undefined, time: time || undefined,
      subjectId: subj ? subj.id : hasSubjects() ? undefined : null,
    });
  }
  if (c.has(`امتى|امتي|when|ميعاد|معاد|فاضل\\sكام|كام\\sيوم|فاضل|how\\smany\\sdays|until|till`)) {
    c.take(`امتى|امتي|when|ميعاد|معاد|فاضل\\sكام|كام\\sيوم|فاضل|how\\smany\\sdays|until|till|is|the|على|علي`); c.take(examWord);
    const e = findExam(c) || upcomingExams()[0];
    if (!e) return say(tr('examNone'));
    return say(tr('examWhen', { name: esc(examName(e)), when: esc(fmtDay(e.date)), days: daysText(e.date) }));
  }
  const list = upcomingExams();
  if (!list.length) return say(tr('examNone'));
  say(`${tr('examList')}<ul class="ai-list">${list.slice(0, 8).map(e => `<li>📝 ${tr('examIn', { name: esc(examName(e)), when: esc(fmtDay(e.date)), days: daysText(e.date) })}</li>`).join('')}</ul>`);
}

function fillExam(d) {
  const next = patch => fillExam({ ...d, ...patch });
  if (!d.title) {
    if (!askOn()) return say(tr('examNeedName'));
    return ask(tr('qExamName'), [], text => {
      const sub = parseSubject(new Ctx(text));
      return clean(prep(text), LEAD, TRAIL) ? { title: clean(prep(text), LEAD, TRAIL), subjectId: sub ? sub.id : d.subjectId } : undefined;
    }, v => next(v));
  }
  if (!d.date) {
    if (!askOn()) return say(tr('examNeedDate'));
    return ask(tr('qExamDate'), dateOptions(), parseDateAnswer, date => next({ date }));
  }
  if (askOn()) {
    if (d.time === undefined) return ask(tr('qExamTime'), [{ label: tr('noTime'), value: null }], parseTimeAnswer, time => next({ time }));
    if (d.time?.ambiguous) return settleTime(d.time, time => next({ time }));
    if (d.subjectId === undefined) return ask(tr('qExamSubj'), subjOptions(), parseSubjAnswer, subjectId => next({ subjectId }));
  }
  return saveExam({ ...d, time: d.time || null, subjectId: d.subjectId ?? null });
}

async function saveExam({ title, date, time, subjectId }) {
  await store.study.addExam({ title, date, subjectId: subjectId || null, time: time?.start || null, notes: null });
  lastAction = null;
  say(tr('examAdded', { name: esc(title), when: esc(fmtDay(date) + (time ? ' ' + tr('at', { t: fmtClock(time.start) }) : '')) }),
    [{ label: '📋 ' + (L === 'ar' ? 'اعمل خطة مذاكرة' : 'Make a study plan'), run: () => makePlan(new Ctx(`plan ${title}`)) }]);
}

function makePlan(c) {
  c.take(`خطه|خطة|plan|نظملي|نظم|جدول|مذاكره|study|for|the|لل|ل|اعملي|اعمل|make|me|a`);
  c.take(`(?:لل|ل|ب|ال)?امتحان|exam`);
  // Optional overrides: "ساعتين كل يوم", "الساعة 8"
  const time = parseTime(c, { allowBare: true });
  const durR = c.take(`(?:(?<n>\\d{1,3})\\s?)?(?<u>ساعتين|ساعه|ساعات|دقيقه|دقايق|hours?|minutes?|mins?)`);
  let min;
  if (time?.end) { const [a, b] = [time.start, time.end].map(s => s.split(':').map(Number)).map(([h, m]) => h * 60 + m); min = b - a; }
  else if (durR) { const nv = durR.g.n ? +durR.g.n : 1; min = durR.g.u === 'ساعتين' ? 120 : /ساع|hour/.test(durR.g.u) ? nv * 60 : nv; }
  const exams = upcomingExams();
  const exam = findExam(c) || (exams.length === 1 || !askOn() ? exams[0] : null);
  if (!exams.length) return say(tr('planNeedExam'));
  return fillPlan({ exam: exam || undefined, min, time: time || undefined });
}

function fillPlan(d) {
  const next = patch => fillPlan({ ...d, ...patch });
  const defMin = settings.assistant?.planSessionMin || 60;
  const defTime = `${String(settings.assistant?.planStartHour ?? 18).padStart(2, '0')}:00`;
  if (!d.exam) {
    const opts = upcomingExams().slice(0, 8).map(e => ({ label: `${examName(e)} · ${fmtDay(e.date)}`, value: e }));
    return ask(tr('qPlanExam'), opts, text => findExam(new Ctx(text)) || undefined, exam => next({ exam }));
  }
  if (askOn() && !d.min) {
    const opts = [30, 45, 60, 90, 120].map(n => ({ label: (n === defMin ? '⭐ ' : '') + tr('minutesN', { n }), value: n }));
    return ask(tr('qPlanMin'), opts, text => {
      const c = new Ctx(text);
      const r = c.take(`(?:(?<n>\\d{1,3}(?:\\.\\d)?)\\s?)?(?<u>ساعتين|ساعه\\sونص|ساعه|ساعات|نص\\sساعه|دقيقه|دقايق|دقائق|د|hours?|h|minutes?|mins?|m)?`, { test: m => !!(m.groups.n || m.groups.u) });
      if (!r) return undefined;
      const nv = r.g.n ? parseFloat(r.g.n) : 1, u = r.g.u || '';
      const v = u === 'ساعتين' ? 120 : u === 'ساعه ونص' ? 90 : u === 'نص ساعه' ? 30 : /ساع|hour|^h$/.test(u) ? nv * 60 : nv;
      return v >= 10 && v <= 600 ? Math.round(v) : undefined;
    }, min => next({ min }));
  }
  if (askOn() && d.time === undefined) {
    const opts = ['16:00', '18:00', '20:00', '22:00'].map(t => ({ label: (t === defTime ? '⭐ ' : '') + fmtClock(t), value: { start: t, end: null } }));
    return ask(tr('qPlanTime'), opts, text => parseTime(new Ctx(text), { allowBare: 'number' }) || undefined, time => next({ time }));
  }
  if (d.time?.ambiguous) return settleTime(d.time, time => next({ time }));
  return planPreview(d.exam, d.min || defMin, d.time?.start || defTime);
}

function planPreview(exam, min, startTime) {
  const endMin = Math.min(startTime.split(':').reduce((h, m) => +h * 60 + +m) + min, 1439);
  const endTime = fmtHM(endMin);
  // One session a day from today (or tomorrow if the time has passed) until the day before the exam
  const now = new Date();
  let first = todayISO();
  const [sh, sm] = startTime.split(':').map(Number);
  if (now.getHours() * 60 + now.getMinutes() > sh * 60 + sm) first = addDays(first, 1);
  const days = [];
  for (let d = first; d < exam.date && days.length < 30; d = addDays(d, 1)) days.push(d);
  const name = examName(exam);
  if (!days.length) return say(tr('planTooLate', { name: esc(name) }));
  const sessions = days.map((d, i) => ({
    name: i === days.length - 1 && days.length > 1 ? tr('planReview', { name }) : tr('planSession', { name, i: i + 1, n: days.length }),
    dateKey: d, startTime, endTime, priority: daysUntil(d) >= 0 && daysUntil(exam.date) - daysUntil(d) <= 2 ? 'critical' : 'high',
    categoryId: exam.subjectId || null,
  }));
  const rows = sessions.map(s => `<li>${esc(fmtDay(s.dateKey))} — ${esc(s.name)}</li>`).join('');
  say(`${tr('planPreview', { name: esc(name), when: esc(fmtDay(exam.date)), n: sessions.length, min, time: fmtClock(startTime) })}<ul class="ai-list">${rows}</ul>`, [
    { label: tr('planAdd'), run: async () => {
      const ids = [];
      for (const s of sessions) ids.push(await store.api.createTask(s));
      lastAction = { undo: async () => { for (const id of ids) await store.api.deleteTask(id); } };
      say(tr('planAdded', { n: ids.length }), [{ label: tr('undo'), run: () => doUndo() }, { label: tr('show'), run: () => store.api.showDay(sessions[0].dateKey) }]);
    } },
    { label: tr('no'), run: () => say(tr('cancelled')) },
  ]);
}

// ══════════════════════════════════════════════════════
//  CHAT UI
// ══════════════════════════════════════════════════════
// The last message, when it was a yes/no question: typing "أيوه" or "no" works like its buttons
let yesNo = null;
const YES_LBL = /^(?:✅|🗑️)?\s*(?:yes|أيوه|اه|add them|ضيفهم|ضيفها)/i, NO_LBL = /^(?:no|لأ|لا)$/i;
const YES_TXT = /^(?:اه|ايوه|ايوا|اوك|اوكي|تمام|ماشي|اكيد|ياريت|يلا|موافق|yes|yeah|yep|y|ok|okay|sure|do it)$/, NO_TXT = /^(?:لا|لاء|لأ|بلاش|الغي|الغاء|خلاص لا|no|nope|n|cancel|never mind)$/;
function say(html, buttons = [], chips = false) {
  const yes = buttons.find(b => YES_LBL.test(b.label)), no = buttons.find(b => NO_LBL.test(b.label));
  const el = addMsg('bot', html, buttons, chips);
  yesNo = yes && no ? { yes, no, row: el.querySelector('.ai-actions') } : null;
  return el;
}
/** Run the yes or no of the question on screen if that's what was typed. */
async function answerYesNo(text) {
  const q = yesNo, n = normText(text).replace(/[.!?]+$/, '');
  if (!q) return false;
  const pick = YES_TXT.test(n) ? q.yes : NO_TXT.test(n) ? q.no : null;
  yesNo = null;
  if (!pick) return false;
  q.row?.querySelectorAll('button').forEach(b => { b.disabled = true; });
  await pick.run();
  return true;
}

function addMsg(who, html, buttons = [], chips = false) {
  const box = $('ai-messages');
  const el = document.createElement('div');
  el.className = `ai-msg ai-${who}`;
  el.innerHTML = `<div class="ai-bubble" dir="auto">${html}</div>`;
  // Suggestion chips no longer appear under replies (the bar under the input still has them)
  void chips;
  if (buttons.length) {
    const row = document.createElement('div');
    row.className = 'ai-actions';
    buttons.forEach(b => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-btn' + (b.danger ? ' danger' : '');
      btn.textContent = b.label;
      btn.addEventListener('click', async () => {
        row.querySelectorAll('button').forEach(x => { x.disabled = true; });
        try { await b.run(); } catch (e) { say(tr('error', { msg: esc(e.message) })); }
      });
      row.appendChild(btn);
    });
    el.appendChild(row);
  }
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
  return el;
}

function chipBtn(text) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ai-chip'; b.textContent = text;
  b.addEventListener('click', () => submit(text));
  return b;
}

// ── Attachments waiting to be sent with the next message ──
let pendingFiles = [];          // [{ name, blocks, thumb }]
let filesReading = 0;
let sendWhenRead = false;       // Send was pressed while a file was still being read
function renderPending() {
  const box = $('ai-files');
  box.classList.toggle('hidden', !pendingFiles.length && !filesReading);
  box.innerHTML = '';
  pendingFiles.forEach((f, i) => {
    const chip = document.createElement('div');
    chip.className = 'ai-file-chip';
    chip.innerHTML = (f.thumb ? `<img src="${f.thumb}" alt="">` : '<span class="ai-file-ico">📄</span>') + `<span class="ai-file-name" dir="auto">${esc(f.name)}</span>`;
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'ai-file-x'; x.textContent = '✕'; x.title = tr('fileRemove');
    x.addEventListener('click', () => { pendingFiles.splice(i, 1); renderPending(); });
    chip.appendChild(x);
    box.appendChild(chip);
  });
  if (filesReading) { const r = document.createElement('div'); r.className = 'ai-file-chip filesReading'; r.textContent = '⏳'; box.appendChild(r); }
}
async function addFiles(list) {
  if (!claudeReady()) { say(esc(tr('fileNeedsAi'))); return; }
  const mine = person;
  for (const file of list) {
    if (mine !== person) return;            // signed out meanwhile
    if (pendingFiles.length + filesReading >= MAX_FILES) { say(esc(tr('fileMax', { n: MAX_FILES }))); break; }
    filesReading++; renderPending();
    try {
      const blocks = await readAttachment(file);
      const img = blocks.find(b => b.kind === 'image');
      const thumb = img ? await smallPicture(img.url) : '';
      blocks.forEach(b => { delete b.url; });
      if (mine === person) pendingFiles.push({ name: file.name, blocks, thumb });
    } catch (e) {
      if (mine !== person) continue;
      const k = e instanceof FileError ? e.message : 'failed';
      say(esc(tr({ too_big: 'fileTooBig', type: 'fileType', old_doc: 'fileOldDoc' }[k] || 'fileFailed', { name: file.name, mb: MAX_FILE_MB })));
      if (!(e instanceof FileError)) console.error('attach', e);
    } finally { if (mine === person) { filesReading--; renderPending(); } }
  }
  if (sendWhenRead && !filesReading && mine === person) { sendWhenRead = false; sendBox(); }
}

let busy = false;
/** The box is as tall as what's written in it (up to the CSS limit). */
function fitInput() {
  const i = $('ai-input');
  i.style.height = 'auto';
  if (i.value) i.style.height = i.scrollHeight + i.offsetHeight - i.clientHeight + 'px';
}
function setInput(v) { $('ai-input').value = v; fitInput(); }
// ── "/" menu: Create skill + your saved skills ─────────
let slashSel = 0, slashItems = [];
function slashClose() { $('ai-slash').classList.add('hidden'); slashItems = []; }
function slashRender() {
  const v = $('ai-input').value;
  if (!v.startsWith('/')) return slashClose();
  const q = v.slice(1).trim().toLowerCase();
  const all = [{ kind: 'create', name: 'create-skill', title: tr('slashCreate'), sub: tr('slashCreateSub') },
    ...getSkills().map(k => ({ kind: 'skill', name: k.name, title: '/' + k.name, sub: k.steps.split('\n')[0], k }))];
  slashItems = all.filter(it => !q || it.name.toLowerCase().includes(q) || it.title.toLowerCase().includes(q) || (it.kind === 'create' && 'create skill'.includes(q)));
  if (!slashItems.length) { $('ai-slash').innerHTML = `<div class="ai-slash-empty">${esc(tr('slashNone'))}</div>`; $('ai-slash').classList.remove('hidden'); return; }
  slashSel = Math.min(slashSel, slashItems.length - 1);
  $('ai-slash').innerHTML = slashItems.map((it, i) => `<div class="ai-slash-item${i === slashSel ? ' sel' : ''}" data-i="${i}" role="option">
    <span class="ai-slash-ic">${it.kind === 'create' ? '✨' : '⚡'}</span>
    <span class="ai-slash-txt"><b>${esc(it.kind === 'create' ? '/' + 'create skill' : it.title)}</b><small>${esc(it.kind === 'create' ? it.sub : it.sub)}</small></span>
    ${it.kind === 'skill' ? `<button type="button" class="ai-slash-edit" data-edit="${i}" title="${esc(tr('skEdit'))}">✏️</button>` : ''}
  </div>`).join('');
  $('ai-slash').classList.remove('hidden');
}
function slashPick(i) {
  const it = slashItems[i]; if (!it) return;
  setInput(''); slashClose();
  if (it.kind === 'create') return skillForm();
  if (!claudeReady()) { say(esc(tr('skNeedAi'))); return; }
  submit(it.k.triggers[0] || it.k.name);
}
function skillForm(k) {
  closeSkillForm();
  const box = document.createElement('div');
  box.id = 'ai-skill-form'; box.className = 'ai-skill-form';
  box.innerHTML = `<form>
    <h3>${esc(tr(k ? 'skEditTitle' : 'skTitle'))}</h3>
    <p class="ai-sk-intro">${tr('skIntro')}</p>
    <label>${esc(tr('skName'))}<input name="name" maxlength="60" placeholder="${esc(tr('skNamePh'))}" value="${esc(k?.name || '')}"></label>
    <label>${esc(tr('skTrig'))}<input name="triggers" maxlength="300" placeholder="${esc(tr('skTrigPh'))}" value="${esc((k?.triggers || []).join('، '))}"></label>
    <label>${esc(tr('skSteps'))}<textarea name="steps" rows="6" maxlength="1500" placeholder="${esc(tr('skStepsPh'))}">${esc(k?.steps || '')}</textarea></label>
    <div class="ai-sk-err"></div>
    <div class="ai-sk-btns">
      ${k ? `<button type="button" class="btn btn-outline ai-sk-del">${esc(tr('skDelete'))}</button>` : ''}
      <span style="flex:1"></span>
      <button type="button" class="btn btn-outline ai-sk-cancel">${esc(tr('skCancel'))}</button>
      <button type="submit" class="btn btn-primary">${esc(tr('skSave'))}</button>
    </div></form>`;
  $('ai-panel').appendChild(box);
  const f = box.querySelector('form');
  f.name.focus();
  box.querySelector('.ai-sk-cancel').onclick = closeSkillForm;
  box.querySelector('.ai-sk-del')?.addEventListener('click', async () => {
    if (!confirm(tr('skConfirmDel', { name: k.name }))) return;
    try { await dropSkill(k.name); } catch (x) { box.querySelector('.ai-sk-err').textContent = tr('skFail'); return; }
    closeSkillForm(); say(tr('skDeleted', { name: esc(k.name) }));
  });
  f.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeSkillForm(); } });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const name = f.name.value.trim(), steps = f.steps.value.trim();
    const triggers = f.triggers.value.split(/[,،\n]/).map(x => x.trim()).filter(Boolean);
    const err = box.querySelector('.ai-sk-err');
    if (!name || !steps) { err.textContent = tr('skNeed'); return; }
    try { await putSkill({ name, triggers: triggers.length ? triggers : [name], steps }, k?.name); }
    catch (x) { err.textContent = tr(x.message === 'full' ? 'skFull' : 'skFail'); return; }
    closeSkillForm(); say(tr('skSaved', { name: esc(name) }));
  });
}
function closeSkillForm() { $('ai-skill-form')?.remove(); }
function slashWire() {
  const inp = $('ai-input');
  inp.addEventListener('input', () => { fitInput(); slashSel = 0; slashRender(); });
  // Enter sends, Shift+Enter starts a new line
  inp.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    if (!busy) sendBox();                       // never "Stop" by accident
  });
  inp.addEventListener('keydown', e => {
    if ($('ai-slash').classList.contains('hidden') || !slashItems.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); slashSel = (slashSel + 1) % slashItems.length; slashRender(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); slashSel = (slashSel - 1 + slashItems.length) % slashItems.length; slashRender(); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); slashPick(slashSel); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setInput(''); slashClose(); }
  }, true);
  $('ai-slash').addEventListener('mousedown', e => e.preventDefault());
  $('ai-slash').addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]');
    if (ed) { const it = slashItems[+ed.dataset.edit]; setInput(''); slashClose(); skillForm(it.k); return; }
    const row = e.target.closest('.ai-slash-item'); if (row) slashPick(+row.dataset.i);
  });
  inp.addEventListener('blur', () => setTimeout(slashClose, 150));
}

// ── Chat history (on this device) ──────────────────────
let chatId = null, chatTitle = '';
let person = 0;                 // goes up at sign-out, so nothing unfinished lands in the next person's chat
const uidNow = () => store.user?.uid || '';
function saveNow() {
  if (!chatId || !uidNow() || busy) return;     // a half-written answer is saved when it's finished
  const box = $('ai-messages');
  if (box.querySelectorAll('.ai-me').length === 0) return;     // nothing said yet
  saveChat(uidNow(), { id: chatId, title: chatTitle || tr('newChat'), html: snapshotHtml(box), state: claudeReady() ? getChatState() : null });
}
/** Leave the chat on screen: stop an answer being written, wait for it to end, save. */
async function leaveChat() {
  if (busy) { stopClaude(); await idle; }
  stopMic();
  saveNow();
  lastAction = null; question = null; queue = []; lastTaskId = null; endGame();
}
async function newChat() {
  const mine = person;
  await leaveChat();
  if (mine !== person) return;
  chatId = null; chatTitle = '';
  resetClaude(); greet();
}
async function openChat(c) {
  closeHistory();
  if (c.id === chatId) return;                 // already on screen
  const mine = person;
  await leaveChat();
  if (mine !== person) return;
  chatId = c.id; chatTitle = c.title;
  if (c.state) setChatState(c.state); else resetClaude();
  const box = $('ai-messages');
  greetedIn = '';
  box.innerHTML = c.html || '';
  box.scrollTop = box.scrollHeight;
  showMath(box);
}
/** LaTeX in a reply → real math (the library loads the first time it's needed). */
async function showMath(el) {
  if (!el.querySelector('.ai-math')) return;
  try { await renderMath(el); } catch (e) { return; }           // no internet: the LaTeX stays as text
  const box = $('ai-messages');
  if (box.lastElementChild === el) box.scrollTop = box.scrollHeight;
}
function closeHistory() { $('ai-hist')?.remove(); }
function showHistory() {
  if ($('ai-hist')) return closeHistory();
  saveNow();
  const list = loadChats(uidNow());
  const fmt = ts => new Date(ts).toLocaleString(L === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const box = document.createElement('div');
  box.id = 'ai-hist'; box.className = 'ai-hist';
  box.innerHTML = `<div class="ai-hist-head"><b>${esc(tr('histTitle'))}</b><button type="button" class="ai-icon-btn ai-hist-x">✕</button></div>
    <button type="button" class="btn btn-primary ai-hist-new">${esc(tr('histNew'))}</button>
    <div class="ai-hist-list">${list.length ? list.map(c => `<div tabindex="0" role="button" class="ai-hist-item${c.id === chatId ? ' cur' : ''}" data-id="${esc(c.id)}">
      <div class="ai-hist-txt"><span dir="auto">${esc(c.title)}</span><small>${esc(fmt(c.at))}</small></div>
      <button type="button" class="ai-hist-del" title="${esc(tr('histDel'))}">🗑️</button></div>`).join('') : `<p class="ai-hist-empty">${esc(tr('histEmpty'))}</p>`}</div>
    <small class="ai-hist-note">${esc(tr('histNote'))}</small>`;
  $('ai-panel').appendChild(box);
  box.querySelector('.ai-hist-x').onclick = closeHistory;
  box.querySelector('.ai-hist-new').onclick = () => { closeHistory(); newChat(); };
  box.querySelectorAll('.ai-hist-item').forEach(row => {
    const c = list.find(x => x.id === row.dataset.id);
    row.addEventListener('click', e => {
      if (e.target.closest('.ai-hist-del')) {
        if (!confirm(tr('histDelAsk'))) return;
        deleteChat(uidNow(), c.id);
        const open = c.id === chatId;
        if (open) { chatId = null; chatTitle = ''; }        // before anything can save it again
        closeHistory();
        (open ? newChat() : Promise.resolve()).then(showHistory);
        return;
      }
      openChat(c);
    });
  });
}

// ── Voice ─────────────────────────────────────────────
let micLang = (() => { try { return localStorage.getItem('wq_mic_lang2') || ''; } catch (e) { return ''; } })();
function micLangNow() { return micLang || 'ar'; }     // Arabic by default; the ع / EN button switches
function paintMic() {
  const mic = $('ai-mic'), writing = isWriting();
  if (!isListening() && !writing) $('ai-form').classList.remove('is-catching');
  $('ai-mic-lang').textContent = micLangNow() === 'ar' ? 'ع' : 'EN';
  mic.classList.toggle('is-on', isListening());
  mic.classList.toggle('is-writing', writing);
  mic.textContent = writing ? '✍️' : '🎤';
  mic.setAttribute('aria-pressed', String(isListening()));
  $('ai-input').placeholder = writing ? tr('micWriting') : isListening() ? tr('listening') : tr('ph');
}
let micSession = 0;
let sendWhenHeard = false;          // Send was pressed while the last words are still being written
/** Put more words after what's already in the box. */
function addToInput(t) {
  const inp = $('ai-input'), now = inp.value.replace(/\s+$/, '');
  setInput(now ? now + ' ' + t : t);
  inp.scrollTop = inp.scrollHeight;
}
function toggleMic() {
  if (isListening()) { stopListening(); paintMic(); return; }
  if (isWriting()) return;                                    // the last words are on their way
  if (!canListen) { say(esc(tr('micNo'))); return; }
  const inp = $('ai-input'), before = inp.value;
  const session = ++micSession;
  const mine = fn => (...a) => { if (session === micSession) fn(...a); };
  listen(micLangNow(), {
    write: claudeReady() ? transcribe : null,
    warm: warmVoice,
    onBusy: mine(yes => $('ai-form').classList.toggle('is-catching', yes)),
    onStart: mine(paintMic),
    onState: mine(paintMic),
    onLevel: mine(v => $('ai-mic').style.setProperty('--loud', v.toFixed(2))),
    onText: mine(t => { setInput((before ? before + ' ' : '') + t); inp.scrollTop = inp.scrollHeight; }),
    onPiece: mine(addToInput),
    onEnd: mine(() => {
      paintMic();
      if (sendWhenHeard) { sendWhenHeard = false; sendBox(); return; }
      if (inp.value && canHover()) inp.focus();               // just writes it; you press Send yourself
    }),
    onError: mine((code, info = {}) => { sendWhenHeard = false; paintMic(); micProblem(code, info); }),
  });
  paintMic();
}
/** Say what went wrong in words the user can act on. */
function micProblem(code, { error, retry } = {}) {
  if (code === 'write') {
    const again = retry && { label: tr('aiRetry'), run: async () => {
      try { const t = await retry(); if (t) addToInput(t); } catch (e) { micProblem('write', { error: e, retry }); }
    } };
    say(esc(tr('micWrite', { why: whyText(error, L) })), again ? [again] : []);
    return;
  }
  const known = { unsupported: 'micNo', 'needs-ai': 'micNeedsAi', 'not-allowed': IOS ? 'micDeniedIos' : 'micDenied', 'service-not-allowed': 'micDenied',
    'no-mic': 'micNone', 'audio-capture': 'micNone', 'mic-busy': 'micBusy', silent: 'micSilent', nothing: 'micNothing' }[code];
  say(esc(known ? tr(known) : tr('micErr', { e: code })));
}

/** Mic off, and nothing it still hears goes into the box. */
function stopMic() { micSession++; sendWhenHeard = false; cancelListening(); paintMic(); }

// Worth trying again by itself: the AI was busy, slow or out of reach for a moment
const transient = e => e?.kind !== 'rate' && (['timeout', 'network', 'busy', 'overloaded', 'rate_limit'].includes(e?.kind)
  || [429, 500, 502, 503, 504].includes(+e?.status) || /high demand|overloaded|unavailable|try again|took too long|timeout/i.test(e?.message || ''));
const AUTO_RETRY_MS = 60_000;      // after this long, show the button instead of trying again by itself
function setSending(on) {
  const b = $('ai-send'); if (!b) return;
  b.classList.toggle('is-stop', on);
  b.textContent = on ? '⏹' : '➤';
  b.title = tr(on ? 'aiStop' : 'send');
  b.setAttribute('aria-label', b.title);
}
/** Send what's written in the box. */
function sendBox() {
  if (busy) return;
  if (filesReading) { sendWhenRead = true; return; }        // goes out as soon as the file is read
  if (voiceWaits()) { sendWhenHeard = true; stopListening(); paintMic(); return; }      // …or as soon as the last words are written
  stopMic();
  const v = $('ai-input').value.trim();
  if (/^\/(create[\s-]?skill|skill)$/i.test(v)) { setInput(''); slashClose(); skillForm(); return; }
  const skill = v.startsWith('/') ? getSkills().find(k => k.name === v.slice(1).trim()) : null;
  if (!v && !pendingFiles.length) return;
  setInput('');
  submit(skill ? skill.triggers[0] : v, pendingFiles.splice(0));
}

// Is this a command of its own, not an answer to the question on screen?
const COMMAND_WORDS = () => `${V.add}|${V.del}|${V.done}|${V.move}|${V.undoneV}|${V.list}|${V.help}|${V.undo}|خطه|plan|امتحان|امتحاناتي|امتحانات|exams?|تايمر|(?:ال)?تايمر|timer|session|جلسه|سجل|log|بريك|break|وقف|كمل|شغل|ابدا|start|stop|pause|resume|افتح|open|ثيم|(?:ال)?ثيم|theme|نكته|joke|لغز|riddle|quiz|coin|معلومه|fact|random|العب|نلعب|play|كفايه|enough|انسي|forget|ليفلي|streak|هدفي|goal`;
const looksLikeCommand = text => !isSkip(text) && !/^(?:مش|لا)(?:\s|$)/.test(normText(text)) && new Ctx(text).has(COMMAND_WORDS());
function startsNewCommand(text) {
  if (isSkip(text)) return false;
  const words = normText(text).split(/\s+/);
  return words.length > 3 && new Ctx(words[0]).has(`${V.add}|${V.del}|${V.done}|${V.move}|${V.undoneV}|شغل|وقف|كمل|start|stop|pause|resume|log|سجل|open|افتح`);
}

let idle = Promise.resolve();         // settles when the answer being written has fully ended
async function submit(text, files = []) {
  text = (text || '').trim();
  if (busy || (!text && !files.length)) { pendingFiles.push(...files); return; }
  busy = true;
  let free;
  idle = new Promise(r => { free = r; });
  const mine = person;                // whose chat this is
  const here = () => mine === person;
  setSending(true);
  if (!chatId) { chatId = 'c' + Date.now().toString(36); chatTitle = (text || files.map(f => f.name).join(', ') || tr('newChat')).replace(/\s+/g, ' ').slice(0, 60); }
  renderPending();
  const shown = text;
  text = franco(text) || text;      // "3amel eh" → "عامل ايه"
  // Reply in the language the user wrote in; "50" or "👍" keeps the language we were talking in
  L = /[؀-ۿ]/.test(text) ? 'ar' : /[a-z]/i.test(text) ? 'en' : L;
  const sentMsg = addMsg('me', (files.length ? `<div class="ai-msg-files">${files.map(f => f.thumb ? `<img src="${f.thumb}" alt="${esc(f.name)}">` : `<span class="ai-msg-file">📄 ${esc(f.name)}</span>`).join('')}</div>` : '') + esc(shown));
  renderChips();
  try {
    // Claude answers when it's switched on; this helper is the fallback
    if (claudeReady()) {
      question = null; queue = [];
      const blocks = files.flatMap(f => f.blocks);
      const ui = claudeUi(here), began = Date.now();
      let res = await claudeTurn(shown, ui, blocks);
      // Busy / slow / network hiccup: wait a little and try again by itself, twice
      for (let i = 0; !res.ok && i < 2 && transient(res.error) && !wasStopped() && here() && Date.now() - began < AUTO_RETRY_MS; i++) {
        const stop = ui.typing();
        await pauseTurn(2500 + i * 3500);
        stop();
        if (!here()) return;
        if (wasStopped()) { say(esc(claudeText(L, 'stopped'))); return; }
        res = await claudeTurn(shown, ui, blocks);
      }
      if (res.ok || !here()) return;
      // Don't hand over to the basic assistant (it can't read files or follow the chat): offer a retry instead
      console.warn('AI failed:', res.error);
      const why = transient(res.error) ? tr('aiBusy') : tr('aiFailed', { why: whyText(res.error, L) });
      // Trying again replaces this failed message instead of writing it twice
      const failed = say(esc(why), [{ label: tr('aiRetry'), run: () => { if (busy) return; sentMsg.remove(); failed.remove(); submit(shown, files); } }]);
      return;
    }
    if (await answerYesNo(text)) return;
    // Answering a question I asked?
    if (question) {
      const q = question;
      // "add gym tomorrow at 7 high priority" is a new command even though it has a priority in it
      const v = !q.free && startsNewCommand(text) ? undefined : q.parse(text);
      if (v !== undefined) { if (question === q) question = null; await q.answer(v); await drain(); return; }
      // Not an answer: if it looks like something else, drop the question; otherwise ask again
      if (!looksLikeCommand(text) && !detectMood(text)) { say(tr('didntGet')); return; }
      question = null; queue = [];
    }
    // A game in progress takes its answers ("حجر", "50", "أكبر")
    if (gameTurn(normText(text))) return;
    // Teaching me a phrase ("لما أقول X يعني Y"), or what I learned
    if (teachRoute(prep(text), normText(text))) return;
    // A phrase the user taught me stands for a command
    const taught = aliasOf(normText(text));
    if (taught) text = taught;
    // Several commands in one message run one after another (waiting for answers in between)
    const segs = splitCommands(text);
    curInput = segs.length === 1 ? text : null;
    queue = segs.slice(1);
    await handle(segs[0]);
    await drain();
  }
  catch (e) { console.error(e); if (here()) say(tr('error', { msg: esc(e.message) })); }
  finally {
    if (here()) {
      busy = false; setSending(false);
      // Back to the box, unless the user is doing something else on the page (or it's a phone: the keyboard would cover the answer)
      const at = document.activeElement;
      if (canHover() && !$('ai-panel').classList.contains('hidden') && (!at || at === document.body || $('ai-panel').contains(at))) $('ai-input').focus();
      try { saveNow(); } catch (e) { console.warn('history', e); }
    }
    free();
  }
}
const canHover = () => window.matchMedia('(hover: hover)').matches;

// What Claude's turn needs from the chat UI
// `here` tells whether the person who asked is still signed in
function claudeUi(here = () => true) {
  return {
    lang: L,
    typing() {
      if (!here()) return () => {};
      const el = addMsg('bot', '<span class="ai-dots" aria-label="…"><i></i><i></i><i></i></span>');
      return () => el.remove();
    },
    reply(html, buttons = []) {
      if (!here()) return;
      const el = say(html, buttons.map(b => ({ ...b, run: async () => { const msg = await b.run(); if (msg) say(esc(msg)); } })));
      showMath(el);
    },
  };
}

function paintTitle() {
  const nm = String(settings.assistant?.name || '').trim();
  $('ai-title').textContent = claudeReady() ? (nm ? `✨ AI · ${nm}` : '✨ AI') : '🤖 ' + tr('title');
}
document.addEventListener('wq:ai-name', () => paintTitle());
function applyUiText() {
  L = getLang() === 'ar' ? 'ar' : 'en';
  paintTitle();
  const name = (id, k) => { $(id).title = tr(k); $(id).setAttribute('aria-label', tr(k)); };
  name('ai-clear', 'newChat'); name('ai-history', 'hist'); name('ai-close', 'close'); name('ai-fab', 'title');
  name('ai-attach', 'attach'); name('ai-mic', 'mic'); name('ai-mic-lang', 'micLang');
  setSending(busy);
  paintMic();
  renderChips();
  // Nothing said yet: the hello follows the new language
  if (greetedIn && greetedIn !== L && !$('ai-messages').querySelector('.ai-me')) greet();
}

function renderChips() {
  const chips = $('ai-chips');
  if (chips.dataset.lang === L) return;
  chips.dataset.lang = L;
  chips.innerHTML = '';
  TX[L].chips.forEach(ch => chips.appendChild(chipBtn(ch)));
}

let greetedIn = '';                 // language of the hello on screen
function greet() {
  $('ai-messages').innerHTML = '';
  L = greetedIn = getLang() === 'ar' ? 'ar' : 'en';
  const first = (store.profile?.displayName || store.user?.displayName || '').split(' ')[0] || (L === 'ar' ? 'بطل' : 'there');
  if (claudeReady()) return say(esc(claudeText(L, 'hello', { name: first })));
  say(tr('hello', { name: esc(first) }));
}

export function openAssistant() {
  $('ai-panel').classList.remove('hidden');
  $('ai-fab').classList.add('hidden');
  if (!$('ai-messages').children.length) greet();
  fitInput();
  if (canHover()) setTimeout(() => $('ai-input').focus(), 50);       // on a phone the keyboard would cover half the chat
}
function closeAssistant() {
  stopMic();
  $('ai-panel').classList.add('hidden');
  applyVisibility();
}
function applyVisibility() {
  const on = settings.assistant?.enabled !== false && !!store.user;
  $('ai-fab').classList.toggle('hidden', !on || !$('ai-panel').classList.contains('hidden'));
  if (!on) $('ai-panel').classList.add('hidden');
}

export function initAssistant() {
  kbInit({ normText, near });
  funInit({
    lang: () => L, say, tr, esc, norm: normText, name: firstName,
    run: text => submit(text),
    nudge: funNudge,
    clearQuestion: () => { question = null; },
    looksLikeCmd: n => new Ctx(n).has(FUN_CMD()),
    choose: smartChoice,
    startTimer: () => KBX.startTimer(),
    addTask: text => addTask(new Ctx(text)),
    saveTask,
    fmtMinutes, fmtClock,
    alert: (html, btns) => {
      if (settings.assistant?.enabled === false || !store.user) return;
      openAssistant();
      say(html, btns);
    },
  });
  applyUiText();
  $('ai-fab').addEventListener('click', openAssistant);
  $('ai-close').addEventListener('click', closeAssistant);
  $('ai-clear').addEventListener('click', newChat);
  $('ai-history').addEventListener('click', showHistory);
  $('ai-mic').addEventListener('click', toggleMic);
  $('ai-mic-lang').addEventListener('click', () => { micLang = micLangNow() === 'ar' ? 'en' : 'ar'; try { localStorage.setItem('wq_mic_lang2', micLang); } catch (e) {} voiceLang(micLang); paintMic(); $('ai-input').placeholder = micLang === 'ar' ? '🎤 عربي' : '🎤 English'; setTimeout(paintMic, 1500); });
  paintMic();
  $('ai-form').addEventListener('submit', e => {
    e.preventDefault();
    if (busy) { stopClaude(); return; }      // the button is ⏹ Stop while the AI is answering
    sendBox();
  });
  slashWire();
  $('ai-file').accept = FILE_ACCEPT;
  $('ai-attach').addEventListener('click', () => { if (!claudeReady()) { say(esc(tr('fileNeedsAi'))); return; } $('ai-file').click(); });
  $('ai-file').addEventListener('change', e => { const l = [...e.target.files]; e.target.value = ''; addFiles(l); });
  // Paste a screenshot straight into the chat, or drop files on it
  $('ai-input').addEventListener('paste', e => {
    const fl = [...(e.clipboardData?.files || [])];
    if (fl.length) { e.preventDefault(); addFiles(fl); }
  });
  $('ai-panel').addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); $('ai-panel').classList.add('drag-over'); } });
  $('ai-panel').addEventListener('dragleave', e => { if (!$('ai-panel').contains(e.relatedTarget)) $('ai-panel').classList.remove('drag-over'); });
  $('ai-panel').addEventListener('drop', e => { $('ai-panel').classList.remove('drag-over'); const fl = [...(e.dataTransfer?.files || [])]; if (fl.length) { e.preventDefault(); addFiles(fl); } });
  $('ai-input').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeAssistant(); } });
  on('settings', () => { applyUiText(); applyVisibility(); });
  applyVisibility();
}
export function startAssistant() { applyVisibility(); loadReminders(); }
export function stopAssistant() {
  // An answer still being written belongs to the person who just left: cancel it and forget it
  person++;
  stopClaude();
  busy = false; setSending(false); sendWhenRead = false;
  chatId = null; chatTitle = '';
  pendingFiles = []; filesReading = 0; renderPending();
  stopMic(); closeHistory(); closeSkillForm(); slashClose();
  setInput('');
  lastAction = null; pending = null; question = null; queue = []; lastTaskId = null; curInput = null;
  stopReminders(); endGame();
  resetClaude();
  $('ai-messages').innerHTML = ''; greetedIn = '';
  $('ai-panel').classList.add('hidden');
  $('ai-fab').classList.add('hidden');
}

// For tests
export const _test = { parseDate, parseTime, parsePriority, Ctx, clean, findTasks, handle, LEAD, TRAIL, splitCommands, fixTypos, expandPronouns, kbFind, chatMatch, parseRepeat };
