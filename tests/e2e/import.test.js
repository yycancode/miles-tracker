import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { withApp, addAccountsAndCards, addExpense } from './browser.js';

/** Packs text files into a zip, enough for a small made-up Excel file. */
function zip(files) {
  const local = []; const central = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name); const raw = Buffer.from(text); const data = deflateRawSync(raw);
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
    const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(raw.length, 24); dir.writeUInt16LE(n.length, 28); dir.writeUInt32LE(at, 42);
    local.push(head, n, data); central.push(dir, n); at += 30 + n.length + data.length;
  }
  const c = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(c.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...local, c, end]);
}
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
/** Text goes in the shared list, and numbers stay numbers, as Excel does. The first sheet is only a cover. */
function xlsx(rows) {
  const strings = []; const cell = (v, r, c) => { const ref = `${String.fromCharCode(65 + c)}${r + 1}`; if (v === '') return ''; if (typeof v === 'number') return `<c r="${ref}" s="1"><v>${v}</v></c>`; strings.push(v.replaceAll('&', '&amp;').replaceAll('<', '&lt;')); return `<c r="${ref}" t="s"><v>${strings.length - 1}</v></c>`; };
  const sheet = `<worksheet ${NS}><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i, c)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  return zip({ 'xl/workbook.xml': `<workbook ${NS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Cover" sheetId="1" r:id="rId1"/><sheet name="Data" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<worksheet ${NS}><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Made-up data</t></is></c></row><row r="2"><c r="A2"><v>1</v></c></row></sheetData></worksheet>`,
    'xl/worksheets/sheet2.xml': sheet, 'xl/sharedStrings.xml': `<sst ${NS}>${strings.map((x) => `<si><t>${x}</t></si>`).join('')}</sst>` });
}
const HEAD = ['Date', 'Account', 'Category', 'Subcategory', 'Note', 'SGD', 'Income/Expense', 'Description', 'Amount', 'Currency', 'Account'];
const choose = async (app, name, data) => { const path = join(app.downloads, '..', name); writeFileSync(path, data); await app.chooseFile(path); await app.sleep(150); };
const totals = (app) => app.run(`const { model } = await import('/js/model.js'); const m = model(); return JSON.stringify([m.accounts.map((a) => a.balance), m.cards.map((c) => [c.owed, c.miles, c.caps, c.statements])])`);

test('a Money Manager Excel file imports as history, can be undone, and leaves balances alone', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '20', { merchant: 'Typed' });
  const before = await totals(app);
  await app.go('import');
  await choose(app, 'mm.xlsx', xlsx([HEAD,
    [46010.5, 'UOB Preferred Visa', '🍜 Food', 'Hawker & kopi', 'Chicken <rice>', 6.4, 'Exp.', 'with chilli', 6.4, 'SGD', 6.4],
    [46009, 'Cash', '🎣 Fishing', '', 'Bait', 12.3, 'Exp.', '', 12.3, 'SGD', 12.3],
    [46008, 'Old Bank', 'Salary', '', 'Pay', 5200, 'Income', '', 5200, 'SGD', 5200],
    [46007, 'Old Bank', 'UOB Preferred Visa', '', '', 300, 'Transfer-Out', '', 300, 'SGD', 300],
    [46006, 'Cash', 'Food', '', 'Broken', 'n/a', 'Exp.', '', '', 'SGD', '']]));
  await app.run(`set(document.querySelector('[data-key="acc-old bank"]'), 'closed'); await tick();`);
  const page = await app.run('return text()');
  assert.match(page, /New Entries\s+4/); assert.match(page, /Income\s+S\$5,200\.00/); assert.match(page, /Expenses\s+S\$18\.70/); assert.match(page, /1 row needs attention/);
  for (const [w, hgt] of [[390, 844], [320, 640], [820, 1180]]) { await app.size(w, hgt); await app.sleep(50); assert.ok(await app.overflow() <= 0, `${w} wide`); await app.shot(`import-${w}`); }
  await app.size(390, 844);
  await app.run(`btn('Import 4 Entries').click(); await tick(); await tick();`);
  assert.equal(await totals(app), before);
  assert.match(await app.run('return text()'), /Chicken <rice>\s+Hawker & kopi, UOB Preferred Visa\s+S\$6\.40/);
  // Opening one says what it is, and saving keeps it that way.
  await app.run(`[...document.querySelectorAll('.entry')].find((x) => x.textContent.includes('Chicken')).click(); await tick(); if (!top().textContent.includes('Imported history')) throw Error('no note'); set('Merchant', 'Chicken'); btn('Save').click(); await tick();`);
  assert.equal(await app.run(`return JSON.parse(localStorage['mmt.data']).txns.find((t) => t.merchant === 'Chicken').history`), true);
  assert.equal(await totals(app), before);
  // A closed account isn't offered for new entries, or counted.
  assert.doesNotMatch(await app.go('accounts'), /Old Bank/); assert.match(await app.run('return text()'), /Closed Accounts \(1\)/);
  // Undo, from More.
  await app.go('more'); await app.run(`btn('Undo Last Import').click(); await tick(); btn('Undo Import').click(); await tick();`);
  assert.equal(await app.run(`const d = JSON.parse(localStorage['mmt.data']); return d.txns.filter((t) => t.history).length + d.accounts.filter((a) => a.closed).length`), 0);
  assert.deepEqual(app.errors, []);
}));

test('CSV: asks about dates and columns, skips what’s already here, and exports', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.go('import');
  await choose(app, 'a.csv', 'When,Account,Category,Amount,Income/Expense,Note\n03/02/2026,Cash,Dining,5,Exp.,Tea\n04/02/2026,Cash,Dining,7,Exp.,Cake');
  assert.match(await app.run('return text()'), /Choose which column has the date/);
  await app.run(`set('Date', '0'); await tick();`);
  assert.match(await app.run('return text()'), /03\/02\/2026, could be read two ways/);
  await app.run(`document.querySelector('[name=order][value=dmy]').click(); await tick(); btn('Import 2 Entries').click(); await tick(); await tick();`);
  assert.match(await app.run('return text()'), /February 2026[\s\S]*Cake[\s\S]*Tea/);
  await app.go('import');
  await choose(app, 'a.csv', 'Date,Account,Category,Amount,Income/Expense,Note\n2026-02-03,Cash,Dining,5,Exp.,Tea\n2026-02-04,Cash,Dining,7,Exp.,Renamed cake');
  const page = await app.run('return text()');
  assert.match(page, /Already Imported, Skipped\s+1/); assert.match(page, /Include Possible Duplicates\s+1 entry/); assert.match(page, /nothing new to import/);
  await choose(app, 'old.xls', Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3])); assert.match(await app.run(`return document.getElementById('toasts').innerText`), /older Excel file/);
  await choose(app, 'bad.xlsx', Buffer.from('PK nothing useful in here')); assert.match(await app.run(`return document.getElementById('toasts').innerText`), /can’t be read/);
  // Export everything, then bring it into an empty app.
  await app.go('more'); await app.run(`btn('Export Entries').click(); await tick(); btn('Export').click();`);
  const name = await app.until('the export', () => readdirSync(app.downloads).find((f) => f.endsWith('.csv') && statSync(join(app.downloads, f)).size));
  const text = readFileSync(join(app.downloads, name), 'utf8'); assert.match(text, /2026-02-04,Cash,Dining,,Cake,7,Exp\./);
  await app.go('more'); await app.run(`btn('Erase All Data').click(); await tick(); btn('Erase Everything').click(); await tick();`);
  await app.go('import'); await choose(app, 'back.csv', text);
  await app.run(`btn('Import 2 Entries').click(); await tick(); await tick();`);
  assert.match(await app.run('return text()'), /Expenses\s+S\$12\.00/);
  await app.run(`[...document.querySelectorAll('.entry')][0].click(); await tick(); btn('Save').click(); await tick(); if (document.querySelector('dialog[open]')) throw Error(top().querySelector('.error').textContent);`);
  assert.deepEqual(app.errors, []);
}));

test('accounts in a file are added as new, with credit and debit cards set up on the way', { timeout: 60000 }, () => withApp(async (app) => {
  await app.go('import');
  await choose(app, 'a.csv', 'Date,Account,Category,Amount,Income/Expense,Note\n2026-12-03,DBS Multiplier,Salary,5000,Income,Pay\n2026-12-04,DBS Debit Card,Hawker,7,Exp.,Prata\n2026-12-05,UOB Visa Signature,Hawker,9,Exp.,Satay\n2026-12-06,Citi Rewards,Hawker,8,Exp.,Laksa');
  const kinds = () => app.run(`return [...document.querySelectorAll('[data-key^=acc-]')].map((x) => x.value).sort()`);
  assert.deepEqual(await kinds(), ['new:bank', 'new:card', 'new:card', 'new:debit']);
  for (const w of [320, 390, 820]) { await app.size(w, 844); await app.sleep(50); assert.ok(await app.overflow() <= 0, `${w} wide`); await app.shot(`import-new-${w}`); }
  await app.size(390, 844);
  // Changed by hand: this one is really a bank account to us.
  await app.run(`set(document.querySelector('[data-key="acc-uob visa signature"]'), 'new:bank'); await tick(); btn('Import 4 Entries').click(); await tick();`);
  assert.match(await app.run(`return document.getElementById('toasts').innerText`), /Enter the statement day for Citi Rewards/);
  await app.run(`set(document.querySelector('[data-key="statementDay-citi rewards"]'), '20'); const b = [...document.querySelectorAll('.match')].filter((x) => x.textContent.includes('Balance Today')); set(b[0].querySelector('input'), '1000'); btn('Import 4 Entries').click(); await tick(); await tick();`);
  const accounts = await app.go('accounts');
  assert.match(accounts, /Citi Rewards/); assert.match(accounts, /Debit Cards\s+DBS Debit Card\s+From DBS Multiplier/); assert.match(accounts, /DBS Multiplier\s+S\$1,000\.00/);
  // Paying by debit card lowers the bank account.
  await addExpense(app, '12', { merchant: 'Roti', payWith: 'DBS Debit Card' });
  assert.match(await app.go('accounts'), /Total\s+S\$988\.00[^]*DBS Multiplier\s+S\$988\.00/);
  const open = (name) => app.run(`location.hash = 'accounts'; await tick(); [...document.querySelectorAll('a.item')].find((x) => x.textContent.startsWith('${name}')).click(); await tick(); return text()`);
  await app.run(`const { period } = await import('/js/views/shared.js'); period.month = null;`);
  assert.match(await open('DBS Multiplier'), /Roti\s+No Category, DBS Debit Card\s+−S\$12\.00/); assert.match(await open('DBS Debit Card'), /Spends from DBS Multiplier/);
  // An account added as the wrong type becomes a card, and its entries come with it.
  await open('UOB Visa Signature');
  await app.run(`btn('Edit').click(); await tick(); btn('Change to Credit Card').click(); await tick(); set('Statement Day', '5'); btn('Save').click(); await tick(); await tick();`);
  await app.run(`const { period } = await import('/js/views/shared.js'); period.month = '2026-12';`); await app.go('accounts');
  assert.match(await open('UOB Visa Signature'), /Total Owed[^]*Satay/);
  assert.equal(await app.run(`return JSON.parse(localStorage['mmt.data']).txns.length`), 5);
  assert.deepEqual(app.errors, []);
}));

test('importing a card with a choice of bonus asks for it, and takes you to what is missing', { timeout: 60000 }, () => withApp(async (app) => {
  await app.go('import');
  await choose(app, 'lady.csv', 'Date,Account,Category,Amount,Income/Expense,Note\n2026-12-03,Cash,Food,5,Exp.,Kopi\n2026-12-04,UOB Lady’s Card,Food,7,Exp.,Prata');
  const at = () => app.run(`await tick(); return document.activeElement.dataset.key || ''`);
  const key = (k) => `document.querySelector('[data-key^="${k}-"]:not([data-key$="-cash"])')`;
  await app.run(`btn('Import 2 Entries').click();`);
  // A dropdown is marked and shown, but only opened by the person. Giving it focus would open it on an iPhone.
  assert.match(await app.run(`return document.querySelector('[aria-invalid=true]').dataset.key`), /^bonus0-/); assert.equal(await at(), '');
  await app.run(`set(${key('bonus0')}, 'dining'); btn('Import 2 Entries').click();`); assert.match(await at(), /^statementDay-/);
  await app.run(`set(${key('statementDay')}, '9'); btn('Import 2 Entries').click(); await tick(); await tick();`);
  assert.deepEqual(await app.run(`return JSON.parse(localStorage['mmt.data']).cards.map((c) => [c.presetId, c.picks[0].groups])`), [['uob-ladys', ['dining']]]);
  assert.deepEqual(app.errors, []);
}));
