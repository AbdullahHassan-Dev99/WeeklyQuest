// ─── voice.js ─────────────────────────────────────────
// Voice typing for the assistant's box. It only writes: sending is up to the user.
// Two ways to listen:
//  • live: the browser's own speech service (Chrome on a computer). Words show while you talk.
//  • recorder: the microphone is recorded and the AI writes each sentence after a short pause.
//    Phones use this one. On an iPhone the browser's service is missing from Chrome and from
//    the installed app, and in Safari it can hang without any error.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const ANDROID = /Android/i.test(navigator.userAgent);
export const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
const canRecord = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && Offline);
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
 *  onPiece(text)          recorder: the next sentence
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
const RATE = 16000;                             // what speech models work with; keeps the upload small
const LONGEST = 40_000;                         // one piece never gets longer than this
// The browser can always read back its own default format, except that Safari is surest with mp4
const TYPE = IOS && window.MediaRecorder?.isTypeSupported?.('audio/mp4') ? 'audio/mp4' : '';
let meterOff = false;

function record(lang, h) {
  const me = { state: 'starting', recorder: true };
  let stream = null, ctx = null, meter = null, rec = null, guard = null;
  let count = 0, next = 0, heard = 0, loud = 0;  // pieces made, pieces given back, pieces with words, loudest sample
  const texts = [], lost = [];                   // texts by piece number; recordings that couldn't be written
  let problem = null;

  const release = () => {
    clearInterval(meter); clearTimeout(guard);
    document.removeEventListener('visibilitychange', hidden);
    try { ctx?.close(); } catch (e) {}
    ctx = null;
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
  };
  const over = () => { me.state = 'off'; release(); if (run === me) run = null; };
  const fail = (code, info) => { if (me.state === 'off') return; over(); h.onError?.(code, info); };
  // On a phone, leaving the page ends the recording
  const hidden = () => { if (document.visibilityState === 'hidden') me.stop(); };

  /** After the mic is off: finished once every piece is written. */
  function settle() {
    if (me.state !== 'finishing' || (rec && rec.state !== 'inactive') || next < count) return;
    if (problem) return fail('write', { error: problem, retry: lost.length ? again : null });
    if (!heard) {
      const dead = loud < 0.0004;                // not even noise: the phone sent an empty recording
      if (dead) meterOff = true;                 // next time without the level meter, in case the two don't get along
      return fail(dead ? 'silent' : 'nothing');
    }
    over(); h.onEnd?.();
  }
  /** "Try again": the words of the recordings that couldn't be written, without saying them again. */
  async function again() {
    let all = '';
    while (lost.length) { all = tidy(all + ' ' + await h.write(lost[0], lang)); lost.shift(); }
    return all;
  }

  async function give(n, blob, ms) {
    let wav = null, text = '';
    try {
      const pcm = blob.size ? await toPcm(blob) : null;
      if (pcm) { loud = Math.max(loud, pcm.peak); wav = pcm.speech ? toWav(pcm.speech) : null; }
      if (wav) {
        heard++;
        text = await h.write(wav, lang).catch(async e => {
          if (!['network', 'timeout', 'provider'].includes(e?.kind) || me.state === 'off') throw e;
          await new Promise(r => setTimeout(r, 1500));               // a hiccup: once more
          return h.write(wav, lang);
        });
      }
    } catch (e) {
      if (wav || ms > 1000) { console.error('voice', e); problem ||= e; }      // a tap on and off leaves nothing to read
      if (wav) lost.push(wav);
    }
    if (me.state === 'off') return;
    texts[n] = text || '';
    while (texts[next] !== undefined) { const t = texts[next++]; if (t) h.onPiece?.(t); }
    if (problem && me.state === 'on') me.stop();
    settle();
  }

  let spoke = 0, lastVoice = 0, began = 0, floor = 0.01;
  function piece() {
    const parts = [], n = count++;
    const r = rec = new MediaRecorder(stream, TYPE ? { mimeType: TYPE } : undefined);
    spoke = 0; lastVoice = 0; began = Date.now();
    const from = began;
    r.ondataavailable = e => { if (e.data?.size) parts.push(e.data); };
    r.onerror = e => { problem ||= e.error || e; me.stop(); };
    r.onstop = () => {
      clearTimeout(guard);
      if (me.state === 'off') return;
      if (me.state === 'on') piece(); else release();
      give(n, new Blob(parts, { type: r.mimeType || TYPE }), Date.now() - from);
    };
    r.start();
  }
  const cut = () => { if (rec?.state === 'recording') rec.stop(); };

  function watch() {
    let level = () => 0;
    if (!meterOff) try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume?.()?.catch?.(() => {});
      const an = ctx.createAnalyser(); an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const fine = !!an.getFloatTimeDomainData, buf = fine ? new Float32Array(an.fftSize) : new Uint8Array(an.fftSize);
      level = () => {
        if (fine) an.getFloatTimeDomainData(buf); else an.getByteTimeDomainData(buf);
        let s = 0;
        for (const v of buf) s += (fine ? v : (v - 128) / 128) ** 2;
        return Math.sqrt(s / buf.length);
      };
    } catch (e) { ctx = null; }                  // no level meter: pieces are cut by time only
    let before = Date.now();
    meter = setInterval(() => {
      if (me.state !== 'on') return;
      const now = Date.now(), dt = now - before, v = level(); before = now;
      floor = v < floor ? v * 0.3 + floor * 0.7 : floor + (v - floor) * 0.004;     // the room's own noise
      const voice = v > Math.max(0.012, floor * 2.6);
      if (voice) { spoke += dt; lastVoice = now; }
      h.onLevel?.(Math.min(1, v * 6));
      const quiet = now - lastVoice, long = now - began;
      // A pause ends the piece (a longer one after just a word or two), so words show while the mic stays on
      if ((spoke > 300 && quiet > (spoke > 2500 ? 800 : 1400)) || long > LONGEST || (spoke <= 300 && long > 20_000)) cut();
    }, 60);
  }

  me.stop = () => {
    if (me.state === 'starting') { over(); h.onEnd?.(); return; }
    if (me.state !== 'on') return;
    me.state = 'finishing';
    h.onLevel?.(0);
    guard = setTimeout(() => fail('recorder'), 4000);                              // it never answered
    try { cut(); } catch (e) { return fail('recorder'); }
    h.onState?.();
  };
  me.cancel = () => { over(); try { if (rec?.state === 'recording') rec.stop(); } catch (e) {} };
  me.setLang = l => { lang = l; };

  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      const code = { NotAllowedError: 'not-allowed', SecurityError: 'not-allowed', NotFoundError: 'no-mic', OverconstrainedError: 'no-mic', NotReadableError: 'mic-busy', AbortError: 'mic-busy' }[e?.name];
      return fail(code || e?.name || 'mic');
    }
    if (me.state !== 'starting') { stream.getTracks().forEach(t => t.stop()); return; }       // changed their mind meanwhile
    try {
      me.state = 'on';
      stream.getAudioTracks()[0].onended = () => me.stop();        // a call came in, or the mic was unplugged
      document.addEventListener('visibilitychange', hidden);
      piece(); watch();
    } catch (e) { console.error('voice', e); return fail('recorder'); }
    h.onStart?.(); h.onState?.();
  })();
  return me;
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
  const cut = pcm.slice(Math.max(0, words[0] * F - 4800), Math.min(n, (words.at(-1) + 1) * F + 4800));
  const gain = Math.min(8, 0.9 / (peak || 1));                      // someone far from the mic
  if (gain > 1) for (let i = 0; i < cut.length; i++) cut[i] *= gain;
  return { peak, speech: cut };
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
