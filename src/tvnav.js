// Lets the paired phone drive every menu: D-pad moves a highlight, OK presses it, Back and Home leave screens.
const LAYERS = '#ad,.ov,#end,.sheet,dialog[open]';
const BACK = '[data-close],.back,.navback,#lbClose,#lgClose,#pfBack,#careerClose,#adClose';
const TARGETS = 'button,a[href],input,select,label,[role=button],[role=tab],[tabindex]';
let current = null;
const shown = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && !el.closest('[hidden]'); };
// The screen on top: highest z-index, then latest in the page (so an open sheet beats its menu).
function root() {
  const z = el => { let n = 0; for (; el && el !== document.body; el = el.parentElement) n = Math.max(n, +getComputedStyle(el).zIndex || 0); return n; };
  return [...document.querySelectorAll(LAYERS)].filter(shown).reduce((a, b) => (!a || z(b) >= z(a) ? b : a), null) || document.body;
}
function targets() {
  const top = root(), all = new Set(top.querySelectorAll(TARGETS));
  for (const el of top.querySelectorAll('*')) // clickable cards and map nodes that are not buttons
    if (getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement).cursor !== 'pointer' && !el.closest(TARGETS)) all.add(el);
  return [...all].filter(el => {
    if (el.disabled || !shown(el)) return false;
    if (el.tagName === 'LABEL' && !el.control?.matches('[type=radio],[type=checkbox]')) return false;
    if (el.matches('[type=radio],[type=checkbox]') && [...(el.labels || [])].some(shown)) return false;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true; // scrolled away, still reachable
    const hit = document.elementFromPoint(x, y);
    return !hit || el.contains(hit) || hit.contains(el) || !!el.labels?.[0]?.contains(hit);
  });
}
function focus(el) {
  current?.classList.remove('tv-focus');
  current = el || null;
  current?.classList.add('tv-focus');
  current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
export function clearFocus() { focus(null); }
export function ensureFocus() {
  const list = targets();
  if (!list.includes(current)) focus(list.find(e => e.matches('#solo,#setupStart,#resume,#retry,#guest')) || list.find(e => !e.matches(BACK)) || list[0]);
}
const change = el => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
function move(dir) {
  const list = targets(), from = current;
  if (!list.includes(from)) return ensureFocus();
  const sign = dir === 'left' || dir === 'up' ? -1 : 1, across = dir === 'left' || dir === 'right';
  if (across && from.type === 'range') { sign > 0 ? from.stepUp() : from.stepDown(); return change(from); }
  if (across && from.tagName === 'SELECT') { from.selectedIndex = (from.selectedIndex + sign + from.length) % from.length; return change(from); }
  const a = from.getBoundingClientRect();
  let best = null, score = Infinity;
  for (const el of list) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
    const along = (across ? dx : dy) * sign, side = Math.abs(across ? dy : dx);
    if (along > 4 && along + side * 2.5 < score) { score = along + side * 2.5; best = el; }
  }
  if (best) focus(best);
}
export function back() {
  const button = [...root().querySelectorAll(BACK)].find(shown);
  button?.click();
  return !!button;
}
export function nav(cmd) {
  if (cmd === 'back') back();
  else if (cmd === 'ok') { ensureFocus(); if (current?.type !== 'text') current?.click(); }
  else move(cmd);
  setTimeout(ensureFocus, 120); // the press may have opened another screen
}
export const textField = () => (current?.matches('input[type=text],input:not([type])') && shown(current) ? current : null);
export function typeText(value) { const el = textField(); if (el) { el.value = value.slice(0, el.maxLength > 0 ? el.maxLength : 40); change(el); } }
