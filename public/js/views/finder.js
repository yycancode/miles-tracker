import { h, field, input, moneyInput, select, button, section } from '../ui.js';
import { model } from '../model.js';
import { PLACES } from '../places.js';
import { CATEGORIES } from '../presets.js';
import { count, parseCents } from '../domain/money.js';
import { diffDays, showDate } from '../domain/dates.js';
import { livePromos, placeMiles, rankCards, rateFor } from '../domain/finder.js';
import { openTxn } from './txn-form.js';

/** Your own category for a type of shop. Without one, the entry keeps the type so its miles are still right. */
const categoryFor = (type, book) => { const c = book.top('expense').find((x) => x.milesType === type); return c ? { category: c.id } : { category: 'other', milesType: type }; };

const WAYS = PLACES.flatMap((place) => place.ways.map((way) => ({ place, way, id: `${place.id}:${way.id}` })));
const saved = { way: WAYS[0].id, amount: '100', rate: null, category: null };
const ext = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
const OLD_AFTER = 60;

export function finder() {
  const m = model();
  return { title: 'Miles Finder', back: 'miles', body: [
    section('Work Out a Purchase', null, calculator(m)),
    section('Where to Earn Extra', null, h('div', { class: 'card-grid' }, PLACES.map((p) => placePanel(p, m.today)))),
    h('p', { class: 'hint' }, 'Rates are collected by hand and don’t update by themselves. Check the app or website before you pay. None of these are referral links.')] };
}

function calculator(m) {
  const way = select(WAYS.map((w) => [w.id, w.way.name]), saved.way, { onchange: () => { saved.way = way.value; saved.rate = saved.category = null; fill(); } });
  const amount = moneyInput({ value: saved.amount, oninput: () => { saved.amount = amount.value; draw(); } });
  const rate = input({ inputmode: 'decimal', oninput: () => { saved.rate = rate.value; draw(); } });
  const rateField = field('Miles Per S$1', rate, ' ');
  const category = select(CATEGORIES.map((c) => [c.id, c.name]), 'dining', { onchange: () => { saved.category = category.value; draw(); } });
  const categoryField = field('Type of Shop', category);
  const out = h('div', { class: 'stack', 'aria-live': 'polite' });
  const now = () => WAYS.find((w) => w.id === way.value);
  function fill() {
    const w = now(); const live = rateFor(w.place, w.way, m.today);
    rate.value = saved.rate ?? String(live.rate);
    category.value = saved.category || w.way.category;
    categoryField.hidden = !w.way.anyCategory;
    rateField.querySelector('.hint').textContent = live.promo ? `Promotion until ${showDate(live.promo.until)}. Usually ${w.way.rate}.` : w.way.rateNote ? `${w.way.rateNote}. Enter what the app shows.` : 'Change this if the site shows another rate.';
    draw();
  }
  function draw() {
    const w = now(); const cents = parseCents(amount.value);
    const text = rate.value.trim();
    if (!(cents > 0)) { out.replaceChildren(h('p', { class: 'hint' }, 'Enter an amount above zero, such as 100.')); return; }
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(text)) { out.replaceChildren(h('p', { class: 'hint' }, 'Enter a rate such as 3 or 1.5.')); return; }
    const extra = placeMiles(cents, Number(text));
    const buy = { amountCents: cents, date: m.today, category: w.way.anyCategory ? category.value : w.way.category, method: w.way.method };
    const ranked = rankCards(m.cards, m.txns, buy); const best = ranked[0];
    const same = w.place.miles === 'KrisFlyer miles';
    out.replaceChildren(h('dl', { class: `totals ${same ? 'sum-up' : ''}` }, h('div', {}, h('dt', {}, w.place.miles), h('dd', { class: 'num' }, count(extra))), h(
      'div',
      {},
      h('dt', {}, 'Card Miles'),
      h('dd', { class: 'num' }, best ? count(best.miles) : '0')
    ),
      same && h('div', {}, h('dt', {}, 'Estimated Total'), h('dd', { class: 'num' }, count(extra + (best?.miles || 0))))),
    ranked.length ? h(
      'ul',
      { class: 'list' },
      ranked.map((r) => h(
        'li',
        { class: 'item' },
        h('span', { class: 'grow' }, h('strong', {}, r.card.name), h('small', {}, r.label)),
        h('span', { class: 'num' }, `${count(r.miles)} miles`)
      ))
    )
      : h('p', { class: 'hint' }, 'Add your cards under Miles to see which earns most here.'),
    best ? h(
      'div',
      {},
      button(
        'Record This Purchase',
        () => openTxn(null, { ...buy, ...categoryFor(buy.category, m.book), accountId: best.card.id, merchant: w.place.name })
      ),
      h(
        'p',
        { class: 'hint' },
        `This records the purchase and its card miles. ${w.place.miles} from ${w.place.name} aren’t added to your total here.`
      )
    ) : '');
  }
  fill();
  return h('div', { class: 'panel stack calc' }, field('Where', way), h('div', { class: 'cols' }, field('Amount in S$', amount), rateField, categoryField), out);
}

function placePanel(p, today) {
  const promos = livePromos(p, today);
  const old = diffDays(p.checked, today) > OLD_AFTER;
  return h('article', { class: 'panel stack place' }, h('div', {}, h('h3', {}, p.name), h('p', { class: 'muted' }, p.by)),
    h(
      'dl',
      { class: 'rates' },
      p.usual && h('div', {}, h('dt', {}, 'Usual Rate'), h('dd', {}, p.usual)),
      p.ways.map((w) => h('div', {}, h('dt', {}, w.name, w.rateNote && h('small', {}, w.rateNote)), h('dd', { class: 'num' }, `${w.rate} per S$1`)))
    ),
    promos.map((x) => h('p', {}, h('strong', {}, x.text), ` Until ${showDate(x.until)}. `, ext(x.url, 'Details'))),
    h('ul', { class: 'notes' }, p.know.map((k) => h('li', {}, k))),
    h('p', { class: old ? 'warn' : 'muted' }, `${old ? 'May be out of date. ' : ''}Checked ${showDate(p.checked)}. Sources:`),
    h('div', { class: 'sources' }, p.sources.map(([name, url]) => ext(url, name))),
    h('a', { class: 'btn', href: p.url, target: '_blank', rel: 'noopener noreferrer' }, `Open ${p.name}`));
}
