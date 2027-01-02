import { h, tile, sheet, field, moneyInput, bar, button } from '../ui.js';
import { model, store } from '../model.js';
import { categoryLook } from '../icons.js';
import { money, parseCents, centsInput } from '../domain/money.js';
import { monthSpend } from '../domain/ledger.js';

/** Budget rows for one month. Subcategories count towards their main category. */
export function budget(month) {
  const m = model();
  const spend = monthSpend(m.txns, month, m.book.root);
  const limits = new Map(m.budgets.map((b) => [b.category, b.limitCents]));
  const rows = [{ id: '_total', name: 'Everything', spent: spend.total }, ...m.book.top('expense', true).map((c) => ({ ...c, spent: spend.byCategory.get(c.id) || 0 }))
    .filter((c) => c.spent || limits.has(c.id)).sort((a, b) => limits.has(b.id) - limits.has(a.id) || b.spent - a.spent)];
  return [h('div', { class: 'budget list section' }, rows.map((r) => {
    const limit = limits.get(r.id);
    return h('div', { class: r.id === '_total' ? 'budget-row total' : 'budget-row' }, h(
      'div',
      { class: 'between' },
      h('span', { class: 'named' }, r.id !== '_total' && tile(categoryLook(r.id, m.book)), h('strong', {}, r.name)),
      h('span', { class: 'num' }, limit ? `${money(r.spent)} of ${money(limit)}` : money(r.spent))
    ),
      limit ? [
        bar(r.spent / limit, `${r.name} budget used`, r.spent > limit ? 'over' : ''),
        h('p', { class: r.spent > limit ? 'warn' : 'muted' }, r.spent > limit ? `${money(r.spent - limit)} over` : `${money(limit - r.spent)} left`)
      ] : null);
  })), h('div', { class: 'toolbar' }, button('Set Budgets', () => openBudgets(limits, m.book), 'primary'))];
}

function openBudgets(limits, book) {
  const fields = [{ id: '_total', name: 'Everything' }, ...book.top('expense')].map((c) => ({ c, el: moneyInput({ value: centsInput(limits.get(c.id)), placeholder: 'No Limit' }) }));
  sheet({ title: 'Monthly Budgets', body: [
    h('p', { class: 'hint' }, 'These apply to every month. Leave blank for no limit.'),
    h('div', { class: 'cols' }, fields.map(({ c, el }) => field(c.name, el)))
  ],
    onSave() {
      const puts = []; const removes = [];
      for (const { c, el } of fields) {
        const v = el.value.trim() ? parseCents(el.value) : 0;
        if (v == null) return `Enter a valid amount for ${c.name}.`;
        if (v && v !== limits.get(c.id)) puts.push('budgets', { id: `budget:${c.id}`, category: c.id, limitCents: v });
        else if (!v && limits.has(c.id)) removes.push(`budget:${c.id}`);
      }
      if (puts.length) store.put(...puts);
      removes.forEach((id) => store.remove('budgets', id));
    } });
}
