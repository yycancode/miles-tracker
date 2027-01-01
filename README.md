# Miles & Money

A web app for iPhone, iPad and Mac that tracks Singapore credit card miles, bills, accounts, expenses and budgets. It works offline and has no login or server.

**Your data stays on the device you enter it on.** This repo and the website hold only the app.

## Put it online (Cloudflare Pages)
1. In the Cloudflare dashboard, create a Pages project and connect this GitHub repo.
2. Set the production branch to `main`, leave the build command empty, and set the output directory to `public`.
3. Deploy. Later pushes to `main` update the site.

Keep the same web address. Saved data belongs to the address, so export a backup before moving to a different one.

## Install
- **iPhone and iPad:** open the site in Safari, then Share > Add to Home Screen. Do this *before* entering data, as Safari and the installed app may store data separately.
- **Mac:** in Safari, File > Add to Dock. In Chrome, use the install button in the address bar.

## Back up and use several devices
More > Export backup creates a file. On another device, import it and choose:
- **Merge:** keeps entries from both devices. For each entry, the newest edit wins.
- **Replace:** uses only the file.

Set up cards and accounts on one device and import them on the others. Adding the same card separately on two devices creates duplicates. Backup files aren't encrypted, and must not be committed to this repo.

## Split bills
While adding an expense, choose **Split with friends**. Your card bill and miles count the full amount, and your spending counts only your share. What friends owe appears under Accounts. Reminders show in the app, and nothing is sent to friends unless you share the message yourself.

## About the miles
Miles are estimates. Banks decide by merchant code, which the app can't see. The card rules in `public/js/presets.js` come from published reviews, linked there and in each card's settings. Check them against your bank's terms. You can edit any card's rules, or override a single expense.

Updating a preset doesn't change cards already added. To apply it, edit the card and choose its card type again.

## Miles finder
Miles > Miles finder lists places that give extra miles, such as Pelago, Kris+ and HeyMax, and adds them to what your cards earn. Rates are in `public/js/places.js` with sources and the date checked. They don't update by themselves, but promotions hide after their last day.

## Development
Needs Node 22 or newer. There is nothing to install.

```
npm start       # preview at http://localhost:8080
npm run stamp   # run after changing anything in public/, so devices get the update
npm test
```
