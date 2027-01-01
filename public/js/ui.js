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

const ICONS = {
  transactions: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  miles: 'M21 3L3 10.5l6.5 3L12.5 21zM21 3L9.5 13.5',
  accounts: 'M3 9l9-5 9 5zM5 9v9M10 9v9M14 9v9M19 9v9M3 20h18',
  stats: 'M4 20V11h4v9M10 20V4h4v16M16 20v-6h4v6M3 20h18',
  more: 'M6.2 12a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0zM13.2 12a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0zM20.2 12a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4',
  star: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.700L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.800z',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  erase: 'M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  plus: 'M12 5v14M5 12h14',
};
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
/** A labelled control. `control` is an element; `hint` is optional help text. */
export function field(label, control, hint) {
  control.id ||= `f${++seq}`;
  const hintId = hint && `${control.id}-h`;
  if (hintId) control.setAttribute('aria-describedby', hintId);
  return h('div', { class: 'field' }, h('label', { for: control.id }, label), control, hint && h('p', { class: 'hint', id: hintId }, hint));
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

export const bar = (fraction, label, tone = '') => h('div', { class: `bar ${tone}`, role: 'progressbar', 'aria-label': label,
  'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(Math.min(1, Math.max(0, fraction)) * 100) },
h('div', { vars: { width: `${Math.min(100, Math.max(0, fraction * 100))}%` } }));

export const button = (text, onclick, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, text);
export const iconButton = (name, label, onclick, props = {}) => h('button', { type: 'button', class: 'icon-btn', 'aria-label': label, onclick, ...props }, icon(name));
/** A row of tabs. Keys let the page put keyboard focus back after it redraws. */
export const tabs = (label, options, value, onpick, cls = 'tabs') => h('div', { class: cls, role: 'group', 'aria-label': label }, options.map(([v, text]) => h('button', { type: 'button', 'aria-pressed': String(v === value), 'data-key': `${label}-${v}`, onclick: () => onpick(v) }, text)));
export const section = (title, action, ...kids) => h('section', {}, h('div', { class: 'section-head' }, h('h2', {}, title), action), ...kids);
export const empty = (text, action) => h('div', { class: 'empty' }, h('p', {}, text), action);

export function toast(text, action) {
  const box = document.getElementById('toasts');
  box.querySelectorAll('.toast:not(.sticky)').forEach((x) => x.remove());
  const el = h('div', { class: action?.sticky ? 'toast sticky' : 'toast' }, h('span', {}, text), action && button(action.label, () => { el.remove(); action.run(); }));
  box.append(el);
  // Popovers sit above open dialogs, so messages stay visible over a form.
  if (box.showPopover) { if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); }
  if (!action?.sticky) setTimeout(() => { el.remove(); if (!box.children.length) box.hidePopover?.(); }, action ? 8000 : 4000);
}
/** Runs a save and reports failure instead of losing it silently. Returns true on success. */
export function attempt(fn) {
  try { fn(); return true; } catch (e) { toast(e.message); return false; }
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

/** Opens a form sheet. onSave returns an error message to keep it open, or nothing to close. */
export function sheet({ title, body, saveLabel = 'Save', onSave, onDelete, deleteLabel = 'Delete', footer }) {
  const error = h('p', { class: 'error', role: 'alert' });
  const dlg = h('dialog', { 'aria-label': title });
  const close = () => dlg.close();
  const refocus = returnFocus();
  // The error sits at the top of the form, so go there.
  const fail = (text) => { error.textContent = text; dlg.scrollTop = 0; };
  const form = h('form', { novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    error.textContent = '';
    try {
      const problem = onSave?.();
      if (problem) fail(problem); else close();
    } catch (err) { fail(err.message); }
  } },
  h('header', {}, button('Cancel', close, 'quiet'), h('h2', {}, title), onSave ? h('button', { type: 'submit', class: 'btn primary' }, saveLabel) : h('span')),
  h('div', { class: 'sheet-body' }, error, body,
    onDelete && button(deleteLabel, async () => { if (await onDelete()) close(); }, 'danger wide')), footer);
  dlg.append(form);
  dlg.addEventListener('close', () => { dlg.remove(); refocus(); });
  document.body.append(dlg);
  dlg.showModal();
  return { close, form };
}

export function ask(title, text, action, danger = true) {
  return new Promise((resolve) => {
    const refocus = returnFocus();
    const dlg = h('dialog', { class: 'ask', 'aria-label': title }, h('h2', {}, title), h('p', {}, text),
      h('div', { class: 'row' }, button('Cancel', () => dlg.close()), button(action, () => { dlg.returnValue = 'yes'; dlg.close('yes'); }, danger ? 'danger' : 'primary')));
    dlg.addEventListener('close', () => { dlg.remove(); resolve(dlg.returnValue === 'yes'); setTimeout(refocus); });
    document.body.append(dlg);
    dlg.showModal();
  });
}
