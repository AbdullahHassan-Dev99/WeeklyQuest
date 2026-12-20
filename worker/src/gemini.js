// ─── gemini.js ────────────────────────────────────────
// Free provider: Google's Gemini API (free tier, no card) through its
// OpenAI-compatible endpoint. The browser keeps speaking the same message
// format as with Claude (text / tool_use / tool_result blocks); this file
// translates to Gemini and back, so the tools work unchanged.
import { SYSTEM, TOOLS } from './prompt.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
// Tried in order if a model id is not available to the key
// Fastest first: Flash-Lite answers in a couple of seconds; the bigger Flash models are the backup
const DEFAULT_MODELS = ['gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-flash-latest', 'gemini-3.8-flash'];
const FIRST_MS = 25_000;        // no first word from a model by then → it's stuck/overloaded, try the next one
const ATTEMPT_MS = 120_000;     // once it's writing, let it finish (long PDFs take a while)
const TOTAL_MS = 140_000;       // the site waits 150s

export class ProviderError extends Error {
  constructor(status, message, kind = null) { super(message); this.status = status; this.kind = kind; }
}

// The shared prompt introduces the assistant as Claude; on Gemini it must not.
export const GEMINI_SYSTEM = SYSTEM
  .replace('You are Claude, made by Anthropic, built into WeeklyQuest', 'You are the WeeklyQuest assistant, an AI built into WeeklyQuest')
  .replace("You're Claude, not a scripted bot.", "You're a real assistant, not a scripted bot.")
  + '\n\nYou are the WeeklyQuest assistant; if app_state gives you a name ("your name"), that is your name. Don\'t bring up which company or model powers you. If the user asks, say you\'re the app\'s AI assistant and that the technical details aren\'t shared here; never claim to be a different AI or to be human.';

// Gemini accepts a subset of JSON Schema in function parameters
const SCHEMA_KEYS = new Set(['type', 'description', 'enum', 'properties', 'required', 'items', 'nullable', 'format', 'minimum', 'maximum', 'minItems', 'maxItems', 'anyOf']);
function cleanSchema(s) {
  if (Array.isArray(s)) return s.map(cleanSchema);
  if (!s || typeof s !== 'object') return s;
  const out = {};
  for (const [k, v] of Object.entries(s)) {
    if (!SCHEMA_KEYS.has(k)) continue;
    if (k === 'properties') out.properties = Object.fromEntries(Object.entries(v).map(([p, ps]) => [p, cleanSchema(ps)]));
    else if (k === 'items' || k === 'anyOf') out[k] = cleanSchema(v);
    else out[k] = v;
  }
  if (Array.isArray(out.type)) {           // ["string","null"] → string + nullable
    const t = out.type.filter(x => x !== 'null');
    if (t.length < out.type.length) out.nullable = true;
    out.type = t[0] || 'string';
  }
  return out;
}
export const GEMINI_TOOLS = TOOLS.map(t => ({
  type: 'function',
  function: { name: t.name, description: t.description, parameters: cleanSchema(t.input_schema) },
}));

/** Claude-style chat → OpenAI-style messages for Gemini */
export function toOpenAI(messages) {
  const out = [{ role: 'system', content: GEMINI_SYSTEM }];
  for (const m of messages) {
    if (m.role === 'user') {
      // tool results first (they answer the previous assistant turn), then any text
      for (const b of m.content) if (b.type === 'tool_result') {
        out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: b.is_error ? `ERROR: ${b.content}` : b.content });
      }
      const text = m.content.filter(b => b.type === 'text').map(b => b.text).join('\n\n');
      const images = m.content.filter(b => b.type === 'image');
      if (images.length) {
        out.push({ role: 'user', content: [
          ...(text ? [{ type: 'text', text }] : []),
          ...images.map(b => ({ type: 'image_url', image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } })),
        ] });
      } else if (text) out.push({ role: 'user', content: text });
    } else {
      const text = m.content.filter(b => b.type === 'text').map(b => b.text).join('\n\n');
      const calls = m.content.filter(b => b.type === 'tool_use').map(b => ({
        id: b.id, type: 'function',
        function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) },
        // Gemini 3 needs its "thought signature" sent back with each function call
        ...(b._sig ? { extra_content: { google: { thought_signature: b._sig } } } : {}),
      }));
      const msg = { role: 'assistant', content: text || null };
      if (calls.length) msg.tool_calls = calls;
      if (text || calls.length) out.push(msg);
    }
  }
  return out;
}

let idSeq = 0;
/** Gemini reply → Claude-style content blocks */
export function fromOpenAI(data) {
  const choice = data?.choices?.[0];
  const msg = choice?.message || {};
  const content = [];
  if (typeof msg.content === 'string' && msg.content.trim()) content.push({ type: 'text', text: msg.content });
  for (const tc of msg.tool_calls || []) {
    let input = {};
    try { input = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {}; } catch (e) { input = {}; }
    const block = { type: 'tool_use', id: tc.id || `call_${Date.now().toString(36)}_${idSeq++}`, name: tc.function?.name, input };
    const sig = tc.extra_content?.google?.thought_signature;
    if (sig) block._sig = sig;
    content.push(block);
  }
  if (!content.length) content.push({ type: 'text', text: '…' });
  const fr = choice?.finish_reason;
  const stop_reason = content.some(b => b.type === 'tool_use') ? 'tool_use' : fr === 'length' ? 'max_tokens' : 'end_turn';
  return { content, stop_reason, usage: data?.usage || {} };
}

/** Reads Gemini's streamed answer (OpenAI-style SSE) back into one normal response. */
async function readStream(r, onFirst) {
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = '', text = '', finish = null, usage = {}, first = false;
  const calls = [];
  const take = line => {
    if (!line.startsWith('data:')) return;
    const d = line.slice(5).trim();
    if (!d || d === '[DONE]') return;
    let j; try { j = JSON.parse(d); } catch (e) { return; }
    if (j.error) throw Object.assign(new Error(j.error.message || 'stream error'), { streamError: j.error });
    if (j.usage) usage = j.usage;
    const ch = j.choices?.[0]; if (!ch) return;
    if (!first) { first = true; onFirst(); }
    const dl = ch.delta || {};
    if (typeof dl.content === 'string') text += dl.content;
    for (const tc of dl.tool_calls || []) {
      const i = tc.index ?? calls.length;
      const c = calls[i] ||= { id: '', type: 'function', function: { name: '', arguments: '' } };
      if (tc.id) c.id = tc.id;
      if (tc.function?.name) c.function.name += tc.function.name;
      if (tc.function?.arguments) c.function.arguments += tc.function.arguments;
      if (tc.extra_content) c.extra_content = { ...(c.extra_content || {}), ...tc.extra_content, google: { ...(c.extra_content?.google || {}), ...(tc.extra_content.google || {}) } };
    }
    if (ch.finish_reason) finish = ch.finish_reason;
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let k;
    while ((k = buf.indexOf('\n')) >= 0) { take(buf.slice(0, k).replace(/\r$/, '')); buf = buf.slice(k + 1); }
  }
  if (buf) take(buf.trim());
  return { choices: [{ message: { content: text, tool_calls: calls.filter(Boolean) }, finish_reason: finish }], usage };
}

// Big jobs (files, PDFs, study packs) need a stronger model; Flash-Lite writes thin documents
const DEEP_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite'];

export async function askGemini(env, messages, { deep = false } = {}) {
  const models = (deep ? DEEP_MODELS : [env.GEMINI_MODEL, ...DEFAULT_MODELS]).filter((m, i, a) => m && a.indexOf(m) === i);
  const body = { messages: toOpenAI(messages), tools: GEMINI_TOOLS, tool_choice: 'auto', max_tokens: deep ? 32000 : 16000, reasoning_effort: deep ? 'medium' : (env.GEMINI_EFFORT || 'low'), stream: true, stream_options: { include_usage: true } };
  let last;
  const started = Date.now();
  // Two passes over the models: a model that was busy (503/429) a moment ago often answers on the second try.
  // A model that got stuck isn't tried again.
  const skip = new Set();
  const queue = [...models, ...models];
  for (let qi = 0; qi < queue.length; qi++) {
    const model = queue[qi];
    if (skip.has(model)) continue;
    if (qi === models.length) await new Promise(r => setTimeout(r, 1000));   // short pause before the second pass
    const left = TOTAL_MS - (Date.now() - started);
    if (left < 5_000) break;
    const ctrl = new AbortController();
    let why = 'stuck';
    let timer = setTimeout(() => ctrl.abort(), Math.min(FIRST_MS, left));
    const writing = () => { clearTimeout(timer); why = 'slow'; timer = setTimeout(() => ctrl.abort(), Math.max(1000, Math.min(ATTEMPT_MS, TOTAL_MS - (Date.now() - started)))); };
    const t0 = Date.now();
    let r;
    try {
      r = await fetch(BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GEMINI_API_KEY}` },
        body: JSON.stringify({ ...body, model }),
        signal: ctrl.signal,
      });
      if (r.ok) {
        const data = await readStream(r, writing);
        clearTimeout(timer);
        console.log('gemini', model, 200, Date.now() - t0, 'ms');
        return { model, ...fromOpenAI(data) };
      }
    } catch (e) {
      clearTimeout(timer);
      console.log('gemini', model, 'failed after', Date.now() - t0, 'ms:', ctrl.signal.aborted ? why : e.message);
      if (e.streamError) {             // the model failed while writing (e.g. overloaded mid-answer)
        last = new ProviderError(e.streamError.code || 503, `${model}: ${String(e.streamError.message || 'error').slice(0, 380)}`, e.streamError.status || null);
        continue;
      }
      skip.add(model);
      last = new ProviderError(504, ctrl.signal.aborted ? `Gemini (${model}) took too long to answer.` : `Could not reach Gemini: ${e.message}`, 'timeout');
      continue;                                   // try the next model
    }
    clearTimeout(timer);
    const text = await r.text().catch(() => '');
    console.log('gemini', model, r.status, Date.now() - t0, 'ms');
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
    const err = (Array.isArray(data) ? data[0] : data)?.error || {};
    last = new ProviderError(r.status, `${model}: ${String(err.message || text || `HTTP ${r.status}`).slice(0, 380)}`, err.status || null);
    // A model the key can't use, that is overloaded, or out of free quota: try the next one. Anything else: stop.
    const tryNext = r.status === 404 || r.status === 503 || r.status === 500 || r.status === 429
      || (r.status === 400 && /model/i.test(last.message) && /not found|not supported|unknown/i.test(last.message));
    if (!tryNext) break;
    if (r.status === 404 || r.status === 400) skip.add(model);   // not available to this key: skip it next pass
  }
  throw last;
}
