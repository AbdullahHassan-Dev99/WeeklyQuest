// ─── i18n.js ──────────────────────────────────────────
// English / Arabic translations + RTL switching.
// Static HTML uses data-i18n / data-i18n-ph / data-i18n-title attributes.
// Dynamic strings use t('key', { var: value }).

const DICT = {
  en: {
    // Brand / auth
    tagline: 'Track. Level Up. Conquer.', showPassword: 'Show password', hidePassword: 'Hide password', copy: 'Copy', focusLenLabel: 'Focus length', taskLabel: 'Task',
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
    'auth/invalid-login-credentials': 'Invalid email or password.', 'auth/network-request-failed': 'No internet connection. Check it and try again.',
    'auth/user-disabled': 'This account was disabled.',
    somethingWrong: 'Something went wrong. Try again.', offlineStart: 'No internet right now. Your data will show when it is back.',

    // Tabs / header
    tabSchedule: 'My Tasks', tabStudy: 'Study', tabWeekly: 'My Week', tabStats: 'My Stats', tabPartner: 'Study Buddy',
    settings: 'Settings', logout: 'Logout', language: 'العربية', enableNotifs: 'Enable notifications', until: 'until {time}', installApp: 'Install app',
    notifsOn: 'Notifications enabled', notifsBlocked: 'Notifications are blocked in your browser settings.',
    notifsUnsupported: 'This browser does not support notifications.', chooseTheme: '🎨 Choose Theme',
    streakTitle: 'Day streak',

    // Schedule
    dailySchedule: 'Daily Schedule', pickDate: 'Pick Date', today: 'Today', prev: '← Prev', next: 'Next →',
    todayLabel: 'Today:', addTask: '+ Add Quest', filters: 'Filters', subjects: 'Subjects',
    viewTable: 'Table', viewTimetable: 'By Hour', viewCards: 'Cards', viewWeek: 'Week', weekHint: 'Each row is a day and each column an hour. Click an empty box to add a task there, or click a task to open it.', anytimeCol: 'Anytime',
    priority: 'Priority:', subjectLbl: 'Subject:', status: 'Status:', all: 'All', pending: 'Pending', done: 'Done',
    allSubjects: 'All Subjects', thTime: 'Time', thQuest: 'Quest & Notes', thSubject: 'Subject',
    thPrio: 'Priority / XP', thStatus: 'Status', thActions: 'Actions',
    noQuestsDay: 'No quests scheduled for this day.', addQuestDay: '+ Add Quest for This Day',
    noQuests: 'No quests yet. Add your first task to begin your journey!',
    untimed: 'Tasks without a time', timeHint: 'With a time, the task shows in every view, including By Hour. Clear the time for an "anytime" task.', filteredOut: '{n} tasks on this day are hidden by the filters.', clearFilters: 'Show all', untimedNote: 'These have no time, so they are not on the hourly grid below. Press ⏰ on a task to give it a time.', setTime: 'Set a time', outsideHours: 'Outside the hours shown ({from}–{to}). You can change them in Settings.', questsN: '{n} quests', nowIs: 'Now: {time}', amHalf: 'AM · 12 AM – 11 AM', pmHalf: 'PM · 12 PM – 11 PM', addAt: '+ Add at {time}', anytime: 'Anytime',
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
    studyZone: 'Study', studySub: 'Focus, exams and subjects in one place.',
    studyTasks: 'Study tasks', dayToDay: 'Day', weeklyRange: 'Week', addNew: '+ New', addFromTasks: 'From your tasks', addNewTask: 'New task',
    noStudyTasks: 'No study tasks yet. Press + New to add one.', pickTaskTitle: 'Add from your tasks', pickTaskHint: 'Your tasks from My Tasks for the days shown. Pick the ones you want to study.',
    pickNone: 'No tasks here that aren\'t already in Study.', addedToStudy: 'Added to Study', studyTaskAdded: 'Study task added', removedFromStudy: 'Removed from Study',
    confirmRemoveStudy: 'Remove this task from Study? It stays in My Tasks.', confirmDeleteStudy: 'Delete this task? It was made in Study, so it will be deleted completely.',
    focusOn: 'Focus on this', remove: 'Remove', rangeToday: 'Today, {date}', rangeWeek: 'This week: {from} – {to}', nothingThisDay: 'Nothing',
    treeSeed: 'Start focusing to plant a tree', treeGrowing: 'Your tree is growing… {pct}%', treeDone: 'Tree grown! 🌳', treeBreak: 'Break time — the cat is waiting for an apple 🐈',
    forestToday: 'Trees today: {n}', minShort: 'min', customLen: 'Custom', customLenInvalid: 'Enter minutes from 1 to 180.', focusLenSet: 'Focus is now {min} min', moneyToday: '+${amt} today', walletTitle: 'Earned from focus time (${rate} per minute)',
    modeFocus: 'Focus', modeShort: 'Short break', modeLong: 'Long break',
    start: '▶ Start', pause: '⏸ Pause', resume: '▶ Resume', reset: '↺ Reset', skip: '⏭ Skip',
    noSubject: 'No subject', noTask: 'No task', sessionOf: 'Session {n} of {total}',
    todayStudy: 'Today: {min} min / {goal} h goal', logManual: 'Log study time manually', minutesPh: 'Minutes', log: 'Log',
    loggedMin: 'Logged {min} min', focusDone: 'Focus session complete! +{xp} XP', breakDone: 'Break over — ready to focus?',
    focusStarted: 'Focus started: {name}', timerRunning: 'A timer is already running.',
    streakDays: '{n} day streak', streakOne: '1 day streak', bestStreak: 'Best: {n} days', freezesLeft: '🧊 Freezes left this week: {n}',
    todayCounted: '✅ Today counts toward your streak', todayNeeds: 'Finish {tasks} tasks or study {min} min today to keep it',
    todayNeedsTasks: 'Finish {tasks} tasks today to keep it', todayNeedsMin: 'Study {min} min today to keep it',
    exams: 'Exams', addExam: '+ Add Exam', noExams: 'No upcoming exams. Add one to see a countdown.',
    daysLeft: '{n} days left', dayLeft: '1 day left', examTodayLbl: 'Today!', examPast: 'Done', showPast: 'Show past exams',
    subjectsWeek: '📚 Subjects this week', hoursOf: '{h} / {target} h', noTarget: '{h} h (no target)',
    newExam: 'New Exam', editExam: 'Edit Exam', examTitle: 'Exam title *', examTitlePh: 'e.g. Physics Midterm', time: 'Time',
    save: 'Save', examSaved: 'Exam saved!', examDeleted: 'Exam deleted.', confirmDeleteExam: 'Delete this exam?', titleRequired: 'Title and date are required.',

    // Weekly
    weekInReview: 'Weekly Recap', totalXp: 'Total XP', starsEarned: 'Stars Earned', currentLevel: 'Current Level',
    tasksCompleted: 'Tasks Completed', pctDone: '{pct}% Done', benefits: 'Benefits Gained', negative: 'Negative Feedback',
    levelProg: 'Level Progression', improvements: 'How I Improved', noBenefits: 'No benefits recorded yet.',
    noNegative: 'Nothing negative noted.', noImprovements: 'No improvements recorded yet.',
    badges: 'Achievement Badges', dayByDay: 'Day by Day', addEntry: 'Add Entry', entry: 'Entry', writeHere: 'Write here...',
    addBenefit: 'Add Benefit', addNegative: 'Add Negative', addImprovement: 'Add Improvement', entrySaved: 'Entry saved!',
    studyMinShort: '{min} min',

    // Stats
    statsTitle: 'Statistics', statsSub: 'See how, when and what you study.',
    hoursWeek: 'Study hours', avgDay: 'Average per day', sessions: 'Focus sessions', bestHour: 'Best focus hour (last 30 days)',
    chartDaily: 'Study minutes per day', chartSubjects: 'Study minutes by subject',
    chartHours: 'Focus minutes by hour of day (last 30 days)', chartHeatmap: 'Daily study activity (last {n} weeks)',
    noData: 'No study sessions yet. Start a focus timer to fill these charts.', less: 'Less', more: 'More',
    bestHourText: 'You focus most around {h}', minutes: 'min', other: 'Other / no subject', table: 'Table view',

    // Partner
    partnerZone: 'Partner Zone', partnerSub: 'Challenge a friend. Stay accountable.', yourCode: 'Your Invite Code',
    yourCodeDesc: 'Share this code with your partner so they can connect to you.', codeResets: 'Code changes every Sunday.',
    connectPartner: 'Connect with Partner', connectDesc: "Enter your partner's invite code. You will both see each other's progress.",
    codePh: 'Enter partner code (e.g. QUEST-XXXX)', connect: 'Connect', disconnect: 'Disconnect',
    xpWeek: 'XP This Week', tasksDone: 'Tasks Done', level: 'Level', studyHours: 'Study Hours',
    headToHead: 'Head to Head (this week)', you: 'You', vs: 'VS',
    invalidCode: 'Invalid invite code. Ask your partner to share theirs.', ownCode: "That's your own code!", oldCode: 'This code is from another week. Ask your partner for the new one (it changes every Sunday).',
    partnerNotFound: 'Partner account not found.', connected: 'Connected with {name}!', disconnected: 'Disconnected from partner.',
    connectFailed: 'Failed to connect: {msg}', codeCopied: 'Invite code copied!',
    studyingNow: '🟢 Studying now{subj} — {min} min left', notStudying: '⚪ Not studying right now',
    nudge: '👊 Nudge', nudgeSent: 'Nudge sent to {name}!', nudgeCooldown: 'Wait {min} more min before nudging again.',
    nudgeReceived: '{name} nudged you — time to study! 👊', nudgeFailed: 'Could not send nudge (they may have turned nudges off).',
    challenge: 'Weekly Challenge', challengeDesc: 'Set your own target for this week. Your partner sees it too.',
    chType: 'Type', chTarget: 'Target', chHours: 'Study hours', chXp: 'XP', chTasks: 'Tasks done',
    chSaved: 'Challenge saved!', chProgress: '{val} / {target}', chWon: '🏆 Completed!', partnerChallenge: "{name}'s challenge",
    noChallenge: 'No challenge set', choosePartner: 'Partner:',

    // Settings
    settingsTitle: 'Settings', saveSettings: 'Save Settings', settingsSaved: 'Settings saved!', resetDefaults: 'Reset to defaults',
    confirmReset: 'Reset all settings to defaults? What the AI remembers about you and your saved skills stay.',
    secGeneral: '🌐 General', secXp: '⚡ XP & Rewards', secStudy: '🍅 Focus Timer & Study', secExams: '📝 Exams',
    secStreak: '🔥 Streak', secNotifs: '🔔 Notifications', secPartner: '🤝 Partner', secStats: '📊 Stats', secFiles: '📎 Files', secAssistant: '🤖 Assistant', setAiEnabled: 'Show the assistant button', setAiAsk: 'Ask me about anything I didn\'t say (day, time, priority…)', setAiPlanMin: 'Study plan: minutes per session', setAiPlanHour: 'Study plan: start hour (0–23)', setAiClaude: '✨ Use the smart AI (off = only the basic assistant)', setAiClaudeUrl: 'Your own AI server link (optional)', aiClaudeNote: 'The AI is ready for everyone, nothing to set up. Leave the link empty unless you run your own server.', invalidUrl: '{field} must be a link starting with https://', setMaxFileMB: 'Biggest file I can attach (MB)',
    attachments: 'Files & links', addFile: 'Add file', addLink: 'Add link', linkNamePh: 'Name (optional)',
    attHint: 'PDFs, pictures, short videos, any file up to {mb} MB. For long videos, add a link (YouTube, Drive…).',
    fileTooBig: '"{name}" is {size}. The limit is {mb} MB. Upload it to Drive/YouTube and add a link instead.',
    badLink: 'That doesn\'t look like a link', uploading: 'Uploading {i}/{n}… {pct}%', openFailed: 'Couldn\'t open the file: {msg}', fileMissing: 'it was deleted',
    removeAtt: 'Remove', notSavedYet: 'not saved yet', attCount: '{n} files/links',
    setLanguage: 'Language', setWeekStart: 'Week starts on', setDefaultView: 'Default schedule view',
    setTtStart: 'Week view: first hour', setTtEnd: 'Week view: last hour',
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
    ttRange: 'The first hour must be before the last hour.', critBeforeBoost: 'Critical days must be ≤ boost days.',

    // Notifications
    nTaskSoon: '⏰ "{name}" starts in {min} min', nTaskNow: '⏰ "{name}" starts now', nDaily: "📚 You've studied {min} of {goal} min today. Keep going!",
    nExam: '📝 {title} is in {n} days', nExamToday: '📝 {title} is today. Good luck!',
    nFocusDone: '🎯 Focus session done! Take a break.', nBreakDone: '☕ Break is over. Back to focus!',

    // Misc
    dayNamesShort: 'Sun,Mon,Tue,Wed,Thu,Fri,Sat',
    lvlNames: 'Novice,Apprentice,Journeyman,Adept,Expert,Master,Grand Master,Champion,Legend,Mythic',
    // Guide / onboarding
    guideMenu: 'How to use', editName: 'Change my name', helpTitle: 'How it works',
    nameTitle: '✏️ Your name', nameSaved: 'Name updated',
    xpTitle: 'XP: points you earn by finishing tasks and studying. Click for help.',
    starsTitle: "Today's stars: you get more stars the more XP you earn today. Click for help.",
    streakTitleLong: 'Streak: days in a row you studied. Click for help.',
    guideTitle: '👋 Welcome! Here is how it works',
    guideIntro: 'Everything here is about one idea: plan your study → do it → earn points.',
    guideStepsHead: 'Start in 4 steps',
    g1: '<b>My Tasks</b> → press <b>Subjects</b> and add your subjects (Math, Physics...).',
    g2: 'Press <b>+ Add Quest</b>, pick the day, time and subject.',
    g3: 'When you finish a task, tick it ✅ and you earn <b>XP</b>.',
    g4: 'Go to <b>Study</b> and press ▶ to start a focus timer. Every session adds XP and counts toward your streak.',
    guideTabsHead: 'What each tab does',
    gtSchedule: '📋 <b>My Tasks</b>: your plan for each day.',
    gtStudy: '🍅 <b>Study</b>: a focus timer that grows a tree, and the tasks you want to study.',
    gtWeekly: '🗓️ <b>My Week</b>: your week at a glance, level and badges.',
    gtStats: '📊 <b>My Stats</b>: charts of how much you studied and when.',
    gtPartner: '🤝 <b>Study Buddy</b>: connect with a friend and see each other’s progress.',
    guideTopHead: 'The icons at the top',
    gtStreak: '🔥 <b>Streak</b>: days in a row you studied. Miss a day and it resets.',
    gtXP: '⚡ <b>XP</b>: your total points. More XP = higher level.',
    gtStars: '🎨 <b>The coloured square</b>: change the theme.',
    gtAvatar: '🙂 <b>Your initials</b>: menu with settings, language, your name and this guide.',
    guideFoot: '🤖 The robot in the corner is your AI assistant: ask it to add tasks, plan your week or explain a lesson. Every number (XP, timer length, goals...) can be changed from ⚙️ Settings.',
    gotIt: 'Got it, let’s go!',
    hintSchedule: 'Add your tasks for each day here. Tick a task when you finish it to earn XP.',
    hintStudy: 'Start the timer and watch your tree grow. Add the tasks you want to study with + New.',
    hintWeekly: 'A summary of your week: XP per day, your level, badges and notes.',
    hintStats: 'Charts of your study time. Hover over any bar to see the exact number.',
    hintPartner: 'Copy your code and send it to a friend, or paste theirs, to follow each other.',
    endBeforeStart: 'End time must be after the start time.', endNeedsStart: 'Add a start time too.',
    subjectExists: '"{name}" already exists.', logInvalid: 'Enter minutes between 1 and 1440.',
    confirmDisconnect: 'Disconnect from {name}? You will stop seeing each other\'s progress.',
    copyFailed: 'Copy this code: {code}', hoursMin: '{h}h {m}m',
    accountBanned: 'This account was suspended by the admin.',
    adminOpen: 'Open the admin page', adminTitle: 'Admin', adminCount: '{n} users · {b} kicked', adminSearch: 'Search name or email',
    adminRefresh: 'Refresh', adminBack: 'Back', adminName: 'Name', adminJoined: 'Joined', adminProgress: 'Progress', adminRole: 'Role', adminStatus: 'Status',
    adminLoading: 'Loading users…', adminNone: 'No users match.', adminActive: 'Active', adminBanned: 'Kicked',
    adminKick: 'Kick', adminUnban: 'Unban', adminReset: 'Reset password',
    adminPassHint: 'Passwords are stored scrambled and can\'t be shown',
    adminPassNote: 'Passwords can\'t be shown: Firebase only keeps a scrambled copy that no one can read. Use "Reset password" to email the user a link to set a new one.',
    adminResetHint: 'Email this user a link to choose a new password',
    adminKickConfirm: 'Kick {name}? They will be signed out and can\'t use WeeklyQuest until you unban them.',
    adminUnbanConfirm: 'Unban {name}? They can sign in again.', adminKicked: '{name} was kicked', adminUnbanned: '{name} was unbanned',
    adminResetConfirm: 'Send a password-reset email to {email}?', adminResetSent: 'Reset email sent to {email}',
    adminRoleSaved: '{name} is now {role}', adminNoAccess: 'No access yet. Publish the new firestore.rules in the Firebase console (see SETUP.md), then press Refresh.',
    roleOwner: 'Owner', role_member: 'Member', role_moderator: 'Moderator', role_admin: 'Admin',
    hideHint: 'Hide',
  },

  ar: {
    tagline: 'تابع. اطلع ليفل. اكسب.', showPassword: 'إظهار الباسورد', hidePassword: 'إخفاء الباسورد', copy: 'نسخ', focusLenLabel: 'مدة التركيز', taskLabel: 'المهمة',
    welcomeBack: 'أهلاً بيك تاني', email: 'الإيميل', password: 'الباسورد',
    forgotPassword: 'نسيت الباسورد؟', login: 'دخول', loggingIn: 'جاري الدخول...',
    noAccount: 'معندكش حساب؟', createOne: 'اعمل حساب',
    resetPassword: 'استرجاع الباسورد', resetDesc: 'اكتب إيميلك وهنبعتلك لينك تغيّر بيه الباسورد.',
    sendResetLink: 'ابعت اللينك', sendingLink: 'جاري الإرسال...', rememberPassword: 'افتكرت الباسورد؟', backToLogin: 'ارجع للدخول',
    createAccount: 'إنشاء حساب', creating: 'جاري الإنشاء...', displayName: 'الاسم', haveAccount: 'عندك حساب؟',
    namePh: 'مثلاً: أحمد', passPh: '\u20676 حروف على الأقل\u2069',
    fillAll: 'املا كل الخانات.', enterEmail: 'اكتب الإيميل بتاعك.',
    resetSent: 'بعتنالك إيميل تغيير الباسورد! شوف الـ Inbox (والـ Spam).', resetSentToast: 'الإيميل اتبعت!',
    passShort: 'الباسورد لازم يكون 6 حروف على الأقل.',
    'auth/user-not-found': 'مفيش حساب بالإيميل ده.', 'auth/wrong-password': 'الباسورد غلط.',
    'auth/email-already-in-use': 'الإيميل ده متسجل قبل كده.', 'auth/invalid-email': 'الإيميل مش صحيح.',
    'auth/weak-password': 'الباسورد لازم يكون 6 حروف على الأقل.', 'auth/too-many-requests': 'محاولات كتير. استنى شوية.',
    'auth/invalid-credential': 'الإيميل أو الباسورد غلط.', 'auth/missing-email': 'اكتب الإيميل.',
    'auth/invalid-login-credentials': 'الإيميل أو الباسورد غلط.', 'auth/network-request-failed': 'مفيش نت. اتأكد من الاتصال وجرّب تاني.',
    'auth/user-disabled': 'الحساب ده مقفول.',
    somethingWrong: 'حصلت مشكلة. جرّب تاني.', offlineStart: 'مفيش نت دلوقتي. بياناتك هتظهر أول ما يرجع.',

    tabSchedule: 'مهامي', tabStudy: 'المذاكرة', tabWeekly: 'ملخص الأسبوع', tabStats: 'إحصائياتي', tabPartner: 'صاحبي',
    settings: 'الإعدادات', logout: 'خروج', language: 'English', enableNotifs: 'تفعيل الإشعارات', until: 'لحد {time}', installApp: 'نزّل الموقع كبرنامج',
    notifsOn: 'الإشعارات اتفعّلت', notifsBlocked: 'الإشعارات مقفولة من إعدادات المتصفح.',
    notifsUnsupported: 'المتصفح ده مش بيدعم الإشعارات.', chooseTheme: '🎨 اختار الثيم',
    streakTitle: 'أيام ورا بعض',

    dailySchedule: 'جدول اليوم', pickDate: 'اختار يوم', today: 'النهارده', prev: '→ قبل', next: 'بعد ←',
    todayLabel: 'النهارده:', addTask: '+ مهمة جديدة', filters: 'فلترة', subjects: 'المواد',
    viewTable: 'جدول', viewTimetable: 'بالساعة', viewCards: 'كروت', viewWeek: 'الأسبوع', weekHint: 'كل صف يوم، وكل عمود ساعة. دوس على أي خانة فاضية تضيف فيها مهمة، أو دوس على المهمة تفتحها.', anytimeCol: 'أي وقت',
    priority: 'الأولوية:', subjectLbl: 'المادة:', status: 'الحالة:', all: 'الكل', pending: 'لسه', done: 'خلصت',
    allSubjects: 'كل المواد', thTime: 'الوقت', thQuest: 'المهمة والملاحظات', thSubject: 'المادة',
    thPrio: 'الأولوية / XP', thStatus: 'الحالة', thActions: 'إجراءات',
    noQuestsDay: 'مفيش مهام في اليوم ده.', addQuestDay: '+ ضيف مهمة لليوم ده',
    noQuests: 'مفيش مهام لسه. ضيف أول مهمة وابدأ!',
    untimed: 'مهام من غير معاد', timeHint: 'لما يكون للمهمة وقت بتظهر في كل العروض، ومنها بالساعة. امسح الوقت لو عايزها مهمة "في أي وقت".', filteredOut: 'في {n} مهمة في اليوم ده مستخبية بسبب الفلاتر.', clearFilters: 'اعرض الكل', untimedNote: 'المهام دي ملهاش ساعة، عشان كده مش ظاهرة في الجدول اللي تحت. دوس ⏰ على المهمة وحدد لها ساعة.', setTime: 'حدد ساعة', outsideHours: 'برّه الساعات اللي ظاهرة ({from}–{to}). تقدر تغيّرها من الإعدادات.', questsN: '{n} مهام', nowIs: 'دلوقتي: {time}', amHalf: 'صباحاً · 12 ص – 11 ص', pmHalf: 'مساءً · 12 م – 11 م', addAt: '+ ضيف الساعة {time}', anytime: 'أي وقت',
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

    studyZone: 'المذاكرة', studySub: 'التركيز والامتحانات والمواد في مكان واحد.',
    studyTasks: 'مهام المذاكرة', dayToDay: 'يوم بيوم', weeklyRange: 'الأسبوع', addNew: '+ جديد', addFromTasks: 'من مهامك', addNewTask: 'مهمة جديدة',
    noStudyTasks: 'لسه مفيش مهام مذاكرة. دوس + جديد عشان تضيف.', pickTaskTitle: 'ضيف من مهامك', pickTaskHint: 'دي مهامك من صفحة مهامي للأيام اللي ظاهرة. اختار اللي عايز تذاكره.',
    pickNone: 'مفيش مهام هنا مش مضافة للمذاكرة.', addedToStudy: 'اتضافت للمذاكرة', studyTaskAdded: 'مهمة المذاكرة اتضافت', removedFromStudy: 'اتشالت من المذاكرة',
    confirmRemoveStudy: 'تشيل المهمة دي من المذاكرة؟ هتفضل موجودة في مهامي.', confirmDeleteStudy: 'تمسح المهمة دي؟ اتعملت من صفحة المذاكرة، فهتتمسح خالص.',
    focusOn: 'ركّز عليها', remove: 'شيل', rangeToday: 'النهارده، {date}', rangeWeek: 'الأسبوع ده: {from} – {to}', nothingThisDay: 'مفيش',
    treeSeed: 'ابدأ تركيز عشان تزرع شجرة', treeGrowing: 'الشجرة بتكبر… {pct}%', treeDone: 'الشجرة كبرت! 🌳', treeBreak: 'وقت راحة — القطة مستنية تفاحة تقع 🐈',
    forestToday: 'شجر النهارده: {n}', minShort: 'د', customLen: 'وقت تاني', customLenInvalid: 'اكتب دقايق من 1 لـ 180.', focusLenSet: 'التركيز بقى {min} دقيقة', moneyToday: '+${amt} النهارده', walletTitle: 'فلوس من وقت التركيز (${rate} لكل دقيقة)',
    modeFocus: 'تركيز', modeShort: 'راحة قصيرة', modeLong: 'راحة طويلة',
    start: '▶ ابدأ', pause: '⏸ وقّف', resume: '▶ كمّل', reset: '↺ من الأول', skip: '⏭ تخطّي',
    noSubject: 'من غير مادة', noTask: 'من غير مهمة', sessionOf: 'جلسة {n} من {total}',
    todayStudy: 'النهارده: {min} دقيقة / الهدف {goal} ساعة', logManual: 'سجّل وقت مذاكرة بإيدك', minutesPh: 'دقايق', log: 'سجّل',
    loggedMin: 'اتسجّل {min} دقيقة', focusDone: 'جلسة التركيز خلصت! +{xp} XP', breakDone: 'الراحة خلصت — جاهز تركّز؟',
    focusStarted: 'التركيز بدأ: {name}', timerRunning: 'فيه تايمر شغال بالفعل.',
    streakDays: '{n} يوم ورا بعض', streakOne: 'يوم واحد', bestStreak: 'أحسن رقم: {n} يوم', freezesLeft: '🧊 أيام الحماية الباقية الأسبوع ده: {n}',
    todayCounted: '✅ النهارده اتحسب في السلسلة', todayNeeds: 'خلّص {tasks} مهمة أو ذاكر {min} دقيقة النهارده عشان السلسلة متقطعش',
    todayNeedsTasks: 'خلّص {tasks} مهمة النهارده عشان السلسلة متقطعش', todayNeedsMin: 'ذاكر {min} دقيقة النهارده عشان السلسلة متقطعش',
    exams: 'الامتحانات', addExam: '+ امتحان جديد', noExams: 'مفيش امتحانات جاية. ضيف امتحان عشان تشوف العد التنازلي.',
    daysLeft: 'فاضل {n} يوم', dayLeft: 'فاضل يوم', examTodayLbl: 'النهارده!', examPast: 'خلص', showPast: 'اعرض الامتحانات اللي فاتت',
    subjectsWeek: '📚 المواد الأسبوع ده', hoursOf: '{h} / {target} ساعة', noTarget: '{h} ساعة (من غير هدف)',
    newExam: 'امتحان جديد', editExam: 'تعديل الامتحان', examTitle: 'اسم الامتحان *', examTitlePh: 'مثلاً: ميدترم فيزيا', time: 'الساعة',
    save: 'احفظ', examSaved: 'الامتحان اتحفظ!', examDeleted: 'الامتحان اتمسح.', confirmDeleteExam: 'تمسح الامتحان ده؟', titleRequired: 'لازم الاسم والتاريخ.',

    weekInReview: 'ملخص الأسبوع', totalXp: 'مجموع الـ XP', starsEarned: 'النجوم', currentLevel: 'الليفل',
    tasksCompleted: 'المهام اللي خلصت', pctDone: '{pct}% خلص', benefits: 'استفدت إيه', negative: 'السلبيات',
    levelProg: 'تقدّم الليفل', improvements: 'اتحسنت في إيه', noBenefits: 'لسه مكتبتش حاجة.',
    noNegative: 'مفيش سلبيات.', noImprovements: 'لسه مكتبتش حاجة.',
    badges: 'الشارات', dayByDay: 'يوم بيوم', addEntry: 'إضافة', entry: 'النص', writeHere: 'اكتب هنا...',
    addBenefit: 'ضيف استفادة', addNegative: 'ضيف سلبية', addImprovement: 'ضيف تحسّن', entrySaved: 'اتحفظ!',
    studyMinShort: '{min} دقيقة',

    statsTitle: 'الإحصائيات', statsSub: 'اعرف بتذاكر إمتى وقد إيه وإيه.',
    hoursWeek: 'ساعات المذاكرة', avgDay: 'المتوسط في اليوم', sessions: 'جلسات التركيز', bestHour: 'أحسن ساعة تركيز (آخر 30 يوم)',
    chartDaily: 'دقايق المذاكرة في كل يوم', chartSubjects: 'دقايق المذاكرة لكل مادة',
    chartHours: 'دقايق التركيز حسب ساعة اليوم (آخر 30 يوم)', chartHeatmap: 'نشاط المذاكرة اليومي (آخر {n} أسبوع)',
    noData: 'مفيش جلسات مذاكرة لسه. شغّل تايمر التركيز والرسومات هتتملي.', less: 'أقل', more: 'أكتر',
    bestHourText: 'إنت بتركّز أكتر حوالين الساعة {h}', minutes: 'دقيقة', other: 'تاني / من غير مادة', table: 'عرض كجدول',

    partnerZone: 'ركن الشريك', partnerSub: 'نافس صاحبك. والتزموا سوا.', yourCode: 'كود الدعوة بتاعك',
    yourCodeDesc: 'ابعت الكود ده لصاحبك عشان يتوصل بيك.', codeResets: 'الكود بيتغير كل يوم حد.',
    connectPartner: 'اتوصل بشريك', connectDesc: 'اكتب كود صاحبك. انتو الاتنين هتشوفوا تقدّم بعض.',
    codePh: 'اكتب كود الشريك (مثلاً QUEST-XXXX)', connect: 'اتوصل', disconnect: 'افصل',
    xpWeek: 'XP الأسبوع ده', tasksDone: 'مهام خلصت', level: 'الليفل', studyHours: 'ساعات مذاكرة',
    headToHead: 'وش لوش (الأسبوع ده)', you: 'إنت', vs: 'ضد',
    invalidCode: 'الكود غلط. اطلب من صاحبك يبعتلك الكود بتاعه.', ownCode: 'ده الكود بتاعك إنت!', oldCode: 'الكود ده بتاع أسبوع تاني. اطلب من صاحبك الكود الجديد (بيتغير كل يوم حد).',
    partnerNotFound: 'حساب الشريك مش موجود.', connected: 'اتوصلت بـ {name}!', disconnected: 'اتفصلت عن الشريك.',
    connectFailed: 'التوصيل فشل: {msg}', codeCopied: 'الكود اتنسخ!',
    studyingNow: '🟢 بيذاكر دلوقتي{subj} — فاضل {min} دقيقة', notStudying: '⚪ مش بيذاكر دلوقتي',
    nudge: '👊 نكزة', nudgeSent: 'النكزة وصلت لـ {name}!', nudgeCooldown: 'استنى {min} دقيقة كمان قبل ما تنكز تاني.',
    nudgeReceived: '{name} نكزك — يلا ذاكر! 👊', nudgeFailed: 'النكزة موصلتش (ممكن يكون قافل النكزات).',
    challenge: 'تحدّي الأسبوع', challengeDesc: 'حط هدفك إنت للأسبوع ده. صاحبك هيشوفه برضه.',
    chType: 'النوع', chTarget: 'الهدف', chHours: 'ساعات مذاكرة', chXp: 'XP', chTasks: 'مهام خلصت',
    chSaved: 'التحدّي اتحفظ!', chProgress: '{val} / {target}', chWon: '🏆 خلّصته!', partnerChallenge: 'تحدّي {name}',
    noChallenge: 'مفيش تحدّي', choosePartner: 'الشريك:',

    settingsTitle: 'الإعدادات', saveSettings: 'احفظ الإعدادات', settingsSaved: 'الإعدادات اتحفظت!', resetDefaults: 'رجّع الافتراضي',
    confirmReset: 'ترجّع كل الإعدادات للافتراضي؟ اللي الـ AI فاكره عنك والـ skills بتاعتك هيفضلوا.',
    secGeneral: '🌐 عام', secXp: '⚡ الـ XP والمكافآت', secStudy: '🍅 تايمر التركيز والمذاكرة', secExams: '📝 الامتحانات',
    secStreak: '🔥 السلسلة', secNotifs: '🔔 الإشعارات', secPartner: '🤝 الشريك', secStats: '📊 الإحصائيات', secFiles: '📎 الملفات', secAssistant: '🤖 المساعد', setAiEnabled: 'اظهر زرار المساعد', setAiAsk: 'اسألني عن أي حاجة مقولتهاش (اليوم، الساعة، الأولوية…)', setAiPlanMin: 'خطة المذاكرة: دقايق كل جلسة', setAiPlanHour: 'خطة المذاكرة: ساعة البداية (0–23)', setAiClaude: '✨ استخدم الـ AI الذكي (لو قفلته، المساعد البسيط بس اللي هيرد)', setAiClaudeUrl: 'رابط سيرفر AI بتاعك إنت (اختياري)', aiClaudeNote: 'الـ AI شغال مع كل الناس ومش محتاج أي إعداد. سيب الرابط فاضي إلا لو عندك سيرفر بتاعك.', invalidUrl: '{field} لازم يكون رابط بيبدأ بـ https://', setMaxFileMB: 'أكبر حجم ملف أقدر أرفعه (ميجا)',
    attachments: 'ملفات ولينكات', addFile: 'ضيف ملف', addLink: 'ضيف لينك', linkNamePh: 'الاسم (اختياري)',
    attHint: 'PDF، صور، فيديوهات قصيرة، أي ملف لحد {mb} ميجا. الفيديوهات الطويلة حطها لينك (يوتيوب، درايف…).',
    fileTooBig: '"{name}" حجمه {size}. الحد {mb} ميجا. ارفعه على درايف/يوتيوب وحطه لينك.',
    badLink: 'ده مش شكل لينك', uploading: 'بيرفع {i}/{n}… {pct}%', openFailed: 'مش عارف أفتح الملف: {msg}', fileMissing: 'اتمسح',
    removeAtt: 'شيل', notSavedYet: 'لسه متحفظش', attCount: '{n} ملفات/لينكات',
    setLanguage: 'اللغة', setWeekStart: 'الأسبوع بيبدأ يوم', setDefaultView: 'شكل الجدول الافتراضي',
    setTtStart: 'عرض الأسبوع: أول ساعة', setTtEnd: 'عرض الأسبوع: آخر ساعة',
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
    ttRange: 'أول ساعة لازم تبقى قبل آخر ساعة.', critBeforeBoost: 'أيام "حرجة" لازم تبقى أقل من أو تساوي أيام "علّيها درجة".',

    nTaskSoon: '⏰ "{name}" هتبدأ بعد {min} دقيقة', nTaskNow: '⏰ "{name}" هتبدأ دلوقتي', nDaily: '📚 ذاكرت {min} من {goal} دقيقة النهارده. كمّل!',
    nExam: '📝 {title} فاضل عليه {n} يوم', nExamToday: '📝 {title} النهارده. بالتوفيق!',
    nFocusDone: '🎯 جلسة التركيز خلصت! خد راحة.', nBreakDone: '☕ الراحة خلصت. يلا نركّز!',

    dayNamesShort: 'حد,اتنين,تلات,أربع,خميس,جمعة,سبت',
    lvlNames: 'مبتدئ,متدرّب,مجتهد,ماهر,خبير,أستاذ,أستاذ كبير,بطل,أسطورة,خارق',
    // Guide / onboarding
    guideMenu: 'إزاي أستخدم الموقع', editName: 'غيّر اسمي', helpTitle: 'إزاي الموقع بيشتغل',
    nameTitle: '✏️ اسمك', nameSaved: 'الاسم اتغيّر',
    xpTitle: 'XP: نقط بتاخدها لما تخلّص مهمة أو تذاكر. دوس للشرح.',
    starsTitle: 'نجوم النهارده: كل ما تجمع XP أكتر النهارده نجومك تزيد. دوس للشرح.',
    streakTitleLong: 'الستريك: عدد الأيام ورا بعض اللي ذاكرت فيها. دوس للشرح.',
    guideTitle: '👋 أهلاً! الموقع بيشتغل كده',
    guideIntro: 'الفكرة كلها: خطّط مذاكرتك ← نفّذها ← اكسب نقط.',
    guideStepsHead: 'ابدأ في 4 خطوات',
    g1: 'من <b>مهامي</b> دوس <b>المواد</b> وضيف موادك (رياضة، فيزيا...).',
    g2: 'دوس <b>+ مهمة جديدة</b> واختار اليوم والوقت والمادة.',
    g3: 'لما تخلّص مهمة علّم عليها ✅ وهتاخد <b>XP</b>.',
    g4: 'روح <b>المذاكرة</b> ودوس ▶ عشان تشغّل التايمر. كل جلسة بتزوّد XP وبتحسب في الستريك.',
    guideTabsHead: 'كل تبويب بيعمل إيه',
    gtSchedule: '📋 <b>مهامي</b>: خطتك لكل يوم.',
    gtStudy: '🍅 <b>المذاكرة</b>: تايمر تركيز بيكبّر شجرة، والمهام اللي عايز تذاكرها.',
    gtWeekly: '🗓️ <b>ملخص الأسبوع</b>: أسبوعك في نظرة، الليفل والإنجازات.',
    gtStats: '📊 <b>إحصائياتي</b>: رسومات بتوضّح ذاكرت قد إيه وإمتى.',
    gtPartner: '🤝 <b>صاحبي</b>: اربط حسابك بصاحبك وتابعوا بعض.',
    guideTopHead: 'الأيقونات اللي فوق',
    gtStreak: '🔥 <b>الستريك</b>: عدد الأيام ورا بعض اللي ذاكرت فيها. لو فوّت يوم بيرجع صفر.',
    gtXP: '⚡ <b>XP</b>: مجموع نقطك كله. كل ما يزيد الليفل بتاعك يعلى.',
    gtStars: '🎨 <b>المربع الملوّن</b>: غيّر الثيم.',
    gtAvatar: '🙂 <b>الحروف بتاعة اسمك</b>: قايمة فيها الإعدادات واللغة واسمك والدليل ده.',
    guideFoot: '🤖 الروبوت اللي في الركن هو المساعد بتاعك: قوله يضيف مهام أو ينظم أسبوعك أو يشرحلك درس. وأي رقم (الـ XP، مدة التايمر، الأهداف...) تقدر تغيّره من ⚙️ الإعدادات.',
    gotIt: 'تمام، يلا بينا!',
    hintSchedule: 'هنا بتحط مهامك لكل يوم. لما تخلّص مهمة علّم عليها عشان تاخد XP.',
    hintStudy: 'شغّل التايمر وشوف الشجرة بتكبر. ضيف المهام اللي عايز تذاكرها من + جديد.',
    hintWeekly: 'ملخص أسبوعك: الـ XP كل يوم، الليفل، الإنجازات والملاحظات.',
    hintStats: 'رسومات لوقت مذاكرتك. قف بالماوس على أي عمود يظهرلك الرقم بالظبط.',
    hintPartner: 'انسخ الكود بتاعك وابعته لصاحبك، أو الصق الكود بتاعه، عشان تتابعوا بعض.',
    endBeforeStart: 'وقت النهاية لازم يكون بعد وقت البداية.', endNeedsStart: 'حط وقت البداية كمان.',
    subjectExists: '"{name}" موجودة قبل كده.', logInvalid: 'اكتب عدد دقايق من 1 لـ 1440.',
    confirmDisconnect: 'تفصل الربط مع {name}؟ مش هتشوفوا تقدّم بعض تاني.',
    copyFailed: 'انسخ الكود ده: {code}', hoursMin: '{h} س {m} د',
    accountBanned: 'الحساب ده اتوقف من الأدمن.',
    adminOpen: 'افتح صفحة الأدمن', adminTitle: 'الأدمن', adminCount: '{n} مستخدم · {b} متطرد', adminSearch: 'دوّر بالاسم أو الإيميل',
    adminRefresh: 'تحديث', adminBack: 'رجوع', adminName: 'الاسم', adminJoined: 'اشترك', adminProgress: 'التقدّم', adminRole: 'الدور', adminStatus: 'الحالة',
    adminLoading: 'بيحمّل المستخدمين…', adminNone: 'مفيش مستخدمين بالاسم ده.', adminActive: 'شغال', adminBanned: 'متطرد',
    adminKick: 'اطرد', adminUnban: 'رجّعه', adminReset: 'ريست للباسورد',
    adminPassHint: 'الباسورد متخزن متشفّر ومينفعش يظهر',
    adminPassNote: 'الباسورد مينفعش يظهر: Firebase بيحتفظ بنسخة متشفّرة محدش يقدر يقراها. استخدم "ريست للباسورد" عشان يوصله إيميل يغيّره منه.',
    adminResetHint: 'ابعت للمستخدم ده إيميل يختار منه باسورد جديد',
    adminKickConfirm: 'تطرد {name}؟ هيخرج ومش هيقدر يستخدم WeeklyQuest لحد ما ترجّعه.',
    adminUnbanConfirm: 'ترجّع {name}؟ هيقدر يدخل تاني.', adminKicked: '{name} اتطرد', adminUnbanned: '{name} رجع',
    adminResetConfirm: 'تبعت إيميل ريست للباسورد لـ {email}؟', adminResetSent: 'إيميل الريست اتبعت لـ {email}',
    adminRoleSaved: '{name} بقى {role}', adminNoAccess: 'لسه مفيش صلاحية. انشر firestore.rules الجديد من Firebase console (شوف SETUP.md) وبعدين دوس تحديث.',
    roleOwner: 'المالك', role_member: 'عضو', role_moderator: 'مشرف', role_admin: 'أدمن',
    hideHint: 'إخفاء',
  },
};

let lang = 'en';
try { lang = localStorage.getItem('wq_lang') === 'ar' ? 'ar' : 'en'; } catch (e) {}

export function getLang() { return lang; }
export function locale() { return lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US'; }

// ── Clock times. Saved as "18:05", always shown as "6:05 PM" (in Arabic "6:05 م") ──
const HALF = { en: ['AM', 'PM'], ar: ['ص', 'م'] };
const NB = '\u00A0';                                      // keeps "6:05" and "PM" on one line
function clockParts(hhmm, lng) {
  const [, h, m] = /^(\d{1,2}):(\d{1,2})/.exec(hhmm ?? '') || [];
  return h ? { t: `${h % 12 || 12}:${m.padStart(2, '0')}`, half: HALF[lng === 'ar' ? 'ar' : 'en'][h % 24 < 12 ? 0 : 1] } : null;
}
export function clock(hhmm, lng = lang) {
  const c = clockParts(hhmm, lng);
  return c ? c.t + NB + c.half : '';
}
/** Start and end: "6:00 – 7:30 PM", or "11:00 AM – 1:00 PM" when the halves differ. */
export function clockRange(from, to, sep = ' – ', lng = lang) {
  const a = clockParts(from, lng), b = clockParts(to, lng);
  if (!a || !b) return clock(from, lng);
  return `${a.t}${a.half === b.half ? '' : NB + a.half}${sep}${b.t}${NB}${b.half}`;
}

// Arabic nouns change with the number: يوم واحد، يومين، 5 أيام، 15 يوم
const COUNTED = {
  'يوم': ['يوم', 'واحد', 'يومين', 'أيام'], 'أسبوع': ['أسبوع', 'واحد', 'أسبوعين', 'أسابيع'],
  'ثانية': ['ثانية', 'واحدة', 'ثانيتين', 'ثواني'], 'دقيقة': ['دقيقة', 'واحدة', 'دقيقتين', 'دقايق'], 'ساعة': ['ساعة', 'واحدة', 'ساعتين', 'ساعات'],
  'مهمة': ['مهمة', 'واحدة', 'مهمتين', 'مهام'], 'مهام': ['مهمة', 'واحدة', 'مهمتين', 'مهام'], 'جلسة': ['جلسة', 'واحدة', 'جلستين', 'جلسات'],
  'مستخدم': ['مستخدم', 'واحد', '2 مستخدمين', 'مستخدمين'], 'تجميد': ['تجميد', 'واحد', 'تجميدين', 'تجميدات'],
};
/** arCount(5, 'يوم') → "5 أيام". `plain`: just "ساعة" for one, as in "ساعة و5 دقايق". */
export function arCount(n, word, plain = false, mark = '') {
  const [one, only, two, few] = COUNTED[word], r = n % 100;
  if (n === 1) return `${one}${plain ? '' : ' ' + only}${mark}`;
  if (n === 2) return two + mark;
  return `${n}${mark} ${r >= 3 && r <= 10 ? few : one}`;
}
const COUNT_RE = new RegExp(`\\{(\\w+)\\}(</b>)? (${Object.keys(COUNTED).join('|')})(?![\\u0621-\\u064A])`, 'g');
/** Put the values into a text: "{n} يوم" with n = 5 → "5 أيام", "{n} days" with n = 1 → "1 day". */
export function fillText(s, vars = {}) {
  if (typeof s !== 'string') return s;
  return s
    .replace(COUNT_RE, (m, k, mark, word) => (k !== 'name' && /^\d+$/.test(String(vars[k] ?? '')) ? arCount(+vars[k], word, false, mark) : m))
    .replace(/\{(\w+)\}(<\/b>)? (day|week|user|quest|file|task|time|session)s\b/g, (m, k, mark = '', word) => (String(vars[k]) === '1' ? `1${mark} ${word}` : m))
    .replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
}

export function t(key, vars) {
  const s = DICT[lang]?.[key] ?? DICT.en[key] ?? key;
  return vars ? fillText(s, vars) : s;
}

export function dayNamesShort() { return t('dayNamesShort').split(','); }

export function setLang(newLang) {
  lang = newLang === 'ar' ? 'ar' : 'en';
  try { localStorage.setItem('wq_lang', lang); } catch (e) {}
  applyStaticTranslations();
}

export function applyStaticTranslations(root = document) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  root.querySelectorAll('.modal-close').forEach(el => { el.setAttribute('aria-label', t('close')); });
}
