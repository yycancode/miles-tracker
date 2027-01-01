import { h, button, select, moneyInput, radios, section, sheet, field, attempt, toast, empty } from '../ui.js';
import { model, store } from '../model.js';
import { ACCOUNT_KINDS, METHODS } from '../presets.js';
import { FIELDS, parseTable, findColumns, withColumn, dateOrder, readEntries, toCsv, entryRows } from '../domain/csv.js';
import { groupNames, matchAll, buildImport } from '../domain/import.js';
import { readXlsx } from '../xlsx.js';
import { money, count, parseCents, centsInput } from '../domain/money.js';
import { monthOf, showDate, showMonth, today } from '../domain/dates.js';
import { flow } from '../domain/ledger.js';
import { openCard } from './cards.js';
import { saveFile, undoImport } from './settings.js';
import { period } from './shared.js';

const MAX_FILE = 30e6;
const SHOWN = 100;
/** The file being imported and the choices made so far. Kept while you look at other screens, and never saved. */
let job = null;

async function readFile(file) {
  if (file.size > MAX_FILE) throw new Error('This file is too large. Export a shorter period, then try again.');
  const buffer = await file.arrayBuffer(); const head = new Uint8Array(buffer.slice(0, 4)); const starts = (...b) => b.every((x, i) => head[i] === x);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new Error('This is an older Excel file. Open it, save it as CSV or .xlsx, then choose that file.');
  let sheets; let since1904 = false;
  if (starts(0x50, 0x4b)) ({ sheets, since1904 } = await readXlsx(buffer));
  else {
    let text;
    if (starts(0xff, 0xfe) || starts(0xfe, 0xff)) text = new TextDecoder(head[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(buffer);
    else try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { text = new TextDecoder('windows-1252').decode(buffer); }
    if (/^\s*</.test(text) || text.includes('\0')) throw new Error('This file can’t be read. Save it as CSV or .xlsx, then choose that file.');
    sheets = [parseTable(text)];
  }
  // The sheet with the most headings we know is the one with the entries.
  const best = sheets.filter((t) => t.length > 1).map((table) => ({ table, cols: findColumns(table) })).sort((a, b) => b.cols.found - a.cols.found)[0];
  if (!best) throw new Error('There are no entries in this file.');
  if (since1904) for (const r of best.table) { const d = r[best.cols.date]; if (/^\d{4,5}(\.\d+)?$/.test(d)) r[best.cols.date] = String(Number(d) + 1462); }
  return { name: file.name, ...best, order: null, picked: { accounts: {}, categories: {}, fresh: {} }, includeDuplicates: false, bad: new Set() };
}

const picker = (text, redraw, cls) => {
  const file = h('input', { type: 'file', accept: '.csv,.tsv,.txt,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', hidden: true, onchange: async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    try { job = await readFile(f); redraw(); window.scrollTo(0, 0); } catch (e) { toast(e.message); }
  } });
  return [button(text, () => file.click(), cls), file];
};
const entries = (n) => `${count(n)} ${n === 1 ? 'entry' : 'entries'}`;

export function importPage(redraw) {
  const page = (...body) => ({ title: 'Import entries', back: 'more', body });
  if (!job) return page(h('div', { class: 'panel' }, h('h2', {}, 'Bring in your past spending'),
    h('p', {}, 'Choose a file exported from Money Manager, or any CSV or Excel file with one entry on each row. It’s read on this device and isn’t uploaded.'),
    h('ul', { class: 'notes' }, h('li', {}, 'Imported entries count in Transactions, Stats and budgets.'), h('li', {}, 'They don’t change your balances, card bills or miles.'), h('li', {}, 'Nothing is saved until you’ve checked it.')),
    h('div', { class: 'row' }, picker('Choose file', redraw, 'primary'))),
  h('p', { class: 'hint inset' }, 'Add your cards and accounts first, so old entries can be matched to them. Export a backup too, in case you want to go back.'));

  const { table, cols } = job; const mine = job;
  const again = h('div', { class: 'between file' }, h('strong', { class: 'grow' }, job.name), picker('Change file', redraw, 'small'));
  const headings = [[-1, 'Not in this file'], ...Array.from({ length: Math.max(...table.slice(cols.row, cols.row + 20).map((r) => r.length)) }, (_, i) => [i, String(table[cols.row][i] || '').trim().slice(0, 40) || `Column ${i + 1}`])];
  const missing = ['date', 'account', 'amount'].filter((k) => cols[k] < 0);
  const columns = h('details', { open: missing.length > 0 || job.columnsOpen, ontoggle: (e) => { mine.columnsOpen = e.target.open; } }, h('summary', {}, 'Columns'), h('div', { class: 'form-group' }, FIELDS.map(([k, name]) =>
    row(name, null, select(headings, cols[k], { 'data-key': `col-${k}`, onchange: (e) => { job.cols = withColumn(cols, table, k, Number(e.target.value)); job.order = null; redraw(); } })))));
  if (missing.length) return page(again, h('p', { role: 'alert' }, `Choose which column has the ${missing.map((k) => FIELDS.find(([f]) => f === k)[1].toLowerCase()).join(', the ')}.`), columns);

  const found = dateOrder(table, cols); const order = job.order || found;
  const dates = !found && section('How are dates written?', null, h('p', { class: 'muted' }, `The dates in this file, such as ${sampleDate(table, cols)}, could be read two ways.`),
    radios('order', [['dmy', 'Day first'], ['mdy', 'Month first']], job.order, (v) => { job.order = v; redraw(); }, 'segmented', 'Date order'));
  if (!order) return page(again, dates, columns);

  const m = model(); const read = job.read?.cols === cols && job.read.order === order ? job.read : (job.read = { cols, order, ...readEntries(table, cols, order) });
  if (!read.entries.length) return page(again, dates, empty('No entries in this file could be read.'), trouble(read.problems), columns);
  const names = groupNames(read.entries); const accounts = [...m.cards, ...m.accounts, ...m.closed];
  const choices = matchAll(names, { accounts, book: m.book }, job.picked);
  for (const [k, v] of Object.entries(choices.accounts)) if (v === 'new' && !Object.hasOwn(job.picked.fresh, k)) job.picked.fresh[k] = { kind: 'bank', openingCents: 0 };
  const plan = (state) => buildImport(read.entries, names, choices, state, { includeDuplicates: job.includeDuplicates });
  const out = plan(store.state); const f = flow(out.added); const days = out.added.map((t) => t.date).sort(); const moved = out.added.filter((t) => t.type === 'transfer').length;

  const accountRow = (g) => {
    const fresh = choices.accounts[g.key] === 'new' && job.picked.fresh[g.key];
    return [row(g.name, entries(g.count), select([...accounts.map((a) => [a.id, a.closed ? `${a.name} (closed)` : a.name]), ['closed', 'Closed account'], ['new', 'New account']], choices.accounts[g.key], { 'data-key': `acc-${g.key}`, onchange: (e) => { job.picked.accounts[g.key] = e.target.value; redraw(); } })),
      fresh && row(`Group for ${g.name}`, null, select(ACCOUNT_KINDS, fresh.kind, { onchange: (e) => { fresh.kind = e.target.value; } })),
      fresh && row(`Balance of ${g.name} today`, null, moneyInput({ value: centsInput(fresh.openingCents), oninput: (e) => { const v = e.target.value.trim() ? parseCents(e.target.value, { allowNegative: true }) : 0; if (v == null) mine.bad.add(g.key); else { mine.bad.delete(g.key); fresh.openingCents = v; } } }))];
  };
  const categoryRow = ([id, g]) => row(g.name, `${entries(g.count)}${g.subs.size ? `, ${g.subs.size} ${g.subs.size === 1 ? 'subcategory' : 'subcategories'}` : ''}`,
    select([['new', 'Add as new'], ...m.book.top(g.kind, true).flatMap((c) => [c, ...m.book.children(c.id, true)]).map((c) => [c.id, m.book.fullName(c.id)])], choices.categories[id], { 'data-key': `cat-${id}`, onchange: (e) => { job.picked.categories[id] = e.target.value; redraw(); } }));
  const categories = (kind, title) => { const list = [...names.categories].filter(([, g]) => g.kind === kind); return list.length > 0 && section(title, null, h('div', { class: 'form-group' }, list.map(categoryRow))); };

  const save = () => {
    const bad = Object.entries(choices.accounts).find(([k, v]) => v === 'new' && job.bad.has(k));
    if (bad) { toast(`Enter a balance for ${names.accounts.get(bad[0]).name}, such as 2500.00.`); return; }
    // Another tab may have saved something since this was worked out.
    let n = 0; if (!attempt(() => { store.refresh(); const last = plan(store.state); n = last.added.length; store.replaceAll(last.state); })) return;
    job = null; period.month = monthOf(days.at(-1)); location.hash = 'transactions';
    toast(`${entries(n)} imported`, { label: 'Undo', run: undoImport });
  };
  return page(again, dates,
    section('Accounts', null, h('p', { class: 'muted' }, 'Choose what each one is here. A closed account only shows its name on old entries.'), h('div', { class: 'form-group' }, [...names.accounts.values()].map(accountRow)),
      h('p', { class: 'hint' }, 'Is one of these a credit card you haven’t added yet?'), button('Add card', () => openCard(), 'small')),
    categories('expense', 'Expense categories'), categories('income', 'Income categories'),
    section('Check before importing', null, h('dl', { class: 'form-group facts' }, [['New entries', count(out.added.length)], days.length && ['Dates', days[0] === days.at(-1) ? showDate(days[0]) : `${showDate(days[0])} to ${showDate(days.at(-1))}`], ['Income', money(f.income)], ['Expenses', money(f.spent)], moved && ['Transfers', count(moved)], out.already && ['Already imported, skipped', count(out.already)]].filter(Boolean).map(([k, v]) => h('div', { class: 'line' }, h('dt', {}, k), h('dd', { class: 'num' }, v))))),
    out.duplicates.length > 0 && h('div', { class: 'form-group' }, h('label', { class: 'switch' }, h('span', {}, 'Include possible duplicates', h('small', {}, `${entries(out.duplicates.length)} with the same date, amount and account as one already here`)), h('input', { type: 'checkbox', checked: job.includeDuplicates, 'data-key': 'dupes', onchange: (e) => { job.includeDuplicates = e.target.checked; redraw(); } })),
      h('ul', { class: 'rows' }, out.duplicates.slice(0, SHOWN).map((t) => h('li', {}, h('span', {}, `${showDate(t.date)}, ${t.merchant || m.book.name(t.category)}`), h('span', { class: 'num' }, money(t.amountCents)))))),
    trouble([...read.problems, ...out.problems]), columns,
    out.added.length ? button(`Import ${entries(out.added.length)}`, save, 'primary wide') : h('p', { class: 'muted' }, 'There’s nothing new to import.'));
}
/** One choice in a group: a name with a detail under it, and its control. */
function row(name, detail, control) {
  control.id ||= `i${name.replace(/\W+/g, '-')}-${Math.random().toString(36).slice(2, 7)}`;
  return h('div', { class: 'line match' }, h('label', { for: control.id }, name, detail && h('small', {}, detail)), control);
}
const sampleDate = (table, cols) => String(table.slice(cols.row + 1).map((r) => r[cols.date]).find((x) => /^\s*\d{1,2}[/.-]\d{1,2}[/.-]\d/.test(x || '')) || '').trim().split(/[ T]/)[0];
const trouble = (list) => list.length > 0 && h('details', {}, h('summary', {}, `${count(list.length)} ${list.length === 1 ? 'row needs' : 'rows need'} attention`), h('p', { class: 'hint' }, 'These won’t be imported. Fix them in the file and import it again, or add them by hand.'),
  h('ul', { class: 'form-group rows' }, list.slice(0, SHOWN).map((p) => h('li', {}, h('span', {}, `Row ${p.row}: ${p.why}.`, p.text && h('small', {}, p.text))))), list.length > SHOWN && h('p', { class: 'hint' }, `And ${count(list.length - SHOWN)} more.`));

/** Saves entries as a CSV file for a spreadsheet. */
export function openExport() {
  const m = model();
  if (!m.txns.length) { toast('There are no entries to export yet.'); return; }
  const months = [...new Set(m.txns.map((t) => monthOf(t.date)))].sort().reverse(); const years = [...new Set(months.map((x) => x.slice(0, 4)))];
  const which = select([['', 'Everything'], ...years.map((y) => [y, y]), ...months.map((x) => [x, showMonth(x)])], '');
  const s = sheet({ title: 'Export entries', body: [field('Which entries', which, 'Makes a CSV file that opens in Numbers, Excel and Google Sheets.'),
    h('p', { class: 'hint inset' }, 'This has entries only, and isn’t encrypted. To keep everything or move to another device, use Export backup.'),
    button('Export', async () => {
      const list = m.txns.filter((t) => t.date.startsWith(which.value));
      const text = toCsv(entryRows(list, m, (id) => METHODS.find((x) => x.id === id)?.name || ''));
      if (await saveFile(text, `miles-entries-${which.value || today()}.csv`, 'text/csv')) { s.close(); toast(`${entries(list.length)} exported`); }
    }, 'primary wide')] });
}
