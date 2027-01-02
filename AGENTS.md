# Miles & Money: guide for coding agents

A web app for iPhone, iPad and Mac that tracks Singapore credit card miles, bills, accounts and budgets. Plain HTML, CSS and JavaScript modules, with no framework, build step or runtime dependencies. Cloudflare Pages serves `public/`.

## Commands
```
npm start          # preview at http://localhost:8080, with the live site's security headers
npm run stamp      # run after any change in public/, or devices won't get the update
npm test           # unit tests
npm run test:e2e   # browser tests, needs Google Chrome
```
Set `SHOTS=<folder>` with `test:e2e` to save screenshots. Use a folder outside the repo.

## Structure
- `public/js/domain/`: money, dates, statements, miles and balances. Pure functions, no page or storage access.
- `public/js/presets.js`: card rules, categories and payment methods.
- `public/js/places.js`: miles finder content, with sources and end dates for promotions.
- `public/js/domain/csv.js`, `domain/import.js`, `xlsx.js`: reading Money Manager, CSV and Excel files, matching names, and writing CSV. Excel files use the browser's own unzip and XML reader.
- `public/js/icons.js`: icons and category colours. Many shapes come from Lucide, so keep its licence notice.
- `public/js/theme.js`, `domain/colour.js`, `early.js`: the Colours setting. `colour.js` makes a ready-made colour lighter for dark pages; a person's own colour is used exactly, and the text on it turns white or black. `early.js` runs before the page is drawn, so it stays a plain script in the head.
- `public/js/store.js`, `backup.js`: saving, validation, export and merge.
- `public/js/model.js`: works out everything the screens show.
- `public/js/ui.js`, `views/`: shared controls and one file per screen. A screen returns its content, or `{ title, back, month, tabs, actions, headed, body }` to fill the header too. `app.js` puts them in place.
- `public/cards/`: bank card pictures, named in each preset's `picture`. They're the banks' artwork, with sample names and numbers covered. Without one, or if it fails to load, `cardArt` draws the card, so any picture can be removed.

## Data rules
- Money is integer cents. Dates are `YYYY-MM-DD` strings in Singapore time. Use `money.js` and `dates.js`.
- Calculate balances, amounts owed, caps and miles from transactions. Never store them.
- Paying a card bill is a transfer, not spending.
- A saved billed amount keeps the statement day it was for. If the card's day changes later, only the bank's correction carries over, so the total owed stays the same.
- Save only through `store.put`, `remove` or `replaceAll`. Deletions keep a marker so merging works.
- Saved data and old backups must keep working. Adding an optional field is fine if its absence has a clear default. Any other change to the data's shape needs a higher `SCHEMA`, an upgrade step and a test with an old backup.
- Categories are saved data. Each expense category points at a built-in type (`milesType`) that card rules use, so never use a custom category id in a rule. Starting categories have `updatedAt: 0`, and repeating entries use fixed ids and `updatedAt: 1`, so a person's own edit always wins a merge.
- New people start with no categories. An entry without one is saved as `other` and shown as "No Category".
- A debit card is an account of kind `debit` with a `bankId` and no balance. Each entry saves both the debit card and the bank account that paid, so linking another bank later leaves past balances alone.
- Cards with a choice of bonus categories keep dated choices in `picks`, so a new choice never changes past miles. The groups to choose from are `GROUPS` in `presets.js`.
- Friends are accounts of kind `person`. A split is saved on the expense as each friend's cents. Card bills and miles use the full amount; spending, budgets and stats use your share (`charge` in `ledger.js`). Repayments are transfers, and a write-off is an expense paid from the friend.
- Imported entries have `history: true`. They count in spending, budgets and stats, but never in balances, bills, caps, miles or what friends owe. Use `effect` for balances and `moved` only to show what an entry did. Favourites, repeats and copies must not carry the flag.
- A repeat started from a saved entry has `from`, that entry's id, and `after`, a date. Nothing is added up to `after`, because the person may have entered those already.
- An account with `closed: true` only names old entries. `model().accounts` leaves it out, and `model().closed` has it.
- An account, card or friend with `uncounted: true` stays out of Assets, Liabilities, Total and its group's sum (`worth` in `ledger.js`). Nothing else changes: its entries still count in spending, budgets, bills and miles.
- Accounts, cards and friends can carry an `order`. A group has none of its own: it sits where its first account does, so every move numbers everything again (`domain/order.js`). Without one, things keep the usual order, at the end. Drop it when an account changes group.
- Import ids come from a row's contents, so importing twice adds nothing. Changing how they're made would break that.
- A category's `icon` and `tone` are optional. Without them it uses its main category's, then its type's. Unknown names fall back too.
- CSV export makes text that looks like a formula safe. Keep that for any new text column.
- Insert text with `h()`, never `innerHTML`. Keep the security policy in `_headers` strict.

## Card rules
Banks change terms often. Before editing a preset, check a current source, add its link, update `LAST_CHECKED`, and add a worked example to `tests/miles.test.js`. Say when a source doesn't state something; don't guess. The same goes for `places.js`: update each place's `checked` date, and use no referral links. Presets are copied into a card when it's added, so edits don't reach existing cards. If a rule was wrong, rather than changed by the bank, also add a one-time correction (`CORRECTIONS` in `presets.js`) with a higher `SCHEMA`. It must leave anything the person changed alone.

## Interface
- Version 3 has its own look: a plain page, with no coloured header, boxes, row lines or grey bands. Three rules run it. Anything with a fill can be tapped. The main colour is only ever a fill, for what's chosen and the main action, and never for text. Space separates things, and amounts share one right edge.
- The usual colour is graphite, with income and assets in blue, and expenses and liabilities in red. Each entry follows this too. In the full list, transfers and adjustments are grey because they're neither. On an account's, card's or friend's page, money in is blue and money out is red. On Accounts, and on each one's own page, balances you have are blue, what you owe is red, and anything left out of the totals is grey. Money in also has a plus sign.
- Gaps come from two variables: `--start` under a title or tabs, and `--apart` between sections. The first thing on a screen gets no margin of its own.
- On phones the first tab shows today's date in place of "Transactions", so the labels fit at every font size. Screen readers still hear the name. The gaps between the words are equal, not the gaps between the icons.
- Keep one CSS rule per line, and open out long lines of JavaScript. Sizes for one part of the app sit with that part.
- Corners are 10px for controls, 16px for sheets and the +. Text is 34px for a lead figure, 24px for titles, 18px for headings, 16px for text and 14px for details, all in `rem`.
- People can choose the colours, and light or dark. Every colour is a variable set in the first part of `styles.css`, with the same list in `domain/colour.js`. Don't write colours anywhere else or use `prefers-color-scheme` in the styles; use `[data-mode=dark]`. `--in` and `--out` are only for money in and out.
- A new colour that carries text needs a line in `tests/colour.test.js`, which checks contrast for every theme and 216 picked colours.
- Text on a button or a chosen item uses `--on-accent`, never plain white, because people can pick pale colours.
- A tab's name or month sits in the bar with its actions. A screen you can go back from has a labelled way back there, and its title underneath. `headed: true` means the screen shows its own name, as card pages do.
- Add Entry is one page. Cards are ordered by what they'd earn, from the cards' real rules, and that order never changes while typing. The way of paying has its own button, because it can change the miles tenfold. Its choices and the full list of categories open over the keypad, so the cards stay in view and nothing moves. The date button opens the rest of the details.
- A suggested merchant fills in only what the person hasn't chosen (`chose` in `txn-form.js`).
- A half-typed entry is kept on the device (`store.draft`) for a day, in case the phone closes the app. Saving or cancelling forgets it, and it's never in a backup. Cancelling closes at once and offers Undo (`undone` in `openTxn`).
- What's wrong with an amount is said beside it, never in a way that moves the page. What's wrong with a detail is said under its own box. Report a failure with `warn`, which stays until dismissed or replaced; `toast` is for confirmations. Messages go inside the top dialog (`place` in `ui.js`), because nothing outside an open dialog can be tapped.
- Buttons and choices have a soft fill and no outline. The focus ring shows only while a keyboard is used (`[data-keys]`).
- Never focus a dropdown from code unless `usingKeys()` is true. iPhones open it again.
- Each history step is numbered and remembers the screen before it (`app.js`). Going back with a form open closes the form and stays on the screen. Slides play only for taps, because iPhones animate their own back swipe.
- Stats opens on Budget. The line on the Everything bar is what an even pace would have spent by the end of today, and the amount a day shares what's left over the days left, counting today (`budgetPace` in `ledger.js`). Past months show neither.
- Amounts show S$ everywhere except calendar squares, Stats and budgets.
- Text follows the Font Size setting, so use `rem`. Check Extra Small to Extra Large at 320px wide.
- Capitalise titles, buttons, tabs and labels. Write hints, messages and empty screens as sentences.
- Design for iPhone first, then iPad and Mac, in light and dark.
- Touch targets are at least 44px. Form text is at least 16px, so iPhones don't zoom in.
- Use plain words. Label miles as estimated.

## Before finishing
1. `npm run stamp`, `npm test` and `npm run test:e2e` pass.
2. Look at screenshots at iPhone, iPad and Mac sizes in light and dark.
3. Commit in small steps on a branch. **Ask before pushing to `main`: it updates the live app.**

Never commit real financial data or backup files. Safari and real iPhones aren't covered by the tests, so say so when it matters.
