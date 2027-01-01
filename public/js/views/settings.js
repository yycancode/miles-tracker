import { h, icon, section, button, sheet, ask, toast, attempt } from '../ui.js';
import { model, store, addDueEntries } from '../model.js';
import { serialize, parseBackup, mergeStates } from '../backup.js';
import { showDate, today } from '../domain/dates.js';
import { openCard } from './cards.js';

async function saveFile(text, name) {
  const file = new File([text], name, { type: 'application/json' });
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
  try { backup = parseBackup(await file.text()); } catch (e) { toast(e.message); return; }
  const { summary } = mergeStates(store.state, backup.state);
  // Merge with what's saved at that moment, as another tab may have added entries.
  const merged = () => { store.refresh(); return mergeStates(store.state, backup.state).state; };
  const apply = (next, text) => () => { if (attempt(() => { store.replaceAll(next()); addDueEntries(); })) { ref.close(); toast(text, { label: 'Undo', run: undo }); } };
  const ref = sheet({ title: 'Import backup', body: [
    h('p', {}, `This file has ${describe(size(backup.state))}. This device has ${describe(size(store.state))}.`),
    h('div', { class: 'panel' }, h('h3', {}, 'Merge'), h('p', {}, `Keeps entries from both. ${summary.added} added, ${summary.updated} updated and ${summary.deleted} deleted on this device.`), button('Merge', apply(merged, 'Backup merged'), 'primary')),
    h('div', { class: 'panel' }, h('h3', {}, 'Replace'), h('p', {}, 'Removes what’s on this device and uses only the file.'), button('Replace', apply(() => backup.state, 'Data replaced'), 'danger'))] });
}
const undo = () => { if (attempt(() => store.undoImport())) toast('Import undone'); };

const link = (href, text, detail) => h('li', {}, h('a', { class: 'item', href }, h('span', { class: 'grow' }, h('strong', {}, text), detail && h('small', {}, detail)), icon('right')));

export function more() {
  const m = model();
  const last = store.meta.lastBackupAt;
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { if (file.files[0]) importFile(file.files[0]); file.value = ''; } });
  return [
    h('ul', { class: 'list' }, link('#categories', 'Categories', 'Add, rename, reorder or hide'), link('#favourites', 'Favourites', m.favourites.length ? `${m.favourites.length} saved` : 'Entries you make often'), link('#repeats', 'Repeating entries', m.repeats.length ? `${m.repeats.length} active` : 'Bills, salary and subscriptions')),
    section('Backup', null, h('p', {}, last ? `Last backed up ${showDate(today(new Date(last)))}.` : 'Not backed up yet.'),
      h('p', { class: 'muted' }, 'Your data is stored only on this device. Removing the app or clearing website data deletes it. Backup files aren’t encrypted, so keep them somewhere private.'),
      h('div', { class: 'row' }, button('Export backup', exportBackup, 'primary'), button('Import backup', () => file.click()), store.canUndo && button('Undo last import', async () => { if (await ask('Undo the last import?', 'This goes back to the data from before the import. Entries added since then are lost.', 'Undo import')) undo(); }), file)),
    store.hasDamaged && section('Unreadable data', null, h('p', { class: 'muted' }, 'Some saved data couldn’t be read, so it was set aside. Save a copy in case it can be recovered. Erase all data also deletes it.'), button('Save copy', exportDamaged)),
    section('Use on another device', null, h('ol', { class: 'notes' }, h('li', {}, 'Set up your cards and accounts on one device only.'), h('li', {}, 'Export a backup and import it on the other device.'), h('li', {}, 'To combine new entries later, export from one and choose Merge on the other.'))),
    section('Card rules', null, m.cards.length ? h('ul', { class: 'list' }, m.cards.map((c) => h('li', { class: 'item' }, h('strong', { class: 'grow' }, c.name), button('Edit', () => openCard(c), 'small')))) : h('p', { class: 'muted' }, 'Add a card to edit its rules.')),
    section('Erase', null, h('p', { class: 'muted' }, 'Deletes everything on this device, including the undo copy. Backup files you’ve saved aren’t affected.'),
      button('Erase all data', async () => { if (await ask('Erase all data?', 'This can’t be undone. Export a backup first if you might need this data.', 'Erase everything') && attempt(() => store.erase())) toast('All data erased'); }, 'danger')),
  ];
}
export const exportDamaged = () => saveFile(store.damagedText(), 'miles-damaged-data.txt');
