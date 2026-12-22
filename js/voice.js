// ─── voice.js ─────────────────────────────────────────
// Voice typing for the assistant's box. It only writes: sending is up to the user.
// Two ways to listen:
//  • live: the browser's own speech service (Chrome on a computer). Words show while you talk.
//  • recorder: the microphone is recorded and the AI writes it phrase by phrase, a moment behind you.
//    Phones use this one. On an iPhone the browser's service is missing from Chrome and from
//    the installed app, and in Safari it can hang without any error.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const ANDROID = /Android/i.test(navigator.userAgent);
export const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
const canRecord = !!(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext || (window.MediaRecorder && Offline)));
let recorderFirst = IOS || ANDROID || !SR;      // also turned on when the browser's service turns out not to work
export const canListen = canRecord || (!!SR && !IOS);

const tidy = s => s.replace(/\s+/g, ' ').trim();
let run = null;                                 // what is listening now: { state, stop(), cancel(), recorder }

export const isListening = () => run?.state === 'on' || run?.state === 'starting';
/** The mic is off, but the last words are still being written. */
export const isWriting = () => run?.state === 'finishing';
/** Words that were said may not be in the box yet. */
export const voiceWaits = () => !!run?.recorder;
/** Stop listening. What was said is still written, then onEnd is called. */
export const stopListening = () => run?.stop();
/** The ع / EN button was pressed while listening: the next words are in the other language. */
export const voiceLang = lang => run?.setLang(lang);
/** Stop, and forget what isn't written yet. */
export const cancelListening = () => { const r = run; run = null; r?.cancel(); };

/**
 * Listens until stopListening(). lang: 'ar' | 'en' (what is mostly spoken).
 *  write(wavBase64, lang) → the text of a recording; without it only the browser's service is used
 *  onStart()              the microphone is open
 *  onText(all)            live: everything heard so far (replaces the last one)
 *  onPiece(text)          recorder: the next few words
 *  onBusy(yes)            recorder: words were heard and are being written
 *  warm()                 recorder: called at once, to get the connection ready
 *  onLevel(0…1)           recorder: how loud it is now
 *  onState()              the state changed
 *  onEnd()                finished, everything is written
 *  onError(code, info)    finished with a problem. info.retry() writes the lost words again
 */
export function listen(lang, h) {
  cancelListening();
  if (canRecord && h.write && recorderFirst) { run = record(lang, h); return; }
  if (!SR || IOS) { h.onError?.(canRecord ? 'needs-ai' : 'unsupported'); return; }
  run = live(lang, {
    ...h,
    onError: code => {
      // The service is there but doesn't work in this browser: record instead, from now on
      if (canRecord && h.write && ['service-not-allowed', 'language-not-supported', 'network', 'start'].includes(code)) { recorderFirst = true; listen(lang, h); }
      else h.onError?.(code);
    },
  });
}

// ══════════════════════ LIVE ══════════════════════
function live(lang, h) {
  const me = { state: 'on', recorder: false };
  let rec = null, again = null;
  let done = '';                                // text from earlier rounds (it restarts itself after a silence)
  let fails = 0;                                // rounds in a row that ended at once with nothing
  const over = () => { me.state = 'off'; if (run === me) run = null; };
  const finish = () => { if (me.state === 'off') return; over(); h.onEnd?.(); };
  const fail = code => { if (me.state === 'off') return; over(); h.onError?.(code); };
  const start = () => {
    const r = rec = new SR();
    r.lang = lang === 'ar' ? 'ar-EG' : 'en-US';
    r.interimResults = true;
    // Android repeats everything said so far in each result when it runs continuously
    r.continuous = !ANDROID;
    r.maxAlternatives = 1;
    const began = Date.now();
    let finals = '', heard = false, problem = '';
    r.onresult = e => {
      if (me.state === 'off') return;
      let interim = '';
      finals = ''; heard = true;
      for (let i = 0; i < e.results.length; i++) {
        const x = e.results[i];
        if (x.isFinal) finals += x[0].transcript + ' '; else interim += x[0].transcript;
      }
      h.onText?.(tidy(done + ' ' + finals + interim));
    };
    r.onerror = e => {
      problem = e.error;
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) fail(e.error);
    };
    r.onend = () => {
      if (rec !== r || me.state === 'off') return;
      done = tidy(done + ' ' + finals);
      if (me.state === 'finishing') return finish();
      // No internet makes it end at once, over and over: give up after a few tries
      fails = !heard && Date.now() - began < 1500 && problem !== 'no-speech' ? fails + 1 : 0;
      if (fails >= 4) return fail(problem || 'network');
      again = setTimeout(() => { again = null; try { start(); } catch (x) { fail('start'); } }, fails ? 400 : 60);
    };
    r.start();
  };
  me.stop = () => {
    if (me.state !== 'on') return;
    if (again) { clearTimeout(again); again = null; finish(); return; }       // between two rounds: nothing to wait for
    me.state = 'finishing';
    setTimeout(finish, 3000);                                                      // in case it never says it ended
    try { rec.stop(); } catch (e) { return finish(); }
    h.onState?.();
  };
  me.cancel = () => { over(); clearTimeout(again); try { rec?.abort(); } catch (e) {} };
  me.setLang = l => { lang = l; try { rec?.stop(); } catch (e) {} };                // it starts again by itself, in the new language
  try { start(); h.onStart?.(); } catch (x) { setTimeout(() => fail('start')); }
  return me;
}

// ══════════════════════ RECORDER ══════════════════════
// The sound is cut into phrases while you talk, and each one goes to the AI at once. A pause ends
// a phrase; without one, a small gap between words does after a few seconds. Nothing is lost at a cut.
const RATE = 16000;                             // what speech models work with; keeps the upload small
const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null;                                 // one for the page: an iPhone only lets it run when a tap made it
let worklet = null;                             // a promise: the samples can be read on the audio thread
function openAudio() {
  try {
    if (!ctx || ctx.state === 'closed') {
      ctx = new AC();
      worklet = ctx.audioWorklet && window.AudioWorkletNode
        ? ctx.audioWorklet.addModule(new URL('./voice-worklet.js' + new URL(import.meta.url).search, import.meta.url)) : Promise.reject(new Error('no worklet'));
      worklet.catch(() => {});                  // older browsers: handled where it is used
    }
    ctx.resume?.()?.catch?.(() => {});
  } catch (e) { ctx = null; }
}
let clockOnly = false;                          // this browser gives no samples: use its recorder, cut by time

function record(lang, h) {
  const me = { state: 'starting', recorder: true };
  let stream = null, source = null, guard = null;
  let count = 0, next = 0, heard = 0, loud = 0;  // phrases made, phrases given back, phrases with words, loudest sample
  const texts = [], lost = [];                   // texts by phrase number; recordings that couldn't be written
  let problem = null;
  openAudio();                                   // now, while the tap still counts

  const release = () => {
    clearTimeout(guard);
    document.removeEventListener('visibilitychange', hidden);
    source?.close(); source = null;
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    ctx?.suspend?.()?.catch?.(() => {});
  };
  const over = () => { me.state = 'off'; release(); if (run === me) run = null; };
  const fail = (code, info) => { if (me.state === 'off') return; over(); h.onError?.(code, info); };
  // On a phone, leaving the page ends the recording
  const hidden = () => { if (document.visibilityState === 'hidden') me.stop(); };

  /** After the mic is off: finished once every phrase is written. */
  function settle() {
    if (me.state !== 'finishing' || source || next < count) return;
    if (problem) return fail('write', { error: problem, retry: lost.length ? again : null });
    if (!heard) return fail(loud < 0.0004 ? 'silent' : 'nothing');               // silent: not even noise came in
    over(); h.onEnd?.();
  }
  /** "Try again": the words of the recordings that couldn't be written, without saying them again. */
  async function again() {
    let all = '';
    while (lost.length) { all = tidy(all + ' ' + await h.write(lost[0], lang)); lost.shift(); }
    return all;
  }
  /** One phrase to write down. `sound` = samples, or a promise of them (null: nobody spoke). */
  async function give(sound) {
    const n = count++;
    let wav = null, text = '';
    h.onBusy?.(true);
    try {
      const pcm = await sound;
      wav = pcm ? toWav(pcm) : null;
      if (wav) {
        heard++;
        text = await h.write(wav, lang).catch(async e => {
          if (!['network', 'timeout', 'provider'].includes(e?.kind) || me.state === 'off') throw e;
          await new Promise(r => setTimeout(r, 1200));               // a hiccup: once more
          return h.write(wav, lang);
        });
      }
    } catch (e) {
      console.error('voice', e); problem ||= e;
      if (wav) lost.push(wav);
    }
    if (me.state === 'off') return;
    texts[n] = text || '';
    while (texts[next] !== undefined) { const t = texts[next++]; if (t) h.onPiece?.(t); }
    if (next === count) h.onBusy?.(false);
    if (problem && me.state === 'on') me.stop();
    settle();
  }

  const io = {
    stream,
    level: v => h.onLevel?.(Math.min(1, v * 6)),
    peak: v => { loud = Math.max(loud, v); },
    phrase: give,
    ended: () => { source = null; clearTimeout(guard); release(); settle(); },
    dead: () => {                                // no samples came: the browser's own recorder instead
      if (me.state !== 'on' || clockOnly) return;
      if (!window.MediaRecorder || !Offline) return fail('silent');
      clockOnly = true; source?.close();
      try { source = byClock(io); } catch (e) { console.error('voice', e); fail('recorder'); }
    },
  };

  me.stop = () => {
    if (me.state === 'starting') { over(); h.onEnd?.(); return; }
    if (me.state !== 'on') return;
    me.state = 'finishing';
    h.onLevel?.(0);
    guard = setTimeout(() => fail('recorder'), 4000);                              // it never answered
    try { source.finish(); } catch (e) { return fail('recorder'); }
    h.onState?.();
  };
  me.cancel = over;
  me.setLang = l => { lang = l; };

  (async () => {
    h.warm?.();                                  // open the line to the AI while the user takes a breath
    try {
      stream = io.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      const code = { NotAllowedError: 'not-allowed', SecurityError: 'not-allowed', NotFoundError: 'no-mic', OverconstrainedError: 'no-mic', NotReadableError: 'mic-busy', AbortError: 'mic-busy' }[e?.name];
      return fail(code || e?.name || 'mic');
    }
    if (me.state !== 'starting') { stream.getTracks().forEach(t => t.stop()); return; }       // changed their mind meanwhile
    try {
      me.state = 'on';
      stream.getAudioTracks()[0].onended = () => me.stop();        // a call came in, or the mic was unplugged
      document.addEventListener('visibilitychange', hidden);
      source = clockOnly || !ctx ? byClock(io) : bySamples(io);
    } catch (e) { console.error('voice', e); return fail('recorder'); }
    h.onStart?.(); h.onState?.();
  })();
  return me;
}

/** The usual way: the samples come in as they are recorded, so a cut can fall exactly between two words. */
function bySamples(io) {
  const pcm = new Float32Array(RATE * 14);
  let n = 0, said = 0, last = 0;                 // samples kept, samples with voice, where the voice last was
  let acc = 0, cnt = 0, at = 0;                  // turning the phone's rate into 16 kHz
  let blocks = 0, sound = false, node = null, closed = false, made = 0;
  let marks = [];                                // each block of this phrase: where it ends, how loud, voice or not, its length
  const recent = [];                             // loudness of the last 3 seconds: its quietest part is the room
  const src = ctx.createMediaStreamSource(io.stream), mute = ctx.createGain();
  mute.gain.value = 0; mute.connect(ctx.destination);           // some browsers only run what leads to the speaker

  function cut(end = Math.min(n, last + RATE * 0.2)) {
    const voice = list => list.reduce((s, m) => s + (m.voice ? m.len : 0), 0);
    const voiced = voice(marks.filter(m => m.at <= end)), piece = pcm.slice(0, end);
    // What came after the cut belongs to the next phrase
    pcm.copyWithin(0, end, n); n -= end;
    marks = marks.filter(m => m.at > end).map(m => ({ ...m, at: m.at - end }));
    said = voice(marks); last = marks.findLast(m => m.voice)?.at || 0;
    if (voiced >= RATE * 0.16) { made++; io.phrase(louder(piece)); }        // shorter than that is a click, not a word
  }
  /** Talking without a break: the softest moment in the second half is where two words meet. */
  function softest() {
    let best = 0, low = Infinity;
    for (let i = 1; i < marks.length - 1; i++) {
      if (marks[i].at < n * 0.45 || marks[i].at > n - RATE * 0.12) continue;
      const v = marks[i - 1].v + marks[i].v * 2 + marks[i + 1].v;
      if (v <= low) { low = v; best = Math.round(marks[i].at - marks[i].len / 2); }
    }
    return best || n;
  }
  function block(x) {
    if (closed) return;
    blocks++;
    const step = RATE / ctx.sampleRate, from = n;
    let sum = 0, top = 0;
    for (const v of x) {
      sum += v * v; if (v > top) top = v; else if (-v > top) top = -v;
      acc += v; cnt++; at += step;
      if (at >= 1) { at -= 1; if (n < pcm.length) pcm[n++] = acc / cnt; acc = 0; cnt = 0; }
    }
    const v = Math.sqrt(sum / x.length);
    if (top > 0) sound = true;
    io.peak(top); io.level(v);
    recent.push(v); if (recent.length > 94) recent.shift();
    const room = Math.min(...recent);
    const voice = v > Math.max(0.006, Math.min(room * 3, 0.035));
    if (voice) { said += n - from; last = n; }
    if (!said) {                                 // nobody is talking: keep just the last moment, for the start of the first word
      const keep = RATE * 0.35;
      if (n > keep * 2) { pcm.copyWithin(0, n - keep, n); n = keep; }
      marks = [];
      return;
    }
    marks.push({ at: n, v, voice, len: n - from });
    const long = n / RATE, quiet = (n - last) / RATE;
    if (quiet >= (said < RATE * 0.4 ? 0.8 : 0.5) || (long >= 2.5 && quiet >= 0.2)) cut();       // a pause, or a breath in a longer phrase
    else if (long >= (made ? 6 : 4)) cut(softest());            // no pause at all: the words still come every few seconds
  }

  const old = () => {                            // older browsers
    if (closed) return;
    node = ctx.createScriptProcessor(2048, 1, 1);
    node.onaudioprocess = e => block(e.inputBuffer.getChannelData(0).slice());
    src.connect(node); node.connect(mute);
  };
  worklet.then(() => {
    if (closed) return;
    node = new AudioWorkletNode(ctx, 'wq-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
    node.port.onmessage = e => block(e.data);
    src.connect(node); node.connect(mute);
  }).catch(old);
  // Nothing, or only zeros: the phone isn't giving the page any sound this way
  const check = setTimeout(() => { if (!blocks) io.dead(); }, 1500);
  const check2 = setTimeout(() => { if (!sound) io.dead(); }, 3000);

  const close = () => {
    closed = true; clearTimeout(check); clearTimeout(check2);
    try { src.disconnect(); node?.disconnect(); mute.disconnect(); if (node?.port) node.port.onmessage = null; else if (node) node.onaudioprocess = null; } catch (e) {}
  };
  return { close, finish() { if (said) cut(); close(); io.ended(); } };
}

/** The fallback: the browser's recorder, one piece every few seconds. */
function byClock(io) {
  // The browser can always read back its own default format, except that Safari is surest with mp4
  const type = IOS && MediaRecorder.isTypeSupported?.('audio/mp4') ? 'audio/mp4' : '';
  let rec = null, before = null, timer = null, closed = false, finishing = false;
  const start = () => {
    const parts = [], from = Date.now();
    const r = rec = new MediaRecorder(io.stream, type ? { mimeType: type } : undefined);
    r.ondataavailable = e => { if (e.data?.size) parts.push(e.data); };
    r.onstop = () => {
      if (closed && !finishing) return;
      const blob = new Blob(parts, { type: r.mimeType || type }), short = Date.now() - from < 1000;
      const sound = !blob.size ? null : toPcm(blob).then(x => { io.peak(x.peak); return x.speech; }, e => { if (short) return null; throw e; });
      io.phrase(sound);
      if (finishing && r === rec) io.ended();
    };
    r.start();
    // The next one starts before this one stops, so no word falls between them
    timer = setTimeout(() => { before = r; start(); setTimeout(() => { if (r.state === 'recording') r.stop(); }, 60); }, 5000);
  };
  const close = () => { closed = true; clearTimeout(timer); try { if (!finishing && rec?.state === 'recording') rec.stop(); } catch (e) {} };
  start();
  return { close, finish() { finishing = true; clearTimeout(timer); if (before?.state === 'recording') before.stop(); rec.stop(); } };
}

/** Someone far from the mic: turn it up. */
function louder(pcm) {
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min(8, 0.9 / (peak || 1));
  if (gain > 1) for (let i = 0; i < pcm.length; i++) pcm[i] *= gain;
  return pcm;
}

/** A recording → mono samples at 16 kHz. speech = only the part with words (null when nobody spoke). */
async function toPcm(blob) {
  const data = await blob.arrayBuffer();
  const decode = rate => new Promise((yes, no) => { const p = new Offline(1, 1, rate).decodeAudioData(data.slice(0), yes, no); p?.then?.(yes, no); });
  const audio = await decode(RATE).catch(() => decode(44100));      // old Safari only works at 44.1 kHz
  const ch = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  const step = audio.sampleRate / RATE, n = Math.floor(audio.length / step);
  const pcm = new Float32Array(n);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step));
    let s = 0;
    for (const c of ch) for (let j = a; j < b; j++) s += c[j];
    pcm[i] = s / ((b - a) * ch.length);
    peak = Math.max(peak, Math.abs(pcm[i]));
  }
  // Loudness of every 30 ms: words stand out from the room's noise
  const F = 480, loud = [];
  for (let i = 0; i + F <= n; i += F) { let s = 0; for (let j = i; j < i + F; j++) s += pcm[j] * pcm[j]; loud.push(Math.sqrt(s / F)); }
  const noise = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.15)] || 0;
  const line = Math.max(0.004, Math.min(noise * 2.5, 0.05));
  const words = loud.flatMap((v, i) => (v > line ? [i] : []));
  if (words.length < 6) return { peak, speech: null };              // under 0.2 s: a click, not a word
  return { peak, speech: louder(pcm.slice(Math.max(0, words[0] * F - 4800), Math.min(n, (words.at(-1) + 1) * F + 4800))) };
}

/** Samples → a WAV file as base64. */
function toWav(pcm) {
  const b = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (at, s) => { for (let i = 0; i < s.length; i++) b.setUint8(at + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); b.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
  str(36, 'data'); b.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); b.setInt16(44 + i * 2, v < 0 ? v * 32768 : v * 32767, true); }
  const bytes = new Uint8Array(b.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return btoa(s);
}
