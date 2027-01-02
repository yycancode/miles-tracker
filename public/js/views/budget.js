import { h, tile, sheet, field, moneyInput, bar, button } from '../ui.js';
import { model, store } from '../model.js';
import { categoryLook } from '../icons.js';
import { money, parseCents, centsInput } from '../domain/money.js';
import { monthSpend, budgetPace } from '../domain/ledger.js';
import { showDayShort } from '../domain/dates.js';

/** Budget rows for one month. Subcategories count towards their main category. */
export function budget(month) {
  const m = model();
  const spend = monthSpend(m.txns, month, m.book.root);
  const limits = new Map(m.budgets.map((b) => [b.category, b.limitCents]));
  const rows = [{ id: '_total', name: 'Everything', spent: spend.total }, ...m.book.top('expense', true).map((c) => ({ ...c, spent: spend.byCategory.get(c.id) || 0 }))
    .filter((c) => c.spent || limits.has(c.id)).sort((a, b) => limits.has(b.id) - limits.has(a.id) || b.spent - a.spent)];
  return [h('div', { class: 'budget list section' }, rows.map((r) => {
    const limit = limits.get(r.id);
    if (r.id === '_total' && limit) return everything(r.spent, limit, budgetPace(limit, r.spent, month, m.today));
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

/** The whole month's budget: a line on the bar for the average by today, then what each day left has. */
function everything(spent, limit, pace) {
  const over = spent > limit; const gap = pace?.share && pace.averageCents - spent;
  return h('div', { class: 'budget-row total' },
    h('div', { class: 'between' }, h('strong', {}, 'Everything'), h('span', { class: 'num' }, `${money(spent)} of ${money(limit)}`)),
    h('div', { class: 'pace' }, bar(spent / limit, 'Everything budget used', over ? 'over' : ''), pace?.share && h('span', { class: 'pace-line', 'aria-hidden': 'true', vars: { left: `${pace.share * 100}%` } })),
    // The space either side is shared out like the bar, so the words always touch the line and never run off the edge.
    pace?.share && h('p', { class: 'pace-label' }, h('i', { vars: { 'flex-grow': pace.share } }), h('span', { class: 'num' }, `${money(pace.averageCents)} by today`), h('i', { vars: { 'flex-grow': 1 - pace.share } })),
    h('p', { class: 'between' }, h('span', { class: `num ${over ? 'warn' : ''}` }, over ? `${money(spent - limit)} over` : `${money(limit - spent)} left`),
      pace?.share && h('span', { class: 'num' }, gap ? `${money(Math.abs(gap))} ${gap > 0 ? 'under' : 'over'} average` : 'Right on average')),
    pace && h('div', { class: 'between per-day' },
      h('span', {}, pace.share && pace.days === 1 ? 'Left for Today' : `From ${pace.share ? 'Today' : showDayShort(pace.from)} to ${showDayShort(pace.to)}`),
      h('strong', { class: 'num' }, pace.share && pace.days === 1 ? money(pace.perDayCents) : `${money(pace.perDayCents)} a day`)));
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
