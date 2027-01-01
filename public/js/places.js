// Places that give miles on top of card rewards. Every figure comes from the linked source.
// When editing: check a current source, update `checked`, and give each promotion an end date so it hides itself.
const ML = 'https://milelion.com/2026';
const MM = 'https://mainlymiles.com/2026';

/**
 * ways: how you can book or pay. `rate` is miles per S$1, `category` and `method` are how cards usually see it.
 * promos: with `way` and `rate` they replace the usual rate while they run.
 */
export const PLACES = [
  {
    id: 'pelago', name: 'Pelago', by: 'Singapore Airlines’ site for activities, tours and hotels', miles: 'KrisFlyer miles', checked: '2027-01-01', url: 'https://www.pelago.com/',
    ways: [
      { id: 'kris', name: 'Pelago through Kris+', rate: 3, category: 'travel', method: 'inapp' },
      { id: 'activity', name: 'Pelago website, activities', rate: 1, rateNote: 'Usually 1 to 3, depending on the activity', category: 'travel', method: 'online' },
      { id: 'hotel', name: 'Pelago website, hotels', rate: 1, category: 'travel', method: 'online' },
    ],
    promos: [{ way: 'kris', rate: 7, text: '7 miles per S$1 on Pelago through Kris+', from: '2026-12-01', until: '2027-01-03', url: `${ML}/12/02/earn-up-to-11-mpd-on-pelago-bookings-for-december-2026/` }],
    know: ['The Kris+ rate changes almost every month, so check it before booking.', 'KrisFlyer Exclusive deals don’t get promotional rates.',
      'Website bookings can also earn HeyMax or ShopBack rewards, but not together with a promo code. Kris+ bookings can’t.', 'Miles arrive after the activity: about 1 day through Kris+, 7 days through the website.'],
    sources: [['MileLion', `${ML}/12/02/earn-up-to-11-mpd-on-pelago-bookings-for-december-2026/`], ['Mainly Miles', `${MM}/12/01/earn-up-to-11-mpd-on-pelago-hotels-and-experiences-via-kris/`]],
  },
  {
    id: 'krisplus', name: 'Kris+', by: 'Singapore Airlines’ app for paying at shops and restaurants', miles: 'KrisFlyer miles', checked: '2027-01-01', url: 'https://www.singaporeair.com/en_UK/sg/ppsclub-krisflyer/use-miles/krisplus/',
    ways: [{ id: 'pay', name: 'Kris+ at a partner shop', rate: 2, rateNote: 'Most often 2. Some partners give up to 9', category: 'dining', method: 'inapp', anyCategory: true }],
    promos: [
      { text: 'Dining challenge: 200 bonus miles at S$250, 600 at S$500 or 1,500 at S$800. Start the challenge in the app', from: '2026-12-01', until: '2027-01-08', url: `${ML}/12/01/kris-offering-up-to-1500-bonus-miles-for-festive-dining/` },
      { text: 'Services challenge: 2,500 bonus miles for S$300 at 27 partners. Only the first 250 people', from: '2026-12-14', until: '2027-01-31', url: `${MM}/12/14/kris-offering-2500-bonus-krisflyer-miles-for-s300-spend/` },
    ],
    know: ['Move miles to KrisFlyer within 21 days, before spending any. Otherwise they stay in Kris+ and expire after 6 months.', 'Turn on auto-transfer under Wallet > Transfer to KrisFlyer.', 'You pay with Apple Pay or Google Pay, so Citi Rewards earns only its base rate.'],
    sources: [['Mainly Miles', `${MM}/12/16/latest-kris-plus-earn-merchants-dec-2026/`], ['MileLion', `${ML}/12/01/kris-offering-up-to-1500-bonus-miles-for-festive-dining/`]],
  },
  {
    id: 'heymax', name: 'HeyMax', by: 'Shopping links and vouchers for hundreds of brands', miles: 'Max Miles', checked: '2027-01-01', url: 'https://heymax.ai/',
    ways: [{ id: 'voucher', name: 'HeyMax voucher', rate: 1, rateNote: 'Varies by brand. 1 is the rate one review gives for IKEA', category: 'fashion', method: 'online' }],
    promos: [],
    know: ['Max Miles are not KrisFlyer miles. They convert 1 to 1 with 30+ airline and hotel programmes. We couldn’t confirm that KrisFlyer is one of them, so check the app first.',
      'Vouchers usually count as department store spending, whatever the brand. That earns a bonus on some cards.', 'Vouchers need a Singapore-issued card, have daily limits and have their own expiry dates.', 'HeyMax says Max Miles never expire.'],
    sources: [['HeyMax help', 'https://intercom.help/heymax/en/articles/10977086-vouchers-at-heymax'], ['MileLion', `${ML}/10/09/heymax-miles-booster-buy-additional-max-miles-when-purchasing-vouchers/`], ['App Store', 'https://apps.apple.com/sg/app/max-heymax-ai/id6458735907']],
  },
  {
    id: 'krisshop', name: 'KrisShop', by: 'Singapore Airlines’ online shop', miles: 'KrisFlyer miles', checked: '2027-01-01', url: 'https://www.krisshop.com/',
    ways: [{ id: 'web', name: 'KrisShop website', rate: 1.5, category: 'fashion', method: 'online' }],
    promos: [{ way: 'web', rate: 2, text: '2 miles per S$1 with free KrisShopper membership, which ends on 11 January', from: '2026-11-18', until: '2027-01-10', url: 'https://www.krisshop.com/en/the-edit/a-new-non-air-rewards-programme' }],
    know: ['A new rewards programme replaces KrisShopper in January 2027. Its rates weren’t announced when this was checked.', 'Bonus mile promotions are frequent, so wait for one if you can.', 'KrisShop counts as a duty free store. Check that your card gives a bonus for it.'],
    sources: [['KrisShop', 'https://www.krisshop.com/en/the-edit/a-new-non-air-rewards-programme'], ['MileLion', `${ML}/11/18/krisshopper-programme-shutting-down-in-january-2027/`], ['Mainly Miles', `${MM}/12/27/earn-up-to-28-mpd-on-electronics-at-krisshop-till-31-december/`]],
  },
  {
    id: 'agoda', name: 'Agoda', by: 'Hotel bookings', miles: 'KrisFlyer miles', checked: '2027-01-01', url: 'https://www.agoda.com/c/singaporeair',
    ways: [], usual: '3 miles per US$1', promos: [],
    know: ['Only bookings made through Agoda’s Singapore Airlines page earn miles. Finish in the same tab.', 'Prices there can differ from Agoda’s main site, so compare first.'],
    sources: [['Singapore Airlines', 'https://www.singaporeair.com/en_UK/ppsclub-krisflyer/earn-miles/earn-on-the-ground/hotels-serviced-residences']],
  },
];
