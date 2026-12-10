// ─── store.js ─────────────────────────────────────────
// Shared live state between app modules. app.js defines getters on
// this object so other modules always read the current values.
export const store = {};

// Simple event bus so modules can react to data changes.
const listeners = {};
export function on(evt, fn) { (listeners[evt] ||= []).push(fn); }
export function emit(evt, data) { (listeners[evt] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(evt, e); } }); }
