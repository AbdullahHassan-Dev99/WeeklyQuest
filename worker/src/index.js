// ─── WeeklyQuest × Claude ─────────────────────────────
// A small Cloudflare Worker between the site and the Claude API.
// It keeps the API key secret, lets in only the signed-in users you
// list, and adds the system prompt and tools itself, so the key can't
// be used for anything but this assistant. The tools run in the browser.
import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM, TOOLS } from './prompt.js';
import { askGemini, transcribe, ProviderError } from './gemini.js';

const GOOGLE_JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MAX_BODY_CHARS = 12_000_000;      // room for a few pictures (base64)
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGE_CHARS = 4_000_000;
const MAX_MESSAGES = 160;
const PER_MINUTE = 12;                    // messages per user per minute (per worker instance)
const TOOLS_PER_MINUTE = 60;              // follow-up calls that only carry tool results back; one message can need several
const VOICE_PER_MINUTE = 40;              // voice typing: one short recording per sentence
const MAX_AUDIO_CHARS = 4_000_000;        // about a minute and a half
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const TOOL_NAMES = new Set(TOOLS.map(t => t.name));
// The system prompt is one cached block shared by every chat; the rest of
// the conversation is cached by the top-level cache_control below.
const SYSTEM_BLOCKS = [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }];

class HttpError extends Error {
  constructor(status, type, message) { super(message); this.status = status; this.type = type; }
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request.headers.get('Origin'), env);
    const reply = (data, status = 200) => new Response(JSON.stringify(data), {
      status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (request.method === 'GET') {
        // Health check: says whether the worker is set up, nothing more
        const prov = providerOf(env);
        return reply({ ok: true, provider: prov, model: prov === 'gemini' ? (env.GEMINI_MODEL || 'gemini (auto)') : modelOf(env),
          key: prov === 'gemini' ? !!env.GEMINI_API_KEY : !!env.ANTHROPIC_API_KEY, users: String(env.ALLOW_ALL_USERS).toLowerCase() === 'true' ? 'all' : !!(env.ALLOWED_EMAILS || env.ALLOWED_UIDS), voice: prov === 'gemini' });
      }
      if (request.method !== 'POST') throw new HttpError(405, 'method', 'Use POST.');
      if (request.headers.get('Origin') && !cors['Access-Control-Allow-Origin']) throw new HttpError(403, 'origin', 'This site is not in ALLOWED_ORIGINS.');

      const user = await verifyFirebaseToken(bearer(request), env);
      checkAllowed(user, env);
      const provider = providerOf(env);
      if (provider === 'gemini' && !env.GEMINI_API_KEY) throw new HttpError(500, 'config', 'GEMINI_API_KEY is not set on the worker.');
      if (provider === 'claude' && !env.ANTHROPIC_API_KEY) throw new HttpError(500, 'config', 'ANTHROPIC_API_KEY is not set on the worker.');

      const raw = await request.text();
      if (raw.length > MAX_BODY_CHARS) throw new HttpError(413, 'too_long', 'This chat is too long. Clear it and start again.');
      let body;
      try { body = JSON.parse(raw); } catch (e) { throw new HttpError(400, 'bad_request', 'Body must be JSON.'); }
      // The mic was just turned on: the connection and the sign-in check are ready now
      if (body?.warm === true) return reply({ ok: true });
      // ── Voice typing: write down a recording ──
      if (body?.audio) {
        if (provider !== 'gemini') throw new HttpError(400, 'no_voice', 'Voice typing needs PROVIDER = gemini.');
        const a = body.audio;
        // A WAV file in base64 always starts with "UklGR" (RIFF)
        if (a.format !== 'wav' || !isStr(a.data, MAX_AUDIO_CHARS) || !/^UklGR[\w+/]+=*$/.test(a.data)) throw new HttpError(400, 'bad_request', 'audio must be a short WAV file in base64.');
        rateLimit(`${user.sub} voice`, VOICE_PER_MINUTE);
        return reply(await transcribe(env, { format: 'wav', data: a.data }, body.lang === 'en' ? 'en' : 'ar'));
      }
      const messages = checkMessages(body?.messages);
      // Adding five tasks and starting the timer is one message from the user, not six
      const followUp = messages.at(-1).content.some(b => b.type === 'tool_result');
      rateLimit(`${user.sub}${followUp ? ' tools' : ''}`, followUp ? TOOLS_PER_MINUTE : PER_MINUTE);

      // ── Free provider: Google Gemini ──
      if (provider === 'gemini') {
        const g = await askGemini(env, messages, { deep: body.deep === true });
        return reply({
          content: g.content, stop_reason: g.stop_reason, stop_details: null, model: g.model,
          usage: { input: g.usage.prompt_tokens ?? 0, output: g.usage.completion_tokens ?? 0, cache_read: 0, cache_write: 0 },
        });
      }
      // Claude: drop the Gemini-only field if a chat switched provider
      for (const m of messages) if (m.role === 'assistant') m.content = m.content.map(b => (b.type === 'tool_use' ? (({ _sig, _cut, ...rest }) => rest)(b) : b));

      const client = new Anthropic({
        apiKey: env.ANTHROPIC_API_KEY,
        baseURL: env.ANTHROPIC_BASE_URL || undefined,   // only for local tests
        maxRetries: 2,
        timeout: 100_000,
      });
      const res = await client.beta.messages.create({
        model: modelOf(env),
        max_tokens: 8192,
        system: SYSTEM_BLOCKS,
        tools: TOOLS,
        messages,
        cache_control: { type: 'ephemeral' },
        // Thinking stays on; if earlier history ever stops matching (e.g. the
        // prompt changed after a redeploy), the API drops stale thinking
        // instead of failing the request.
        thinking: { type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } },
        output_config: { effort: EFFORTS.includes(env.EFFORT) ? env.EFFORT : 'low' },
        // If the model declines for policy reasons, the API retries on its
        // recommended fallback model in the same call.
        fallbacks: 'default',
        betas: ['server-side-fallback-2026-07-01', 'thinking-binding-controls-2026-08-01'],
      });
      return reply({
        content: res.content,
        stop_reason: res.stop_reason,
        stop_details: res.stop_details ?? null,
        model: res.model,
        usage: {
          input: res.usage?.input_tokens ?? 0,
          output: res.usage?.output_tokens ?? 0,
          cache_read: res.usage?.cache_read_input_tokens ?? 0,
          cache_write: res.usage?.cache_creation_input_tokens ?? 0,
        },
      });
    } catch (e) {
      if (e instanceof HttpError) return reply({ error: { type: e.type, message: e.message } }, e.status);
      if (e instanceof ProviderError) {
        console.error('gemini', e.status, e.kind, e.message);
        return reply({ error: { type: 'provider', status: e.status, kind: e.kind, message: e.message } }, e.status === 429 ? 429 : 502);
      }
      if (e instanceof Anthropic.APIError) {
        const status = e.status ?? 0;
        const detail = e.error?.error ?? {};
        console.error('anthropic', status, detail.type, detail.message);
        return reply({ error: { type: 'anthropic', status, kind: detail.type || null, message: String(detail.message || e.message).slice(0, 400) } }, status === 429 ? 429 : 502);
      }
      console.error('worker', e);
      return reply({ error: { type: 'internal', message: 'Worker error.' } }, 500);
    }
  },
};

const modelOf = env => env.MODEL || 'claude-opus-5-5';
// PROVIDER = "gemini" (free) or "claude". Without it: Gemini if only its key is set.
const providerOf = env => {
  const p = String(env.PROVIDER || '').toLowerCase();
  if (p === 'gemini' || p === 'claude') return p;
  return env.GEMINI_API_KEY && !env.ANTHROPIC_API_KEY ? 'gemini' : 'claude';
};

// ── CORS: only the site's own address may call this from a browser ──
function corsHeaders(origin, env) {
  const allowed = String(env.ALLOWED_ORIGINS || '').split(/[\s,]+/).map(s => s.replace(/\/+$/, '')).filter(Boolean);
  const h = { Vary: 'Origin' };
  if (origin && allowed.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

// ── Who may use it ──
function bearer(request) {
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get('Authorization') || '');
  if (!m) throw new HttpError(401, 'auth', 'Sign in first.');
  return m[1];
}

function checkAllowed(user, env) {
  if (String(env.ALLOW_ALL_USERS || '').toLowerCase() === 'true') return;   // open to every signed-in account
  const list = s => String(s || '').split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);
  const emails = list(env.ALLOWED_EMAILS).map(x => x.toLowerCase());
  const uids = list(env.ALLOWED_UIDS);
  if (!emails.length && !uids.length) throw new HttpError(403, 'not_configured', 'ALLOWED_EMAILS is not set on the worker.');
  const email = typeof user.email === 'string' ? user.email.toLowerCase() : '';
  if (uids.includes(user.sub) || (email && emails.includes(email))) return;
  throw new HttpError(403, 'forbidden', 'This account is not allowed to use the assistant.');
}

const recent = new Map();
function rateLimit(who, max) {
  const now = Date.now();
  // Forget people who left, so the list doesn't grow for as long as the worker lives
  if (recent.size > 500) for (const [k, l] of recent) if (now - l.at(-1) > 60_000) recent.delete(k);
  const list = (recent.get(who) || []).filter(t => now - t < 60_000);
  if (list.length >= max) throw new HttpError(429, 'rate', 'Too many messages. Wait a minute.');
  list.push(now);
  recent.set(who, list);
}

// ── Firebase ID token check (RS256, Google's published keys) ──
let jwks = { keys: [], until: 0 };
async function googleKeys(env, force = false) {
  if (!force && jwks.keys.length && Date.now() < jwks.until) return jwks.keys;
  const r = await fetch(env.JWKS_URL || GOOGLE_JWKS);
  if (!r.ok) throw new HttpError(503, 'auth_keys', 'Could not load sign-in keys. Try again.');
  const data = await r.json();
  const age = Number(/max-age=(\d+)/.exec(r.headers.get('Cache-Control') || '')?.[1]) || 3600;
  jwks = { keys: Array.isArray(data.keys) ? data.keys : [], until: Date.now() + age * 1000 };
  return jwks.keys;
}

const b64urlBytes = s => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
};
const b64urlJson = s => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

async function verifyFirebaseToken(token, env) {
  const bad = () => new HttpError(401, 'auth', 'Your sign-in expired. Reload the page.');
  const project = env.FIREBASE_PROJECT_ID;
  if (!project) throw new HttpError(500, 'config', 'FIREBASE_PROJECT_ID is not set.');
  const parts = token.split('.');
  if (parts.length !== 3) throw bad();
  let header, payload;
  try { header = b64urlJson(parts[0]); payload = b64urlJson(parts[1]); } catch (e) { throw bad(); }
  if (header.alg !== 'RS256' || !header.kid) throw bad();

  let jwk = (await googleKeys(env)).find(k => k.kid === header.kid);
  if (!jwk) jwk = (await googleKeys(env, true)).find(k => k.kid === header.kid);
  if (!jwk) throw bad();
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  let sig;
  try { sig = b64urlBytes(parts[2]); } catch (e) { throw bad(); }
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) throw bad();

  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== project || payload.iss !== `https://securetoken.google.com/${project}`) throw bad();
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) throw bad();
  if (!(payload.exp > now - 30) || !(payload.iat <= now + 300)) throw bad();
  if (payload.auth_time !== undefined && !(payload.auth_time <= now + 300)) throw bad();
  return payload;
}

// ── The conversation must look like this assistant's chat and nothing else ──
const isStr = (v, max) => typeof v === 'string' && v.length <= max;

function checkMessages(messages) {
  const fail = msg => { throw new HttpError(400, 'bad_request', msg); };
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES) fail('messages must be a non-empty array.');
  if (messages[0]?.role !== 'user') fail('The first message must be from the user.');
  return messages.map((m, i) => {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) fail(`messages.${i}: bad role.`);
    if (!Array.isArray(m.content) || !m.content.length || m.content.length > 60) fail(`messages.${i}: content must be a list of blocks.`);
    if (m.role === 'user') {
      return { role: 'user', content: m.content.map((b, j) => {
        const at = `messages.${i}.content.${j}`;
        if (b?.type === 'text') {
          if (!isStr(b.text, 120_000) || !b.text) fail(`${at}: bad text.`);
          return { type: 'text', text: b.text };
        }
        if (b?.type === 'image') {
          const src = b.source || {};
          if (src.type !== 'base64' || !IMAGE_TYPES.includes(src.media_type) || !isStr(src.data, MAX_IMAGE_CHARS) || !src.data) fail(`${at}: bad image.`);
          return { type: 'image', source: { type: 'base64', media_type: src.media_type, data: src.data } };
        }
        if (b?.type === 'tool_result') {
          if (!isStr(b.tool_use_id, 200) || !isStr(b.content, 40_000)) fail(`${at}: bad tool_result.`);
          return b.is_error ? { type: 'tool_result', tool_use_id: b.tool_use_id, content: b.content, is_error: true }
            : { type: 'tool_result', tool_use_id: b.tool_use_id, content: b.content };
        }
        return fail(`${at}: only text, image and tool_result blocks are allowed from the user.`);
      }) };
    }
    // Assistant turns are replayed exactly as the API returned them
    // (thinking blocks carry signatures and must not change).
    for (const [j, b] of m.content.entries()) {
      const at = `messages.${i}.content.${j}`;
      if (!['text', 'thinking', 'redacted_thinking', 'tool_use', 'fallback'].includes(b?.type)) fail(`${at}: unexpected block type.`);
      if (b.type === 'tool_use' && !TOOL_NAMES.has(b.name)) fail(`${at}: unknown tool.`);
      if (b.type === 'text' && !isStr(b.text, 200_000)) fail(`${at}: bad text.`);     // a long explanation must not block the rest of the chat
    }
    return { role: 'assistant', content: m.content };
  });
}
