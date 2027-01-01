// Reads the text of an Excel .xlsx file, which is a zip of XML files, using only what the browser has built in.
const CANT = 'This Excel file can’t be read. Open it, save it as CSV, then choose that file.';
const MAX = 200e6; // unpacked size of one part

/** Lists a zip's files. Returns a function that unpacks one as text, or null if it isn't there. */
function unzip(buffer) {
  const v = new DataView(buffer); const utf8 = new TextDecoder();
  let end = buffer.byteLength - 22; const stop = Math.max(0, end - 65535);
  while (end >= stop && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop) throw new Error(CANT);
  const files = new Map(); let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error(CANT);
    const name = v.getUint16(p + 28, true);
    files.set(utf8.decode(new Uint8Array(buffer, p + 46, name)), { method: v.getUint16(p + 10, true), packed: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) });
    p += 46 + name + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (name) => {
    const f = files.get(name); if (!f) return null;
    if (f.size > MAX || ![0, 8].includes(f.method)) throw new Error(CANT);
    const data = new Uint8Array(buffer, f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), f.packed);
    if (f.method === 0) return utf8.decode(data);
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}
const xml = (text) => { const d = new DOMParser().parseFromString(text, 'application/xml'); if (d.querySelector('parsererror')) throw new Error(CANT); return d; };
const all = (node, name) => [...node.getElementsByTagNameNS('*', name)];
/** A cell's text. Leaves out pronunciation guides, which Japanese and Chinese files can have. */
const words = (node) => all(node, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
const column = (ref) => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Every sheet as rows of text. `since1904` is true for files that count days from 1904, as old Mac versions did. */
export async function readXlsx(buffer) {
  if (!('DecompressionStream' in window)) throw new Error('Excel files need iOS 16.4 or later. Save the file as CSV, then choose that.');
  try {
    const open = unzip(buffer); const book = await open('xl/workbook.xml');
    if (!book) throw new Error('This isn’t an Excel or CSV file.');
    const doc = xml(book); const links = new Map(all(xml(await open('xl/_rels/workbook.xml.rels')), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const shared = await open('xl/sharedStrings.xml'); const strings = shared ? all(xml(shared), 'si').map(words) : [];
    const sheets = [];
    for (const s of all(doc, 'sheet').slice(0, 20)) {
      const target = links.get([...s.attributes].find((a) => a.localName === 'id' && a.prefix)?.value); if (!target) continue;
      const text = await open(target.startsWith('/') ? target.slice(1) : `xl/${target}`); if (!text) continue;
      sheets.push(all(xml(text), 'row').map((r) => {
        const out = [];
        for (const c of r.children) {
          if (c.localName !== 'c') continue;
          const ref = c.getAttribute('r'); const at = ref ? column(ref) : out.length; if (!(at >= 0 && at < 500)) continue;
          while (out.length < at) out.push('');
          const type = c.getAttribute('t'); const value = all(c, 'v')[0]?.textContent ?? '';
          out[at] = type === 's' ? strings[value] ?? '' : type === 'inlineStr' ? words(c) : value;
        }
        return out;
      }).filter((r) => r.some((x) => x.trim())));
    }
    return { sheets, since1904: all(doc, 'workbookPr').some((x) => ['1', 'true'].includes(x.getAttribute('date1904'))) };
  } catch (e) { throw /^This|^Excel/.test(e.message) ? e : new Error(CANT); }
}
