import { THEMES, MONEY, LOOKS, themeId, themeName, setLook } from '../theme.js';
import { isHex } from '../domain/colour.js';
import { h, icon, input, line, tile, cardArt, section, button, sheet, radios, SIZES, setTextSize, ask, toast, warn, attempt } from '../ui.js';
import { model, store, addDueEntries } from '../model.js';
import { serialize, parseBackup, mergeStates } from '../backup.js';
import { showDate, today } from '../domain/dates.js';
import { openCard } from './cards.js';
import { openExport } from './import.js';
import { presetById } from '../presets.js';
import { totals } from './shared.js';

export async function saveFile(text, name, type = 'application/json') {
  const file = new File([text], name, { type });
  // iPhone and iPad use the share sheet; Macs download.
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
export async function exportBackup() {
  const at = Date.now();
  if (await saveFile(serialize(store.state), `miles-backup-${today()}.json`)) {
    store.setMeta({ lastBackupAt: at }); store.refresh();
    toast('Backup created. Keep it private, as it isn’t encrypted.');
  }
}

const size = (s) => ['cards', 'accounts', 'txns'].map((k) => s[k].filter((r) => !r.deleted).length);
const describe = ([c, a, t]) => `${c} ${c === 1 ? 'card' : 'cards'}, ${a} ${a === 1 ? 'account' : 'accounts'} and ${t} ${t === 1 ? 'entry' : 'entries'}`;

async function importFile(file) {
  let backup;
  try { backup = parseBackup(await file.text()); } catch (e) { warn(e.message); return; }
  const { summary } = mergeStates(store.state, backup.state);
  // Merge with what's saved at that moment, as another tab may have added entries.
  const merged = () => { store.refresh(); return mergeStates(store.state, backup.state).state; };
  const apply = (next, text) => () => { if (attempt(() => { store.replaceAll(next()); addDueEntries(); })) { ref.close(); toast(text, { label: 'Undo', run: undoImport }); } };
  const ref = sheet({ title: 'Import Backup', body: [
    h('p', {}, `This file has ${describe(size(backup.state))}. This device has ${describe(size(store.state))}.`),
    h(
      'div',
      { class: 'panel' },
      h('h3', {}, 'Merge'),
      h('p', {}, `Keeps entries from both. ${summary.added} added, ${summary.updated} updated and ${summary.deleted} deleted on this device.`),
      button('Merge', apply(merged, 'Backup merged'), 'primary')
    ),
    h(
      'div',
      { class: 'panel' },
      h('h3', {}, 'Replace'),
      h('p', {}, 'Removes what’s on this device and uses only the file.'),
      button('Replace', apply(() => backup.state, 'Data replaced'), 'danger')
    )] });
}
export const undoImport = () => { if (attempt(() => store.undoImport())) toast('Import undone'); };

const inside = (text, detail) => h('span', { class: 'grow' }, h('strong', {}, text), detail && h('small', {}, detail));
const mark = (name) => h('span', { class: 'slot', 'aria-hidden': 'true' }, icon(name));
const link = (sign, href, text, detail) => h('li', {}, h('a', { class: 'item', href }, mark(sign), inside(text, detail), icon('right')));
const act = (sign, text, onclick, cls = '', value) => h(
  'li',
  {},
  h(
    'button',
    { type: 'button', class: `item slim ${cls}`, onclick },
    mark(sign),
    inside(text),
    value && [h('span', { class: 'muted' }, value), icon('right')]
  )
);
const sizeName = () => (SIZES.find(([k]) => k === (store.meta.size || '')) || SIZES.find(([k]) => !k))[1];

/** Changes straight away, so the sheet and the page behind it are the preview. */
function openTextSize() {
  const sample = (look, name, detail, amount) => h(
    'div',
    { class: 'item entry' },
    tile(look),
    h('span', { class: 'grow' }, h('strong', {}, name), h('small', {}, detail)),
    h('span', { class: 'num' }, amount)
  );
  const before = store.meta.size || ''; let kept = false;
  const pick = (size) => { store.setMeta({ size }); setTextSize(size); };
  const ref = sheet({ title: 'Font Size', saveLabel: 'Done', onSave: () => { kept = true; store.refresh(); },
    body: [radios('size', SIZES, store.meta.size || '', pick, 'segmented one', 'Font Size'),
      h('p', { class: 'label muted' }, 'Example'), h(
        'div',
        { class: 'list', 'aria-hidden': 'true' },
        sample(['dining', 'orange'], 'Noodle Shop', 'Dining, Cash', 'S$6.50'),
        sample(['groceries', 'green'], 'Supermarket', 'Groceries, Bank Account', 'S$48.20')
      ),
      h('p', { class: 'hint' }, 'This is remembered on this device only.')] });
  ref.form.closest('dialog').addEventListener('close', () => { if (!kept) pick(before); });
}

/** Changes straight away, like Font Size. Cancel goes back to how it was. */
function openColours() {
  const before = { theme: '', money: '', look: '', ...store.meta }; let kept = false;
  const now = { theme: themeId(before.theme), money: before.money, look: before.look };
  const own = input({ type: 'color', value: isHex(now.theme) ? now.theme : '#2f76ea', oninput: () => pick({ theme: own.value }) });
  const themes = h('div', { class: 'themes', role: 'radiogroup', 'aria-label': 'Main Colour' });
  const amounts = h('div', { class: 'list' });
  const draw = () => {
    const mode = document.documentElement.dataset.mode;
    themes.querySelectorAll('input').forEach((x) => { x.checked = x.value === now.theme; });
    amounts.querySelectorAll('.figures').forEach((x, i) => { const [a, b] = MONEY[i][2][mode]; x.style.setProperty('--in', a); x.style.setProperty('--out', b); });
  };
  const pick = (change) => { Object.assign(now, change); store.setMeta(now); setLook(now); draw(); };
  themes.append(...THEMES.map(([id, name, hex]) => h(
    'label',
    {},
    h('input', { type: 'radio', name: 'theme', value: id, onchange: () => pick({ theme: id }) }),
    h('i', { vars: { '--tone': hex } }),
    h('span', {}, name)
  )));
  amounts.append(...MONEY.map(([id, name]) => h('label', { class: 'choice' }, h(
    'input',
    { type: 'radio', name: 'money', value: id, checked: id === now.money, onchange: () => pick({ money: id }) }
  ), h('span', { class: 'grow' }, name),
    h('span', { class: 'figures num', 'aria-hidden': 'true' }, h('span', { class: 'in' }, '+120.00'), ' ', h('span', { class: 'out' }, '45.00')))));
  const ref = sheet({ title: 'Colours', saveLabel: 'Done', onSave: () => { kept = true; store.refresh(); }, body: [
    h(
      'div',
      { class: 'looks-like', 'aria-hidden': 'true' },
      h(
        'div',
        { class: 'tabs' },
        h('button', { type: 'button', tabindex: -1, 'aria-pressed': 'true' }, 'Daily'),
        h('button', { type: 'button', tabindex: -1, 'aria-pressed': 'false' }, 'Calendar')
      ),
      totals([['Income', 12000, 'in'], ['Expenses', 4500, 'out']])
    ),
    h('h3', {}, 'Appearance'), radios('look', LOOKS, now.look, (v) => pick({ look: v }), 'segmented', 'Appearance'),
    h('h3', {}, 'Main Colour'), themes, h('div', { class: 'form-group' }, line('Your Own Colour', own)),
    h('h3', {}, 'Income and Expenses'), amounts,
    h('p', { class: 'hint' }, 'This is remembered on this device only. Category colours are changed under Categories.')] });
  draw();
  ref.form.closest('dialog').addEventListener('close', () => { if (!kept) { store.setMeta({ theme: before.theme, money: before.money, look: before.look }); setLook(before); } });
}

export function more() {
  const m = model();
  const last = store.meta.lastBackupAt;
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { if (file.files[0]) importFile(file.files[0]); file.value = ''; } });
  return [
    section('Entries', null, h('ul', { class: 'list' }, link('other', '#categories', 'Categories', 'Add your own, or change icons and colours'), link('star', '#favourites', 'Favourites', m.favourites.length ? `${m.favourites.length} saved` : 'Entries you make often'), link(
      'subscriptions',
      '#repeats',
      'Repeating Entries',
      m.repeats.length ? `${m.repeats.length} active` : 'Bills, salary and subscriptions'
    ),
      link('import', '#import', 'Import Entries', 'From Money Manager, CSV or Excel'), act('export', 'Export Entries', openExport))),
    section('Display', null, h('ul', { class: 'list' }, act('glasses', 'Font Size', openTextSize, '', sizeName()), act('paint', 'Colours', openColours, '', themeName(store.meta.theme)))),
    section('Backup', null, h('ul', { class: 'list' }, act('export', 'Export Backup', exportBackup), act('import', 'Import Backup', () => file.click()),
      store.canUndo && act(
        'left',
        'Undo Last Import',
        async () => {
          if (await ask('Undo the last import?', 'This goes back to the data from before the import. Entries added since then are lost.', 'Undo Import')) undoImport();
        }
      )),
    h(
      'p',
      { class: 'hint inset' },
      `${last ? `Last backed up ${showDate(today(new Date(last)))}.` : 'Not backed up yet.'} Your data is stored only on this device. Removing the app or clearing website data deletes it. Backup files aren’t encrypted, so keep them somewhere private.`
    ), file),
    store.hasDamaged && section(
      'Unreadable Data',
      null,
      h(
        'p',
        { class: 'muted' },
        'Some saved data couldn’t be read, so it was set aside. Save a copy in case it can be recovered. Erase all data also deletes it.'
      ),
      button('Save Copy', exportDamaged)
    ),
    m.cards.length > 0 && section(
      'Card Details and Miles Rules',
      null,
      h(
        'ul',
        { class: 'list' },
        m.cards.map((c) => h(
          'li',
          {},
          h(
            'button',
            { type: 'button', class: 'item', onclick: () => openCard(c) },
            cardArt(presetById(c.presetId)),
            h('span', { class: 'grow' }, h('strong', {}, c.name)),
            icon('right')
          )
        ))
      )
    ),
    section(
      'Use on Another Device',
      null,
      h(
        'div',
        { class: 'panel' },
        h(
          'ol',
          { class: 'notes' },
          h('li', {}, 'Set up your cards and accounts on one device only.'),
          h('li', {}, 'Export a backup and import it on the other device.'),
          h('li', {}, 'To combine new entries later, export from one and choose Merge on the other.')
        )
      )
    ),
    section('Erase', null, h('ul', { class: 'list' }, act('trash', 'Erase All Data', async () => {
      const { size, theme, money: amounts, look } = store.meta;
      if (await ask(
        'Erase all data?',
        'This can’t be undone. Export a backup first if you might need this data.',
        'Erase Everything'
      ) && attempt(() => store.erase())) { store.setMeta({ size, theme, money: amounts, look }); toast('All data erased'); }
    }, 'warn')), h('p', { class: 'hint inset' }, 'Deletes everything on this device, including the undo copy. Backup files you’ve saved aren’t affected.')),
    h('p', { class: 'hint inset version' }, 'Miles & Money, Version 3.5.1'),
  ];
}
export const exportDamaged = () => saveFile(store.damagedText(), 'miles-damaged-data.txt');
