import { h, sheet, field, moneyInput, bar, button } from '../ui.js';
import { model, store } from '../model.js';
import { money, parseCents, centsInput } from '../domain/money.js';
import { monthOf, addMonths, showMonth } from '../domain/dates.js';
import { monthSpend } from '../domain/ledger.js';
import { CATEGORIES } from '../presets.js';

let month = null;
export function budget(redraw) {
  const m = model();
  month ??= monthOf(m.today);
  const spend = monthSpend(m.txns, month);
  const limits = new Map(m.budgets.map((b) => [b.category, b.limitCents]));
  const rows = [{ id: '_total', name: 'Everything', spent: spend.total }, ...CATEGORIES.map((c) => ({ ...c, spent: spend.byCategory.get(c.id) || 0 }))
    .filter((c) => c.spent || limits.has(c.id)).sort((a, b) => b.spent - a.spent)];
  const go = (n) => () => { month = addMonths(month, n); redraw(); };
  return [h('div', { class: 'toolbar' }, button('Previous', go(-1)), h('h2', { class: 'grow center' }, showMonth(month)), button('Next', go(1))),
    h('div', { class: 'budget' }, rows.map((r) => {
      const limit = limits.get(r.id);
      return h('div', { class: r.id === '_total' ? 'budget-row total' : 'budget-row' }, h('div', { class: 'between' }, h('strong', {}, r.name), h('span', { class: 'num' }, limit ? `${money(r.spent)} of ${money(limit)}` : money(r.spent))),
        limit ? [bar(r.spent / limit, `${r.name} budget used`, r.spent > limit ? 'over' : ''), h('p', { class: r.spent > limit ? 'warn' : 'muted' }, r.spent > limit ? `${money(r.spent - limit)} over` : `${money(limit - r.spent)} left`)] : null);
    })),
    button('Set budgets', () => openBudgets(limits), 'primary')];
}

function openBudgets(limits) {
  const fields = [{ id: '_total', name: 'Everything' }, ...CATEGORIES].map((c) => ({ c, el: moneyInput({ value: centsInput(limits.get(c.id)), placeholder: 'No limit' }) }));
  sheet({ title: 'Monthly budgets', body: [h('p', { class: 'hint' }, 'These apply to every month. Leave blank for no limit.'), h('div', { class: 'cols' }, fields.map(({ c, el }) => field(c.name, el)))],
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
