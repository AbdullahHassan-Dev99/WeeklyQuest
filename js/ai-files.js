// ─── ai-files.js ──────────────────────────────────────
// Turns files picked in the assistant chat into message blocks for the AI:
//  • images  → resized JPEG (max 1600 px), sent as an image
//  • PDF     → its text; a scanned PDF (no text) → its first pages as images
//  • Word    → its text (.docx, via mammoth)
//  • text    → as is (.txt .md .csv .json …)
// Everything runs in the browser; the libraries load only when needed.

export const MAX_FILES = 4;
export const MAX_FILE_MB = 20;
const MAX_TEXT = 40_000;          // characters of text kept per file
const MAX_SIDE = 1600;            // px, longest side of an image sent to the AI
const SCAN_PAGES = 4;             // pages of a scanned PDF sent as images
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|xml|html?|js|ts|py|c|cpp|h|java|cs|m|ino|sql|ya?ml|log)$/i;

export const ACCEPT = 'image/*,.pdf,.docx,.txt,.md,.csv,.tsv,.json,.xml,.html,.js,.ts,.py,.c,.cpp,.h,.java,.cs,.m,.ino,.sql,.yaml,.yml,.log';

export class FileError extends Error {}

const blobToDataUrl = blob => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result);
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});

function canvasToJpeg(canvas) {
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { media_type: 'image/jpeg', data: url.slice(url.indexOf(',') + 1), url };
}

/** A small copy of a picture for the chat bubble (the full one would fill the browser's storage). */
export async function smallPicture(url, side = 320) {
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  } catch (e) { return ''; }
}

async function imageBlock(file) {
  const src = await blobToDataUrl(file);
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new FileError('bad_image'));
    i.src = src;
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';                       // transparent PNGs get a white background
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return { kind: 'image', name: file.name, ...canvasToJpeg(c) };
}

let pdfjs = null;
async function loadPdfJs() {
  if (!pdfjs) {
    pdfjs = await import('./vendor/pdf.min.js');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.js', import.meta.url).href;
  }
  return pdfjs;
}

async function pdfBlocks(file) {
  const lib = await loadPdfJs();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let text = '';
  for (let p = 1; p <= doc.numPages && text.length < MAX_TEXT; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const line = tc.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').trim();
    if (line) text += `\n[page ${p}]\n${line}\n`;
  }
  if (text.replace(/\[page \d+\]/g, '').trim().length > 40) {
    return [{ kind: 'text', name: file.name, text: clipText(text.trim(), doc.numPages) }];
  }
  // Scanned PDF: send the first pages as pictures
  const out = [];
  for (let p = 1; p <= Math.min(doc.numPages, SCAN_PAGES); p++) {
    const page = await doc.getPage(p);
    const v1 = page.getViewport({ scale: 1 });
    const scale = Math.min(2, MAX_SIDE / Math.max(v1.width, v1.height));
    const vp = page.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    out.push({ kind: 'image', name: `${file.name} (page ${p})`, ...canvasToJpeg(c) });
  }
  if (doc.numPages > SCAN_PAGES) out.push({ kind: 'text', name: file.name, text: `(Scanned PDF: only the first ${SCAN_PAGES} of ${doc.numPages} pages were sent as images.)` });
  return out;
}

let mammothP = null;
function loadMammoth() {
  if (!mammothP) mammothP = new Promise((res, rej) => {
    if (window.mammoth) return res(window.mammoth);
    const s = document.createElement('script');
    s.src = new URL('./vendor/mammoth.browser.min.js', import.meta.url).href;
    s.onload = () => res(window.mammoth);
    s.onerror = () => { mammothP = null; rej(new FileError('lib')); };
    document.head.appendChild(s);
  });
  return mammothP;
}

async function docxBlock(file) {
  const mammoth = await loadMammoth();
  const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return { kind: 'text', name: file.name, text: clipText(r.value.trim()) };
}

function clipText(t, pages) {
  if (t.length <= MAX_TEXT) return t;
  return t.slice(0, MAX_TEXT) + `\n…(cut here: the file is longer${pages ? `, ${pages} pages` : ''})`;
}

/** File → list of blocks ({kind:'image', media_type, data, url, name} | {kind:'text', name, text}) */
export async function readAttachment(file) {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new FileError('too_big');
  const name = file.name || 'file';
  const type = file.type || '';
  if (type.startsWith('image/')) return [await imageBlock(file)];
  if (type === 'application/pdf' || /\.pdf$/i.test(name)) return pdfBlocks(file);
  if (/\.docx$/i.test(name) || type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return [await docxBlock(file)];
  if (/\.doc$/i.test(name)) throw new FileError('old_doc');
  if (type.startsWith('text/') || TEXT_EXT.test(name) || type === 'application/json') {
    return [{ kind: 'text', name, text: clipText((await file.text()).trim()) }];
  }
  throw new FileError('type');
}

/** Blocks → content blocks in the chat format the worker expects */
export function toContent(blocks) {
  return blocks.map(b => b.kind === 'image'
    ? { type: 'image', source: { type: 'base64', media_type: b.media_type, data: b.data } }
    : { type: 'text', text: `<file name="${String(b.name).replace(/[<>"]/g, '')}">\n${b.text}\n</file>` });
}
