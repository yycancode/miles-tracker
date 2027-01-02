import { h, button, select, input, moneyInput, radios, section, sheet, field, attempt, toast, warn, empty, usingKeys } from '../ui.js';
import { model, store } from '../model.js';
import { ACCOUNT_KINDS, GROUPS, METHODS, PRESETS, presetRules } from '../presets.js';
import { FIELDS, parseTable, findColumns, withColumn, dateOrder, readEntries, toCsv, entryRows } from '../domain/csv.js';
import { groupNames, matchAll, buildImport, guessPreset } from '../domain/import.js';
import { readXlsx } from '../xlsx.js';
import { money, count, parseCents, centsInput } from '../domain/money.js';
import { monthOf, showDate, showMonth, today } from '../domain/dates.js';
import { flow } from '../domain/ledger.js';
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
  return { name: file.name, ...best, order: null, picked: { accounts: {}, categories: {}, fresh: {} }, includeDuplicates: false, bad: new Map() };
}

const picker = (text, redraw, cls) => {
  const file = h('input', { type: 'file', accept: '.csv,.tsv,.txt,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', hidden: true, onchange: async () => {
    const f = file.files[0]; file.value = ''; if (!f) return;
    try { job = await readFile(f); redraw(); window.scrollTo(0, 0); } catch (e) { warn(e.message); }
  } });
  return [button(text, () => file.click(), cls), file];
};
const entries = (n) => `${count(n)} ${n === 1 ? 'entry' : 'entries'}`;

export function importPage(redraw) {
  const page = (...body) => ({ title: 'Import Entries', back: 'more', body });
  if (!job) return page(h('div', { class: 'panel' }, h('h2', {}, 'Bring In Your Past Spending'),
    h('p', {}, 'Choose a file exported from Money Manager, or any CSV or Excel file with one entry on each row. It’s read on this device and isn’t uploaded.'),
    h(
      'ul',
      { class: 'notes' },
      h('li', {}, 'Imported entries count in Transactions, Stats and budgets.'),
      h('li', {}, 'They don’t change your balances, card bills or miles.'),
      h('li', {}, 'Nothing is saved until you’ve checked it.')
    ),
    h('div', { class: 'row' }, picker('Choose File', redraw, 'primary'))),
  h('p', { class: 'hint inset' }, 'Your accounts, cards and categories are made from the file. Export a backup first, in case you want to go back.'));

  const { table, cols } = job; const mine = job;
  const again = h('div', { class: 'between file' }, h('strong', { class: 'grow' }, job.name), picker('Change File', redraw, 'small'));
  const headings = [
    [-1, 'Not in This File'],
    ...Array.from(
      { length: Math.max(...table.slice(cols.row, cols.row + 20).map((r) => r.length)) },
      (_, i) => [i, String(table[cols.row][i] || '').trim().slice(0, 40) || `Column ${i + 1}`]
    )
  ];
  const missing = ['date', 'account', 'amount'].filter((k) => cols[k] < 0);
  const columns = h('details', {
    open: missing.length > 0 || job.columnsOpen,
    ontoggle: (e) => { mine.columnsOpen = e.target.open; }
  }, h('summary', {}, 'Columns'), h('div', { class: 'form-group' }, FIELDS.map(([k, name]) =>
    row(name, null, select(headings, cols[k], { 'data-key': `col-${k}`, onchange: (e) => { job.cols = withColumn(cols, table, k, Number(e.target.value)); job.order = null; redraw(); } })))));
  if (missing.length) return page(again, h('p', { role: 'alert' }, `Choose which column has the ${missing.map((k) => FIELDS.find(([f]) => f === k)[1].toLowerCase()).join(', the ')}.`), columns);

  const found = dateOrder(table, cols); const order = job.order || found;
  const dates = !found && section('How are dates written?', null, h('p', { class: 'muted' }, `The dates in this file, such as ${sampleDate(table, cols)}, could be read two ways.`),
    radios('order', [['dmy', 'Day First'], ['mdy', 'Month First']], job.order, (v) => { job.order = v; redraw(); }, 'segmented', 'Date order'));
  if (!order) return page(again, dates, columns);

  const m = model(); const read = job.read?.cols === cols && job.read.order === order ? job.read : (job.read = { cols, order, ...readEntries(table, cols, order) });
  if (!read.entries.length) return page(again, dates, empty('No entries in this file could be read.'), trouble(read.problems), columns);
  const names = groupNames(read.entries); const accounts = [...m.cards, ...m.accounts, ...m.debits, ...m.closed];
  const match = () => matchAll(names, { accounts, book: m.book }, mine.picked); const choices = match();
  const plan = (state) => buildImport(read.entries, names, match(), state, { includeDuplicates: mine.includeDuplicates, today: m.today });
  const out = plan(store.state); const f = flow(out.added); const days = out.added.map((t) => t.date).sort(); const moved = out.added.filter((t) => t.type === 'transfer').length;

  const kinds = [...ACCOUNT_KINDS.map(([k, , one]) => [`new:${k}`, `New ${one}`]), ['new:card', 'New Credit Card']];
  const accountRow = (g) => {
    const isNew = choices.accounts[g.key] === 'new'; const f = choices.fresh[g.key];
    /** Remembers a detail of a new account. Typing doesn't redraw, so the keyboard stays open. */
    const keep = (patch, draw) => { mine.picked.fresh[g.key] = { ...match().fresh[g.key], ...patch }; if (draw) redraw(); };
    const amount = (text, key, sign = 1) => row(text, g.name, moneyInput({ value: f[key] ? centsInput(sign * f[key]) : '', 'data-key': `amount-${g.key}`, oninput: (e) => {
      const v = e.target.value.trim() ? parseCents(e.target.value, { allowNegative: true }) : 0;
      if (v == null) mine.bad.set(g.key, `Enter an amount for ${g.name}, such as 2500.00.`); else { mine.bad.delete(g.key); keep({ [key]: sign * v }); } } }));
    const day = (text, key, value) => row(
      text,
      g.name,
      input({
        inputmode: 'numeric',
        maxlength: 2,
        value: value ?? '',
        'data-key': `${key}-${g.key}`,
        oninput: (e) => keep({ [key]: e.target.value.trim() })
      })
    );
    // Some cards earn a bonus only on what you've chosen with the bank.
    const bonus = () => { const n = presetRules(f.presetId || guessPreset(g.name)).choose || 0; const now = f.groups || []; return Array.from({ length: n }, (_, i) => row(
      n > 1 ? `Bonus Category ${i + 1}` : 'Bonus Category',
      g.name,
      select(
        [['', 'Choose'], ...Object.entries(GROUPS).map(([id, [name]]) => [id, name])],
        now[i] || '',
        {
          'data-key': `bonus${i}-${g.key}`,
          onchange: (e) => {
            const groups = Array.from({ length: n }, (_, j) => (j === i ? e.target.value : match().fresh[g.key].groups?.[j] || ''));
            keep({ groups });
          }
        }
      ))); };
    const details = !isNew ? [] : f.kind === 'card' ? [row(
      'Card Type',
      g.name,
      select(
        PRESETS.map((x) => [x.id, x.name]),
        f.presetId || guessPreset(g.name),
        { onchange: (e) => keep({ presetId: e.target.value, groups: [] }, true) }
      )
    ), bonus(),
      day('Statement Day', 'statementDay', f.statementDay), day('Due, Days After Statement', 'dueValue', f.dueValue ?? 25), amount('Owed Today', 'openingOwedCents')]
      : f.kind === 'debit' ? [row('Bank Account It Uses', g.name, select([['', 'Link Later'], ...choices.banks], f.bankId || '', { onchange: (e) => keep({ bankId: e.target.value || null }) }))]
        : [f.kind === 'loan' ? amount('Owed Today', 'openingCents', -1) : amount('Balance Today', 'openingCents')];
    return h('div', { class: 'match-group' }, row(g.name, entries(g.count), select([
      ...kinds,
      ...accounts.map((a) => [a.id, a.closed ? `${a.name} (Closed)` : a.name]),
      ['closed', 'Closed Account']
    ], isNew ? `new:${f.kind}` : choices.accounts[g.key], { 'data-key': `acc-${g.key}`, onchange: (e) => {
      const { value } = e.target; const kind = value.startsWith('new:') && value.slice(4); const v = kind ? 'new' : value;
      mine.picked.accounts[g.key] = v; mine.bad.delete(g.key); if (kind) keep({ kind }, true); else redraw(); } })), details);
  };
  const categoryRow = ([id, g]) => row(g.name, `${entries(g.count)}${g.subs.size ? `, ${g.subs.size} ${g.subs.size === 1 ? 'subcategory' : 'subcategories'}` : ''}`,
    select(
      [
        ['new', 'Add as New'],
        ...m.book.top(g.kind, true).flatMap((c) => [c, ...m.book.children(c.id, true)]).map((c) => [c.id, m.book.fullName(c.id)])
      ],
      choices.categories[id],
      { 'data-key': `cat-${id}`, onchange: (e) => { job.picked.categories[id] = e.target.value; redraw(); } }
    ));
  const categories = (kind, title) => {
    const list = [...names.categories].filter(([, g]) => g.kind === kind);
    return list.length > 0 && section(title, null, h('div', { class: 'form-group' }, list.map(categoryRow)));
  };

  const save = () => {
    const now = match(); const whole = (v, max) => /^\d+$/.test(v) && +v >= 1 && +v <= max;
    /** Says what's missing and goes to the box that needs it. */
    const fix = (problem, key) => {
      warn(problem);
      const el = document.querySelector(`[data-key="${CSS.escape(key)}"]`);
      el?.setAttribute('aria-invalid', 'true');
      el?.scrollIntoView({ block: 'center' });
      if (el?.localName !== 'select' || usingKeys()) el?.focus({ preventScroll: true });
    };
    for (const [k, v] of Object.entries(now.accounts)) {
      if (v !== 'new') continue;
      const f = now.fresh[k]; const { name } = names.accounts.get(k);
      if (mine.bad.get(k)) { fix(mine.bad.get(k), `amount-${k}`); return; }
      if (f.kind === 'card') {
        const n = presetRules(f.presetId || guessPreset(name)).choose || 0; const groups = (f.groups || []).filter(Boolean);
        if (n && !groups.length) { fix(`Choose the bonus category for ${name}.`, `bonus0-${k}`); return; }
        if (new Set(groups).size < groups.length) { fix(`Choose two different bonus categories for ${name}.`, `bonus1-${k}`); return; }
        if (!whole(String(f.statementDay ?? ''), 31)) { fix(`Enter the statement day for ${name}, from 1 to 31.`, `statementDay-${k}`); return; }
        if (!whole(String(f.dueValue ?? 25), 60)) { fix(`Enter how many days after the statement ${name} is due.`, `dueValue-${k}`); return; }
      }
      if (f.kind === 'card') mine.picked.fresh[k] = { ...f, statementDay: Number(f.statementDay), dueValue: Number(f.dueValue ?? 25) };
    }
    // Another tab may have saved something since this was worked out.
    let n = 0; if (!attempt(() => { store.refresh(); const last = plan(store.state); n = last.added.length; store.replaceAll(last.state); })) return;
    job = null; period.month = monthOf(days.at(-1)); location.hash = 'transactions';
    toast(`${entries(n)} imported`, { label: 'Undo', run: undoImport });
  };
  return page(again, dates,
    section(
      'Accounts',
      null,
      h(
        'p',
        { class: 'muted' },
        'Each one is added as new, with a type guessed from its name. Change any that are wrong. A closed account only keeps its name on old entries.'
      ),
      h('div', { class: 'form-group' }, [...names.accounts.values()].map(accountRow))
    ),
    categories('expense', 'Expense Categories'), categories('income', 'Income Categories'),
    section(
      'Check Before Importing',
      null,
      h(
        'dl',
        { class: 'form-group facts' },
        [
          ['New Entries', count(out.added.length)],
          days.length && ['Dates', days[0] === days.at(-1) ? showDate(days[0]) : `${showDate(days[0])} to ${showDate(days.at(-1))}`],
          ['Income', money(f.income)],
          ['Expenses', money(f.spent)],
          moved && ['Transfers', count(moved)],
          out.already && ['Already Imported, Skipped', count(out.already)]
        ].filter(Boolean).map(([k, v]) => h('div', { class: 'line' }, h('dt', {}, k), h('dd', { class: 'num' }, v)))
      )
    ),
    out.duplicates.length > 0 && h('div', { class: 'form-group' }, h(
      'label',
      { class: 'switch' },
      h(
        'span',
        {},
        'Include Possible Duplicates',
        h('small', {}, `${entries(out.duplicates.length)} with the same date, amount and account as one already here`)
      ),
      h(
        'input',
        {
          type: 'checkbox',
          checked: job.includeDuplicates,
          'data-key': 'dupes',
          onchange: (e) => { job.includeDuplicates = e.target.checked; redraw(); }
        }
      )
    ),
      h(
        'ul',
        { class: 'rows' },
        out.duplicates.slice(0, SHOWN).map((t) => h(
          'li',
          {},
          h('span', {}, `${showDate(t.date)}, ${t.merchant || m.book.name(t.category)}`),
          h('span', { class: 'num' }, money(t.amountCents))
        ))
      )),
    trouble([...read.problems, ...out.problems]), columns,
    out.added.length ? button(
      `Import ${count(out.added.length)} ${out.added.length === 1 ? 'Entry' : 'Entries'}`,
      save,
      'primary wide'
    ) : h('p', { class: 'muted' }, 'There’s nothing new to import.'));
}
/** One choice in a group: a name with a detail under it, and its control. */
function row(name, detail, control) {
  control.id ||= `i${name.replace(/\W+/g, '-')}-${Math.random().toString(36).slice(2, 7)}`;
  return h('div', { class: 'line match' }, h('label', { for: control.id }, name, detail && h('small', {}, detail)), control);
}
const sampleDate = (table, cols) => String(table.slice(cols.row + 1).map((r) => r[cols.date]).find((x) => /^\s*\d{1,2}[/.-]\d{1,2}[/.-]\d/.test(x || '')) || '').trim().split(/[ T]/)[0];
const trouble = (list) => list.length > 0 && h('details', {}, h('summary', {}, `${count(list.length)} ${list.length === 1 ? 'row needs' : 'rows need'} attention`), h(
  'p',
  { class: 'hint' },
  'These won’t be imported. Fix them in the file and import it again, or add them by hand.'
),
  h(
    'ul',
    { class: 'form-group rows' },
    list.slice(0, SHOWN).map((p) => h('li', {}, h('span', {}, `Row ${p.row}: ${p.why}.`, p.text && h('small', {}, p.text))))
  ), list.length > SHOWN && h('p', { class: 'hint' }, `And ${count(list.length - SHOWN)} more.`));

/** Saves entries as a CSV file for a spreadsheet. */
export function openExport() {
  const m = model();
  if (!m.txns.length) { toast('There are no entries to export yet.'); return; }
  const months = [...new Set(m.txns.map((t) => monthOf(t.date)))].sort().reverse(); const years = [...new Set(months.map((x) => x.slice(0, 4)))];
  const which = select([['', 'Everything'], ...years.map((y) => [y, y]), ...months.map((x) => [x, showMonth(x)])], '');
  const s = sheet({ title: 'Export Entries', body: [field('Which Entries', which, 'Makes a CSV file that opens in Numbers, Excel and Google Sheets.'),
    h('p', { class: 'hint inset' }, 'This has entries only, and isn’t encrypted. To keep everything or move to another device, use Export Backup.'),
    button('Export', async () => {
      const list = m.txns.filter((t) => t.date.startsWith(which.value));
      const text = toCsv(entryRows(list, m, (id) => METHODS.find((x) => x.id === id)?.name || ''));
      if (await saveFile(text, `miles-entries-${which.value || today()}.csv`, 'text/csv')) { s.close(); toast(`${entries(list.length)} exported`); }
    }, 'primary wide')] });
}
