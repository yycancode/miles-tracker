// Version 3.5.2: saved entries can repeat too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards } from './browser.js';

const DATA = `const data = () => JSON.parse(localStorage['mmt.data']); const live = (k) => data()[k].filter((x) => !x.deleted); const { store, addDueEntries } = await import('/js/model.js'); const d = await import('/js/domain/dates.js'); const r = await import('/js/domain/repeats.js');`;
const edit = (app, name) => app.run(`location.hash = 'transactions'; await tick(); document.querySelector('a[href="#search"], [aria-label^=Search]')?.click(); await tick(); const { openTxn } = await import('/js/views/txn-form.js'); const { store } = await import('/js/model.js'); openTxn(store.state.txns.find((x) => x.note === '${name}' && !x.deleted)); await tick(); top().querySelector('.details-button').click(); await tick();`);
const hint = (app) => app.run(`return document.getElementById(ctl('Repeat').getAttribute('aria-describedby').split(' ')[0]).textContent`);

test('every type of saved entry can start, change and stop repeating', { timeout: 90000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.run(`${DATA} const bank = store.state.accounts.find((x) => x.kind === 'bank').id; const cash = store.state.accounts.find((x) => x.kind === 'cash').id; const card = store.state.cards[0].id; const date = d.addDays(d.today(), -100); const cat = (k) => store.state.categories.find((c) => c.kind === k && !c.parentId).id; const put = (type, more) => store.put('txns', { id: 'x-' + type, type, note: type, amountCents: 4200, date, accountId: bank, createdAt: 1, ...more });
    put('expense', { accountId: card, category: cat('expense'), method: 'tap', merchant: 'Gym' }); put('refund', { accountId: card, category: cat('expense'), method: 'tap' }); put('income', { category: cat('income') }); put('transfer', { toId: cash });
    store.put('txns', { id: 'x-bill', type: 'transfer', note: 'bill', amountCents: 900, date, accountId: bank, toId: card, statementId: card + ':' + date, createdAt: 1 });
    store.put('txns', { id: 'x-old', type: 'expense', note: 'old', amountCents: 700, date, accountId: bank, category: cat('expense'), history: true, createdAt: 1 }); await tick();`);
  for (const name of ['expense', 'refund', 'income', 'transfer', 'bill', 'old']) {
    await edit(app, name); assert.equal(await app.run(`return ctl('Repeat').value`), '');
    await app.run(`set('Repeat', 'month'); await tick();`); const next = await app.run(`${DATA} return d.showDate(r.nextRepeat({ every: 'month', start: d.addDays(d.today(), -100) }, d.today()))`);
    assert.ok((await hint(app)).includes(next), `${name}: ${await hint(app)}`); if (name === 'income') await app.shot('v352-income');
    await app.run(`btn('Save').click(); await tick();`);
    const made = await app.run(`${DATA} const rep = live('repeats').find((x) => x.from === 'x-${name}'); return [document.querySelectorAll('dialog[open]').length, live('txns').length, rep?.template.type, !!rep?.template.history, 'statementId' in (rep?.template || {}), document.querySelector('.toast span').textContent]`);
    assert.deepEqual(made.slice(0, 5), [0, 6, { bill: 'transfer', old: 'expense' }[name] || name, false, false], name); assert.ok(made[5].includes(next), made[5]);
  }
  // Nothing is added for the past, and each comes due once.
  const due = await app.run(`${DATA} const { dueEntries } = r; const reps = live('repeats'); const later = d.addDays(d.today(), 31); return [addDueEntries(), dueEntries(reps, new Set(), () => true, later).length]`); assert.deepEqual(due, [0, 6]);
  // It's shown next time. An ordinary edit leaves the repeat alone.
  await edit(app, 'income'); assert.equal(await app.run(`return ctl('Repeat').value`), 'month'); await app.shot('v352-repeating');
  await app.run(`set(top().querySelector('.amount'), '43'); btn('Save').click(); await tick();`);
  const rep = () => app.run(`${DATA} const x = live('repeats').find((y) => y.from === 'x-income'); return x ? [x.every, x.template.amountCents] : null`); assert.deepEqual(await rep(), ['month', 4200]);
  await edit(app, 'income'); await app.run(`set('Repeat', 'week'); btn('Save').click(); await tick();`); assert.deepEqual(await rep(), ['week', 4200]);
  // Cancel and Undo bring the choice back.
  await edit(app, 'income'); await app.run(`set('Repeat', ''); await tick();`); assert.match(await hint(app), /stop/); await app.run(`btn('Cancel').click(); await tick(); btn('Undo').click(); await tick(); top().querySelector('.details-button').click(); await tick();`); assert.equal(await app.run(`return ctl('Repeat').value`), '');
  await app.run(`btn('Save').click(); await tick();`); assert.equal(await rep(), null); assert.equal(await app.run(`${DATA} return live('txns').length`), 6);
  assert.match(await app.go('repeats'), /Gym/); assert.deepEqual(app.errors, []);
}));

test('an entry the app added shows its repeat, and a closed account can’t start one', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.run(`${DATA} const bank = store.state.accounts.find((x) => x.kind === 'bank').id; const cat = store.state.categories.find((c) => c.kind === 'income').id; const date = d.addDays(d.today(), -40);
    store.put('repeats', { id: 'pay', every: 'month', start: date, template: { type: 'income', note: 'auto', amountCents: 100, accountId: bank, category: cat } }); addDueEntries();
    store.put('accounts', { id: 'shut', name: 'Old Bank', kind: 'bank', openingCents: 0, closed: true }, 'txns', { id: 'c', type: 'income', note: 'closed', amountCents: 100, date, accountId: 'shut', category: cat, history: true, createdAt: 1 }); await tick();`);
  await edit(app, 'auto'); assert.equal(await app.run(`return ctl('Repeat').value`), 'month'); await app.run(`btn('Cancel').click(); await tick();`);
  await edit(app, 'closed'); await app.run(`set('Repeat', 'month'); btn('Save').click(); await tick();`);
  assert.deepEqual(await app.run(`${DATA} const box = ctl('Repeat'); return [live('repeats').length, box.getAttribute('aria-invalid'), /can’t repeat/.test(box.closest('.field').textContent)]`), [1, 'true', true]);
  // Changing the next date under More still works for a repeat that began after a given day.
  await app.run(`btn('Cancel').click(); await tick();`); await app.run(`${DATA} const x = live('repeats')[0]; store.put('repeats', { ...x, after: d.addDays(d.today(), 20) }); location.hash = 'repeats'; await tick(); btn('Edit').click(); set('Next Date', d.addDays(d.today(), 3)); btn('Save').click(); await tick();`);
  assert.equal(await app.run(`${DATA} return r.nextRepeat(live('repeats')[0], d.today()) === d.addDays(d.today(), 3)`), true); assert.deepEqual(app.errors, []);
}));
