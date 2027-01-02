import { emptyState, validateState, SCHEMA } from './backup.js';

const KEY = 'mmt.data';
const UNDO = 'mmt.undo';
const META = 'mmt.meta';
const DAMAGED = 'mmt.damaged';
const OLD = 'mmt.before-upgrade';
const DRAFT = 'mmt.draft';

export function createStore(storage) {
  const listeners = new Set();
  let damaged = false;
  let stuck = false; // damaged data is still in place because there was no room for a copy
  const read = () => {
    const text = storage.getItem(KEY);
    if (!text) return emptyState();
    try {
      const data = JSON.parse(text);
      const ready = validateState(data);
      // Keep the original before the first save in a newer format replaces it. Not fatal if there's no room.
      if (data.version < SCHEMA && !storage.getItem(OLD)) { try { storage.setItem(OLD, text); } catch { /* carry on */ } }
      return ready;
    } catch {
      // Never overwrite unreadable data silently: keep the original text aside.
      damaged = true;
      try { storage.setItem(DAMAGED, text); stuck = false; } catch { stuck = true; }
      return emptyState();
    }
  };
  const readMeta = () => { try { return JSON.parse(storage.getItem(META)) || {}; } catch { return {}; } };
  let state = read();

  /** If there's no room, gives up the spare copies one at a time before failing. */
  const write = (next, spare = [OLD, UNDO]) => {
    if (stuck) throw new Error('The saved data can’t be read and there’s no room to copy it. Under More, save a copy, then erase all data.');
    const text = JSON.stringify(next); const left = spare.filter((k) => storage.getItem(k));
    for (;;) {
      try { storage.setItem(KEY, text); break; } catch {
        if (!left.length) throw new Error('Couldn’t save. This device’s storage for the app is full or turned off.');
        storage.removeItem(left.shift());
      }
    }
    state = next;
    listeners.forEach((f) => f());
  };
  const edit = (fn) => { const next = structuredClone(read()); fn(next); write(next); };

  return {
    get state() { return state; },
    get damaged() { return damaged; },
    /** True while a copy of unreadable data is kept, including after a restart. */
    get hasDamaged() { return stuck || !!storage.getItem(DAMAGED); },
    damagedText: () => storage.getItem(stuck ? KEY : DAMAGED),
    subscribe(f) { listeners.add(f); },
    refresh() { state = read(); listeners.forEach((f) => f()); },
    /** Inserts or updates records: put('txns', record, 'cards', record, ...) in one save. */
    put(...pairs) {
      edit((s) => {
        for (let i = 0; i < pairs.length; i += 2) {
          const list = s[pairs[i]];
          const at = list.findIndex((r) => r.id === pairs[i + 1].id);
          // Always move the clock forward so an edit beats the version it replaces.
          const updatedAt = Math.max(Date.now(), at >= 0 ? list[at].updatedAt + 1 : 0);
          const rec = { ...pairs[i + 1], updatedAt };
          if (at >= 0) list[at] = rec; else list.push(rec);
        }
        validateState(s);
      });
    },
    remove(collection, id) {
      edit((s) => {
        const at = s[collection].findIndex((r) => r.id === id);
        if (at >= 0) s[collection][at] = { id, deleted: true, updatedAt: Math.max(Date.now(), s[collection][at].updatedAt + 1) };
      });
    },
    /** Adds entries created by the app itself, keeping their fixed edit time so your own edits always win a merge. */
    addGenerated(records) {
      if (records.length) edit((s) => { const have = new Set(s.txns.map((t) => t.id)); s.txns.push(...records.filter((r) => !have.has(r.id))); validateState(s); });
    },
    /** Replaces everything, keeping one undo copy. */
    replaceAll(next) {
      const before = JSON.stringify(read()); const earlier = storage.getItem(UNDO);
      try { storage.setItem(UNDO, before); } catch { throw new Error('Couldn’t import. There isn’t room to keep an undo copy.'); }
      try { write(next, [OLD]); } catch (e) {
        storage.removeItem(UNDO); if (earlier) storage.setItem(UNDO, earlier);
        throw e;
      }
    },
    get canUndo() { return !!storage.getItem(UNDO); },
    undoImport() {
      const text = storage.getItem(UNDO);
      if (!text) return;
      write(validateState(JSON.parse(text)));
      storage.removeItem(UNDO);
    },
    erase() {
      for (const k of [UNDO, META, DAMAGED, OLD, DRAFT]) storage.removeItem(k);
      damaged = false; stuck = false;
      write(emptyState());
    },
    get meta() { return readMeta(); },
    setMeta(patch) {
      try { storage.setItem(META, JSON.stringify({ ...readMeta(), ...patch })); } catch { /* preferences only */ }
    },
    /** An entry still being typed, so it isn't lost if the phone closes the app. It's never in a backup, and is forgotten after a day. */
    get draft() {
      try { const d = JSON.parse(storage.getItem(DRAFT)); return d && Date.now() - d.at < DAY ? d : null; } catch { return null; }
    },
    keepDraft(d) { try { if (d) storage.setItem(DRAFT, JSON.stringify({ ...d, at: Date.now() })); else storage.removeItem(DRAFT); } catch { /* nothing to do */ } },
    isOurs: (key) => key === null || key === KEY,
  };
}

const DAY = 86400000;
/** True when there are unsaved-to-backup changes and the last backup (or first entry) is over 7 days old. */
export function backupDue(state, meta, now = Date.now()) {
  let first = Infinity; let last = 0;
  for (const list of Object.values(state)) {
    if (!Array.isArray(list)) continue;
    for (const r of list) if (r.updatedAt > 1) { first = Math.min(first, r.updatedAt); last = Math.max(last, r.updatedAt); }
  }
  if (!last || last <= (meta.lastBackupAt || 0)) return false;
  return now - (meta.lastBackupAt || first) > 7 * DAY;
}
