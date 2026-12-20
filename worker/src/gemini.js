// ─── gemini.js ────────────────────────────────────────
// Free provider: Google's Gemini API (free tier, no card) through its
// OpenAI-compatible endpoint. The browser keeps speaking the same message
// format as with Claude (text / tool_use / tool_result blocks); this file
// translates to Gemini and back, so the tools work unchanged.
import { SYSTEM, TOOLS } from './prompt.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
// Tried in order if a model id is not available to the key
const DEFAULT_MODELS = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-2.5-flash'];

export class ProviderError extends Error {
  constructor(status, message, kind = null) { super(message); this.status = status; this.kind = kind; }
}

// The shared prompt introduces the assistant as Claude; on Gemini it must not.
export const GEMINI_SYSTEM = SYSTEM
  .replace('You are Claude, made by Anthropic, built into WeeklyQuest', 'You are the WeeklyQuest assistant, an AI built into WeeklyQuest')
  .replace("You're Claude, not a scripted bot.", "You're a real assistant, not a scripted bot.")
  + '\n\nIf asked which AI you are: you run on Google Gemini.';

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
      if (text) out.push({ role: 'user', content: text });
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

export async function askGemini(env, messages) {
  const models = [env.GEMINI_MODEL, ...DEFAULT_MODELS].filter((m, i, a) => m && a.indexOf(m) === i);
  const body = { messages: toOpenAI(messages), tools: GEMINI_TOOLS, tool_choice: 'auto', max_tokens: 8192, reasoning_effort: env.GEMINI_EFFORT || 'low' };
  let last;
  for (const model of models) {
    const r = await fetch(BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GEMINI_API_KEY}` },
      body: JSON.stringify({ ...body, model }),
    });
    const text = await r.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
    if (r.ok) return { model, ...fromOpenAI(data) };
    const err = (Array.isArray(data) ? data[0] : data)?.error || {};
    last = new ProviderError(r.status, String(err.message || text || `HTTP ${r.status}`).slice(0, 400), err.status || null);
    // A model the key can't use: try the next one. Anything else: stop.
    if (!(r.status === 404 || (r.status === 400 && /model/i.test(last.message) && /not found|not supported|unknown/i.test(last.message)))) break;
  }
  throw last;
}
