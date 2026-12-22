// ─── attachments.js ───────────────────────────────────
// Files attached to tasks. The free Firebase plan has no Storage, so a file
// is cut into chunks and kept in Firestore:
//   users/{uid}/files/{fileId}               { name, type, size, chunks, createdAt }
//   users/{uid}/files/{fileId}/chunks/{i}    { d: base64 }
// Big videos go better as a link (YouTube, Drive…), which costs nothing.
import { db } from './firebase-config.js';
import {
  doc, collection, setDoc, getDoc, getDocs, deleteDoc, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const CHUNK = 600 * 1024;               // raw bytes per chunk (≈800 KB base64, under the 1 MiB doc limit)
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(b64) {
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function kindIcon(att) {
  if (att.kind === 'link') return /youtu\.?be|vimeo/i.test(att.url || '') ? '🎬' : '🔗';
  const type = att.type || '', name = (att.name || '').toLowerCase();
  if (type === 'application/pdf' || name.endsWith('.pdf')) return '📕';
  if (type.startsWith('video/')) return '🎬';
  if (type.startsWith('image/')) return '🖼️';
  if (type.startsWith('audio/')) return '🎧';
  return '📄';
}

export function fmtSize(n) {
  if (!n && n !== 0) return '';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

/** Normalise what the user typed as a link; null if it isn't one. */
export function cleanUrl(raw) {
  let s = (raw || '').trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}

/** Upload one File. Returns the attachment entry to store on the task. */
export async function uploadFile(uid, file, onProgress = () => {}) {
  const id = newId();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const chunks = Math.max(1, Math.ceil(bytes.length / CHUNK));
  try {
    for (let i = 0; i < chunks; i++) {
      await setDoc(doc(db, 'users', uid, 'files', id, 'chunks', String(i)),
        { d: toBase64(bytes.subarray(i * CHUNK, (i + 1) * CHUNK)) });
      onProgress((i + 1) / chunks);
    }
    // The meta doc is written last, so a half-finished upload is never listed as a file
    await setDoc(doc(db, 'users', uid, 'files', id),
      { name: file.name, type: file.type || '', size: file.size, chunks, createdAt: serverTimestamp() });
  } catch (err) {
    deleteFile(uid, id).catch(() => {});
    throw err;
  }
  return { id, kind: 'file', name: file.name, type: file.type || '', size: file.size };
}

/** Rebuild a stored file as a Blob. */
export async function loadFile(uid, att) {
  const meta = await getDoc(doc(db, 'users', uid, 'files', att.id));
  if (!meta.exists()) throw new Error('missing');
  const { chunks, type } = meta.data();
  const parts = await Promise.all(Array.from({ length: chunks }, (_, i) =>
    getDoc(doc(db, 'users', uid, 'files', att.id, 'chunks', String(i)))));
  if (parts.some(p => !p.exists())) throw new Error('missing');
  return new Blob(parts.map(p => fromBase64(p.data().d)), { type: type || att.type || 'application/octet-stream' });
}

/** Files the browser can show safely in a tab. Web pages and SVG can carry code that
 *  would run as if it were part of this site, so they download instead. */
export const canView = type => /^(application\/pdf|video\/|audio\/|text\/plain|image\/(?!svg))/i.test(type || '');

/** Show a file in `win` (a tab opened during the click), or download it. */
export function showBlob(blob, att, win) {
  // Without a charset the browser guesses, and Arabic text files come out as symbols
  const file = /^text\/plain$/i.test(blob.type) ? new Blob([blob], { type: 'text/plain;charset=utf-8' }) : blob;
  const url = URL.createObjectURL(file);
  if (win) win.location.href = url;
  else {
    const a = document.createElement('a');
    a.href = url; a.download = att.name || 'file'; document.body.appendChild(a); a.click(); a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
}

/** Open an attachment: links in a new tab; files are rebuilt and shown
 *  (PDF, video, images, audio open in the browser; other files download). */
export async function openAttachment(uid, att) {
  if (att.kind === 'link') {
    const url = cleanUrl(att.url);        // never run a javascript: link
    if (url) window.open(url, '_blank', 'noopener');
    return;
  }
  // Open the tab now, while we still have the click, so pop-up blockers allow it
  const win = canView(att.type) ? window.open('', '_blank') : null;
  try { showBlob(await loadFile(uid, att), att, win); }
  catch (err) { win?.close(); throw err; }
}

export async function deleteFile(uid, id) {
  const meta = await getDoc(doc(db, 'users', uid, 'files', id));
  const n = meta.exists() ? Number(meta.data().chunks) || 0 : 0;
  // The info doc says how many pieces there are. A half-finished upload has none, so list its pieces.
  const pieces = n ? Array.from({ length: n }, (_, i) => doc(db, 'users', uid, 'files', id, 'chunks', String(i)))
    : (await getDocs(collection(db, 'users', uid, 'files', id, 'chunks'))).docs.map(d => d.ref);
  await Promise.all(pieces.map(ref => deleteDoc(ref)));
  await deleteDoc(doc(db, 'users', uid, 'files', id));
}

/** Delete the stored files of a list of attachments (links need nothing). */
export function deleteFilesOf(uid, atts = []) {
  return Promise.all(atts.filter(a => a.kind === 'file').map(a => deleteFile(uid, a.id).catch(() => {})));
}
