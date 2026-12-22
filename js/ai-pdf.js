// Turns the assistant's text (markdown + LaTeX math) into a PDF in the browser.
// Libraries are vendored in js/vendor and loaded only the first time a PDF is made.
//
// Content syntax the AI writes:
//   # / ## / ### headings, **bold**, lists, | tables |, `code`
//   $x^2$ inline math, $$\frac{a}{b}$$ display math (KaTeX, \boxed{} works)
//   :::formula Title  …  :::     blue box     (also :::rule, :::note)
//   :::warn Title     …  :::     orange "watch out" box
//   :::question Title …  :::     grey question box
//   :::answer Title   …  :::     green answer box
//   ---pagebreak---              start a new page

const base = new URL('./vendor/', import.meta.url).href;
const loaded = {};
function script(src) {
  return loaded[src] ||= new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = base + src; s.onload = ok; s.onerror = () => { delete loaded[src]; bad(new Error('lib')); };
    document.head.appendChild(s);
  });
}
function css(href) {
  if (document.querySelector(`link[data-pdf="${href}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = base + href; l.dataset.pdf = href;
  document.head.appendChild(l);
}
async function libs() {
  css('katex/katex.min.css');
  await Promise.all([script('marked.min.js'), script('katex/katex.min.js'), script('html2pdf.bundle.min.js')]);
}

const BOX = { formula: 'formula', rule: 'formula', note: 'formula', warn: 'warn', trap: 'warn', question: 'question', answer: 'answer', example: 'answer' };
const escH = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// The text comes from the AI (and may repeat a file it read), so HTML in it is shown as
// text and never run. Only plain formatting tags without attributes are let through.
const PLAIN_TAG = /&lt;(\/?(?:br|b|i|u|strong|em|sub|sup|mark|small)\s*\/?)&gt;/gi;
let marked = null;
function parser() {
  return marked ||= new window.marked.Marked({
    gfm: true, breaks: true,
    renderer: {
      html: raw => escH(raw).replace(PLAIN_TAG, '<$1>'),
      link: (href, title, text) => (/^https?:\/\//i.test(href || '') ? `<a href="${escH(href)}">${text}</a>` : text),
      image: (href, title, text) => escH(text || ''),
    },
  });
}

/** Show the LaTeX inside `.ai-math` spans of a chat message as real math. */
export async function renderMath(root) {
  const spots = [...root.querySelectorAll('.ai-math:not([data-tex])')];
  if (!spots.length) return;
  css('katex/katex.min.css');
  await script('katex/katex.min.js');
  spots.forEach(el => {
    const tex = el.textContent;
    try {
      el.innerHTML = window.katex.renderToString(tex, { displayMode: el.classList.contains('ai-math-big'), throwOnError: false, strict: 'ignore', output: 'html' });
      el.dataset.tex = tex;
    } catch (e) { /* leave the LaTeX as it is */ }
  });
}

/** markdown + math → HTML */
function render(src) {
  const math = [];
  const keep = (tex, display) => {
    let h;
    try { h = window.katex.renderToString(tex.trim(), { displayMode: display, throwOnError: false, strict: 'ignore' }); }
    catch (e) { h = `<code>${escH(tex)}</code>`; }
    math.push(h);
    return `@@M${math.length - 1}@@`;
  };
  const prep = s => s
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => keep(t, true))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, t) => keep(t, true))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, t) => keep(t, false))
    .replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*?[^\s\\$])?)\$/g, (_, pre, t) => pre + keep(t, false));
  const md = s => parser().parse(prep(s));

  const out = [];
  let buf = [], box = null;
  const flush = () => { if (buf.length) { out.push(md(buf.join('\n'))); buf = []; } };
  for (const line of String(src).replace(/\r/g, '').split('\n')) {
    const open = /^\s*:::\s*([a-z]+)\s*(.*)$/i.exec(line);
    if (!box && open && BOX[open[1].toLowerCase()]) { flush(); box = { kind: BOX[open[1].toLowerCase()], title: open[2].trim(), lines: [] }; continue; }
    if (box && /^\s*:::\s*$/.test(line)) {
      out.push(`<div class="pdf-box pdf-${box.kind}">${box.title ? `<div class="pdf-box-t">${md(box.title).replace(/^<p>|<\/p>\s*$/g, '')}</div>` : ''}<div class="pdf-box-b">${md(box.lines.join('\n'))}</div></div>`);
      box = null; continue;
    }
    if (/^\s*-{3}\s*page\s*break\s*-{3}\s*$/i.test(line) || /^\s*\\newpage\s*$/.test(line)) { flush(); out.push('<div class="html2pdf__page-break"></div>'); continue; }
    (box ? box.lines : buf).push(line);
  }
  if (box) buf.push(...box.lines);
  flush();
  return out.join('\n').replace(/@@M(\d+)@@/g, (_, i) => math[+i]);
}

const STYLE = `
.pdf-doc { width: 100%; max-width: 100%; padding: 0; overflow-wrap: anywhere; color: #111; background: #fff; font: 600 14px/1.55 "Segoe UI", Tahoma, Arial, sans-serif; }
.pdf-doc[dir="rtl"] { font-family: "Segoe UI", Tahoma, "Noto Naskh Arabic", Arial, sans-serif; }
.pdf-doc * { box-sizing: border-box; }
.pdf-doc h1 { font-size: 26px; color: #1F3A5F; margin: 0 0 4px; }
.pdf-doc .pdf-sub { color: #555; font-size: 12px; margin-bottom: 14px; border-bottom: 2px solid #1F3A5F; padding-bottom: 6px; }
.pdf-doc h1:not(:first-child) { margin-top: 18px; }
.pdf-doc h2 { font-size: 20px; color: #1F3A5F; border-bottom: 1.5px solid #1F3A5F; padding-bottom: 3px; margin: 18px 0 8px; page-break-after: avoid; }
.pdf-doc h3 { font-size: 16px; color: #1F3A5F; margin: 14px 0 6px; page-break-after: avoid; }
.pdf-doc p { margin: 5px 0; }
.pdf-doc ul, .pdf-doc ol { margin: 4px 0; padding-inline-start: 24px; }
.pdf-doc table { border-collapse: collapse; margin: 8px auto; }
.pdf-doc th, .pdf-doc td { border: 1px solid #888; padding: 5px 10px; text-align: center; }
.pdf-doc th { background: #E8EEF5; }
.pdf-doc tr, .pdf-doc li, .pdf-doc .katex-display { page-break-inside: avoid; }
.pdf-doc code { background: #f1f1f1; padding: 1px 4px; border-radius: 3px; }
.pdf-doc hr { border: 0; border-top: 1px solid #bbb; margin: 12px 0; }
.pdf-doc .katex { font-size: 1.12em; }
.pdf-doc .katex-display { margin: 8px 0; overflow: hidden; }
.pdf-box { border: 1.5px solid; border-radius: 4px; margin: 10px 0; overflow: hidden; }
.pdf-doc img, .pdf-doc table { max-width: 100%; }
.pdf-doc .katex-display > .katex { white-space: normal; }
.pdf-box-t { padding: 4px 10px; color: #fff; font-weight: 700; }
.pdf-box-b { padding: 6px 12px; }
.pdf-formula { border-color: #1F3A5F; background: #F2F5FA; } .pdf-formula .pdf-box-t { background: #1F3A5F; }
.pdf-warn { border-color: #9A3412; background: #FDF3EE; } .pdf-warn .pdf-box-t { background: #9A3412; }
.pdf-question { border-color: #888; background: #F6F6F6; } .pdf-question .pdf-box-t { background: #ddd; color: #111; }
.pdf-answer { border-color: #166534; background: #F0F9F3; } .pdf-answer .pdf-box-t { background: #166534; }
`;

/** Builds the PDF and returns { blob, url, name, pages }. */
export async function makePdf({ title = 'Document', filename, content = '', dir } = {}) {
  await libs();
  if (!document.getElementById('pdf-style')) {
    const st = document.createElement('style'); st.id = 'pdf-style'; st.textContent = STYLE; document.head.appendChild(st);
  }
  const rtl = dir ? dir === 'rtl' : (content.match(/[؀-ۿ]/g) || []).length > (content.match(/[a-z]/gi) || []).length;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;width:700px;z-index:-50;background:#fff;pointer-events:none;';   // 700px ≈ A4 width inside the margins
  const doc = document.createElement('div');
  doc.className = 'pdf-doc'; doc.dir = rtl ? 'rtl' : 'ltr';
  const date = new Date().toLocaleDateString(rtl ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  doc.innerHTML = `<h1>${escH(title)}</h1><div class="pdf-sub">WeeklyQuest · ${escH(date)}</div>` + render(content);
  doc.querySelectorAll('p, li, h1, h2, h3, h4, td, th, .pdf-box-t').forEach(e => { e.dir = 'auto'; });   // mixed Arabic/English lines
  host.appendChild(doc); document.body.appendChild(host);
  try {
    try { await document.fonts.ready; } catch (e) {}
    // Keep short boxes whole on one page; a box taller than a page is allowed to split (else it gets cut off)
    doc.querySelectorAll('.pdf-box, table').forEach(b => { if (b.offsetHeight < 760) b.classList.add('pdf-keep'); });
    // A heading stays on the same page as what follows it (no heading alone at the bottom of a page);
    // a question box stays with its answer when both fit
    doc.querySelectorAll('h1, h2, h3, .pdf-question').forEach(h => {
      const next = h.nextElementSibling;
      if (!next || next.classList.contains('html2pdf__page-break') || h.parentElement !== doc) return;
      const g = document.createElement('div');
      h.before(g); g.append(h, next);
      if (g.offsetHeight < 760) g.classList.add('pdf-keep');
      else {                                    // too tall together: at least keep the heading with the first part
        g.replaceWith(h, next);
      }
    });
    const name = (String(filename || title).replace(/\.pdf$/i, '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim().replace(/\s+/g, '_').slice(0, 80) || 'document') + '.pdf';
    const worker = window.html2pdf().set({
      margin: [12, 12, 14, 12],
      filename: name,
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false, scrollX: 0, scrollY: 0 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['.pdf-keep', 'tr', 'li', 'p', '.katex-display', 'h1', 'h2', 'h3'] },
    }).from(doc).toPdf();
    const pdf = await worker.get('pdf');
    const pages = pdf.internal.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {        // page numbers
      pdf.setPage(i); pdf.setFontSize(9); pdf.setTextColor(140);
      pdf.text(`${i} / ${pages}`, pdf.internal.pageSize.getWidth() / 2, pdf.internal.pageSize.getHeight() - 6, { align: 'center' });
    }
    const blob = pdf.output('blob');
    return { blob, url: URL.createObjectURL(blob), name, pages };
  } finally { host.remove(); }
}

export function downloadUrl(url, name) {
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
