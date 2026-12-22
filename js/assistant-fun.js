// ─── assistant-fun.js ─────────────────────────────────
// The basic assistant's lighter side. Everything runs in the browser:
//  • small games: a coin, dice, a random number, "pick for me", rock-paper-
//    scissors, guessing a number (both ways), riddles and quick sums
//  • a calculator, and minutes ↔ hours
//  • short reminders while the site is open ("فكرني بعد 10 دقايق")
//  • phrases the user teaches it ("لما أقول X يعني Y"), kept in this browser
//  • "did you mean …?" buttons when nothing else matched
// assistant.js hands in its helpers with funInit (that avoids an import loop).
import { store } from './store.js';
import { arCount } from './i18n.js';
import { notify, beep } from './notify.js';

let api = null;
export function funInit(a) { api = a; }

const isAr = () => api.lang() === 'ar';
const T = (ar, en) => (isAr() ? ar : en);
const pick = list => list[Math.floor(Math.random() * list.length)];
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const fill = (s, v = {}) => Object.entries(v).reduce((a, [k, x]) => a.split(`{${k}}`).join(x), s);
/** A whole-word test on normalised text. */
const W = body => new RegExp(`(?:^|\\s)(?:${body})(?=$|[\\s?!.,])`);
const squeeze = s => s.replace(/(.)\1+/gu, '$1');
const bare = n => n.replace(/[!?.,؛;:~"'«»“”]+/g, ' ').replace(/\s+/g, ' ').trim();
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const close = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && lev(a, b) <= 1);
const pad = x => String(x).padStart(2, '0');
const localISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const ltr = s => `<bdi dir="ltr">${s}</bdi>`;

function fmtNum(v) {
  if (!Number.isFinite(v)) return null;
  if (v !== 0 && (Math.abs(v) >= 1e15 || Math.abs(v) < 1e-6)) return v.toExponential(4);
  return (Math.round(v * 1e6) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 6 });
}

// ══════════════════════════════════════════════════════
//  CALCULATOR: "12*7", "كام 15 في 4", "15% من 200", "what is 7 times 8"
// ══════════════════════════════════════════════════════
const CALC_W = 'احسب|احسبلي|احسبها|احسبهالي|حاسبه|اجمع|اضرب|اقسم|calculate|calc|compute|solve|evaluate';
const ASK_W = 'كام|بكام|يعني|هو|هي|يساوي|تساوي|بيساوي|ناتج|what|whats|what\\u0027s|is|equals|equal|how\\smuch';
const OPS = [
  ['(?:ال)?جذر\\s(?:ال)?تربيعي(?:\\sل)?|(?:ال)?جذر(?:\\sل)?|square\\sroot\\sof|square\\sroot|sqrt\\sof|sqrt|root\\sof', '√'],
  ['(?:مضروب|مضروبه)\\sفي|ضرب\\sفي|ضرب|في|times|multiplied\\sby|x', '*'],
  ['(?:مقسوم|مقسومه)\\sعلي|قسمه\\sعلي|قسمه|علي|divided\\sby|over', '/'],
  ['زايد|بلس|plus', '+'],
  ['ناقص|minus', '-'],
  ['اس|to\\sthe\\spower\\sof|to\\sthe\\spower|power\\sof|power', '^'],
];

/** Work out "a + b × c" safely (no eval). Throws on anything else. */
function evaluate(expr) {
  let i = 0;
  const peek = () => expr[i];
  function primary() {
    if (peek() === '(') { i++; const v = sum(); if (peek() !== ')') throw new Error('paren'); i++; return v; }
    if (peek() === '√') { i++; const v = unary(); if (v < 0) throw new Error('neg'); return Math.sqrt(v); }
    const m = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(expr.slice(i));
    if (!m) throw new Error('num');
    i += m[0].length;
    return parseFloat(m[0]);
  }
  function power() { const b = primary(); if (peek() === '^') { i++; return Math.pow(b, unary()); } return b; }
  function unary() { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return power(); }
  function product() {
    let v = unary();
    while (peek() === '*' || peek() === '/') {
      const op = expr[i++], r = unary();
      if (op === '/' && r === 0) throw new Error('div0');
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function sum() {
    let v = product();
    while (peek() === '+' || peek() === '-') { const op = expr[i++], r = product(); v = op === '+' ? v + r : v - r; }
    return v;
  }
  const v = sum();
  if (i !== expr.length) throw new Error('end');
  return v;
}

/** A sum in normalised text → { show, value } or { error }, or null if it isn't one. */
export function calc(n) {
  let s = ` ${n} `.replace(/[×✕✖]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-').replace(/٪/g, '%')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/(\d)\s*x\s*(?=\d)/g, '$1 * ');
  const explicit = W(CALC_W).test(s) || s.includes('=');
  let words = false, pct = null;
  s = s.replace(new RegExp(`(^|\\s)(?:${CALC_W}|${ASK_W})(?=$|[\\s?!.,=])`, 'g'), '$1 ').replace(/[=?!,]/g, ' ');
  s = s.replace(/(\d+(?:\.\d+)?)\s*(?:%|في\s?الميه|بالميه|percent)\s*(?:من|of)\s*(\d+(?:\.\d+)?)/g, (m, a, b) => {
    pct = `${a}% ${T('من', 'of')} ${b}`;
    return ` ( ${a} / 100 * ${b} ) `;
  });
  s = s.replace(/(\d+(?:\.\d+)?)\s*%/g, ' ( $1 / 100 ) ');
  for (const [w, op] of OPS) {
    s = s.replace(new RegExp(`(^|\\s|\\d)(?:${w})(?=$|\\s|\\d)`, 'g'), (m, a) => { words = true; return `${a} ${op} `; });
  }
  s = s.replace(/(\d)\s+و\s*(?=\d)/g, (m, d) => { words = true; return `${d} + `; });   // "3 و 4"
  const expr = s.replace(/\s+/g, '');
  if (!expr || expr.length > 80 || !/^[\d.+\-*/^()√]+$/.test(expr) || !/\d/.test(expr)) return null;
  if (!/[+\-*/^√]/.test(expr.replace(/^[+-]/, ''))) return null;           // just a number
  // "20/12" and "5-7" alone are a date or a time range, unless I was asked to calculate
  if (!explicit && !words && !pct && (/^\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?$/.test(expr) || /^\d{4}-\d{1,2}-\d{1,2}$/.test(expr))) return null;
  let v;
  try { v = evaluate(expr); } catch (e) {
    if (e.message === 'div0' || e.message === 'neg') return { error: e.message };
    return null;
  }
  const value = fmtNum(v);
  if (value === null) return { error: 'big' };
  const show = pct && /^\(\d+(?:\.\d+)?\/100\*\d+(?:\.\d+)?\)$/.test(expr) ? pct
    : expr.replace(/([+\-*/^])/g, ' $1 ').replace(/\*/g, '×').replace(/\//g, '÷').replace(/\s+/g, ' ')
      .replace(/^ ?- /, '-').replace(/\( /g, '(').replace(/ \)/g, ')').trim();
  return { show, value };
}

function sayCalc(k) {
  if (k.error === 'div0') return api.say(T('مينفعش نقسم على صفر 😅', 'You can\'t divide by zero 😅'));
  if (k.error === 'neg') return api.say(T('مفيش جذر تربيعي لرقم سالب في الأرقام العادية 😅', 'A negative number has no real square root 😅'));
  if (k.error === 'big') return api.say(T('الرقم ده كبير أوي عليا 😅', 'That number is too big for me 😅'));
  api.say(`🧮 ${ltr(`${k.show} = <b>${k.value}</b>`)}`);
}

// ══════════════════════════════════════════════════════
//  MINUTES ↔ HOURS: "150 دقيقة كام ساعة", "ساعة ونص كام دقيقة"
// ══════════════════════════════════════════════════════
const H_WORDS = {
  'ساعتين': 2, 'ساعه ونص': 1.5, 'ساعه ونصف': 1.5, 'ساعه وربع': 1.25, 'ساعه الا ربع': 0.75, 'ساعه الا تلت': 2 / 3,
  'نص ساعه': 0.5, 'ربع ساعه': 0.25, 'تلت ساعه': 1 / 3, 'ساعه': 1, 'an hour and a half': 1.5, 'half an hour': 0.5, 'an hour': 1,
};
const H_WORDS_RE = Object.keys(H_WORDS).sort((a, b) => b.length - a.length).map(k => k.replace(/ /g, '\\s')).join('|');
const MIN_U = 'دقيقه|دقايق|minutes?|mins?';
const HR_U = 'ساعه|ساعات|hours?|hrs?';
const LINK = '(?:(?:يعني|يساوي|تساوي|بكام|كام|is|are|in|to|into|equals?|=|how\\smany)\\s?)*';

/** { kind: 'm2h', min } or { kind: 'h2m', hours }, or null. */
export function convertTime(n) {
  const s = n.replace(/[?!.؟]+$/, '').trim();
  let m = s.match(new RegExp(`^(\\d+(?:\\.\\d+)?)\\s?(?:${MIN_U})\\s${LINK}(?:${HR_U})$`))
    || s.match(new RegExp(`^(?:كام|how\\smany)\\s(?:${HR_U})\\s(?:في|ف|is|are|in)\\s(\\d+(?:\\.\\d+)?)\\s?(?:${MIN_U})$`));
  if (m) { const min = +m[1]; return min > 0 && min <= 1e6 ? { kind: 'm2h', min } : null; }
  const HQ = `(?:(?<hn>\\d+(?:\\.\\d+)?)\\s?(?:${HR_U})|(?<hw>${H_WORDS_RE}))`;
  m = s.match(new RegExp(`^${HQ}\\s${LINK}(?:${MIN_U})$`))
    || s.match(new RegExp(`^(?:كام|how\\smany)\\s(?:${MIN_U})\\s(?:في|ف|is|are|in)\\s${HQ}$`));
  if (m) {
    const hours = m.groups.hn ? +m.groups.hn : H_WORDS[m.groups.hw.replace(/\s+/g, ' ')];
    return hours > 0 && hours <= 1e5 ? { kind: 'h2m', hours } : null;
  }
  return null;
}

function sayConvert(cv) {
  if (cv.kind === 'm2h') {
    const min = cv.min, whole = Math.round(min);
    const extra = min % 60 ? ` (${ltr(`${fmtNum(min / 60)} ${T('ساعة', 'h')}`)})` : '';
    return api.say(`⏱️ ${ltr(`${fmtNum(min)} ${T('دقيقة', 'min')}`)} = <b>${api.fmtMinutes(whole)}</b>${extra}`);
  }
  api.say(`⏱️ ${ltr(`${fmtNum(cv.hours)} ${T('ساعة', 'h')}`)} = <b>${ltr(`${fmtNum(cv.hours * 60)}`)} ${T('دقيقة', 'minutes')}</b>`);
}

// ══════════════════════════════════════════════════════
//  GAMES
// ══════════════════════════════════════════════════════
let game = null;     // { id, parse(n) → value | undefined, play(value), until }
const GAME_MS = 10 * 60 * 1000;
function setGame(g) {
  api.clearQuestion();
  game = { ...g, until: Date.now() + GAME_MS };
}
const current = id => game && game.id === id;

/** A message while a game is on: returns true if the game took it ("حجر", "50", "أكبر"). */
export function gameTurn(n) {
  if (!game) return false;
  if (Date.now() > game.until) { game = null; return false; }
  const v = game.parse(bare(n));
  if (v === undefined) return false;
  game.until = Date.now() + GAME_MS;
  game.play(v);
  return true;
}
export const endGame = () => { game = null; };

const another = () => ({ label: T('🎮 لعبة تانية', '🎮 Another game'), run: () => gamesMenu() });

export function gamesMenu(extraBtns = []) {
  game = null;
  const nudge = api.nudge();
  api.say(T('يلا بينا 🎮 نلعب إيه؟', 'Let\'s play 🎮 Pick a game:') + (nudge ? ' ' + nudge : ''), [
    { label: T('🪙 ملك ولا كتابة', '🪙 Flip a coin'), run: coin },
    { label: T('🎲 ارمي الزهر', '🎲 Roll a die'), run: () => dice(1) },
    { label: T('✊ حجر ورقة مقص', '✊ Rock paper scissors'), run: () => rps() },
    { label: T('🔢 تخمّن رقمي', '🔢 Guess my number'), run: guessStart },
    { label: T('🔮 أخمّن رقمك', '🔮 I guess yours'), run: botGuessStart },
    { label: T('🧩 فزورة', '🧩 A riddle'), run: riddle },
    { label: T('➗ سؤال حساب', '➗ Quick sum'), run: () => quiz() },
    ...extraBtns,
  ]);
}

function coin() {
  game = null;
  const heads = Math.random() < 0.5;
  api.say(T(`🪙 رميت العملة… طلعت <b>${heads ? 'ملك 👑' : 'كتابة ✍️'}</b>!`, `🪙 I flipped it… <b>${heads ? 'heads 👑' : 'tails ✍️'}</b>!`),
    [{ label: T('🔁 ارمي تاني', '🔁 Flip again'), run: coin }, another()]);
}

const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
function dice(count = 1) {
  game = null;
  const rolls = Array.from({ length: count }, () => rnd(1, 6));
  const faces = rolls.map(r => FACES[r - 1]).join(' ');
  const body = count === 1 ? T(`🎲 طلعت <b>${rolls[0]}</b> ${faces}`, `🎲 You rolled <b>${rolls[0]}</b> ${faces}`)
    : `🎲 ${faces} ${ltr(`<b>${rolls.join(' + ')} = ${rolls.reduce((a, b) => a + b, 0)}</b>`)}`;
  api.say(body, [{ label: T('🔁 ارمي تاني', '🔁 Roll again'), run: () => dice(count) }, another()]);
}

function randomNumber(lo = 1, hi = 100) {
  game = null;
  if (lo > hi) [lo, hi] = [hi, lo];
  const v = rnd(lo, hi);
  api.say(T(`🔢 اخترتلك <b>${v}</b> (من ${lo} لـ ${hi})`, `🔢 I picked <b>${v}</b> (from ${lo} to ${hi})`),
    [{ label: T('🔁 رقم تاني', '🔁 Another number'), run: () => randomNumber(lo, hi) }]);
}
function parseRange(n) {
  const m = n.match(/(?:من|بين|between|from)\s?(-?\d{1,9})\s?(?:لحد|الي|ل|to|and|و|-)\s?(-?\d{1,9})/)
    || n.match(/(-?\d{1,9})\s?(?:-|to|لحد|ل)\s?(-?\d{1,9})/) || n.match(/(-?\d{1,9})\s+(-?\d{1,9})/);
  if (m) return [+m[1], +m[2]];
  const top = n.match(/\d{1,9}/);                       // "random number 50" → 1 to 50
  return top ? [1, +top[0]] : null;
}

// ── "Pick for me": "اختارلي بين فيزيا وكيمياء", "أذاكر فيزيا ولا كيمياء؟", "pizza or burger" ──
const PICK_V = /^(?:(?:طب|طيب|يلا|ممكن)\s)?(?:اختار|اختارلي|اختاري|اختر|اختارلنا|قرر|قررلي|pick|choose|decide|select)(?:\s(?:لي|ليا|for\sme|one))?(?:\s(?<between>بين|between|from|one\sof))?\s(?<rest>.+)$/d;
const DO_V = /^(?:(?:طب|طيب|يعني|هو|هل)\s)?(?<verb>اذاكر|اعمل|ابدا\sب|ابدا|اكل|اشرب|اروح|البس|اشتري|اتفرج\sعلي|اقرا|اخلص|should\si\s(?:study|do|eat|drink|watch|start\swith|go\sto|buy|read|wear|get))\s(?<rest>.+)$/d;
const NO_RE = /^(?:لا|لأ|لاء|no|not|nope|مش)$/;
function splitOpts(s, allowAnd) {
  let parts = s.split(/\s+(?:ولا|او|أو|or)\s+|\s*[,،/]\s*/i);
  if (parts.length < 2 && allowAnd) parts = s.split(/\s+(?:and|و)\s+|\s+و(?=\S)/i);
  return parts.map(x => x.replace(/^[\s"'«»“”]+|[\s"'«»“”?؟!.]+$/g, '').replace(/^(?:بين|between)\s+/i, '').trim()).filter(Boolean);
}
/** The options in a "choose for me" message, or null. orig and n line up letter for letter. */
export function parseChoice(orig, n, { short = true } = {}) {
  let m = PICK_V.exec(n), opts;
  if (m) {
    const [a] = m.indices.groups.rest;
    opts = splitOpts(orig.slice(a), !!m.groups.between || !/\s(?:ولا|او|or)\s|[,،/]/.test(n.slice(a)));
  } else if ((m = DO_V.exec(n)) && /\s(?:ولا|او|or)\s/.test(m.groups.rest)) {
    opts = splitOpts(orig.slice(m.indices.groups.rest[0]), false);
  } else if (short && n.split(' ').length <= 6 && /\s(?:ولا|او|or)\s/.test(n)) {
    opts = splitOpts(orig, false);
  }
  if (!opts || opts.length < 2 || opts.length > 6 || opts.some(o => o.length > 40)) return null;
  return { opts, verb: m?.groups?.verb || '' };
}
let lastPick = null;
function choose(opts, verb = '') {
  game = null;
  if (api.choose(opts)) return;                    // subjects or tasks: a real reason
  const nn = opts.map(o => api.norm(o));
  // "أنام ولا أذاكر؟" depends on the time
  const sleepI = nn.findIndex(o => /(?:^|\s)(?:انام|نوم|انام\sشويه|sleep|nap)(?:$|\s)/.test(o));
  const studyI = nn.findIndex(o => /(?:^|\s)(?:اذاكر|ذاكر|مذاكره|study|studying)(?:$|\s)/.test(o));
  if (sleepI >= 0 && studyI >= 0) {
    const h = new Date().getHours();
    if (h >= 23 || h < 5) return api.say(T('نام 😴 النوم دلوقتي أفيد من السهر، وبكرة تذاكر وإنت فايق.', 'Sleep 😴 Rest helps more than staying up; study tomorrow with a fresh head.'));
    return api.say(T('ذاكر 25 دقيقة الأول 💪 وبعدها ارتاح براحتك.', 'Study for 25 minutes first 💪 then rest.'), [{ label: T('⏱️ يلا 25 دقيقة', '⏱️ Start 25 min'), run: () => api.startTimer() }]);
  }
  // "أذاكر ولا لأ؟"
  const noI = nn.findIndex(o => NO_RE.test(o));
  if (noI >= 0 && opts.length === 2) {
    const yes = opts[1 - noI];
    if (studyI >= 0 || /اذاكر|study/.test(api.norm(verb))) return api.say(T('آه طبعاً ذاكر 😄 ولو 25 دقيقة بس.', 'Yes, study 😄 even just 25 minutes.'), [{ label: T('⏱️ يلا 25 دقيقة', '⏱️ Start 25 min'), run: () => api.startTimer() }]);
    return api.say(Math.random() < 0.5 ? T(`آه، ${api.esc(yes)} 😄`, `Yes, ${api.esc(yes)} 😄`) : T('لأ، مش دلوقتي 😄', 'No, not now 😄'));
  }
  const pool = opts.length > 2 && lastPick ? opts.filter(o => o !== lastPick) : opts.filter(o => o !== lastPick || opts.length === 1);
  const v = pick(pool.length ? pool : opts);
  lastPick = v;
  api.say(T(`🤔 همم… أنا بختار: <b>${api.esc(v)}</b> 😄`, `🤔 Hmm… I pick: <b>${api.esc(v)}</b> 😄`),
    [{ label: T('🔁 اختار تاني', '🔁 Pick again'), run: () => choose(opts, verb) }]);
}

// ── Rock, paper, scissors ──
const RPS = [{ ar: 'حجر', en: 'rock', e: '✊' }, { ar: 'ورقة', en: 'paper', e: '✋' }, { ar: 'مقص', en: 'scissors', e: '✌️' }];
function rpsParse(w) {
  w = w.replace(/^(?:انا\s|هختار\s|اخترت\s|i\s(?:pick|choose)\s)/, '').trim();
  if (/^(?:ال)?حجر$|^(?:rock|stone)$|^(?:✊|👊|🪨)/u.test(w)) return 0;
  if (/^(?:ال)?ورقه$|^ورق$|^paper$|^(?:✋|🖐|📄)/u.test(w)) return 1;
  if (/^(?:ال)?مقص$|^scissors?$|^(?:✌|✂)/u.test(w)) return 2;
  if (/^(?:كفايه|خلاص|بس|stop|enough|done)$/.test(w)) return 'stop';
  return undefined;
}
function rps(score = { me: 0, you: 0 }) {
  const id = Symbol('rps');
  const play = v => { if (current(id)) return v === 'stop' ? rpsEnd(score) : rpsRound(v, score); };
  setGame({ id, parse: rpsParse, play });
  api.say(T('✊✋✌️ يلا! اختار واحدة، أو اكتبها:', '✊✋✌️ Let\'s go! Pick one, or type it:'), rpsBtns(play));
}
const rpsBtns = play => [...RPS.map((x, i) => ({ label: `${x.e} ${isAr() ? x.ar : x.en}`, run: () => play(i) })), { label: T('✋ كفاية', '✋ Stop'), run: () => play('stop') }];
function rpsRound(you, score) {
  const me = rnd(0, 2), r = (you - me + 3) % 3;
  if (r === 1) score.you++; else if (r === 2) score.me++;
  const id = Symbol('rps');
  const play = v => { if (current(id)) return v === 'stop' ? rpsEnd(score) : rpsRound(v, score); };
  setGame({ id, parse: rpsParse, play });
  const name = x => `${x.e} ${isAr() ? x.ar : x.en}`;
  const res = r === 0 ? T('تعادل 🤝', 'A draw 🤝') : r === 1 ? T('إنت كسبت 🎉', 'You win 🎉') : T('أنا كسبت 😎', 'I win 😎');
  api.say(`${T('إنت', 'You')}: <b>${name(RPS[you])}</b> · ${T('أنا', 'Me')}: <b>${name(RPS[me])}</b><br>${res} ${T('النتيجة', 'Score')}: ${T('إنت', 'you')} ${score.you} – ${T('أنا', 'me')} ${score.me}`, rpsBtns(play));
}
function rpsEnd(score) {
  game = null;
  const msg = score.you > score.me ? T(`كسبتني ${score.you}–${score.me} 👏 برافو!`, `You beat me ${score.you}–${score.me} 👏`)
    : score.me > score.you ? T(`أنا كسبت ${score.me}–${score.you} 😎 نلعب تاني وقت تاني!`, `I won ${score.me}–${score.you} 😎 Rematch any time!`)
    : T('تعادل 🤝 حلو اللعب معاك!', 'A draw 🤝 That was fun!');
  api.say(msg, [another()]);
}

// ── Guess my number (I think of one, you guess) ──
function guessStart() {
  const target = rnd(1, 100), id = Symbol('guess');
  let tries = 0;
  const giveUp = { label: T('🏳️ استسلم', '🏳️ Give up'), run: () => play('give') };
  const play = v => {
    if (!current(id)) return;
    if (v === 'give') { game = null; return api.say(T(`الرقم كان <b>${target}</b> 😄`, `It was <b>${target}</b> 😄`), [{ label: T('🔁 نلعب تاني', '🔁 Play again'), run: guessStart }, another()]); }
    tries++;
    if (v === target) {
      game = null;
      return api.say(T(`🎉 صح! الرقم <b>${target}</b>، وعرفته في <b>${tries}</b> ${tries === 1 ? 'محاولة' : 'محاولات'}.`, `🎉 Yes! It's <b>${target}</b>. You got it in <b>${tries}</b> ${tries === 1 ? 'try' : 'tries'}.`),
        [{ label: T('🔁 نلعب تاني', '🔁 Play again'), run: guessStart }, another()]);
    }
    const hot = Math.abs(v - target) <= 5 ? T(' قربت أوي 🔥', ' Very close 🔥') : '';
    api.say((v < target ? T(`⬆️ أكبر من ${v}.`, `⬆️ Higher than ${v}.`) : T(`⬇️ أصغر من ${v}.`, `⬇️ Lower than ${v}.`)) + hot, [giveUp]);
  };
  setGame({
    id, play,
    parse: w => {
      const m = w.match(/^(?:(?:هو|يمكن|طب|is\sit|maybe)\s)?(\d{1,3})$/);
      if (m) return +m[1];
      if (/^(?:استسلم|مش\sعارف|معرفش|قولي|قول|قوله|قولي\sالرقم|i\sgive\sup|give\sup|tell\sme|idk|stop)$/.test(w)) return 'give';
      return undefined;
    },
  });
  api.say(T('🔢 فكرت في رقم من 1 لـ 100 🤫 خمّنه! اكتب رقم.', '🔢 I\'m thinking of a number from 1 to 100 🤫 Guess it! Type a number.'), [giveUp]);
}

// ── I guess your number ──
function botGuessStart() {
  const id = Symbol('botguess');
  let lo = 1, hi = 100, tries = 0, g = 50;
  const btns = () => [
    { label: T('⬆️ أكبر', '⬆️ Higher'), run: () => play('up') },
    { label: T('⬇️ أصغر', '⬇️ Lower'), run: () => play('down') },
    { label: T('✅ صح', '✅ That\'s it'), run: () => play('yes') },
  ];
  const ask = () => { g = Math.floor((lo + hi) / 2); tries++; api.say(T(`🔮 هو <b>${g}</b>؟`, `🔮 Is it <b>${g}</b>?`), btns()); };
  const play = v => {
    if (!current(id)) return;
    if (v === 'yes') {
      game = null;
      return api.say(T(`😎 عرفته في <b>${tries}</b> ${tries === 1 ? 'محاولة' : 'محاولات'}!`, `😎 Got it in <b>${tries}</b> ${tries === 1 ? 'try' : 'tries'}!`),
        [{ label: T('🔁 تاني', '🔁 Again'), run: botGuessStart }, another()]);
    }
    if (v === 'up') lo = g + 1; else hi = g - 1;
    if (lo > hi) {
      game = null;
      return api.say(T('🤨 مفيش رقم كده! شكلك غيّرت رقمك 😄', '🤨 No number fits! Did you change it? 😄'), [{ label: T('🔁 نبدأ من الأول', '🔁 Start over'), run: botGuessStart }]);
    }
    ask();
  };
  setGame({
    id, play,
    parse: w => {
      if (/^(?:اكبر|اكتر|اعلي|فوق|زود|كبر|higher|more|bigger|greater|up|above)(?:\s|$)/.test(w)) return 'up';
      if (/^(?:اصغر|اقل|تحت|قلل|صغر|lower|less|smaller|down|below)(?:\s|$)/.test(w)) return 'down';
      if (/^(?:صح|ايوه|ايوا|اه|بالظبط|عرفته|برافو|yes|yep|yeah|correct|right|exactly|got\sit|bingo)(?:\s|$)/.test(w)) return 'yes';
      return undefined;
    },
  });
  api.say(T('🔮 فكّر في رقم من 1 لـ 100 ومتقولهوش 🤫 وأنا هخمّنه. قولي <b>أكبر</b> أو <b>أصغر</b> أو <b>صح</b>.', '🔮 Think of a number from 1 to 100 and keep it secret 🤫 I\'ll guess. Tell me <b>higher</b>, <b>lower</b> or <b>yes</b>.'));
  ask();
}

// ── Riddles ──
const RIDDLES = {
  ar: [
    ['إيه اللي ليه سنان ومبيعضش؟', ['مشط'], 'المشط 🪮'],
    ['إيه الحاجة اللي كل ما تاخد منها تكبر؟', ['حفره', 'نقره'], 'الحفرة 🕳️'],
    ['إيه اللي ليه رقبة وملوش راس؟', ['ازازه', 'قزازه', 'زجاجه', 'بطل'], 'الإزازة 🍾'],
    ['إيه اللي بيكتب ومبيقراش؟', ['قلم'], 'القلم ✏️'],
    ['إيه اللي ليه عين ومبيشوفش؟', ['ابره'], 'الإبرة 🪡'],
    ['إيه اللي بيتبل وهو بينشّف؟', ['فوطه', 'منشفه', 'بشكير'], 'الفوطة 🧺'],
    ['إيه الشهر اللي فيه 28 يوم؟', ['كل', 'كلهم', 'كلها', 'كل الشهور'], 'كل الشهور 😄 كلهم فيهم 28 يوم!'],
    ['إيه اللي ليه عقارب ومبيلدغش؟', ['ساعه'], 'الساعة ⏰'],
    ['إيه اللي بيطلع ومبينزلش أبداً؟', ['عمر', 'سن'], 'العمر (السن) 🎂'],
    ['إيه اللي فيه مفاتيح كتير ومبيفتحش ولا باب؟', ['كيبورد', 'بيانو', 'لوحه المفاتيح'], 'الكيبورد ⌨️ (أو البيانو 🎹)'],
    ['إيه اللي إنت بتشيله وهو بيشيلك؟', ['جزمه', 'كوتشي', 'شوز', 'حذاء', 'شبشب'], 'الجزمة 👟'],
    ['إيه اللي بيمشي من غير رجلين، ويعيط من غير عينين؟', ['سحاب', 'سحابه', 'غيم', 'غيمه'], 'السحاب ☁️'],
    ['إيه الحاجة اللي لو قلت اسمها تتكسر؟', ['صمت', 'سكوت', 'هدوء'], 'السكوت 🤫'],
    ['إيه اللي بتاعك، بس الناس بتستخدمه أكتر منك؟', ['اسم', 'اسمي', 'اسمك'], 'اسمك 😄'],
    ['إيه اللي بيبقى أسود وهو نضيف، وأبيض وهو متوسخ؟', ['سبوره', 'بلاك بورد', 'لوح'], 'السبورة 🖤'],
  ],
  en: [
    ['What has keys but can\'t open locks?', ['keyboard', 'piano'], 'A keyboard ⌨️ (or a piano 🎹)'],
    ['What gets wetter the more it dries?', ['towel'], 'A towel 🧺'],
    ['What has hands but can\'t clap?', ['clock', 'watch'], 'A clock ⏰'],
    ['What has a neck but no head?', ['bottle'], 'A bottle 🍾'],
    ['What has many teeth but can\'t bite?', ['comb'], 'A comb 🪮'],
    ['What goes up but never comes down?', ['age'], 'Your age 🎂'],
    ['What month has 28 days?', ['all', 'every', 'all of them'], 'All of them 😄'],
    ['What has an eye but can\'t see?', ['needle'], 'A needle 🪡'],
    ['What gets bigger the more you take away from it?', ['hole'], 'A hole 🕳️'],
    ['What is black when it\'s clean and white when it\'s dirty?', ['chalkboard', 'blackboard', 'board'], 'A chalkboard 🖤'],
    ['What belongs to you, but other people use it more than you do?', ['name'], 'Your name 😄'],
    ['What breaks as soon as you say its name?', ['silence'], 'Silence 🤫'],
  ],
};
const deck = { ar: [], en: [] };
function nextRiddle(lang) {
  if (!deck[lang].length) deck[lang] = RIDDLES[lang].map((_, i) => i).sort(() => Math.random() - 0.5);
  return RIDDLES[lang][deck[lang].pop()];
}
const stripAl = s => s.replace(/(^|\s)(?:ال|a\s|an\s|the\s)/g, '$1');
function riddleMatch(w, answers) {
  const said = stripAl(w);
  const toks = said.split(/\s+/);
  return answers.some(a => {
    const an = stripAl(api.norm(a));
    return an.includes(' ') ? ` ${said} `.includes(` ${an} `) : toks.some(t => close(t, an) || close(t.replace(/^(?:و|ف|ب)/, ''), an));
  });
}
const GIVE_UP = /^(?:مش\sعارف|معرفش|مش\sعارفه|استسلم|قولي|قول|الحل|قولي\sالحل|ايه\sالحل|i\sgive\sup|give\sup|i\sdon'?t\sknow|i\sdont\sknow|idk|tell\sme|answer|the\sanswer)$/;
const CMD_WORDS = /(?:^|\s)(?:ضيف|ضيفلي|اضف|حط|حطلي|امسح|احذف|شيل|اجل|انقل|خلصت|سجل|شغل|وقف|افتح|add|delete|remove|move|done|start|stop|open)(?=\s|$)/;
function riddle() {
  const lang = isAr() ? 'ar' : 'en';
  const [q, answers, shown] = nextRiddle(lang), id = Symbol('riddle');
  let wrong = 0;
  const next = [{ label: T('🧩 فزورة تانية', '🧩 Another riddle'), run: riddle }, another()];
  const reveal = () => { if (!current(id)) return; game = null; api.say(T(`💡 الحل: <b>${shown}</b>`, `💡 The answer: <b>${shown}</b>`), next); };
  setGame({
    id,
    // An answer is a few words; a command or a question about the site is not one
    parse: w => {
      if (!w) return undefined;
      if (GIVE_UP.test(w) || /^(?:(?:عايز|عاوز|هات|قولي|ايه)\s)?(?:ال)?(?:حل|اجابه)(?:\sايه)?$/.test(w)) return 'give';
      if (w.split(' ').length > 4 || CMD_WORDS.test(w) || api.looksLikeCmd(w)) return undefined;
      return w;
    },
    play: w => {
      if (w === 'give') return reveal();
      if (riddleMatch(w, answers)) { game = null; return api.say(T(`🎉 صح! <b>${shown}</b> برافو يا ${api.name()}!`, `🎉 Right! <b>${shown}</b> Well done, ${api.name()}!`), next); }
      if (++wrong >= 3) return reveal();
      api.say(pick(T(['لأ 😄 فكّر تاني.', 'لأ مش هي 😅 حاول تاني.', 'لأ، بس متستسلمش 💪'], ['Nope 😄 Think again.', 'Not quite 😅 Try again.', 'No, but don\'t give up 💪'])),
        [{ label: T('💡 الحل', '💡 Answer'), run: reveal }]);
    },
  });
  api.say(`🧩 ${q}<div class="ai-hint">${T('اكتب الحل، أو دوس على الحل.', 'Type your answer, or tap Answer.')}</div>`,
    [{ label: T('💡 الحل', '💡 Answer'), run: reveal }, { label: T('🔁 فزورة تانية', '🔁 Another'), run: riddle }]);
}

// ── A quick sum ──
let quizStreak = 0;
function quiz(note = '') {
  const op = pick(['+', '-', '×', '÷']);
  let a, b, ans;
  if (op === '+') { a = rnd(11, 99); b = rnd(11, 99); ans = a + b; }
  else if (op === '-') { a = rnd(20, 99); b = rnd(1, a - 1); ans = a - b; }
  else if (op === '×') { a = rnd(2, 12); b = rnd(2, 12); ans = a * b; }
  else { b = rnd(2, 12); ans = rnd(2, 12); a = b * ans; }
  const id = Symbol('quiz'), q = ltr(`${a} ${op} ${b}`);
  const again = [{ label: T('➗ سؤال تاني', '➗ Another one'), run: () => quiz() }, another()];
  const reveal = () => { if (!current(id)) return; game = null; quizStreak = 0; api.say(T(`الإجابة: ${q} = <b>${ans}</b>`, `The answer: ${q} = <b>${ans}</b>`), again); };
  setGame({
    id,
    parse: w => {
      const m = w.replace(/=/g, ' ').trim().match(/^(?:(?:هي|هو|الاجابه|يساوي|its|it's|is)\s?)?(-?\d{1,5})$/);
      if (m) return +m[1];
      return GIVE_UP.test(w) || /^(?:الاجابه|الاجابه\sايه)$/.test(w) ? 'give' : undefined;
    },
    play: v => {
      if (v === 'give') return reveal();
      game = null;
      if (v === ans) {
        quizStreak++;
        return api.say(T(`✅ صح! ${q} = <b>${ans}</b>${quizStreak >= 2 ? ` · ${quizStreak} ورا بعض 🔥` : ''}`, `✅ Correct! ${q} = <b>${ans}</b>${quizStreak >= 2 ? ` · ${quizStreak} in a row 🔥` : ''}`), again);
      }
      quizStreak = 0;
      api.say(T(`❌ لأ، ${q} = <b>${ans}</b>. ولا يهمك!`, `❌ Not quite: ${q} = <b>${ans}</b>. No worries!`), again);
    },
  });
  api.say(`${note}${T(`➗ احسبها في دماغك: ${q} = ؟`, `➗ Work it out: ${q} = ?`)}`, [{ label: T('💡 الإجابة', '💡 Answer'), run: reveal }]);
}

// ── Facts ──
const FACTS = {
  ar: [
    'المخ وزنه حوالي 2% من وزن جسمك، بس بيستهلك حوالي 20% من طاقته 🧠',
    'النوم بعد المذاكرة بيساعد المخ يثبّت اللي اتعلمته 😴',
    'إنك تختبر نفسك (تحاول تفتكر من غير ما تبص) بيثبّت المعلومة أكتر من إنك تعيد القراية 📝',
    'لما تشرح حاجة لحد تاني، بتفهمها إنت أكتر 🗣️',
    'التنقل بين حاجات كتير في نفس الوقت بيضيّع تركيز ووقت؛ حاجة واحدة في المرة أسرع 🎯',
    'حتى العطش الخفيف ممكن يقلل تركيزك، فاشرب مية وإنت بتذاكر 💧',
    'العسل تقريباً مبيبوظش، ولقوا عسل في مقابر مصرية قديمة لسه ينفع يتاكل 🍯',
    'الأخطبوط عنده 3 قلوب 🐙',
    'اليوم على كوكب الزهرة أطول من سنته! بيلف حوالين نفسه أبطأ ما بيلف حوالين الشمس 🪐',
    'نور الشمس بياخد حوالي 8 دقايق عشان يوصل للأرض ☀️',
    'الهرم الأكبر في الجيزة فضل أطول مبنى عمله الإنسان آلاف السنين 🏜️',
    'علمياً الموز يتحسب من التوت، والفراولة لأ 🍌🍓',
  ],
  en: [
    'Your brain is about 2% of your body weight but uses about 20% of its energy 🧠',
    'Sleeping after studying helps your brain lock in what you learned 😴',
    'Testing yourself (recalling without looking) sticks better than re-reading 📝',
    'Explaining something to someone else helps you understand it better 🗣️',
    'Switching between tasks costs focus and time; one thing at a time is faster 🎯',
    'Even mild dehydration can hurt your focus, so keep water nearby 💧',
    'Honey almost never spoils: edible honey was found in ancient Egyptian tombs 🍯',
    'An octopus has three hearts 🐙',
    'A day on Venus is longer than its year! It spins slower than it orbits the Sun 🪐',
    'Sunlight takes about 8 minutes to reach Earth ☀️',
    'The Great Pyramid of Giza was the tallest human-made structure for thousands of years 🏜️',
    'Botanically, bananas are berries and strawberries aren\'t 🍌🍓',
  ],
};
let lastFact = -1;
export function randomFact() {
  const list = FACTS[isAr() ? 'ar' : 'en'];
  let i = rnd(0, list.length - 1);
  if (i === lastFact) i = (i + 1) % list.length;
  lastFact = i;
  return list[i];
}

// ══════════════════════════════════════════════════════
//  REMINDERS: "فكرني بعد 10 دقايق أشرب مية" (while the site is open)
// ══════════════════════════════════════════════════════
const REM_TRIG = '(?:(?:ممكن|لو\\sسمحت|please|plz|can\\syou|could\\syou|عايزك|عاوزك|يا\\sريت)\\s)?(?:فكرني|فكريني|تفكرني|تفكريني|ذكرني|ذكريني|تذكرني|نبهني|نبهيني|تنبهني|صحيني|remind\\sme|ping\\sme|alert\\sme|nudge\\sme|wake\\sme(?:\\sup)?)';
const NUM_W = {
  'تلات': 3, 'تلاته': 3, 'اربع': 4, 'اربعه': 4, 'خمس': 5, 'خمسه': 5, 'ست': 6, 'سته': 6, 'سبع': 7, 'سبعه': 7, 'تمن': 8, 'تمانيه': 8,
  'تسع': 9, 'تسعه': 9, 'عشر': 10, 'عشره': 10, 'ربعتاشر': 14, 'خمستاشر': 15, 'عشرين': 20, 'تلاتين': 30, 'اربعين': 40, 'خمسين': 50,
  'a few': 5, 'a couple of': 2, 'a couple': 2, 'a': 1, 'an': 1, 'one': 1, 'two': 2, 'three': 3, 'five': 5, 'ten': 10, 'fifteen': 15, 'twenty': 20, 'thirty': 30, 'forty': 40, 'fifty': 50,
};
const W_SEC = {
  'ساعتين': 7200, 'ساعه ونص': 5400, 'ساعه وربع': 4500, 'ساعه الا ربع': 2700, 'نص ساعه': 1800, 'ربع ساعه': 900, 'تلت ساعه': 1200,
  'ساعه': 3600, 'دقيقه': 60, 'دقيقتين': 120, 'half an hour': 1800, 'a quarter of an hour': 900, 'a quarter hour': 900, 'an hour and a half': 5400,
};
const keysRe = obj => Object.keys(obj).sort((a, b) => b.length - a.length).map(k => k.replace(/ /g, '\\s')).join('|');
const DUR = new RegExp(`(?:^|\\s)(?:بعد|كمان|خلال|في\\sخلال|جوه|in|after|within)\\s(?:(?<n>\\d+(?:\\.\\d+)?|${keysRe(NUM_W)})\\s?(?<u>ثانيه|ثواني|دقيقه|دقايق|ساعه|ساعات|secs?|seconds?|mins?|minutes?|hours?|hrs?|h|m|s)|(?<w>${keysRe(W_SEC)}))(?=$|[\\s,.!?])`, 'd');

/** "فكرني بعد 10 دقايق أشرب مية" → { sec, label }, { tooLong }, or null. */
export function parseReminder(orig, n) {
  const t = new RegExp(`^${REM_TRIG}(?=\\s|$)`).exec(n);
  if (!t) return null;
  const d = DUR.exec(n);
  if (!d) return null;                     // "فكرني بكرة الساعة 5": a task with a day and time instead
  const g = d.groups;
  let sec;
  if (g.w) sec = W_SEC[g.w.replace(/\s+/g, ' ')];
  else {
    const num = /^\d/.test(g.n) ? parseFloat(g.n) : NUM_W[g.n.replace(/\s+/g, ' ')];
    const unit = /^(?:ثانيه|ثواني|secs?|seconds?|s)$/.test(g.u) ? 1 : /^(?:ساعه|ساعات|hours?|hrs?|h)$/.test(g.u) ? 3600 : 60;
    sec = Math.round(num * unit);
  }
  if (!sec || sec < 5) return null;
  if (sec > 24 * 3600) return { tooLong: true };
  const [ds, de] = d.indices[0];
  let label = `${orig.slice(t[0].length, ds)} ${orig.slice(de)}`.replace(/\s+/g, ' ').trim();
  label = label.replace(/^(?:إن|ان|إني|اني|أني|إنك|انك|to|that|about|عشان|علشان|ب|بـ|:|-|،|,)\s+/i, '')
    .replace(/\s*(?:please|plz|لو سمحت|من فضلك)[.!]*$/i, '').replace(/^[\s,.:;!?\-–]+|[\s,.:;!?\-–]+$/g, '').trim();
  return { sec, label: label.slice(0, 120) };
}

const REM_KEY = () => 'wq_ai_rem_' + (store.user?.uid || 'anon');
const remTimers = new Map();
function remLoad() { try { const v = JSON.parse(localStorage.getItem(REM_KEY()) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function remSave(list) { try { localStorage.setItem(REM_KEY(), JSON.stringify(list.slice(-30))); } catch (e) {} }
function remSchedule(r, delay = r.at - Date.now(), late = false) {
  clearTimeout(remTimers.get(r.id));
  remTimers.set(r.id, setTimeout(() => remFire(r.id, late), Math.max(0, delay)));
}
function addReminder(sec, label) {
  const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: Date.now() + sec * 1000, label: label || '', lang: api.lang() };
  remSave([...remLoad(), r]);
  remSchedule(r);
  return r;
}
function cancelReminder(id) {
  clearTimeout(remTimers.get(id));
  remTimers.delete(id);
  remSave(remLoad().filter(x => x.id !== id));
}
const upcoming = () => remLoad().filter(r => r.at > Date.now()).sort((a, b) => a.at - b.at);

let titleTimer = null;
function flashTitle(msg) {
  if (document.visibilityState === 'visible' && document.hasFocus()) return;
  clearInterval(titleTimer);
  let on = false;
  titleTimer = setInterval(() => { document.title = (on = !on) ? msg : 'WeeklyQuest'; }, 1000);
  const stop = () => {
    clearInterval(titleTimer); titleTimer = null;
    document.title = 'WeeklyQuest';                 // a running focus timer writes its own again within a second
    window.removeEventListener('focus', stop);
    document.removeEventListener('visibilitychange', vis);
  };
  const vis = () => { if (document.visibilityState === 'visible') stop(); };
  window.addEventListener('focus', stop);
  document.addEventListener('visibilitychange', vis);
}

function remFire(id, late = false) {
  remTimers.delete(id);
  const list = remLoad(), r = list.find(x => x.id === id);
  if (!r) return;
  remSave(list.filter(x => x.id !== id));
  const A = r.lang === 'ar';
  const what = r.label ? `<b>${api.esc(r.label)}</b>` : (A ? 'ده التذكير اللي طلبته!' : 'here\'s the reminder you asked for!');
  const when = late ? `<div class="ai-hint">${A ? `كان المفروض الساعة ${api.fmtClock(hhmm(new Date(r.at)))}، بس الموقع كان مقفول.` : `It was due at ${api.fmtClock(hhmm(new Date(r.at)))}, but the site was closed.`}</div>` : '';
  api.alert(`⏰ ${A ? 'افتكر' : 'Reminder'}: ${what}${when}`, [
    { label: A ? '⏰ فكرني تاني بعد 5 دقايق' : '⏰ Again in 5 min', run: () => { const r2 = addReminder(300, r.label); sayReminderSet(r2, 300); } },
    { label: A ? '✅ تمام' : '✅ OK', run: () => api.say(A ? 'تمام 👍' : 'OK 👍') },
  ]);
  beep();
  notify(`⏰ ${A ? 'تذكير' : 'Reminder'}`, r.label || (A ? 'ده التذكير اللي طلبته' : 'Your reminder'), 'wq-rem-' + r.id);
  flashTitle(A ? '⏰ تذكير!' : '⏰ Reminder!');
}

/** After sign-in: set the timers again; ones missed while the site was closed show now. */
export function loadReminders() {
  stopReminders();
  const now = Date.now(), keep = [];
  for (const r of remLoad()) {
    if (!r || !r.id || !r.at) continue;
    if (r.at > now) { keep.push(r); remSchedule(r); }
    else if (now - r.at < 12 * 3600 * 1000) { keep.push(r); remSchedule(r, 2500, true); }
  }
  remSave(keep);
}
export function stopReminders() {
  for (const t of remTimers.values()) clearTimeout(t);
  remTimers.clear();
}

function durText(sec) {
  if (sec < 60) return T(arCount(sec, 'ثانية', true), `${sec} sec`);
  const min = Math.round(sec / 60);
  return min < 60 ? T(arCount(min, 'دقيقة', true), `${min} min`) : api.fmtMinutes(min);
}
function sayReminderSet(r, sec) {
  const at = new Date(r.at);
  const btns = [{ label: T('✖ الغي التذكير', '✖ Cancel it'), run: () => { cancelReminder(r.id); api.say(T('اتلغى 👍', 'Cancelled 👍')); } }];
  if (r.label) {
    btns.push({ label: T('➕ ضيفها كمهمة كمان', '➕ Also add as a task'), run: () => api.saveTask({ name: r.label, dateKey: localISO(at), time: { start: hhmm(at), end: null }, priority: 'medium', categoryId: null }) });
  }
  api.say(T(`⏰ تمام، هفكرك بعد <b>${durText(sec)}</b> (الساعة ${api.fmtClock(hhmm(at))})${r.label ? `: <b>${api.esc(r.label)}</b>` : ''}.`,
    `⏰ OK, I'll remind you in <b>${durText(sec)}</b> (at ${api.fmtClock(hhmm(at))})${r.label ? `: <b>${api.esc(r.label)}</b>` : ''}.`)
    + `<div class="ai-hint">${T('خلي الموقع مفتوح عشان أقدر أفكرك.', 'Keep the site open so I can remind you.')}</div>`, btns);
}
/** A reminder from another part of the assistant ("فكرني أشرب بعد ساعة" buttons). */
export function remindIn(sec, label) { sayReminderSet(addReminder(sec, label), sec); }
/** For the AI's set_reminder tool: no message of its own. */
export function quietReminder(min, label) { const r = addReminder(Math.round(min * 60), String(label || '').slice(0, 120)); return { id: r.id, time: hhmm(new Date(r.at)) }; }
export { cancelReminder };
export const remindersText = () => upcoming().map(r => `${hhmm(new Date(r.at))}${r.label ? ' ' + r.label : ''}`).join(' · ');

function listReminders() {
  const list = upcoming();
  if (!list.length) return api.say(T('مفيش تذكيرات دلوقتي ⏰ قولي مثلاً: <b>فكرني بعد 10 دقايق أشرب مية</b>.', 'No reminders right now ⏰ Try: <b>remind me in 10 minutes to drink water</b>.'));
  const line = r => `• ${api.fmtClock(hhmm(new Date(r.at)))}${r.label ? ' — ' + api.esc(r.label) : ''}`;
  api.say(`${T('⏰ تذكيراتك:', '⏰ Your reminders:')}<br>${list.map(line).join('<br>')}`,
    list.slice(0, 5).map(r => ({ label: `✖ ${(r.label || api.fmtClock(hhmm(new Date(r.at)))).slice(0, 24)}`, run: () => { cancelReminder(r.id); api.say(T('اتلغى 👍', 'Cancelled 👍')); } })));
}
const REM_LIST = W('تذكيراتي|(?:ال)?تذكيرات|(?:ال)?تنبيهات|my\\sreminders|reminders|show\\sreminders|list\\sreminders');
const REM_CANCEL = W('(?:الغي|الغاء|امسح|احذف|شيل|وقف|cancel|delete|remove|stop)\\s(?:ال)?(?:تذكير|تذكيرات|تنبيه|منبه|reminders?|alarm)');
function reminderRoute(orig, n) {
  if (REM_CANCEL.test(n)) {
    const list = upcoming();
    if (!list.length) api.say(T('مفيش تذكيرات أصلاً 😄', 'There are no reminders 😄'));
    else if (list.length === 1) { cancelReminder(list[0].id); api.say(T('لغيت التذكير 👍', 'Reminder cancelled 👍')); }
    else listReminders();
    return true;
  }
  const r = parseReminder(orig, n);
  if (!r) {
    if (REM_LIST.test(n) && n.split(' ').length <= 4) { listReminders(); return true; }
    return false;
  }
  if (r.tooLong) {
    api.say(T('ده وقت طويل على تذكير سريع ⏰ أضيفها كمهمة بميعادها أحسن؟', 'That\'s long for a quick reminder ⏰ Add it as a task with a time instead?'), [{ label: api.tr('asTask'), run: () => api.addTask(orig) }]);
    return true;
  }
  sayReminderSet(addReminder(r.sec, r.label), r.sec);
  return true;
}

// ══════════════════════════════════════════════════════
//  TEACHING: "لما أقول اشطا يعني تمام" (kept in this browser)
// ══════════════════════════════════════════════════════
const AL_KEY = () => 'wq_ai_alias_' + (store.user?.uid || 'anon');
const keyOf = n => squeeze(bare(n));
function alLoad() { try { const v = JSON.parse(localStorage.getItem(AL_KEY()) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
function alSave(a) {
  const keys = Object.keys(a);
  if (keys.length > 200) keys.sort((x, y) => (a[x].at || 0) - (a[y].at || 0)).slice(0, keys.length - 200).forEach(k => delete a[k]);
  try { localStorage.setItem(AL_KEY(), JSON.stringify(a)); } catch (e) {}
}
/** The command a taught phrase stands for, or null. */
export function aliasOf(n) {
  const a = alLoad()[keyOf(n)];
  return a && typeof a.to === 'string' ? a.to : null;
}
function learn(from, to) {
  const a = alLoad();
  a[keyOf(api.norm(from))] = { from: from.slice(0, 60), to: to.slice(0, 150), at: Date.now() };
  alSave(a);
}
function forget(from) {
  const a = alLoad(), k = keyOf(api.norm(from));
  if (!a[k]) return null;
  const was = a[k];
  delete a[k];
  alSave(a);
  return was;
}
const unquote = s => s.replace(/^[\s"'«»“”‘’]+|[\s"'«»“”‘’.!?؟،,]+$/g, '').trim();
const TEACH = [
  /^(?:(?:طب|طيب|بص|اسمع)\s)?(?:لما|لو|كل\sما|اما)\s(?:انا\s)?(?:اقول(?:لك|ك)?|اكتب(?:لك)?|ابعت(?:لك)?|اقولك)\s(?<x>.+?)\s(?:يبقي|يعني|قصدي|معناها|معناه|تعمل|اعمل|نفذ|تنفذ|افهم|افهمها|تفهم|تفهمها|تقصد)\s(?<y>.+)$/d,
  /^(?:اتعلم|افتكر)\s(?:ان\s|اني\s)?(?<x>.+?)\s(?:يعني|معناها|معناه)\s(?<y>.+)$/d,
  /^when\s(?:i|u)\s(?:say|type|write|send)\s(?<x>.+?)\s(?:it\smeans|that\smeans|means|i\smean|do|run|you\sdo|you\sshould\sdo|then)\s(?<y>.+)$/d,
];
const TEACH_LIST = /^(?:(?:انت\s|انا\s)?(?:علمتك|اتعلمت)\s(?:ايه|اي)|(?:الحاجات|الكلام|الجمل)\s(?:اللي\s)?(?:علمتهالك|علمتهولك|اتعلمتها|اتعلمته)|(?:اختصاراتي|الاختصارات)|my\sshortcuts|shortcuts|what\sdid\si\steach\syou|what\shave\syou\slearned|what\sdid\syou\slearn)$/;
const TEACH_ALL = /^(?:انسي|انسا|forget)\s(?:كل\s(?:حاجه|حاجه\sعلمتهالك|اللي\sعلمتهولك|اللي\sعلمتهالك|اللي\sاتعلمته|اللي\sاتعلمتها|الكلام\sاللي\sعلمتهولك)|everything|all(?:\sof\sit|\sshortcuts|\sphrases)?)$/;
const TEACH_HOW = /^(?:(?:ازاي|اذاي|كيف)\s(?:اعلمك|اعلم)|(?:ينفع|ممكن|اقدر)\s(?:اعلمك|اعلم)|علمك\sازاي|how\s(?:do|can)\si\steach\syou|can\si\steach\syou|how\sto\steach\syou)/;

export function howToTeach() {
  api.say(T('آه تقدر تعلّمني 🧠 قولي: <b>لما أقول «اشطا» يعني «تمام»</b>، وبعدها كل ما تقول «اشطا» هفهمها «تمام». الحاجات دي بتتحفظ على الجهاز ده بس.<br>وتقدر تقول: <i>علمتك إيه؟</i> · <i>انسى اشطا</i>',
    'Yes, you can teach me 🧠 Say: <b>when I say "yalla" it means "start the timer"</b>, and from then on "yalla" does that. These stay on this device only.<br>You can also say: <i>what did I teach you?</i> · <i>forget yalla</i>'));
}
/** Teaching, listing or forgetting phrases. Returns true if handled. */
export function teachRoute(orig, n) {
  if (TEACH_HOW.test(n)) { howToTeach(); return true; }
  for (const re of TEACH) {
    const m = re.exec(n);
    if (!m) continue;
    const x = unquote(orig.slice(...m.indices.groups.x)), y = unquote(orig.slice(...m.indices.groups.y));
    if (!x || !y || y.length > 150) { howToTeach(); return true; }
    if (x.length > 40 || x.split(/\s+/).length > 6) { api.say(T('خلي الكلمة اللي هتعلمهالي قصيرة (لحد 6 كلمات) 🙏', 'Keep the phrase short (up to 6 words) 🙏')); return true; }
    if (keyOf(api.norm(x)) === keyOf(api.norm(y))) { api.say(T('دول نفس الكلام 😄', 'That\'s the same thing 😄')); return true; }
    if (TEACH.some(r => r.test(api.norm(y)))) { howToTeach(); return true; }
    learn(x, y);
    api.say(T(`تمام، اتعلمت 🧠 من هنا ورايح لما تقول «<b>${api.esc(x)}</b>» هعتبرها «<b>${api.esc(y)}</b>».`, `Got it 🧠 From now on, when you say "<b>${api.esc(x)}</b>" I'll take it as "<b>${api.esc(y)}</b>".`), [
      { label: T('▶️ جرّبها', '▶️ Try it'), run: () => api.run(x) },
      { label: T('↩️ انسى دي', '↩️ Forget it'), run: () => { forget(x); api.say(T('نسيتها 👍', 'Forgotten 👍')); } },
    ]);
    return true;
  }
  if (TEACH_LIST.test(n)) {
    const list = Object.values(alLoad()).sort((a, b) => (b.at || 0) - (a.at || 0));
    if (!list.length) { api.say(T('لسه معلمتنيش حاجة 😄 قولي مثلاً: <b>لما أقول «اشطا» يعني «تمام»</b>.', 'You haven\'t taught me anything yet 😄 Try: <b>when I say "yalla" it means "start the timer"</b>.')); return true; }
    api.say(`${T('🧠 اللي علمتهولي:', '🧠 What you taught me:')}<br>${list.slice(0, 20).map(a => `• «${api.esc(a.from)}» ← «${api.esc(a.to)}»`).join('<br>')}`,
      list.slice(0, 5).map(a => ({ label: `🗑️ ${a.from.slice(0, 20)}`, run: () => { forget(a.from); api.say(T(`نسيت «${api.esc(a.from)}» 👍`, `Forgot "${api.esc(a.from)}" 👍`)); } })));
    return true;
  }
  if (TEACH_ALL.test(n)) {
    const count = Object.keys(alLoad()).length;
    if (!count) { api.say(T('مفيش حاجة علمتهالي لسه 😄', 'You haven\'t taught me anything yet 😄')); return true; }
    api.say(T(`أنسى كل اللي علمتهولي (${count})؟`, `Forget everything you taught me (${count})?`), [
      { label: T('🗑️ أيوه انسى الكل', '🗑️ Yes, forget all'), danger: true, run: () => { alSave({}); try { localStorage.removeItem(AL_KEY()); } catch (e) {} api.say(T('نسيت كل حاجة 👍', 'Forgot everything 👍')); } },
      { label: T('✖ لأ', '✖ No'), run: () => api.say(T('تمام، سبتهم زي ما هما 👍', 'OK, kept them 👍')) },
    ]);
    return true;
  }
  const f = /^(?:انسي|انسا|forget)\s(.+)$/d.exec(n);
  if (f) {
    const was = forget(unquote(orig.slice(...f.indices[1])));
    if (was) { api.say(T(`نسيت «<b>${api.esc(was.from)}</b>» 👍`, `Forgot "<b>${api.esc(was.from)}</b>" 👍`)); return true; }
  }
  return false;
}

// ══════════════════════════════════════════════════════
//  NOT UNDERSTOOD: "did you mean …?" buttons, and I learn from the pick
// ══════════════════════════════════════════════════════
const SUGG = [
  { k: 'مهام مهامي مهمه المهام تاسك تاسكات عندي ورايا جدول جدولي النهارده اليوم today tasks task todo list schedule agenda', ar: ['📋 مهام النهاردة', 'عندي ايه النهارده'], en: ['📋 Today\'s tasks', 'what do I have today'] },
  { k: 'بكره بكرا غدا tomorrow', ar: ['📅 مهام بكرة', 'عندي ايه بكره'], en: ['📅 Tomorrow', 'what do I have tomorrow'] },
  { k: 'ضيف اضف حط زود جديد جديده add new create', ar: ['➕ ضيف مهمة', 'ضيف مهمه'], en: ['➕ Add a task', 'add a task'], learn: false },
  { k: 'تايمر مذاكره اذاكر ذاكر نذاكر بومودورو تركيز ركز timer study pomodoro focus', ar: ['⏱️ شغل التايمر', 'شغل التايمر'], en: ['⏱️ Start the timer', 'start the timer'] },
  { k: 'امتحان امتحانات امتحاناتي اختبار exam exams test tests', ar: ['📝 امتحاناتي', 'امتحاناتي'], en: ['📝 My exams', 'my exams'] },
  { k: 'خطه خطط نظم رتب تنظيم plan planning organize', ar: ['🗓️ نظملي يومي', 'نظملي يومي'], en: ['🗓️ Plan my day', 'plan my day'] },
  { k: 'ماده مواد موادي subject subjects', ar: ['📚 موادي', 'موادي'], en: ['📚 My subjects', 'my subjects'] },
  { k: 'xp نقط نقاط ليفل مستوي level points streak سلسله ستريك', ar: ['⭐ معايا كام XP؟', 'معايا كام xp'], en: ['⭐ My XP', 'my xp'] },
  { k: 'خلصت انجزت عملت انجاز انجازاتي done finished progress', ar: ['📊 عملت إيه النهاردة؟', 'عملت ايه النهارده'], en: ['📊 My progress', 'my progress'] },
  { k: 'متاخر متاخره فاتني فات overdue missed late', ar: ['⏰ إيه اللي فاتني؟', 'ايه اللي فاتني'], en: ['⏰ What did I miss?', 'what did I miss'] },
  { k: 'العب لعبه نلعب العاب لعب زهقان ملل تسليه حجر ورقه مقص زهر عمله فزوره play game games bored fun', ar: ['🎮 نلعب لعبة', 'يلا نلعب'], en: ['🎮 Play a game', 'let\'s play'] },
  { k: 'نكته نكت ضحك اضحك ضحكني هزار joke jokes funny laugh', ar: ['😂 قولي نكتة', 'قولي نكته'], en: ['😂 Tell me a joke', 'tell me a joke'] },
  { k: 'نصيحه نصايح انصحني تركيز احفظ tips tip advice', ar: ['💡 نصايح مذاكرة', 'نصايح للمذاكره'], en: ['💡 Study tips', 'study tips'] },
  { k: 'معلومه معلومات اعرف fact facts interesting', ar: ['🧠 قولي معلومة', 'قولي معلومه'], en: ['🧠 A fun fact', 'fun fact'] },
  { k: 'ثيم ثيمات الوان لون شكل ستايل غامق فاتح دارك theme themes color colors style dark light', ar: ['🎨 غير الثيم', 'غير الثيم'], en: ['🎨 Change theme', 'change the theme'] },
  { k: 'احسب حساب حسابات رياضه جمع ضرب قسمه calculate math sum', ar: ['🧮 احسبلي', 'احسب'], en: ['🧮 Calculator', 'calculate'], learn: false },
  { k: 'فكرني ذكرني تذكير منبه نبهني remind reminder alarm', ar: ['⏰ تذكيراتي', 'تذكيراتي'], en: ['⏰ My reminders', 'my reminders'] },
];
const DEFAULT_SUGG = [0, 10, 3];
const tokStrip = w => w.replace(/^(?:بال|وال|لل|ال)(?=..)/, '');
let suggIndex = null;
function suggest(n) {
  if (!suggIndex) suggIndex = SUGG.map(s => s.k.split(' ').map(squeeze));
  const toks = [...new Set(bare(n).split(' ').filter(w => w.length >= 2).map(w => squeeze(tokStrip(w))))];
  const hit = (w, k) => close(w, k) || (w.length >= 4 && k.length >= 4 && (w.startsWith(k) || k.startsWith(w)) && Math.abs(w.length - k.length) <= 2);
  return SUGG.map((s, i) => ({ s, i, score: toks.filter(w => suggIndex[i].some(k => hit(w, k))).length }))
    .filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).map(x => x.s);
}
const NOT_GOT = {
  ar: { some: ['مفهمتش قصدك بـ «{q}» 😅 تقصد حاجة من دول؟', 'مش متأكد فهمت «{q}» 🤔 يمكن تقصد:'], none: ['«{q}» دي جديدة عليا 🙈 جرّب تقولها بشكل تاني، أو اختار:', 'لسه مبفهمش «{q}» 😅 بس أقدر أساعدك في دول:'] },
  en: { some: ['I didn\'t quite get "{q}" 😅 Did you mean one of these?', 'Not sure I understood "{q}" 🤔 Maybe:'], none: ['"{q}" is new to me 🙈 Try saying it another way, or pick one:', 'I don\'t understand "{q}" yet 😅 But I can help with these:'] },
};
/**
 * The reply when nothing matched: suggestions, "add as a task", and how to teach me.
 * head replaces the first line; learnAs is the message to learn when a suggestion is picked (null: don't learn);
 * extra buttons go first.
 */
export function notUnderstood(text, n, { canTask = true, head = null, teach = true, learnAs = text, extra = [] } = {}) {
  const q = api.esc(text.length > 40 ? text.slice(0, 40) + '…' : text);
  const found = suggest(n);
  const list = (found.length ? found : DEFAULT_SUGG.map(i => SUGG[i])).slice(0, 3);
  const words = bare(n).split(' ').length;
  const canLearn = !!learnAs && found.length > 0 && words <= 5 && !/\d/.test(n);
  const btns = list.map(s => {
    const [label, cmd] = isAr() ? s.ar : s.en;
    return {
      label,
      run: async () => {
        await api.run(cmd);
        if (canLearn && s.learn !== false && found.includes(s)) {
          learn(learnAs, cmd);
          api.say(`<span class="ai-sub">${T(`🧠 اتعلمتها: المرة الجاية «${q}» هتعمل كده على طول.`, `🧠 Learned it: next time "${q}" does this right away.`)}</span>`,
            [{ label: T('↩️ متتعلمهاش', '↩️ Don\'t learn that'), run: () => { forget(learnAs); api.say(T('تمام، نسيتها 👍', 'OK, forgotten 👍')); } }]);
        }
      },
    };
  });
  if (canTask && words <= 10) btns.push({ label: api.tr('asTask'), run: () => api.addTask(text) });
  btns.unshift(...extra);
  const L = isAr() ? 'ar' : 'en';
  const first = head || fill(pick(NOT_GOT[L][found.length ? 'some' : 'none']), { q });
  const hint = teach && words <= 4 ? `<div class="ai-hint">🧠 ${T(`عايز تعلّمني؟ قولي: <b>لما أقول «${q}» يعني …</b>`, `Want to teach me? Say: <b>when I say "${q}" it means …</b>`)}</div>` : '';
  api.say(first + hint, btns);
}

// ══════════════════════════════════════════════════════
//  ROUTING: called early by the assistant
// ══════════════════════════════════════════════════════
const RE = {
  coin: W('ملك\\sولا\\sكتابه|كتابه\\sولا\\sملك|(?:ارمي|ارميلي|اقلب|اقلبلي|flip|toss)\\s(?:لي\\s)?(?:a\\s|the\\s)?(?:عمله|العمله|الجنيه|جنيه|coin)|coin\\sflip|heads\\sor\\stails|tails\\sor\\sheads'),
  dice: W('(?:ارمي|ارميلي|roll)\\s(?:لي\\s)?(?:a\\s|the\\s|two\\s|2\\s)?(?:زهر|الزهر|زهره|الزهره|زهرين|نرد|النرد|dice|die)|(?:ال)?زهر|(?:ال)?نرد|dice'),
  rps: W('حجر\\s(?:و)?ورقه\\s(?:و)?مقص|ورقه\\s(?:و)?حجر\\s(?:و)?مقص|rock\\s?,?\\spaper\\s?,?\\s(?:and\\s)?scissors?|rps'),
  botGuess: W('خمن\\s(?:ال)?رقم(?:ي)?|خمن\\sانت|guess\\smy\\snumber|guess\\sa\\snumber|can\\syou\\sguess'),
  userGuess: W('فكر\\sفي\\sرقم|انا\\s(?:اللي\\s)?هخمن|هخمن\\sانا|عايز\\sاخمن|عاوز\\sاخمن|لعبه\\s(?:ال)?تخمين|think\\sof\\sa\\snumber|guess\\sthe\\snumber|guessing\\sgame|i\\u0027?ll\\sguess|let\\sme\\sguess'),
  riddle: W('فزوره|فوازير|حزوره|حزازير|لغز|الغاز|riddles?|brain\\steaser'),
  quiz: W('اختبرني|امتحني|اسالني(?:\\sسوال)?|سوال\\sحساب|مساله\\sحساب|اسئله\\sحساب|quiz\\sme|test\\sme|math\\squiz|ask\\sme\\s(?:a\\squestion|something)'),
  number: W('(?:اختار|اختارلي|اختر|هات|هاتلي|اديني|ادني|طلعلي|pick|choose|give\\sme|generate)\\s(?:لي\\s)?(?:a\\s)?(?:random\\s)?(?:رقم|number)|رقم\\sعشوائي|رقم\\sراندوم|random\\snumber|number\\sbetween'),
  play: W('نلعب|العب|العبي|هنلعب|تلعب|تلعبي|بتلعب|لعبه|اللعب|العاب|لعب|play|game|games|let\\u0027?s\\splay|lets\\splay'),
};
const PLAY_FILL = 'يلا|عايز|عاوز|عايزه|عاوزه|نفسي|ممكن|تعالي|تعالى|طب|طيب|معايا|معاك|سوا|مع|بعض|حاجه|اي|ايه|انا|انت|شويه|زهقان|زهقانه|بقي|بقى|let\\u0027?s|lets|a|the|with|me|you|i|want|to|wanna|some|something|bored|can|we';
const CALC_ONLY = /^(?:احسب|احسبلي|حاسبه|اله\sحاسبه|الاله\sالحاسبه|calculate|calc|calculator)$/;

/**
 * Sums, minutes ↔ hours, reminders and games. Returns true if handled.
 * hasDate / hasTime: the message names a day or a time (then it's more likely a task); isCmd: it has a task verb.
 */
export function funRoute(orig, n, { hasDate = false, hasTime = false, isCmd = false } = {}) {
  const cv = convertTime(n);
  if (cv) { sayConvert(cv); return true; }
  const k = calc(n);
  if (k) { sayCalc(k); return true; }
  if (CALC_ONLY.test(bare(n))) { api.say(T('قولي المسألة، زي: <b>12 × 7</b> أو <b>15% من 200</b> 🧮', 'Tell me the sum, like <b>12 × 7</b> or <b>15% of 200</b> 🧮')); return true; }
  if (reminderRoute(orig, n)) return true;
  if (isCmd) return false;
  // "اختارلي رقم من 1 لـ 10": the range reads like a time, so only a day stops it
  if (RE.number.test(n) && !hasDate) { const r = parseRange(n); randomNumber(...(r || [1, 100])); return true; }
  if (hasDate || hasTime) return false;
  if (RE.coin.test(n)) { coin(); return true; }
  if (RE.rps.test(n)) { rps(); return true; }
  if (RE.dice.test(n)) { dice(/زهرين|two\sdice|2\s(?:dice|زهر)/.test(n) ? 2 : 1); return true; }
  if (RE.userGuess.test(n)) { guessStart(); return true; }
  if (RE.botGuess.test(n)) { botGuessStart(); return true; }
  if (RE.riddle.test(n)) { riddle(); return true; }
  if (RE.quiz.test(n)) {
    const more = bare(n.replace(RE.quiz, ' ')).replace(new RegExp(`(?:^|\\s)(?:${PLAY_FILL}|في|عن|on|about|in)(?=\\s|$)`, 'g'), ' ').trim();
    quiz(more ? T('معنديش أسئلة للمواد، بس خد سؤال حساب سريع 😄<br>', 'I don\'t have questions for subjects, but here\'s a quick sum 😄<br>') : '');
    return true;
  }
  const ch = parseChoice(orig, n);
  if (ch) { choose(ch.opts, ch.verb); return true; }
  if (RE.play.test(n)) {
    const rest = bare(n.replace(new RegExp(RE.play.source, 'g'), ' ')).replace(new RegExp(`(?:^|\\s)(?:${PLAY_FILL})(?=\\s|$)`, 'g'), ' ').trim();
    gamesMenu(rest ? [{ label: api.tr('asTask'), run: () => api.addTask(orig) }] : []);
    return true;
  }
  return false;
}
