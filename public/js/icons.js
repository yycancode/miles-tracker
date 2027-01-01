/*
One line-icon set on a 24 by 24 grid. Many shapes come from Lucide (https://lucide.dev), under the ISC License:

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
*/
const dot = (x, y, r) => `M${x + r} ${y}a${r} ${r} 0 1 1 ${-2 * r} 0 ${r} ${r} 0 0 1 ${2 * r} 0z`;

export const ICONS = {
  // Tabs and controls
  transactions: 'M4 3h16v18l-2.7-2-2.6 2-2.7-2-2.7 2-2.6-2L4 21zM8 8h8M8 12h8',
  stats: 'M4 21v-9M12 21V3M20 21v-6',
  accounts: 'M3 21h18M6 17v-6M10 17v-6M14 17v-6M18 17v-6M12 3l8 4.5H4z',
  miles: 'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z',
  more: `${dot(5, 12, 1.2)}${dot(12, 12, 1.2)}${dot(19, 12, 1.2)}`,
  search: `${dot(11, 11, 7)}M16 16l5 5`,
  star: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2-5.6-3.1L6.4 20l1.2-6.2L3 9.5l6.3-.8z',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7',
  erase: 'M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9.5l5 5M17 9.5l-5 5',
  plus: 'M12 4v16M4 12h16',
  // Spending and income
  dining: 'M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zm0 0v7',
  delivery: `${dot(18.5, 17.5, 3.5)}${dot(5.5, 17.5, 3.5)}${dot(15, 5, 1)}M12 17.5V14l-3-3 4-3 2 3h2`,
  groceries: `${dot(8, 21, 1)}${dot(19, 21, 1)}M2 2h2.1l2.7 12.5a2 2 0 0 0 2 1.5h9.7a2 2 0 0 0 2-1.6L22 7H5.1`,
  fashion: 'M20.4 3.5 16 2a4 4 0 0 1-8 0L3.6 3.5a2 2 0 0 0-1.3 2.2l.6 3.5a1 1 0 0 0 1 .8H6v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10h2.1a1 1 0 0 0 1-.8l.6-3.5a2 2 0 0 0-1.3-2.2z',
  shopping: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
  ride: `M5 17H3a1 1 0 0 1-1-1v-4l2.3-4.6A2 2 0 0 1 6 6.3h6.5L16 10l4.5 1.1A2 2 0 0 1 22 13v3a1 1 0 0 1-1 1h-2M9 17h6M4 10.5h12${dot(7, 17, 2)}${dot(17, 17, 2)}`,
  transit: 'M6 3h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM4 11h16M12 3v8M8 17l-2 4M16 17l2 4M8 14h.01M16 14h.01',
  petrol: 'M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5',
  entertainment: 'M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2zM13 5v2M13 11v2M13 17v2',
  subscriptions: 'M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3',
  telco: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  health: 'M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7zM3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27',
  home: 'M3 10l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22v-9h6v9',
  utilities: 'M13 2 3 14h9l-1 8 10-12h-9z',
  insurance: 'M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V5.5c3 0 5.7-1.3 8-3.5 2.3 2.2 5 3.5 8 3.5zM9 12l2 2 4-4',
  hospital: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  education: 'M22 10 12 5 2 10l10 5zM22 10v6M6 12v5c3 3 9 3 12 0v-5',
  rent: `${dot(7.5, 15.5, 5.5)}M11.4 11.6 21 2M15.5 7.5l3 3L22 7l-3-3`,
  donations: 'M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z',
  topup: 'M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6M17 14h.01',
  other: 'M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4zM7.5 7.5h.01',
  work: 'M16 20V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v15M4 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z',
  growth: 'M22 7l-8.5 8.5-5-5L2 17M16 7h6v6',
  incoming: 'M17 7 7 17M16 17H7V8',
  transfer: 'M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4',
  adjust: `M3 7h10M17 7h4M3 17h4M11 17h10${dot(15, 7, 2)}${dot(9, 17, 2)}`,
  // Places money sits
  card: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM2 10h20',
  cash: `M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z${dot(12, 12, 2)}M6 12h.01M18 12h.01`,
  person: `${dot(12, 7.5, 4)}M4.5 21a7.5 7.5 0 0 1 15 0`,
  wallet: 'M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6M17 14h.01',
  calendar: 'M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 10h18M8 2v4M16 2v4',
  budget: `${dot(12, 12, 9)}M12 7v5l3.5 2`,
  split: 'M16 3h5v5M8 3H3v5M21 3l-7.8 7.8a4 4 0 0 0-1.2 2.8V21M3 3l6 6',
  store: 'M3 9l1.5-6h15L21 9M4 12v9h16v-9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9.5 21v-5h5v5',
  import: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  export: 'M12 15V3M7 8l5-5 5 5M4 21h16',
  trash: 'M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 11v6M14 11v6',
  // More to choose from for your own categories
  coffee: 'M10 2v2M14 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1M6 2v2',
  baby: 'M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5M15 12h.01M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1M9 12h.01',
  pet: 'M13 4a2 2 0 1 1 -4 0 2 2 0 0 1 4 0zM20 8a2 2 0 1 1 -4 0 2 2 0 0 1 4 0zM22 16a2 2 0 1 1 -4 0 2 2 0 0 1 4 0zM9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045q-.64-2.065-2.7-2.705A3.5 3.5 0 0 1 5.5 10Z',
  gym: 'M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829zM2.5 21.5l1.4-1.4M20.1 3.9l1.4-1.4M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829zM9.6 14.4l4.8-4.8',
  book: 'M12 5v16M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z',
  music: 'M21 16V3a1 1 0 0 0-1.28-.96l-10 2.917a1 1 0 0 0-.72.96V19M21 16a3 3 0 1 1 -6 0 3 3 0 0 1 6 0zM9 19a3 3 0 1 1 -6 0 3 3 0 0 1 6 0z',
  game: 'M6 11L10 11M8 9L8 13M15 12L15.01 12M18 10L18.01 10M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258q-.01-.075-.017-.151A4 4 0 0 0 17.32 5',
  camera: 'M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4zM15 13a3 3 0 1 1 -6 0 3 3 0 0 1 6 0z',
  beach: 'M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14',
  beauty: 'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4M22 4h-4M6 20a2 2 0 1 1 -4 0 2 2 0 0 1 4 0z',
  hair: 'M9 6a3 3 0 1 1 -6 0 3 3 0 0 1 6 0zM8.12 8.12 12 12M20 4 8.12 15.88M9 18a3 3 0 1 1 -6 0 3 3 0 0 1 6 0zM14.8 14.8 20 20',
  repair: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z',
  cake: 'M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1M2 21h20M7 8v3M12 8v3M17 8v3M7 4h.01M12 4h.01M17 4h.01',
  beer: 'M17 11h1a3 3 0 0 1 0 6h-1M9 12v6M13 12v6M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8',
  pizza: 'M12 14l-1 1M13.75 18.25l-1.25 1.42M17.775 5.654a15.68 15.68 0 0 0-12.121 12.12M18.8 9.3a1 1 0 0 0 2.1 7.7M21.964 20.732a1 1 0 0 1-1.232 1.232l-18-5a1 1 0 0 1-.695-1.232A19.68 19.68 0 0 1 15.732 2.037a1 1 0 0 1 1.232.695z',
  bike: 'M12 17.5v-2.672a2 2 0 0 0-.586-1.414l-2.006-2.006a.5.5 0 0 1 .053-.754l3.116-2.337a.5.5 0 0 1 .716.123l1.113 1.67a2 2 0 0 0 1.664.89H17M17 5a1 1 0 1 1 -2 0 1 1 0 0 1 2 0zM22 17.5a3.5 3.5 0 1 1 -7 0 3.5 3.5 0 0 1 7 0zM9 17.5a3.5 3.5 0 1 1 -7 0 3.5 3.5 0 0 1 7 0z',
  parking: 'M9 12h4a2 2 0 0 0 0-4H9.5a.5.5 0 0 0-.5.5V16M22 12a10 10 0 1 1 -20 0 10 10 0 0 1 20 0z',
  pill: 'M10.5 20.5l10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7M8.5 8.5l7 7',
  tv: 'M17 2l-5 5-5-5M4 7h16a2 2 0 0 1 2 2v11a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2z',
  laptop: 'M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2zM20.054 15.987H3.946',
  glasses: 'M10 15a4 4 0 1 1 -8 0 4 4 0 0 1 8 0zM22 15a4 4 0 1 1 -8 0 4 4 0 0 1 8 0zM14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2M2.5 13 5 7c.7-1.3 1.4-2 3-2M21.5 13 19 7c-.7-1.3-1.5-2-3-2',
  watch: 'M12 10v2.2l1.6 1M16.13 7.66l-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05M7.88 16.36l.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05M18 12a6 6 0 1 1 -12 0 6 6 0 0 1 12 0z',
  flower: 'M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1M14 8a2 2 0 1 1 -4 0 2 2 0 0 1 4 0zM12 10v12M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5',
  globe: 'M22 12a10 10 0 1 1 -20 0 10 10 0 0 1 20 0zM12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20',
  heart: 'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
  bed: 'M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4M12 4v6M2 18h20',
  sofa: 'M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0zM4 18v2M20 18v2M12 4v9',
  users: 'M14 22v-1a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v1M22 16v-1a3 3 0 0 0-3-3h-4M19 5a3 3 0 1 1 -6 0 3 3 0 0 1 6 0zM11 11a3 3 0 1 1 -6 0 3 3 0 0 1 6 0z',
  piggy: 'M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1zM16 10h.01M2 8v1a2 2 0 0 0 2 2h1',
  receipt: 'M12 17V7M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z',
  sport: 'M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1zM6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3',
  paint: 'M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8zM14 6.5a0.5 0.5 0 1 1 -1 0 0.5 0.5 0 0 1 1 0zM18 10.5a0.5 0.5 0 1 1 -1 0 0.5 0.5 0 0 1 1 0zM7 12.5a0.5 0.5 0 1 1 -1 0 0.5 0.5 0 0 1 1 0zM9 7.5a0.5 0.5 0 1 1 -1 0 0.5 0.5 0 0 1 1 0z',
};
ICONS.travel = ICONS.miles; ICONS.government = ICONS.accounts;

/** Icons and colours to choose from for a category. The words are read out by screen readers. */
export const CHOICES = [['dining', 'Cutlery'], ['coffee', 'Coffee'], ['pizza', 'Pizza'], ['beer', 'Drinks'], ['cake', 'Cake'], ['groceries', 'Trolley'], ['shopping', 'Shopping bag'], ['fashion', 'Clothes'], ['store', 'Shop'], ['delivery', 'Delivery'],
  ['ride', 'Car'], ['transit', 'Train'], ['bike', 'Bicycle'], ['petrol', 'Petrol pump'], ['parking', 'Parking'], ['travel', 'Plane'], ['beach', 'Beach'], ['bed', 'Bed'], ['globe', 'Globe'], ['home', 'House'], ['sofa', 'Sofa'], ['rent', 'Key'],
  ['utilities', 'Electricity'], ['telco', 'Phone'], ['laptop', 'Laptop'], ['tv', 'TV'], ['camera', 'Camera'], ['repair', 'Spanner'], ['entertainment', 'Ticket'], ['music', 'Music'], ['game', 'Games'], ['sport', 'Trophy'], ['gym', 'Dumbbell'],
  ['book', 'Book'], ['education', 'Graduation cap'], ['paint', 'Palette'], ['health', 'Heartbeat'], ['pill', 'Pill'], ['hospital', 'Hospital'], ['glasses', 'Glasses'], ['hair', 'Scissors'], ['beauty', 'Sparkles'], ['baby', 'Baby'], ['pet', 'Paw'], ['flower', 'Flower'],
  ['users', 'People'], ['heart', 'Heart'], ['donations', 'Gift'], ['subscriptions', 'Repeat'], ['insurance', 'Shield'], ['government', 'Government'], ['receipt', 'Receipt'], ['watch', 'Watch'], ['topup', 'Wallet'], ['piggy', 'Savings'], ['work', 'Briefcase'], ['growth', 'Growth'], ['other', 'Tag']];
export const COLOURS = [['blue', 'Blue'], ['indigo', 'Indigo'], ['purple', 'Purple'], ['pink', 'Pink'], ['red', 'Red'], ['orange', 'Orange'], ['brown', 'Gold'], ['green', 'Green'], ['teal', 'Teal'], ['grey', 'Grey']];

/** Each spending type's tile colour. Related types share one. */
const TONES = {
  dining: 'orange', delivery: 'orange', groceries: 'green', fashion: 'pink', shopping: 'pink', ride: 'indigo', transit: 'indigo', petrol: 'red',
  travel: 'blue', entertainment: 'purple', subscriptions: 'purple', telco: 'teal', health: 'red', beauty: 'pink', home: 'brown', utilities: 'teal', insurance: 'blue',
  hospital: 'red', education: 'brown', government: 'grey', rent: 'brown', donations: 'pink', topup: 'grey', other: 'grey',
};
const INCOME = { salary: 'work', bonus: 'donations', allowance: 'wallet', interest: 'growth' };
const KINDS = { cash: ['cash', 'green'], bank: ['accounts', 'blue'], debit: ['card', 'blue'], savings: ['accounts', 'teal'], ewallet: ['telco', 'purple'], investment: ['growth', 'indigo'], cpf: ['insurance', 'brown'], other: ['other', 'grey'], loan: ['home', 'red'], person: ['person', 'grey'] };

/** Icon and colour for a category: its own choice, then its main category's, then those of the type it counts as. */
export function categoryLook(id, book) {
  const c = book.get(id); const main = book.get(book.root(id)) || c;
  const type = book.milesType(id);
  const usual = main?.kind === 'income' ? [INCOME[main.id] || 'incoming', 'green'] : [Object.hasOwn(ICONS, type) ? type : 'other', TONES[type] || 'grey'];
  const known = (name) => (Object.hasOwn(ICONS, name || '') ? name : null); const tone = (name) => (COLOURS.some(([t]) => t === name) ? name : null);
  return [known(c?.icon) || known(main?.icon) || usual[0], tone(c?.tone) || tone(main?.tone) || usual[1]];
}
export const kindLook = (kind) => KINDS[kind] || KINDS.other;
