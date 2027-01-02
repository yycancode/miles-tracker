import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withApp } from './browser.js';

/** Runs code with the app's own store and forms, starting from a few made-up accounts. */
const SETUP = `const { store, model, addDueEntries } = await import('/js/model.js'); const { openTxn } = await import('/js/views/txn-form.js'); const day = model().today;
  const entry = (x) => ({ id: crypto.randomUUID(), type: 'expense', date: day, amountCents: 1000, createdAt: Date.now(), accountId: 'bank', category: 'dining', method: 'tap', foreign: false, milesMode: 'auto', ...x });
  const balance = (id) => model().accounts.find((a) => a.id === id).balance; const last = () => store.state.txns.filter((t) => !t.deleted).at(-1);
  const save = async () => { const d = top(); d.querySelector('[type=submit]').click(); await tick(); if (d.open) throw Error(d.querySelector('.error').textContent); };`;
const fresh = `store.erase(); for (const [id, kind] of [['bank', 'bank'], ['other', 'bank'], ['gone', 'bank'], ['ben', 'person']]) store.put('accounts', { id, name: id, kind, openingCents: 0 });`;

test('editing around deleted accounts, repeats, loans and other tabs keeps amounts right', { timeout: 60000 }, () => withApp(async (app) => {
  const it = (code) => app.run(`${SETUP} ${fresh} ${code}`);
  for (const t of [{ type: 'transfer', toId: 'gone' }, { type: 'transfer', accountId: 'gone', toId: 'bank' }, { type: 'income', accountId: 'gone', category: 'salary' }, { accountId: 'gone' }]) {
    const [was, now] = await it(`store.put('txns', entry(${JSON.stringify(t)})); store.remove('accounts', 'gone'); const was = last(); openTxn(was); set('Note', 'changed'); await save(); return [was, last()];`);
    assert.deepEqual([now.note, now.type, now.accountId, now.toId], ['changed', was.type, was.accountId, was.toId]);
  }

  const split = (to) => it(`store.put('repeats', { id: 'r', every: 'month', start: day, template: { type: 'expense', amountCents: 3000, accountId: 'bank', category: 'dining', method: 'tap', foreign: false, milesMode: 'auto', split: ${to.split || `{ mode: 'equal', mine: 1, people: [{ id: 'ben', cents: 1500, weight: 1 }] }`} } });
    location.hash = 'repeats'; await tick(); btn('Edit').click(); set('Amount', '${to.amount}'); top().querySelector('[type=submit]').click(); await tick(); const d = document.querySelector('dialog[open]'); const error = d?.querySelector('.error').textContent; if (d) btn('Cancel').click(); return [store.state.repeats[0].template.split.people[0].cents, error];`);
  assert.equal((await split({ amount: '40' }))[0], 2000);
  assert.equal((await split({ amount: '10' }))[0], 500);
  assert.match((await split({ amount: '10', split: `{ mode: 'exact', people: [{ id: 'ben', cents: 1500 }] }` }))[1], /Friends’ shares/);

  assert.equal(await it(`store.remove('accounts', 'ben'); openTxn(null, { type: 'expense', amountCents: 10000, accountId: 'bank', category: 'dining', split: { mode: 'equal', mine: 1, people: [{ id: 'ben', cents: 5000, weight: 1 }] } }); await save(); return last().split ?? null;`), null);
  assert.equal(await it(`store.put('txns', entry({ split: { mode: 'equal', mine: 1, people: [{ id: 'ben', cents: 500, weight: 1 }] } })); store.remove('accounts', 'ben'); openTxn(last()); top().querySelector('.split-button').click(); await tick(); btn('Done').click(); await tick(); await save(); return last().split.people[0].cents;`), 500);

  const account = `const { openAccount } = await import('/js/views/accounts.js');`;
  assert.deepEqual(await it(`${account} store.put('txns', entry({ amountCents: 50000 })); openAccount(model().accounts.find((a) => a.id === 'bank')); set('Type', 'loan'); await save(); return [balance('bank'), store.state.txns.length];`), [-50000, 1]);
  assert.equal(await it(`${account} openAccount(model().accounts.find((a) => a.id === 'bank')); store.put('txns', entry({ amountCents: 3000 })); set('Current Balance', '120'); await save(); return balance('bank');`), 12000);
  assert.equal(await it(`${account} openAccount(model().accounts.find((a) => a.id === 'bank')); store.put('txns', entry({ amountCents: 3000 })); set('Name', 'renamed'); await save(); return balance('bank');`), -3000);

  // Another tab adds an entry while the import choices are open.
  const file = join(app.downloads, 'import.json');
  writeFileSync(file, await it(`const { serialize } = await import('/js/backup.js'); store.put('txns', entry({ id: 'from-file' })); const saved = serialize(store.state); store.remove('txns', 'from-file'); store.erase(); store.put('txns', entry({ id: 'here' })); return saved;`));
  await app.go('more'); await app.chooseFile(file); await app.until('the import choices', () => app.run(`return !!document.querySelector('dialog[open]')`));
  assert.deepEqual(await app.run(`${SETUP} const s = JSON.parse(localStorage['mmt.data']); s.txns.push(entry({ id: 'other-tab', updatedAt: Date.now() })); localStorage['mmt.data'] = JSON.stringify(s); btn('Merge').click(); await tick(); return store.state.txns.map((t) => t.id).sort();`), ['from-file', 'here', 'other-tab']);
  assert.deepEqual(app.errors, []);
}));
