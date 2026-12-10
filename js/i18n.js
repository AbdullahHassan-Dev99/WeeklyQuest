// ─── i18n.js ──────────────────────────────────────────
// English / Arabic translations + RTL switching.
// Static HTML uses data-i18n / data-i18n-ph / data-i18n-title attributes.
// Dynamic strings use t('key', { var: value }).

const DICT = {
  en: {
    // Brand / auth
    tagline: 'Track. Level Up. Conquer.',
    welcomeBack: 'Welcome Back', email: 'Email', password: 'Password',
    forgotPassword: 'Forgot password?', login: 'Login', loggingIn: 'Logging in...',
    noAccount: 'No account?', createOne: 'Create one',
    resetPassword: 'Reset Password', resetDesc: "Enter your email and we'll send you a link to reset your password.",
    sendResetLink: 'Send Reset Link', sendingLink: 'Sending link...', rememberPassword: 'Remember your password?', backToLogin: 'Back to Login',
    createAccount: 'Create Account', creating: 'Creating...', displayName: 'Display Name', haveAccount: 'Have an account?',
    namePh: 'e.g. Alex the Conqueror', passPh: 'Min. 6 characters',
    fillAll: 'Please fill in all fields.', enterEmail: 'Please enter your email address.',
    resetSent: 'Password reset email sent! Check your inbox (and spam folder).', resetSentToast: 'Reset email sent!',
    passShort: 'Password must be at least 6 characters.',
    'auth/user-not-found': 'No account found with this email.', 'auth/wrong-password': 'Incorrect password.',
    'auth/email-already-in-use': 'Email already registered.', 'auth/invalid-email': 'Invalid email address.',
    'auth/weak-password': 'Password must be at least 6 characters.', 'auth/too-many-requests': 'Too many attempts. Please wait a moment.',
    'auth/invalid-credential': 'Invalid email or password.', 'auth/missing-email': 'Please enter an email address.',
    somethingWrong: 'Something went wrong. Try again.',

    // Tabs / header
    tabSchedule: 'Schedule', tabStudy: 'Study', tabWeekly: 'Week Review', tabStats: 'Stats', tabPartner: 'Partner',
    settings: 'Settings', logout: 'Logout', language: 'العربية', enableNotifs: 'Enable notifications',
    notifsOn: 'Notifications enabled', notifsBlocked: 'Notifications are blocked in your browser settings.',
    notifsUnsupported: 'This browser does not support notifications.', chooseTheme: '🎨 Choose Theme',
    streakTitle: 'Day streak',

    // Schedule
    dailySchedule: '📅 Daily Schedule', pickDate: '🗓️ Pick Date', today: 'Today', prev: '← Prev', next: 'Next →',
    todayLabel: 'Today:', addTask: '+ Add Task', subjects: '📚 Subjects',
    viewTable: 'Schedule Table', viewTimetable: 'Hourly Timetable', viewCards: 'Cards View',
    priority: 'Priority:', subjectLbl: 'Subject:', status: 'Status:', all: 'All', pending: 'Pending', done: 'Done',
    allSubjects: 'All Subjects', thTime: '⏰ Time', thQuest: '⚔️ Quest & Notes', thSubject: '📚 Subject',
    thPrio: '⚡ Priority / XP', thStatus: '📊 Status', thActions: 'Actions',
    noQuestsDay: 'No quests scheduled for this day.', addQuestDay: '+ Add Quest for This Day',
    noQuests: 'No quests yet. Add your first task to begin your journey!',
    untimed: '📌 Anytime / Untimed Quests', questsN: '{n} quests', addAt: '+ Add at {time}', anytime: 'Anytime',
    questsDone: '{done}/{total} Quests Done ({pct}%)', statusDone: '✓ Done', statusPending: '⏳ Pending',
    markPending: 'Mark pending', complete: 'Complete quest', edit: 'Edit', del: 'Delete', focusOn: 'Focus on this',
    low: '🟢 Low', medium: '🟡 Medium', high: '🟠 High', critical: '🔴 Critical',
    examIn: '📝 Exam in {n}d', examToday: '📝 Exam today!', boosted: 'Priority boosted: exam soon',
    newQuest: 'New Quest', editQuest: 'Edit Quest', taskName: 'Task Name *', taskNamePh: 'e.g. Physics — Chapter 3',
    date: 'Date', startTime: 'Start Time', endTime: 'End Time', priorityF: 'Priority', subjectF: 'Subject',
    selectSubject: 'Select subject...', notesOpt: 'Notes (optional)', notesPh: 'Any additional details...',
    cancel: 'Cancel', saveQuest: 'Save Quest', saving: 'Saving...', nameRequired: 'Task name is required.',
    questUpdated: 'Quest updated!', questScheduled: 'Quest scheduled!', questDeleted: 'Quest deleted.',
    confirmDelete: 'Are you sure you want to delete this quest?', questCompleted: '+{xp} XP! Quest completed! ⚔️',
    saveFailed: 'Failed to save: {msg}', syncError: 'Sync error: {msg}',

    // Subjects modal
    manageSubjects: 'Manage Subjects', newSubjectPh: 'New subject name...', targetHrs: 'Weekly target (h)', add: 'Add', close: 'Close',
    noSubjects: 'No subjects yet.', subjectAdded: 'Subject added!', subjectDeleted: 'Subject deleted.', targetSaved: 'Target saved',
    confirmDeleteSubject: 'Delete this subject? Tasks keep their data but lose the subject link.',

    // Study tab
    studyZone: '📚 Study Zone', studySub: 'Focus, exams and subjects in one place.',
    modeFocus: '🎯 Focus', modeShort: '☕ Short break', modeLong: '🌴 Long break',
    start: '▶ Start', pause: '⏸ Pause', resume: '▶ Resume', reset: '↺ Reset', skip: '⏭ Skip',
    noSubject: 'No subject', noTask: 'No task', sessionOf: 'Session {n} of {total}',
    todayStudy: 'Today: {min} min / {goal} h goal', logManual: '✍️ Log study time manually', minutesPh: 'Minutes', log: 'Log',
    loggedMin: 'Logged {min} min', focusDone: 'Focus session complete! +{xp} XP', breakDone: 'Break over — ready to focus?',
    focusStarted: 'Focus started: {name}', timerRunning: 'A timer is already running.',
    streakDays: 'day streak', bestStreak: 'Best: {n} days', freezesLeft: '🧊 Freezes left this week: {n}',
    todayCounted: '✅ Today counts toward your streak', todayNeeds: 'Finish {tasks} task(s) or study {min} min today to keep it',
    todayNeedsTasks: 'Finish {tasks} task(s) today to keep it', todayNeedsMin: 'Study {min} min today to keep it',
    exams: '📝 Exams', addExam: '+ Add Exam', noExams: 'No upcoming exams. Add one to see a countdown.',
    daysLeft: '{n} days left', dayLeft: '1 day left', examTodayLbl: 'Today!', examPast: 'Done', showPast: 'Show past exams',
    subjectsWeek: '📚 Subjects this week', hoursOf: '{h} / {target} h', noTarget: '{h} h (no target)',
    newExam: 'New Exam', editExam: 'Edit Exam', examTitle: 'Exam title *', examTitlePh: 'e.g. Physics Midterm', time: 'Time',
    save: 'Save', examSaved: 'Exam saved!', examDeleted: 'Exam deleted.', confirmDeleteExam: 'Delete this exam?', titleRequired: 'Title and date are required.',

    // Weekly
    weekInReview: 'Week in Review', totalXp: 'Total XP', starsEarned: 'Stars Earned', currentLevel: 'Current Level',
    tasksCompleted: 'Tasks Completed', pctDone: '{pct}% Done', benefits: 'Benefits Gained', negative: 'Negative Feedback',
    levelProg: 'Level Progression', improvements: 'How I Improved', noBenefits: 'No benefits recorded yet.',
    noNegative: 'Nothing negative noted.', noImprovements: 'No improvements recorded yet.',
    badges: '🎖️ Achievement Badges', dayByDay: '📅 Day by Day', addEntry: 'Add Entry', entry: 'Entry', writeHere: 'Write here...',
    addBenefit: 'Add Benefit', addNegative: 'Add Negative', addImprovement: 'Add Improvement', entrySaved: 'Entry saved!',
    studyMinShort: '{min} min',

    // Stats
    statsTitle: '📊 Statistics', statsSub: 'See how, when and what you study.',
    hoursWeek: 'Study hours this week', avgDay: 'Average per day', sessions: 'Focus sessions', bestHour: 'Best focus hour',
    chartDaily: 'Study minutes per day', chartSubjects: 'Study minutes by subject (this week)',
    chartHours: 'Focus minutes by hour of day (last 30 days)', chartHeatmap: 'Daily study activity (last {n} weeks)',
    noData: 'No study sessions yet. Start a focus timer to fill these charts.', less: 'Less', more: 'More',
    bestHourText: 'You focus most around {h}', minutes: 'min', other: 'Other / no subject', table: 'Table view',

    // Partner
    partnerZone: 'Partner Zone', partnerSub: 'Challenge a friend. Stay accountable.', yourCode: 'Your Invite Code',
    yourCodeDesc: 'Share this code with your partner so they can connect to you.', codeResets: 'Code resets every week.',
    connectPartner: 'Connect with Partner', connectDesc: "Enter your partner's invite code. You will both see each other's progress.",
    codePh: 'Enter partner code (e.g. QUEST-XXXX)', connect: 'Connect', disconnect: 'Disconnect',
    xpWeek: 'XP This Week', tasksDone: 'Tasks Done', level: 'Level', studyHours: 'Study Hours',
    headToHead: '⚔️ Head to Head (this week)', you: 'You', vs: 'VS',
    invalidCode: 'Invalid invite code. Ask your partner to share theirs.', ownCode: "That's your own code!",
    partnerNotFound: 'Partner account not found.', connected: 'Connected with {name}!', disconnected: 'Disconnected from partner.',
    connectFailed: 'Failed to connect: {msg}', codeCopied: 'Invite code copied!',
    studyingNow: '🟢 Studying now{subj} — {min} min left', notStudying: '⚪ Not studying right now',
    nudge: '👊 Nudge', nudgeSent: 'Nudge sent to {name}!', nudgeCooldown: 'Wait {min} more min before nudging again.',
    nudgeReceived: '{name} nudged you — time to study! 👊', nudgeFailed: 'Could not send nudge (they may have turned nudges off).',
    challenge: '🏁 Weekly Challenge', challengeDesc: 'Set your own target for this week. Your partner sees it too.',
    chType: 'Type', chTarget: 'Target', chHours: 'Study hours', chXp: 'XP', chTasks: 'Tasks done',
    chSaved: 'Challenge saved!', chProgress: '{val} / {target}', chWon: '🏆 Completed!', partnerChallenge: "{name}'s challenge",
    noChallenge: 'No challenge set', choosePartner: 'Partner:',

    // Settings
    settingsTitle: '⚙️ Settings', saveSettings: 'Save Settings', settingsSaved: 'Settings saved!', resetDefaults: 'Reset to defaults',
    confirmReset: 'Reset all settings to defaults?',
    secGeneral: '🌐 General', secXp: '⚡ XP & Rewards', secStudy: '🍅 Focus Timer & Study', secExams: '📝 Exams',
    secStreak: '🔥 Streak', secNotifs: '🔔 Notifications', secPartner: '🤝 Partner', secStats: '📊 Stats',
    setLanguage: 'Language', setWeekStart: 'Week starts on', setDefaultView: 'Default schedule view',
    setTtStart: 'Timetable first hour (0–23)', setTtEnd: 'Timetable last hour (0–23)',
    setXpLow: 'XP for Low priority', setXpMedium: 'XP for Medium priority', setXpHigh: 'XP for High priority', setXpCritical: 'XP for Critical priority',
    setStars: 'Daily XP needed for 1–5 stars (comma separated)', setLevels: 'Total XP needed for levels 1–10 (comma separated)',
    setFocus: 'Focus length (min)', setShort: 'Short break (min)', setLong: 'Long break (min)', setLongEvery: 'Long break after N sessions',
    setXpSession: 'XP per focus session', setAutoBreak: 'Start breaks automatically', setAutoFocus: 'Start next focus automatically',
    setSound: 'Sound when timer ends', setDailyGoal: 'Daily study goal (hours)',
    setBoost: 'Boost task priority when an exam is near', setBoostDays: 'Boost one level when exam is within (days)',
    setCritDays: 'Make Critical when exam is within (days)', setExamRemind: 'Remind me this many days before exams (comma separated)',
    setMinTasks: 'Tasks needed per day to keep streak (0 = ignore)', setMinMinutes: 'Study minutes needed per day to keep streak (0 = ignore)',
    setFreezes: 'Streak freezes per week (missed days forgiven)',
    setNotifs: 'Enable notifications', setTaskLead: 'Remind me before a task starts (min, 0 = off)',
    setDailyRem: 'Daily study reminder', setDailyRemTime: 'Daily reminder time', setNotifExams: 'Exam reminders',
    setNotifPomo: 'Timer finished alerts', setNotifNudge: 'Partner nudge alerts',
    setShareStatus: 'Show my partner when I am studying', setAllowNudges: 'Allow my partner to nudge me',
    setNudgeCooldown: 'Minutes between my nudges', setHeatWeeks: 'Heatmap length (weeks)',
    notifNote: 'Reminders work while WeeklyQuest is open (in a tab or installed app).',
    sun: 'Sunday', mon: 'Monday', sat: 'Saturday', invalidNumber: '"{field}" must be a number between {min} and {max}.',
    invalidList: '"{field}" needs {n} increasing numbers.', streakNeedsOne: 'Streak needs at least one rule above 0.',
    ttRange: 'Timetable first hour must be before the last hour.', critBeforeBoost: 'Critical days must be ≤ boost days.',

    // Notifications
    nTaskSoon: '⏰ "{name}" starts in {min} min', nDaily: "📚 You've studied {min} of {goal} min today. Keep going!",
    nExam: '📝 {title} is in {n} day(s)', nExamToday: '📝 {title} is today. Good luck!',
    nFocusDone: '🎯 Focus session done! Take a break.', nBreakDone: '☕ Break is over. Back to focus!',

    // Misc
    dayNamesShort: 'Sun,Mon,Tue,Wed,Thu,Fri,Sat',
    lvlNames: 'Novice,Apprentice,Journeyman,Adept,Expert,Master,Grand Master,Champion,Legend,Mythic',
  },

  ar: {
    tagline: 'تابع. اطلع ليفل. اكسب.',
    welcomeBack: 'أهلاً بيك تاني', email: 'الإيميل', password: 'الباسورد',
    forgotPassword: 'نسيت الباسورد؟', login: 'دخول', loggingIn: 'جاري الدخول...',
    noAccount: 'معندكش حساب؟', createOne: 'اعمل حساب',
    resetPassword: 'استرجاع الباسورد', resetDesc: 'اكتب إيميلك وهنبعتلك لينك تغيّر بيه الباسورد.',
    sendResetLink: 'ابعت اللينك', sendingLink: 'جاري الإرسال...', rememberPassword: 'افتكرت الباسورد؟', backToLogin: 'ارجع للدخول',
    createAccount: 'إنشاء حساب', creating: 'جاري الإنشاء...', displayName: 'الاسم', haveAccount: 'عندك حساب؟',
    namePh: 'مثلاً: أحمد', passPh: '6 حروف على الأقل',
    fillAll: 'املا كل الخانات.', enterEmail: 'اكتب الإيميل بتاعك.',
    resetSent: 'بعتنالك إيميل تغيير الباسورد! شوف الـ Inbox (والـ Spam).', resetSentToast: 'الإيميل اتبعت!',
    passShort: 'الباسورد لازم يكون 6 حروف على الأقل.',
    'auth/user-not-found': 'مفيش حساب بالإيميل ده.', 'auth/wrong-password': 'الباسورد غلط.',
    'auth/email-already-in-use': 'الإيميل ده متسجل قبل كده.', 'auth/invalid-email': 'الإيميل مش صحيح.',
    'auth/weak-password': 'الباسورد لازم يكون 6 حروف على الأقل.', 'auth/too-many-requests': 'محاولات كتير. استنى شوية.',
    'auth/invalid-credential': 'الإيميل أو الباسورد غلط.', 'auth/missing-email': 'اكتب الإيميل.',
    somethingWrong: 'حصلت مشكلة. جرّب تاني.',

    tabSchedule: 'الجدول', tabStudy: 'المذاكرة', tabWeekly: 'مراجعة الأسبوع', tabStats: 'الإحصائيات', tabPartner: 'الشريك',
    settings: 'الإعدادات', logout: 'خروج', language: 'English', enableNotifs: 'تفعيل الإشعارات',
    notifsOn: 'الإشعارات اتفعّلت', notifsBlocked: 'الإشعارات مقفولة من إعدادات المتصفح.',
    notifsUnsupported: 'المتصفح ده مش بيدعم الإشعارات.', chooseTheme: '🎨 اختار الثيم',
    streakTitle: 'أيام ورا بعض',

    dailySchedule: '📅 جدول اليوم', pickDate: '🗓️ اختار يوم', today: 'النهارده', prev: '→ اللي فات', next: 'اللي جاي ←',
    todayLabel: 'النهارده:', addTask: '+ مهمة جديدة', subjects: '📚 المواد',
    viewTable: 'جدول', viewTimetable: 'بالساعة', viewCards: 'كروت',
    priority: 'الأولوية:', subjectLbl: 'المادة:', status: 'الحالة:', all: 'الكل', pending: 'لسه', done: 'خلصت',
    allSubjects: 'كل المواد', thTime: '⏰ الوقت', thQuest: '⚔️ المهمة والملاحظات', thSubject: '📚 المادة',
    thPrio: '⚡ الأولوية / XP', thStatus: '📊 الحالة', thActions: 'إجراءات',
    noQuestsDay: 'مفيش مهام في اليوم ده.', addQuestDay: '+ ضيف مهمة لليوم ده',
    noQuests: 'مفيش مهام لسه. ضيف أول مهمة وابدأ!',
    untimed: '📌 مهام من غير معاد', questsN: '{n} مهام', addAt: '+ ضيف الساعة {time}', anytime: 'أي وقت',
    questsDone: 'خلصت {done} من {total} ({pct}%)', statusDone: '✓ خلصت', statusPending: '⏳ لسه',
    markPending: 'رجّعها لسه', complete: 'خلّص المهمة', edit: 'تعديل', del: 'مسح', focusOn: 'ذاكر المهمة دي',
    low: '🟢 قليلة', medium: '🟡 متوسطة', high: '🟠 عالية', critical: '🔴 حرجة',
    examIn: '📝 امتحان بعد {n} يوم', examToday: '📝 الامتحان النهارده!', boosted: 'الأولوية زادت: الامتحان قرّب',
    newQuest: 'مهمة جديدة', editQuest: 'تعديل المهمة', taskName: 'اسم المهمة *', taskNamePh: 'مثلاً: فيزيا — الفصل التالت',
    date: 'التاريخ', startTime: 'من', endTime: 'لحد', priorityF: 'الأولوية', subjectF: 'المادة',
    selectSubject: 'اختار المادة...', notesOpt: 'ملاحظات (اختياري)', notesPh: 'أي تفاصيل زيادة...',
    cancel: 'إلغاء', saveQuest: 'احفظ', saving: 'جاري الحفظ...', nameRequired: 'لازم تكتب اسم المهمة.',
    questUpdated: 'المهمة اتعدّلت!', questScheduled: 'المهمة اتضافت!', questDeleted: 'المهمة اتمسحت.',
    confirmDelete: 'متأكد إنك عايز تمسح المهمة دي؟', questCompleted: '+{xp} XP! المهمة خلصت! ⚔️',
    saveFailed: 'الحفظ فشل: {msg}', syncError: 'مشكلة في المزامنة: {msg}',

    manageSubjects: 'إدارة المواد', newSubjectPh: 'اسم المادة...', targetHrs: 'الهدف الأسبوعي (ساعة)', add: 'ضيف', close: 'قفل',
    noSubjects: 'مفيش مواد لسه.', subjectAdded: 'المادة اتضافت!', subjectDeleted: 'المادة اتمسحت.', targetSaved: 'الهدف اتحفظ',
    confirmDeleteSubject: 'تمسح المادة دي؟ المهام هتفضل بس من غير مادة.',

    studyZone: '📚 ركن المذاكرة', studySub: 'التركيز والامتحانات والمواد في مكان واحد.',
    modeFocus: '🎯 تركيز', modeShort: '☕ راحة قصيرة', modeLong: '🌴 راحة طويلة',
    start: '▶ ابدأ', pause: '⏸ وقّف', resume: '▶ كمّل', reset: '↺ من الأول', skip: '⏭ تخطّي',
    noSubject: 'من غير مادة', noTask: 'من غير مهمة', sessionOf: 'جلسة {n} من {total}',
    todayStudy: 'النهارده: {min} دقيقة / الهدف {goal} ساعة', logManual: '✍️ سجّل وقت مذاكرة بإيدك', minutesPh: 'دقايق', log: 'سجّل',
    loggedMin: 'اتسجّل {min} دقيقة', focusDone: 'جلسة التركيز خلصت! +{xp} XP', breakDone: 'الراحة خلصت — جاهز تركّز؟',
    focusStarted: 'التركيز بدأ: {name}', timerRunning: 'فيه تايمر شغال بالفعل.',
    streakDays: 'يوم ورا بعض', bestStreak: 'أحسن رقم: {n} يوم', freezesLeft: '🧊 أيام الحماية الباقية الأسبوع ده: {n}',
    todayCounted: '✅ النهارده اتحسب في السلسلة', todayNeeds: 'خلّص {tasks} مهمة أو ذاكر {min} دقيقة النهارده عشان السلسلة متقطعش',
    todayNeedsTasks: 'خلّص {tasks} مهمة النهارده عشان السلسلة متقطعش', todayNeedsMin: 'ذاكر {min} دقيقة النهارده عشان السلسلة متقطعش',
    exams: '📝 الامتحانات', addExam: '+ امتحان جديد', noExams: 'مفيش امتحانات جاية. ضيف امتحان عشان تشوف العد التنازلي.',
    daysLeft: 'فاضل {n} يوم', dayLeft: 'فاضل يوم', examTodayLbl: 'النهارده!', examPast: 'خلص', showPast: 'اعرض الامتحانات اللي فاتت',
    subjectsWeek: '📚 المواد الأسبوع ده', hoursOf: '{h} / {target} ساعة', noTarget: '{h} ساعة (من غير هدف)',
    newExam: 'امتحان جديد', editExam: 'تعديل الامتحان', examTitle: 'اسم الامتحان *', examTitlePh: 'مثلاً: ميدترم فيزيا', time: 'الساعة',
    save: 'احفظ', examSaved: 'الامتحان اتحفظ!', examDeleted: 'الامتحان اتمسح.', confirmDeleteExam: 'تمسح الامتحان ده؟', titleRequired: 'لازم الاسم والتاريخ.',

    weekInReview: 'مراجعة الأسبوع', totalXp: 'مجموع الـ XP', starsEarned: 'النجوم', currentLevel: 'الليفل',
    tasksCompleted: 'المهام اللي خلصت', pctDone: '{pct}% خلص', benefits: 'استفدت إيه', negative: 'السلبيات',
    levelProg: 'تقدّم الليفل', improvements: 'اتحسنت في إيه', noBenefits: 'لسه مكتبتش حاجة.',
    noNegative: 'مفيش سلبيات.', noImprovements: 'لسه مكتبتش حاجة.',
    badges: '🎖️ الشارات', dayByDay: '📅 يوم بيوم', addEntry: 'إضافة', entry: 'النص', writeHere: 'اكتب هنا...',
    addBenefit: 'ضيف استفادة', addNegative: 'ضيف سلبية', addImprovement: 'ضيف تحسّن', entrySaved: 'اتحفظ!',
    studyMinShort: '{min} دقيقة',

    statsTitle: '📊 الإحصائيات', statsSub: 'اعرف بتذاكر إمتى وقد إيه وإيه.',
    hoursWeek: 'ساعات المذاكرة الأسبوع ده', avgDay: 'المتوسط في اليوم', sessions: 'جلسات التركيز', bestHour: 'أحسن ساعة تركيز',
    chartDaily: 'دقايق المذاكرة في كل يوم', chartSubjects: 'دقايق المذاكرة لكل مادة (الأسبوع ده)',
    chartHours: 'دقايق التركيز حسب ساعة اليوم (آخر 30 يوم)', chartHeatmap: 'نشاط المذاكرة اليومي (آخر {n} أسبوع)',
    noData: 'مفيش جلسات مذاكرة لسه. شغّل تايمر التركيز والرسومات هتتملي.', less: 'أقل', more: 'أكتر',
    bestHourText: 'إنت بتركّز أكتر حوالين الساعة {h}', minutes: 'دقيقة', other: 'تاني / من غير مادة', table: 'عرض كجدول',

    partnerZone: 'ركن الشريك', partnerSub: 'نافس صاحبك. والتزموا سوا.', yourCode: 'كود الدعوة بتاعك',
    yourCodeDesc: 'ابعت الكود ده لصاحبك عشان يتوصل بيك.', codeResets: 'الكود بيتغير كل أسبوع.',
    connectPartner: 'اتوصل بشريك', connectDesc: 'اكتب كود صاحبك. انتو الاتنين هتشوفوا تقدّم بعض.',
    codePh: 'اكتب كود الشريك (مثلاً QUEST-XXXX)', connect: 'اتوصل', disconnect: 'افصل',
    xpWeek: 'XP الأسبوع ده', tasksDone: 'مهام خلصت', level: 'الليفل', studyHours: 'ساعات مذاكرة',
    headToHead: '⚔️ وش لوش (الأسبوع ده)', you: 'إنت', vs: 'ضد',
    invalidCode: 'الكود غلط. اطلب من صاحبك يبعتلك الكود بتاعه.', ownCode: 'ده الكود بتاعك إنت!',
    partnerNotFound: 'حساب الشريك مش موجود.', connected: 'اتوصلت بـ {name}!', disconnected: 'اتفصلت عن الشريك.',
    connectFailed: 'التوصيل فشل: {msg}', codeCopied: 'الكود اتنسخ!',
    studyingNow: '🟢 بيذاكر دلوقتي{subj} — فاضل {min} دقيقة', notStudying: '⚪ مش بيذاكر دلوقتي',
    nudge: '👊 نكزة', nudgeSent: 'النكزة وصلت لـ {name}!', nudgeCooldown: 'استنى {min} دقيقة كمان قبل ما تنكز تاني.',
    nudgeReceived: '{name} نكزك — يلا ذاكر! 👊', nudgeFailed: 'النكزة موصلتش (ممكن يكون قافل النكزات).',
    challenge: '🏁 تحدّي الأسبوع', challengeDesc: 'حط هدفك إنت للأسبوع ده. صاحبك هيشوفه برضه.',
    chType: 'النوع', chTarget: 'الهدف', chHours: 'ساعات مذاكرة', chXp: 'XP', chTasks: 'مهام خلصت',
    chSaved: 'التحدّي اتحفظ!', chProgress: '{val} / {target}', chWon: '🏆 خلّصته!', partnerChallenge: 'تحدّي {name}',
    noChallenge: 'مفيش تحدّي', choosePartner: 'الشريك:',

    settingsTitle: '⚙️ الإعدادات', saveSettings: 'احفظ الإعدادات', settingsSaved: 'الإعدادات اتحفظت!', resetDefaults: 'رجّع الافتراضي',
    confirmReset: 'ترجّع كل الإعدادات للافتراضي؟',
    secGeneral: '🌐 عام', secXp: '⚡ الـ XP والمكافآت', secStudy: '🍅 تايمر التركيز والمذاكرة', secExams: '📝 الامتحانات',
    secStreak: '🔥 السلسلة', secNotifs: '🔔 الإشعارات', secPartner: '🤝 الشريك', secStats: '📊 الإحصائيات',
    setLanguage: 'اللغة', setWeekStart: 'الأسبوع بيبدأ يوم', setDefaultView: 'شكل الجدول الافتراضي',
    setTtStart: 'أول ساعة في الجدول (0–23)', setTtEnd: 'آخر ساعة في الجدول (0–23)',
    setXpLow: 'XP للأولوية القليلة', setXpMedium: 'XP للأولوية المتوسطة', setXpHigh: 'XP للأولوية العالية', setXpCritical: 'XP للأولوية الحرجة',
    setStars: 'XP اليوم المطلوب لـ 1–5 نجوم (افصل بفاصلة)', setLevels: 'مجموع XP المطلوب لليفلات 1–10 (افصل بفاصلة)',
    setFocus: 'مدة التركيز (دقيقة)', setShort: 'راحة قصيرة (دقيقة)', setLong: 'راحة طويلة (دقيقة)', setLongEvery: 'راحة طويلة بعد كام جلسة',
    setXpSession: 'XP لكل جلسة تركيز', setAutoBreak: 'ابدأ الراحة أوتوماتيك', setAutoFocus: 'ابدأ التركيز اللي بعده أوتوماتيك',
    setSound: 'صوت لما التايمر يخلص', setDailyGoal: 'هدف المذاكرة اليومي (ساعة)',
    setBoost: 'علّي أولوية المهام لما الامتحان يقرّب', setBoostDays: 'علّيها درجة لما الامتحان يبقى خلال (يوم)',
    setCritDays: 'خليها حرجة لما الامتحان يبقى خلال (يوم)', setExamRemind: 'فكّرني قبل الامتحان بكام يوم (افصل بفاصلة)',
    setMinTasks: 'عدد المهام المطلوبة في اليوم للسلسلة (0 = تجاهل)', setMinMinutes: 'دقايق المذاكرة المطلوبة في اليوم للسلسلة (0 = تجاهل)',
    setFreezes: 'أيام حماية السلسلة في الأسبوع (أيام بتتسامح فيها)',
    setNotifs: 'فعّل الإشعارات', setTaskLead: 'فكّرني قبل المهمة بـ (دقيقة، 0 = لأ)',
    setDailyRem: 'تذكير يومي بالمذاكرة', setDailyRemTime: 'معاد التذكير اليومي', setNotifExams: 'تذكير الامتحانات',
    setNotifPomo: 'تنبيه لما التايمر يخلص', setNotifNudge: 'تنبيه نكزات الشريك',
    setShareStatus: 'خلّي شريكي يشوف لما أكون بذاكر', setAllowNudges: 'اسمح لشريكي ينكزني',
    setNudgeCooldown: 'دقايق بين كل نكزة والتانية', setHeatWeeks: 'طول خريطة النشاط (أسابيع)',
    notifNote: 'التذكيرات بتشتغل طول ما WeeklyQuest مفتوح (في تاب أو كتطبيق متسطّب).',
    sun: 'الحد', mon: 'الاتنين', sat: 'السبت', invalidNumber: '"{field}" لازم يكون رقم من {min} لـ {max}.',
    invalidList: '"{field}" محتاج {n} أرقام كل واحد أكبر من اللي قبله.', streakNeedsOne: 'السلسلة محتاجة شرط واحد على الأقل أكبر من 0.',
    ttRange: 'أول ساعة في الجدول لازم تبقى قبل آخر ساعة.', critBeforeBoost: 'أيام "حرجة" لازم تبقى أقل من أو تساوي أيام "علّيها درجة".',

    nTaskSoon: '⏰ "{name}" هتبدأ بعد {min} دقيقة', nDaily: '📚 ذاكرت {min} من {goal} دقيقة النهارده. كمّل!',
    nExam: '📝 {title} فاضل عليه {n} يوم', nExamToday: '📝 {title} النهارده. بالتوفيق!',
    nFocusDone: '🎯 جلسة التركيز خلصت! خد راحة.', nBreakDone: '☕ الراحة خلصت. يلا نركّز!',

    dayNamesShort: 'حد,اتنين,تلات,أربع,خميس,جمعة,سبت',
    lvlNames: 'مبتدئ,متدرّب,مجتهد,ماهر,خبير,أستاذ,أستاذ كبير,بطل,أسطورة,خارق',
  },
};

let lang = localStorage.getItem('wq_lang') || 'en';

export function getLang() { return lang; }
export function locale() { return lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US'; }

export function t(key, vars) {
  let s = DICT[lang]?.[key] ?? DICT.en[key] ?? key;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k]);
  return s;
}

export function dayNamesShort() { return t('dayNamesShort').split(','); }

export function setLang(newLang) {
  lang = newLang === 'ar' ? 'ar' : 'en';
  localStorage.setItem('wq_lang', lang);
  applyStaticTranslations();
}

export function applyStaticTranslations(root = document) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
}
