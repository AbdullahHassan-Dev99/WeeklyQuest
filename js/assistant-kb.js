// ═══════════════════════════════════════════════════════
//  Assistant knowledge: answers to "how do I…?" / "what is…?"
//  questions about WeeklyQuest itself. Everything is local:
//  each topic has keywords (Arabic + English) and an answer
//  that can read the user's real numbers and offer buttons.
// ═══════════════════════════════════════════════════════
import { store } from './store.js';
import { arCount, clock } from './i18n.js';
const B = (n, word) => '<b>' + arCount(+n || 0, word, false, '</b>');        // "<b>5</b> أيام"
const E = (n, word) => `<b>${n}</b> ${word}${+n === 1 ? '' : 's'}`;            // "<b>5</b> days"
import { settings, calcLevel, levelsList } from './settings.js';
import { computeStreak } from './study.js';

const $ = id => document.getElementById(id);
let lastJoke = -1;
const click = id => () => $(id)?.click();
const goTab = tab => () => document.querySelector(`.tab-btn[data-tab="${tab}"]`)?.click();
function openSettings() {
  $('user-avatar-btn')?.click();
  setTimeout(() => $('settings-btn')?.click(), 60);
}
function openAddTask() {
  goTab('schedule')();
  setTimeout(() => $('open-add-task')?.click(), 60);
}

/**
 * Each topic: k = keywords ("word" or "two words", optional ":weight"),
 * a(L, x) = { ar|en answer html } built when asked, b(L, x) = buttons.
 * x gives the assistant's own actions (say, whatNow, startTimer, plan, help).
 */
const TOPICS = [
  {
    id: 'start',
    k: 'ابدا:2, ابدأ:2, ابتدي:2, بدايه:2, البدايه:2, اول خطوه:3, استخدم:2, استعمل:2, الموقع:1, الابلكيشن:1, البرنامج:1, شغال ازاي:3, بيشتغل ازاي:3, اعمل ايه فيه:2, start:2, begin:2, get started:3, getting started:3, use this:2, use the app:3, how does it work:3, how it works:3, first step:3, new here:3',
    a: L => L === 'ar'
      ? `<b>تبدأ كده في 4 خطوات:</b><ol>
<li>📚 <b>ضيف موادك</b>: قولي <i>ضيف مادة فيزيا</i>، أو من زرار <b>المواد</b> في "مهامي".</li>
<li>📝 <b>ضيف مهامك</b>: دوس <b>+ مهمة جديدة</b> في "مهامي"، أو قولي <i>ضيف مذاكرة فيزيا بكرة الساعة 5</i>.</li>
<li>⏱️ <b>ذاكر بالتايمر</b>: قولي <i>شغل التايمر</i> وركز 25 دقيقة.</li>
<li>✅ <b>خلّص المهام</b>: كل مهمة بتخلصها بتديك XP وبترفع ليفلك 🔥</li></ol>
ولو مش عارف تعمل إيه في أي وقت، اسألني <b>أعمل إيه دلوقتي؟</b>`
      : `<b>Getting started in 4 steps:</b><ol>
<li>📚 <b>Add your subjects</b>: say <i>add subject physics</i>, or press <b>Subjects</b> in "My Tasks".</li>
<li>📝 <b>Add tasks</b>: press <b>+ Add Quest</b> in "My Tasks", or say <i>add study physics tomorrow at 5</i>.</li>
<li>⏱️ <b>Study with the timer</b>: say <i>start timer</i> and focus for 25 minutes.</li>
<li>✅ <b>Finish tasks</b>: each one gives you XP and levels you up 🔥</li></ol>
Whenever you're unsure, ask me <b>what should I do now?</b>`,
    b: (L, x) => [
      { label: L === 'ar' ? '➕ ضيف أول مهمة' : '➕ Add a task', run: openAddTask },
      { label: L === 'ar' ? '📖 افتح الدليل' : '📖 Open the guide', run: click('guide-btn') },
      { label: L === 'ar' ? '🎯 أعمل إيه دلوقتي؟' : '🎯 What now?', run: x.whatNow },
    ],
  },
  {
    id: 'addTask',
    k: 'اضيف:2, اضف:2, ضيف:2, اعمل مهمه:3, مهمه جديده:3, مهمه:1, تاسك:1, اكتب مهمه:3, add:2, create:2, new task:3, task:1, make a task:3',
    need: 'اضيف|اضف|ضيف|اعمل|جديده|حط|add|create|new|make',
    a: L => L === 'ar'
      ? 'عشان تضيف مهمة: دوس <b>+ مهمة جديدة</b> في "مهامي" واكتب الاسم واليوم والساعة والأولوية. أو ببساطة قولي هنا: <i>ضيف مذاكرة فيزيا بكرة من 5 لـ 7 أولوية عالية</i>، ولو نسيت حاجة هسألك عليها.'
      : 'To add a task: press <b>+ Add Quest</b> in "My Tasks" and fill in the name, day, time and priority. Or just tell me: <i>add study physics tomorrow from 5 to 7 high priority</i>, and I\'ll ask about anything missing.',
    b: L => [{ label: L === 'ar' ? '➕ افتح إضافة مهمة' : '➕ Open add task', run: openAddTask }],
  },
  {
    id: 'editTask',
    k: 'اعدل:2, عدل:2, تعديل:2, اغير:2, غير:1, اغير ميعاد:3, انقل:2, اجل:2, تاجيل:2, edit:2, change:2, reschedule:2, move:2, postpone:2',
    need: 'اعدل|عدل|تعديل|اغير|غير|انقل|اجل|تاجيل|edit|change|reschedule|move|postpone',
    a: L => L === 'ar'
      ? 'تعدّل مهمة: دوس عليها (أو على ✏️) في "مهامي"، وغيّر اللي إنت عايزه واحفظ. أو قولي: <i>أجل الجيم للسبت الساعة 8</i>، أو <i>خلي الجيم أولوية حرجة</i>.'
      : 'To edit a task: tap it (or ✏️) in "My Tasks", change what you want and save. Or tell me: <i>move gym to Saturday at 8</i> or <i>make gym critical</i>.',
  },
  {
    id: 'deleteTask',
    k: 'امسح:2, احذف:2, مسح:2, حذف:2, اشيل:2, delete:2, remove:2',
    need: 'امسح|احذف|مسح|حذف|اشيل|شيل|delete|remove',
    a: L => L === 'ar'
      ? 'تمسح مهمة: دوس 🗑️ جنبها في "مهامي"، أو قولي <i>امسح الجيم</i> وأنا هسألك أتأكد الأول. ولو مسحت حاجة بالغلط من هنا قولي <b>تراجع</b>.'
      : 'To delete a task: press 🗑️ next to it in "My Tasks", or tell me <i>delete gym</i> and I\'ll confirm first.',
  },
  {
    id: 'doneTask',
    k: 'اخلص:2, اعلم:2, اعلم عليها:3, خلصت:1, تتعلم:1, صح:1, check:1, complete:2, mark:2, finish:2, done:1, tick:2',
    need: 'اخلص|اعلم|علم|خلص|صح|complete|mark|finish|done|tick|check',
    a: L => L === 'ar'
      ? 'لما تخلّص مهمة دوس على المربع ⬜ جنبها في "مهامي" فيبقى ✅ وتاخد XP. أو قولي <i>خلصت الجيم</i>.'
      : 'When you finish a task, tick its box ⬜ in "My Tasks" to get XP. Or tell me <i>done gym</i>.',
  },
  {
    id: 'xp',
    k: 'xp:3, اكس بي:3, نقط:2, نقاط:2, النقط:2, بكسب:1, اكسب:1, points:2, earn:1, نجوم:2, نجمه:2, stars:2, star:2, مكافات:2, rewards:2',
    a: L => {
      const x = settings.xp, st = settings.stars;
      return L === 'ar'
        ? `الـ <b>XP</b> هي النقط اللي بتاخدها لما تخلّص مهمة، وعلى حسب أولويتها: منخفضة <b>${x.low}</b>، متوسطة <b>${x.medium}</b>، عالية <b>${x.high}</b>، حرجة <b>${x.critical}</b>. وكل جلسة تركيز كاملة بالتايمر بتديك <b>${settings.pomodoro.xpPerSession}</b>.<br>وكل يوم بتاخد نجوم ⭐ على حسب الـ XP بتاعه (${st.join('، ')}).<br>معاك دلوقتي <b>${store.profile?.totalXP || 0} XP</b>. تقدر تغير الأرقام دي من الإعدادات.`
        : `<b>XP</b> are the points you get for finishing tasks, based on priority: low <b>${x.low}</b>, medium <b>${x.medium}</b>, high <b>${x.high}</b>, critical <b>${x.critical}</b>. Every full focus session gives <b>${settings.pomodoro.xpPerSession}</b>.<br>Each day also earns ⭐ stars by its XP (${st.join(', ')}).<br>You have <b>${store.profile?.totalXP || 0} XP</b> now. You can change these numbers in Settings.`;
    },
    b: L => [{ label: L === 'ar' ? '⚙️ الإعدادات' : '⚙️ Settings', run: openSettings }],
  },
  {
    id: 'level',
    k: 'ليفل:3, ليفلي:3, مستوي:3, المستوي:3, مستوايا:3, مستواي:3, لفل:3, level:3, my level:3, levels:3, rank:2, ارفع:1, اطلع:1, level up:3',
    a: L => {
      const xp = store.profile?.totalXP || 0;
      const lv = calcLevel(xp), list = levelsList(), next = list.find(l => l.xp > xp);
      const need = next ? next.xp - xp : 0;
      return L === 'ar'
        ? `إنت في <b>ليفل ${lv.level}</b> (${lv.name}) ومعاك <b>${xp} XP</b>.${next ? ` فاضلك <b>${need} XP</b> وتوصل ليفل ${next.level}، يعني تقريباً ${arCount(Math.ceil(need / (settings.xp.high || 50)), 'مهمة')} أولويتها عالية 💪` : ' ده أعلى ليفل، إنت أسطورة 👑'}<br>الليفل بيعلى لوحده كل ما تجمع XP من المهام والتايمر.`
        : `You're <b>level ${lv.level}</b> (${lv.name}) with <b>${xp} XP</b>.${next ? ` You need <b>${need} XP</b> more for level ${next.level}, about ${Math.ceil(need / (settings.xp.high || 50))} high-priority tasks 💪` : ' That\'s the top level 👑'}<br>Levels go up by themselves as you collect XP from tasks and the timer.`;
    },
  },
  {
    id: 'streak',
    k: 'ستريك:3, السلسله:3, سلسله:3, streak:3, النار:1, 🔥:2, ايام ورا بعض:3, freeze:2, تجميد:2',
    a: L => {
      const s = settings.streak, cur = computeStreak();
      return L === 'ar'
        ? `السلسلة 🔥 هي عدد الأيام ورا بعض اللي اشتغلت فيها. اليوم بيتحسب لو خلصت ${B(s.minTasks, 'مهمة')} على الأقل أو ذاكرت ${B(s.minMinutes, 'دقيقة')}. ولو فوّت يوم، عندك ${B(s.freezesPerWeek, 'تجميد')} في الأسبوع بيحمي السلسلة.<br>سلسلتك دلوقتي ${B(cur.streak, 'يوم')}، وأحسن سلسلة <b>${Math.max(cur.best, store.profile?.bestStreak || 0)}</b>.`
        : `Your 🔥 streak counts days in a row you worked. A day counts if you finish at least ${E(s.minTasks, 'task')} or study <b>${s.minMinutes}</b> minutes. Miss a day and one of your <b>${s.freezesPerWeek}</b> weekly freezes saves it.<br>Your streak is ${E(cur.streak, 'day')}; best <b>${Math.max(cur.best, store.profile?.bestStreak || 0)}</b>.`;
    },
  },
  {
    id: 'timer',
    k: 'تايمر:3, بومودورو:3, pomodoro:3, timer:3, فوكس:2, focus:2, تركيز:2, بريك:2, break:2, عداد:2, ساعه المذاكره:2',
    a: L => {
      const p = settings.pomodoro;
      return L === 'ar'
        ? `التايمر (بومودورو): تركز ${B(p.focus, 'دقيقة')}، وبعدها بريك ${B(p.shortBreak, 'دقيقة')}، وكل ${B(p.longEvery, 'جلسة')} بريك طويل ${B(p.longBreak, 'دقيقة')}. هتلاقيه في تاب "المذاكرة"، وتقدر تربطه بمهمة أو مادة، والوقت بيتسجل لوحده.<br>أو قولي <i>شغل التايمر على مذاكرة فيزيا</i>.`
        : `The timer (pomodoro): focus <b>${p.focus}</b> min, then a <b>${p.shortBreak}</b> min break, and every <b>${p.longEvery}</b> sessions a long <b>${p.longBreak}</b> min break. It's in the Study tab; link it to a task or subject and the time is logged for you.<br>Or tell me <i>start timer on study physics</i>.`;
    },
    b: (L, x) => [
      { label: L === 'ar' ? '⏱️ شغله دلوقتي' : '⏱️ Start it now', run: x.startTimer },
      { label: L === 'ar' ? '📚 تاب المذاكرة' : '📚 Study tab', run: goTab('study') },
    ],
  },
  {
    id: 'log',
    k: 'اسجل:2, تسجيل:2, سجل:1, دقايق:1, ذاكرت برا:3, من غير تايمر:3, log:2, record:2, manually:2',
    need: 'اسجل|تسجيل|سجل|log|record|manual',
    a: L => L === 'ar'
      ? 'لو ذاكرت من غير التايمر، افتح "المذاكرة" ودوس <b>سجّل وقت مذاكرة بإيدك</b> تحت التايمر، أو قولي <i>سجل 45 دقيقة فيزيا</i>.'
      : 'If you studied without the timer, open Study and press <b>Log study time manually</b> under the timer, or tell me <i>log 45 minutes physics</i>.',
    b: L => [{ label: L === 'ar' ? '📚 تاب المذاكرة' : '📚 Study tab', run: goTab('study') }],
  },
  {
    id: 'subjects',
    k: 'ماده:3, مواد:3, المواد:3, موادي:3, subject:3, subjects:3, categories:2, تصنيف:2, لون الماده:3',
    a: L => L === 'ar'
      ? 'المواد بتنظم مهامك ومذاكرتك (كل مادة ليها لون). تضيف مادة من زرار <b>المواد</b> في "مهامي"، أو قولي <i>ضيف مادة كيمياء</i>. ولما تكتب مهمة فيها اسم مادة، بربطها بيها لوحدي.'
      : 'Subjects group your tasks and study (each has a colour). Add one with the <b>Subjects</b> button in "My Tasks", or tell me <i>add subject chemistry</i>. When a task name mentions a subject, I link it for you.',
    b: L => [{ label: L === 'ar' ? '📚 المواد' : '📚 Subjects', run: () => { goTab('schedule')(); setTimeout(() => $('manage-categories-btn')?.click(), 60); } }],
  },
  {
    id: 'exams',
    k: 'امتحان:3, امتحانات:3, الامتحان:3, اختبار:3, exam:3, exams:3, test:2, midterm:3, final:2, boost:2',
    a: L => {
      const e = settings.exams;
      return L === 'ar'
        ? `عشان تضيف امتحان قولي <i>ضيف امتحان فيزيا يوم 20/12 الساعة 9 الصبح</i>.${e.boostEnabled ? ` قبل الامتحان بـ ${B(e.boostDays, 'يوم')}، مهام المادة دي بتاخد أولوية أعلى لوحدها، وآخر ${B(e.criticalDays, 'يوم')} بتبقى حرجة.` : ''} وأقدر أعملك خطة مذاكرة لحد الامتحان.`
        : `To add an exam, tell me <i>add exam physics on 20/12 at 9am</i>.${e.boostEnabled ? ` <b>${e.boostDays}</b> days before an exam, that subject's tasks get a priority boost, and in the last <b>${e.criticalDays}</b> days they become critical.` : ''} I can also make you a study plan up to the exam.`;
    },
    b: (L, x) => [
      { label: L === 'ar' ? '📝 ضيف امتحان' : '📝 Add an exam', run: () => store.study?.openExamModal() },
      { label: L === 'ar' ? '📅 اعملي خطة' : '📅 Make a plan', run: x.plan },
    ],
  },
  {
    id: 'plan',
    k: 'خطه:3, الخطه:3, جدول مذاكره:3, انظم:2, نظم:2, تنظيم:2, plan:3, organize:2, schedule my study:3',
    a: L => L === 'ar'
      ? `قولي <i>اعملي خطة مذاكرة لامتحان الفيزيا</i> وأنا هوزعلك جلسات (${settings.assistant.planSessionMin} دقيقة كل واحدة) على الأيام لحد الامتحان، مع مراجعة نهائية، وتشوفها قبل ما أضيفها.`
      : `Say <i>make a study plan for the physics exam</i> and I'll spread sessions (${settings.assistant.planSessionMin} min each) over the days up to the exam, with a final review, and show you before adding them.`,
    b: (L, x) => [{ label: L === 'ar' ? '📅 اعملي خطة' : '📅 Make a plan', run: x.plan }],
  },
  {
    id: 'attach',
    k: 'ملف:4, ملفات:4, pdf:4, فيديو:3, صوره:3, لينك:3, رابط:3, ارفع:3, مرفق:4, مرفقات:4, attach:4, attachment:4, file:4, files:4, upload:4, link:3, video:3',
    a: L => L === 'ar'
      ? `تقدر تحط ملفات (PDF، صور، فيديوهات…) أو لينكات على أي مهمة: افتح المهمة ← <b>ملفات ولينكات</b> ← <b>📎 ضيف ملف</b> أو <b>🔗 ضيف لينك</b>. أكبر حجم ملف <b>${settings.attachments.maxFileMB} ميجا</b> (تغيره من الإعدادات). والمهمة اللي عليها مرفقات بيبان جنبها 📎.`
      : `You can attach files (PDF, images, videos…) or links to any task: open the task → <b>Files & links</b> → <b>📎 Add file</b> or <b>🔗 Add link</b>. Max file size is <b>${settings.attachments.maxFileMB} MB</b> (change it in Settings). Tasks with attachments show 📎.`,
    b: L => [{ label: L === 'ar' ? '➕ مهمة جديدة' : '➕ New task', run: openAddTask }],
  },
  {
    id: 'views',
    k: 'الاسبوع كله:3, كل الايام:3, شكل:1, عرض:2, جدول:2, اسبوع:1, الاسبوع:1, تايم تيبل:3, timetable:3, view:2, views:2, table:2, week view:3, grid:2, شبكه:2, الساعات:1',
    need: 'شكل|عرض|جدول|تايم|اسبوع|view|table|grid|شبكه|timetable|week',
    a: L => L === 'ar'
      ? 'في "مهامي" عندك 3 أشكال من الزراير اللي فوق: <b>جدول</b> (قايمة)، <b>بالساعة</b> (اليوم كله ساعة بساعة)، و<b>الأسبوع</b> (الأيام والساعات قدام بعض). واختار الشكل اللي يفتح لوحده من الإعدادات.'
      : '"My Tasks" has 3 views (buttons on top): <b>Table</b>, <b>By Hour</b> (the whole day, hour by hour) and <b>Week</b> (days × hours). Pick the default one in Settings.',
    b: L => [{ label: L === 'ar' ? '📋 مهامي' : '📋 My Tasks', run: goTab('schedule') }],
  },
  {
    id: 'partner',
    k: 'شريك:3, الشريك:3, صاحبي:3, صاحب:2, صحابي:2, صديق:2, كود:2, كود الدعوه:3, اتوصل:2, نافس:2, نكز:2, nudge:3, partner:3, buddy:3, friend:3, invite:2, code:2, challenge:2, تحدي:2',
    a: L => L === 'ar'
      ? 'في تاب <b>صاحبي</b>: ابعت <b>كود الدعوة</b> بتاعك لصاحبك (أو حط كوده) وتتوصلوا. بعدها كل واحد بيشوف تقدم التاني، تقدروا تعملوا <b>تحدّي أسبوعي</b>، وتبعتوا <b>نكزة 👉</b> لبعض عشان تذاكروا.'
      : 'In the <b>Study Buddy</b> tab: share your <b>invite code</b> with a friend (or enter theirs) to connect. Then you see each other\'s progress, set a <b>weekly challenge</b>, and send <b>nudges 👉</b>.',
    b: L => [{ label: L === 'ar' ? '🤝 تاب صاحبي' : '🤝 Study Buddy', run: goTab('partner') }],
  },
  {
    id: 'stats',
    k: 'احصائيات:3, احصائياتي:3, تقدمي:2, تقدم:2, مستوايا:1, stats:3, statistics:3, progress:2, chart:2, heatmap:3, رسم:1',
    a: L => L === 'ar'
      ? 'تاب <b>إحصائياتي</b> فيه كل تقدمك: الـ XP، الليفل، السلسلة، ساعات المذاكرة لكل مادة، وخريطة الأيام اللي اشتغلت فيها. وتاب <b>ملخص الأسبوع</b> بيوريك أسبوعك.'
      : 'The <b>My Stats</b> tab shows your XP, level, streak, study hours per subject and a heatmap of your active days. <b>My Week</b> sums up your week.',
    b: L => [{ label: L === 'ar' ? '📊 إحصائياتي' : '📊 My Stats', run: goTab('stats') }, { label: L === 'ar' ? '📅 ملخص الأسبوع' : '📅 My Week', run: goTab('weekly') }],
  },
  {
    id: 'settings',
    k: 'اعدادات:3, الاعدادات:3, ضبط:2, settings:3, options:2, preferences:2, customize:2, اخصص:2',
    a: L => L === 'ar'
      ? 'الإعدادات: دوس على حروف اسمك فوق ← <b>⚙️ الإعدادات</b>. من هناك تغير كل الأرقام: XP كل أولوية، وقت التايمر، السلسلة، الإشعارات، الامتحانات، حجم الملفات، وإعدادات المساعد.'
      : 'Settings: tap your initials at the top → <b>⚙️ Settings</b>. You can change every number there: XP per priority, timer lengths, streak rules, notifications, exams, file size and assistant options.',
    b: L => [{ label: L === 'ar' ? '⚙️ افتح الإعدادات' : '⚙️ Open Settings', run: openSettings }],
  },
  {
    id: 'lang',
    k: 'لغه:3, اللغه:3, عربي:2, انجليزي:2, انجلش:2, language:3, arabic:2, english:2',
    a: L => L === 'ar' ? 'تغير اللغة من القايمة: دوس على حروف اسمك فوق ← <b>🌐 English</b>. أو من الإعدادات.' : 'Switch language from the menu: tap your initials at the top → <b>🌐 العربية</b>. Or in Settings.',
    b: L => [{ label: L === 'ar' ? '🌐 غير اللغة' : '🌐 Switch language', run: click('lang-btn') }],
  },
  {
    id: 'theme',
    k: 'دارك:3, الوان:2, لون:1, فاتح:2, غامق:2, ثيم:3, dark:3, light:2, theme:3, mode:1, night:2',
    a: L => L === 'ar' ? 'الموقع فيه 12 ثيم، وكلهم غامقين (مفيش وضع فاتح)، وفيهم أبيض وأسود. غيره من المربع الملوّن 🎨 فوق، أو قولي <b>خلي الثيم أزرق</b>.'
      : 'The site has 12 themes, all dark (there\'s no light mode), one of them Black & White. Change it with the coloured square 🎨 at the top, or tell me <b>make the theme blue</b>.',
    b: L => [{ label: L === 'ar' ? '🎨 الثيمات' : '🎨 Themes', run: click('theme-toggle-btn') }],
  },
  {
    id: 'notif',
    k: 'اشعارات:3, الاشعارات:3, اشعار:3, تنبيه:3, تنبيهات:3, فكرني:1, يفكرني:2, notification:3, notifications:3, reminder:2, reminders:2, alert:2',
    a: L => L === 'ar'
      ? `فعّل الإشعارات من القايمة: حروف اسمك فوق ← <b>🔔 تفعيل الإشعارات</b> (والمتصفح هيطلب إذن). بعدها، والموقع مفتوح، هفكرك قبل كل مهمة بـ ${B(settings.notifications.taskLeadMin, 'دقيقة')}، وبالامتحانات، وتذكير يومي الساعة <b>${clock(settings.notifications.dailyReminderTime, L)}</b>. وتظبط كل ده من الإعدادات.`
      : `Turn on notifications from the menu: your initials at the top → <b>🔔 Enable notifications</b> (your browser will ask). Then, while the site is open, I remind you <b>${settings.notifications.taskLeadMin}</b> min before tasks, about exams, and daily at <b>${clock(settings.notifications.dailyReminderTime, L)}</b>. Adjust it all in Settings.`,
    b: L => [{ label: L === 'ar' ? '🔔 فعّل الإشعارات' : '🔔 Turn on', run: click('notif-btn') }],
  },
  {
    id: 'account',
    k: 'اسمي:2, الاسم:2, اغير اسمي:3, باسورد:3, كلمه السر:3, نسيت:2, اخرج:2, خروج:2, تسجيل خروج:3, حساب:2, password:3, logout:3, log out:3, sign out:3, account:2, my name:3, rename:2, forgot:2',
    a: L => L === 'ar'
      ? 'من حروف اسمك فوق: تغير <b>اسمك ✏️</b> أو <b>تسجّل خروج</b>. ولو نسيت الباسورد، في صفحة الدخول دوس <b>نسيت كلمة السر؟</b> وهيجيلك إيميل.'
      : 'From your initials at the top you can <b>edit your name ✏️</b> or <b>log out</b>. Forgot your password? On the login page press <b>Forgot password?</b> and you\'ll get an email.',
    b: L => [{ label: L === 'ar' ? '👤 افتح القايمة' : '👤 Open menu', run: click('user-avatar-btn') }],
  },
  {
    id: 'data',
    k: 'بياناتي:3, الداتا:2, داتا:2, بتتحفظ:3, محفوظه:3, تتمسح:2, موبايل تاني:3, جهاز تاني:3, sync:3, saved:2, data:2, privacy:3, another device:3, phone:1, offline:2',
    a: L => L === 'ar'
      ? 'كل حاجة بتتحفظ أونلاين على حسابك، فتقدر تفتح من أي موبايل أو لابتوب بنفس الإيميل وتلاقي كل حاجة. وبياناتك محدش يقدر يشوفها غيرك (إلا التقدم اللي بتشاركه مع صاحبك لو اتوصلتوا).'
      : 'Everything is saved online in your account, so you can sign in on any phone or laptop and find it all. Only you can see your data (except the progress you share with a connected buddy).',
  },
  {
    id: 'install',
    k: 'انزل:3, انزله:3, انزل الموقع:5, تنزيل:3, نزل:2, اسطب:3, تطبيق:2, ابليكيشن:2, برنامج:2, الشاشه الرئيسيه:3, install:3, app:1, home screen:3, download:2',
    a: L => L === 'ar'
      ? 'تقدر تنزّل الموقع كأنه برنامج: على الكمبيوتر دوس على حروف اسمك فوق ← <b>💻 نزّل الموقع كبرنامج</b> (في Chrome أو Edge). على الموبايل افتح قايمة المتصفح (⋮ أو زرار المشاركة في الآيفون) ← <b>إضافة إلى الشاشة الرئيسية</b>.'
      : 'You can install it like an app: on a computer tap your initials at the top → <b>💻 Install app</b> (in Chrome or Edge). On a phone open the browser menu (⋮, or Share on iPhone) → <b>Add to Home Screen</b>.',
  },
  {
    id: 'priority',
    k: 'اولويه:3, الاولويه:3, حرجه:2, عاليه:1, priority:3, priorities:3, critical:2, urgent:2, مهم:1',
    a: L => L === 'ar'
      ? `الأولوية بتقول المهمة مهمة قد إيه: <b>منخفضة</b> (${settings.xp.low} XP)، <b>متوسطة</b> (${settings.xp.medium})، <b>عالية</b> (${settings.xp.high})، <b>حرجة</b> (${settings.xp.critical}). كل ما تبقى أعلى، بتاخد XP أكتر وبتطلع الأول لما تسألني أعمل إيه.`
      : `Priority says how important a task is: <b>low</b> (${settings.xp.low} XP), <b>medium</b> (${settings.xp.medium}), <b>high</b> (${settings.xp.high}), <b>critical</b> (${settings.xp.critical}). Higher means more XP, and it comes first when you ask me what to do.`,
  },
  {
    id: 'tips',
    k: 'اركز:3, تركيز:1, اذاكر صح:3, اذاكر كويس:3, طريقه مذاكره:3, نصايح:3, نصيحه:3, انصحني:3, احفظ:2, انسي:2, focus better:3, study tips:3, tips:3, tip:3, any tips:3, advice:2, how to focus:4, concentrate:3, memorize:2, study better:3',
    a: L => L === 'ar'
      ? '<b>نصايح للمذاكرة:</b><ul><li>⏱️ ذاكر بالتايمر: 25 دقيقة تركيز وبعدها بريك.</li><li>📵 حط الموبايل بعيد عنك وقت الجلسة.</li><li>✍️ اختبر نفسك بعد كل جزء بدل ما تقرا وبس.</li><li>🔁 راجع الحاجة بعد يوم وبعد أسبوع.</li><li>🎯 ابدأ بأصعب حاجة وإنت فايق.</li><li>😴 نام كويس، النوم بيثبت المعلومة.</li></ul>'
      : '<b>Study tips:</b><ul><li>⏱️ Use the timer: 25 min focus, then a break.</li><li>📵 Keep your phone away during a session.</li><li>✍️ Test yourself after each part instead of only reading.</li><li>🔁 Review after a day and after a week.</li><li>🎯 Do the hardest thing while you\'re fresh.</li><li>😴 Sleep well; it locks in what you learned.</li></ul>',
    b: (L, x) => [{ label: L === 'ar' ? '⏱️ يلا 25 دقيقة' : '⏱️ Start 25 min', run: x.startTimer }, { label: L === 'ar' ? '📚 أذاكر إيه؟' : '📚 What to study?', run: x.whatToStudy }],
  },
  {
    id: 'assistant',
    k: 'تقدر تعمل:3, بتعرف تعمل:3, بتعمل ايه:3, تعرف ايه:2, مساعد:2, المساعد:2, can you do:3, what can you:3, assistant:2, you do:1',
    a: (L, x) => x.helpHtml(),
  },
  {
    id: 'smart',
    k: 'ذكي:3, زكي:3, بتفهم:3, غبي:3, ai:2, روبوت:2, smart:3, clever:3, stupid:3, robot:2, real ai:3, chatgpt:3',
    a: L => L === 'ar'
      ? 'أنا مساعد WeeklyQuest 🤖 متخصص في الموقع ده بس: مهامك، مذاكرتك، امتحاناتك، وإزاي تستخدم الموقع. بفتكر آخر مهمة كلمتني عنها، وأفهم أكتر من أمر في رسالة، وأسألك لو حاجة ناقصة. ولو قلتلي حاجة مفهمتهاش، قولها بطريقة تانية 😄'
      : 'I\'m the WeeklyQuest assistant 🤖, made just for this site: your tasks, studying, exams, and how to use the app. I remember the last task we talked about, handle several commands in one message, and ask when something is missing.',
  },
  {
    id: 'joke',
    k: 'نكته:3, نكت:3, ضحكني:3, هزر:2, joke:3, funny:2, make me laugh:3',
    a: L => {
      const ar = ['مرة طالب قال هذاكر بكرة… وبكرة قال هذاكر بكرة 😅 متبقاش زيه، ابدأ النهاردة!', 'سألوا طالب: إيه أكتر حاجة بتحبها في المذاكرة؟ قال: البريك ☕😂', 'المذاكرة زي الجيم، أول يوم بتتعب… وتاني يوم بتتعب برضو 😂 بس بعد أسبوع بتفرق!',
        'واحد فتح الكتاب عشان يذاكر، لقى نفسه بعد ساعة بيرتب المكتب ومنضف الأوضة كلها 😂', 'الطالب ليلة الامتحان: "هذاكر المنهج كله النهاردة" 💪 الساعة 2 بالليل: "يا رب الامتحان يبقى سهل" 🤲😂',
        'أسرع حاجة في الدنيا؟ الإجازة 😅 وأبطأ حاجة؟ آخر 5 دقايق في المحاضرة 😂', 'قالوله: ذاكرت كام ساعة؟ قال: ساعتين… ساعة بدوّر على الشاحن وساعة بقرا الفهرس 😂'];
      const en = ['I told myself I\'d study tomorrow. Tomorrow-me said the same thing 😅 Start today!', 'My favourite part of studying? The break ☕😂', 'Studying is like the gym: day one hurts, day two also hurts 😂 but after a week you see it!',
        'I opened my book to study… an hour later my whole room was spotless 😂', 'The night before the exam: "I\'ll study everything tonight" 💪 2 a.m.: "please let it be easy" 🤲😂',
        'The fastest thing in the world? A holiday 😅 The slowest? The last 5 minutes of a lecture 😂', '"How long did you study?" "Two hours: one looking for my charger, one reading the table of contents" 😂'];
      const list = L === 'ar' ? ar : en;
      let i = Math.floor(Math.random() * list.length);
      if (i === lastJoke) i = (i + 1) % list.length;
      lastJoke = i;
      return list[i];
    },
    b: (L, x) => (x.joke ? [{ label: L === 'ar' ? '😂 نكتة كمان' : '😂 Another one', run: x.joke }] : []),
  },
];

// ── Matching ──
let norm = s => s.toLowerCase();
let near = (a, b) => a === b;
const AR = /[؀-ۿ]/;
function stem(w) {
  let s = w;
  if (AR.test(s)) {
    if (s.length > 4) s = s.replace(/^(?:و|ف)(?=...)/, '');
    if (s.length > 4) s = s.replace(/^(?:بال|وال|لل|ال|بل)(?=...)/, '');
    if (s.length > 4) s = s.replace(/(?:ها|هم|كم|ات|ين|ي)$/, '');
    if (s.length > 4) s = s.replace(/^(?:ب|ل|ك)(?=....)/, '');
  } else if (s.length > 4) s = s.replace(/(?:ies|es|s)$/, '');
  return s;
}
const words = text => norm(text).replace(/[?!.,:;()"«»،؟]/g, ' ').split(/\s+/).filter(Boolean).map(stem);

let compiled = null;
function compile() {
  compiled = TOPICS.map(t => ({
    t,
    kws: t.k.split(',').map(x => x.trim()).filter(Boolean).map(x => {
      const m = x.match(/^(.*?)(?::(\d+))?$/);
      return { parts: words(m[1]), w: Number(m[2] || 1) };
    }),
    need: t.need ? new RegExp(`(?:^|\\s)(?:${t.need})`) : null,
  }));
}

/** Best topic for a text, or null. Returns { topic, score }. */
export function kbFind(text) {
  if (!compiled) compile();
  const ws = words(text);
  if (!ws.length) return null;
  const n = ' ' + ws.join(' ') + ' ';
  const has = p => ws.some(w => w === p || (p.length >= 5 && w.length >= 5 && near(w, p)) || (w.length >= 4 && p.length >= 4 && (w.startsWith(p) || p.startsWith(w)) && Math.abs(w.length - p.length) <= 2));
  let best = null;
  for (const c of compiled) {
    if (c.need && !c.need.test(n)) continue;
    let score = 0;
    for (const k of c.kws) {
      const hit = k.parts.length > 1 ? n.includes(' ' + k.parts.join(' ') + ' ') || k.parts.every(has) : has(k.parts[0]);
      if (hit) score += k.w;
    }
    if (score && (!best || score > best.score)) best = { topic: c.t, score };
  }
  return best;
}

/** Build the reply for a topic: { html, buttons }. */
export function kbAnswer(topic, L, x) {
  return { html: topic.a(L, x), buttons: topic.b ? topic.b(L, x) : [] };
}

/** Wire in the assistant's normaliser and typo matcher (avoids an import loop). */
export function kbInit({ normText, near: nearFn }) {
  norm = normText; near = nearFn; compiled = null;
}
