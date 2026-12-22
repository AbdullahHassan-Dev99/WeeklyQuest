// ─── store.js ─────────────────────────────────────────
// Shared live state between app modules. app.js defines getters on
// this object so other modules always read the current values.
export const store = {};

// Simple event bus so modules can react to data changes.
const listeners = {};
export function on(evt, fn) { (listeners[evt] ||= []).push(fn); }
export function emit(evt, data) { (listeners[evt] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(evt, e); } }); }

// The browser's storage can be full or blocked: that must never stop the app.
export function lsGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
export function lsSet(key, value) { try { localStorage.setItem(key, value); return true; } catch (e) { return false; } }
export function lsDel(key) { try { localStorage.removeItem(key); } catch (e) {} }

/** Wait for a Firestore write, but not forever: with no internet the write stays in
 *  the queue and its promise never answers, which would leave "Saving…" on screen.
 *  Returns true when saved, false when it is still waiting for the internet. */
export function saved(write, ms = 8000) {
  let timer;
  const late = new Promise(resolve => { timer = setTimeout(() => resolve(false), ms); });
  write.catch(() => {});       // a late failure is not an unhandled error
  return Promise.race([write.then(() => true), late]).finally(() => clearTimeout(timer));
}
