// ─── guide.js ─────────────────────────────────────────
// First-run "how it works" guide, per-tab hint banners and
// click-to-explain on the header pills (streak / XP / stars).

import { t, applyStaticTranslations } from './i18n.js';

const $ = id => document.getElementById(id);
const TABS = ['schedule', 'study', 'weekly', 'stats', 'partner'];
const HINT_KEY = tab => `wq_hint_hidden_${tab}`;
const cap = s => s[0].toUpperCase() + s.slice(1);

function guideHTML() {
  const li = keys => keys.map(k => `<li>${t(k)}</li>`).join('');
  return `
    <p class="guide-intro">${t('guideIntro')}</p>
    <h4 class="guide-head">${t('guideStepsHead')}</h4>
    <ol class="guide-steps">${li(['g1', 'g2', 'g3', 'g4'])}</ol>
    <h4 class="guide-head">${t('guideTabsHead')}</h4>
    <ul class="guide-list">${li(['gtSchedule', 'gtStudy', 'gtWeekly', 'gtStats', 'gtPartner'])}</ul>
    <h4 class="guide-head" id="guide-top-icons">${t('guideTopHead')}</h4>
    <ul class="guide-list">${li(['gtStreak', 'gtXP', 'gtStars', 'gtAvatar'])}</ul>
    <p class="guide-foot">${t('guideFoot')}</p>`;
}

export function openGuide(scrollToIcons = false) {
  $('guide-body').innerHTML = guideHTML();
  $('guide-modal').classList.remove('hidden');
  const body = $('guide-modal').querySelector('.modal');
  body.scrollTop = 0;
  if (scrollToIcons) $('guide-top-icons')?.scrollIntoView({ block: 'start' });
}

function closeGuide() {
  $('guide-modal').classList.add('hidden');
}

function addHints() {
  TABS.forEach(tab => {
    const panel = $(`tab-${tab}-panel`);
    if (!panel || panel.querySelector('.tab-hint')) return;
    const el = document.createElement('div');
    el.className = 'tab-hint';
    el.innerHTML = `<span class="tab-hint-icon">💡</span>
      <span class="tab-hint-text" data-i18n="hint${cap(tab)}"></span>
      <button class="tab-hint-close" data-i18n-title="hideHint" aria-label="Hide">✕</button>`;
    el.querySelector('.tab-hint-close').addEventListener('click', () => {
      localStorage.setItem(HINT_KEY(tab), '1');
      el.remove();
    });
    if (localStorage.getItem(HINT_KEY(tab))) return;
    panel.prepend(el);
  });
  applyStaticTranslations();
}

let wired = false;
export function initGuide() {
  addHints();
  if (wired) return;
  wired = true;
  $('help-btn').addEventListener('click', () => openGuide());
  $('guide-btn').addEventListener('click', () => { $('user-dropdown').classList.add('hidden'); openGuide(); });
  $('close-guide-modal').addEventListener('click', closeGuide);
  $('guide-ok').addEventListener('click', closeGuide);
  document.querySelectorAll('.help-pill').forEach(p => {
    p.addEventListener('click', () => openGuide(true));
    p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openGuide(true); } });
  });
}

// Show the guide once per account on this device.
export function maybeShowGuide(uid) {
  const key = `wq_guide_seen_${uid}`;
  if (localStorage.getItem(key)) return;
  localStorage.setItem(key, '1');
  openGuide();
}
