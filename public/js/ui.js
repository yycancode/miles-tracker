import { ICONS } from './icons.js';

/** Creates a DOM element. Text always goes in as text, never as HTML. */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) el.style.setProperty(n, x);
    else if (['value', 'checked', 'selected', 'disabled', 'hidden', 'open', 'required'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x != null && x !== false && x !== ''));
  return el;
}

const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids.flat());
  return el;
}
export function icon(name) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('icon');
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICONS[name]); svg.append(p);
  return svg;
}

let seq = 0;
export const nextId = () => `f${++seq}`;
/** A labelled control. `control` is an element; `hint` is optional help text. */
export function field(label, control, hint) {
  control.id ||= nextId();
  const hintId = hint && `${control.id}-h`;
  if (hintId) control.setAttribute('aria-describedby', hintId);
  return h('div', { class: 'field' }, h('label', { for: control.id }, label), control, hint && h('p', { class: 'hint', id: hintId }, hint));
}
/** The same, as one row of a group: name on the left, value on the right. */
export function line(label, control, ...extra) {
  control.id ||= nextId();
  return h('div', { class: 'line wrap' }, h('label', { for: control.id }, label), control, extra);
}
export const input = (props) => h('input', { type: 'text', autocomplete: 'off', ...props });
export const moneyInput = (props) => input({ inputmode: 'decimal', placeholder: '0.00', ...props });
export const select = (options, value, props = {}) => {
  const el = h('select', props, options.map(([v, text]) => h('option', { value: v }, text)));
  if (value != null) el.value = value;
  return el;
};
export function radios(name, options, value, onchange, cls = 'segmented', label = name) {
  return h('div', { class: cls, role: 'radiogroup', 'aria-label': label }, options.map(([v, text]) => h('label', {},
    h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onchange(v) }), h('span', {}, text))));
}
export function checks(options, chosen) {
  const boxes = options.map(([v, text]) => [v, h('input', { type: 'checkbox', checked: chosen.includes(v) }), text]);
  return { el: h('div', { class: 'checks' }, boxes.map(([, b, text]) => h('label', {}, b, text))), get: () => boxes.filter(([, b]) => b.checked).map(([v]) => v) };
}

export const bar = (fraction, label, tone = '') => h('div', { class: `meter ${tone}`, role: 'progressbar', 'aria-label': label,
  'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(Math.min(1, Math.max(0, fraction)) * 100) },
h('div', { vars: { width: `${Math.min(100, Math.max(0, fraction * 100))}%` } }));

/** Sets the size of all text on this device. */
export const SIZES = [['xs', 'Extra Small'], ['s', 'Small'], ['', 'Standard'], ['l', 'Large'], ['xl', 'Extra Large']];
export const setTextSize = (size) => { if (size && SIZES.some(([k]) => k === size)) document.documentElement.dataset.size = size; else delete document.documentElement.dataset.size; };

/** A category or account icon in its colour. The text beside it says what it is. */
export const tile = ([name, tone], cls = '') => h('span', { class: `tile tone-${tone} ${cls}`, 'aria-hidden': 'true' }, icon(name));
/** A card drawn in its own colour, for cards without a picture. Where there's room it carries the card's name. */
const drawnCard = (preset, cls) => h('span', { class: `art drawn ${cls}`, vars: { '--card': preset.color }, 'aria-hidden': 'true' }, ['big', 'strip'].includes(cls) && h('span', {}, preset.name));
/** The bank's picture of a card, from public/cards/. Deleting a picture there is safe, as the drawn one takes its place. */
export const cardArt = (preset, cls = 'thumb') => (preset.picture
  ? h('img', { class: `art ${cls}`, src: `/cards/${preset.picture}`, alt: '', width: 344, height: 217, onerror: (e) => e.target.replaceWith(drawnCard(preset, cls)) }) : drawnCard(preset, cls));

export const button = (text, onclick, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, text);
export const iconButton = (name, label, onclick, props = {}) => h('button', { type: 'button', class: 'icon-btn', 'aria-label': label, onclick, ...props }, icon(name));
/** A row of tabs. Keys let the page put keyboard focus back after it redraws. */
export const tabs = (label, options, value, onpick) => h('div', { class: 'tabs', role: 'group', 'aria-label': label }, options.map(([v, text]) => h('button', { type: 'button', 'aria-pressed': String(v === value), 'data-key': `${label}-${v}`, onclick: () => onpick(v) }, text)));
export const section = (title, action, ...kids) => h('section', {}, h('div', { class: 'section-head' }, h('h2', {}, title), action), ...kids);
export const empty = (text, action) => h('div', { class: 'empty' }, h('p', {}, text), action);

/** Messages go inside whatever is on top, because nothing outside an open dialog can be tapped. */
function place() {
  const box = document.getElementById('toasts'); const host = openDialog() || document.body;
  if (box.parentElement !== host) { host.append(box); if (box.children.length) box.showPopover?.(); }
  return box;
}
export const openDialog = () => [...document.querySelectorAll('dialog[open]')].at(-1);
/** Closes a dialog the way Escape does, so a form can ask first. */
export function dismiss(dlg) { if (dlg.dispatchEvent(new Event('cancel', { cancelable: true }))) dlg.close(); }

export function toast(text, action) {
  const box = place();
  box.querySelectorAll('.toast:not(.sticky)').forEach((x) => x.remove());
  const el = h('div', { class: action?.sticky ? 'toast sticky' : 'toast' }, h('span', {}, text), action && button(action.label, () => { el.remove(); action.run(); }));
  box.append(el);
  // Popovers sit above open dialogs, so messages stay visible over a form.
  if (box.showPopover) { if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); }
  if (!action?.sticky && !action?.stays) setTimeout(() => { el.remove(); if (!box.children.length) box.hidePopover?.(); }, action ? 8000 : 4000);
}
/** Something went wrong. It stays until it's dismissed or the next message, so it can't be missed. */
export const warn = (text) => toast(text, { label: 'Dismiss', stays: true, run: () => {} });
/** Runs a save and reports failure instead of losing it silently. Returns true on success. */
export function attempt(fn) {
  try { fn(); return true; } catch (e) { warn(e.message); return false; }
}

/**
 * Remembers what opened a dialog. Saving redraws the page, so afterwards focus goes to the matching new button,
 * or the page title if there isn't one.
 */
function returnFocus() {
  const from = document.activeElement;
  const sign = (el) => el.dataset.key || el.getAttribute('aria-label') || el.textContent;
  const same = (el) => [...document.querySelectorAll(`.page ${el.localName}`)].filter((x) => sign(x) === sign(el));
  const at = from?.closest('.page') ? same(from).indexOf(from) : -1;
  return () => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const to = (at >= 0 && same(from)[at]) || document.getElementById('title');
    to.focus({ preventScroll: true });
  };
}

// Tab and arrow keys mean a keyboard is being used. Touching or clicking means it isn't. The styles show the focus ring only for keyboards.
const root = document.documentElement;
export const usingKeys = () => 'keys' in root.dataset;
document.addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) root.dataset.keys = ''; }, true);
document.addEventListener('pointerdown', () => { delete root.dataset.keys; }, true);

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Takes a closed dialog away once it has slid out. It can't be used meanwhile. */
const clear = (dlg) => { place(); dlg.inert = true; if (calm()) dlg.remove(); else setTimeout(() => dlg.remove(), 400); };

/** Lets a sheet be pulled down by its header. Calls `leave` when it's let go far enough, or flicked. */
function pullDown(dlg, handle, leave) {
  let from = null; let at = 0; let moved = 0;
  const end = () => {
    if (from == null) return;
    const fast = moved / Math.max(1, performance.now() - at) > 0.6; from = null;
    dlg.classList.remove('pulling');
    const go = moved > 140 || (fast && moved > 30); moved = 0;
    dlg.style.removeProperty('translate');
    if (go) leave();
  };
  handle.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || innerWidth >= 700) return; from = e.clientY; at = performance.now(); handle.setPointerCapture(e.pointerId); dlg.classList.add('pulling'); });
  handle.addEventListener('pointermove', (e) => { if (from == null) return; moved = Math.max(0, e.clientY - from); dlg.style.setProperty('translate', `0 ${moved}px`); });
  handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', () => { moved = 0; end(); });
}

/** Makes a row or grid of buttons one stop for the Tab key. Arrow keys move inside it. */
export function oneStop(row) {
  const all = [...row.children]; const first = all.find((x) => x.getAttribute('aria-pressed') === 'true') || all[0];
  for (const x of all) x.tabIndex = x === first ? 0 : -1;
  row.addEventListener('keydown', (e) => {
    const across = all.filter((x) => x.offsetTop === all[0].offsetTop).length; const at = all.indexOf(document.activeElement);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + across, ArrowUp: at - across, Home: 0, End: all.length - 1 }[e.key];
    if (at < 0 || to == null) return;
    e.preventDefault(); if (!all[to]) return;
    all[at].tabIndex = -1; all[to].tabIndex = 0; all[to].focus();
  });
  return row;
}

/** Opens a form sheet. onSave returns an error message to keep it open, or nothing to close. */
export function sheet({ title, body, saveLabel = 'Save', onSave, onDelete, deleteLabel = 'Delete', end, footer, cls = '', onClose, onFail, onCancel }) {
  const error = h('p', { class: 'error', role: 'alert' });
  const dlg = h('dialog', { 'aria-label': title, class: `sheet ${cls}` });
  const close = () => { onClose?.(); dlg.close(); };
  const refocus = returnFocus();
  const content = h('div', { class: 'sheet-body' }, error, body,
    onDelete && button(deleteLabel, async () => { if (await onDelete()) close(); }, 'danger wide'));
  // The error sits at the top of the form, so go there.
  const fail = (text) => { if (onFail?.(text)) return; error.textContent = text; dlg.scrollTop = 0; content.scrollTop = 0; };
  let typed = false;
  /** For gestures that are easy to make by accident. Cancel itself is a clear choice, so it doesn't ask. */
  const leave = async () => { if (!typed || !onSave || await ask('Discard your changes?', 'What you’ve entered here hasn’t been saved.', 'Discard')) close(); };
  const head = h('header', {}, button('Cancel', () => { close(); if (typed) onCancel?.(); }, 'quiet'), h('h2', {}, title), end || (onSave ? h('button', { type: 'submit', class: 'btn save' }, saveLabel) : h('span')));
  const form = h('form', { novalidate: true, oninput: () => { typed = true; }, onsubmit: (e) => {
    e.preventDefault();
    error.textContent = '';
    try {
      const problem = onSave?.();
      if (problem) fail(problem); else close();
    } catch (err) { fail(err.message); }
  } }, head, content, ...[footer].flat().filter(Boolean));
  dlg.append(form);
  pullDown(dlg, head, leave);
  dlg.addEventListener('cancel', (e) => { if (e.target === dlg && typed && onSave) { e.preventDefault(); leave(); } });
  dlg.addEventListener('close', () => { onClose?.(); clear(dlg); refocus(); });
  // A message about the last thing you did would be in the way here.
  document.querySelectorAll('.toast:not(.sticky)').forEach((x) => x.remove());
  document.body.append(dlg);
  dlg.showModal();
  return { close, form, fail, calm: () => { error.textContent = ''; }, touched: () => { typed = true; } };
}

export function ask(title, text, action, danger = true) {
  return new Promise((resolve) => {
    const refocus = returnFocus();
    const dlg = h('dialog', { class: 'ask', 'aria-label': title }, h('h2', {}, title), h('p', {}, text),
      h('div', { class: 'row' }, button('Cancel', () => dlg.close()), button(action, () => { dlg.returnValue = 'yes'; dlg.close('yes'); }, danger ? 'danger' : 'primary')));
    dlg.addEventListener('close', () => { clear(dlg); resolve(dlg.returnValue === 'yes'); setTimeout(refocus); });
    document.body.append(dlg);
    dlg.showModal();
  });
}
