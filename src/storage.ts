import { createStore, get, set } from "idb-keyval";
import { bookKey, maxBytes, sizeOf, validBook } from "./cookbook";
import type { Book } from "./model";

const store = createStore("savour-cookbook-v2", "books");
const recoveryKey = "savour.recovery.v1";
let expanded = false;

// Keep small books compatible. Once a larger book commits, IndexedDB remains
// authoritative even after pruning. Never fall back to stale data on an I/O error.
export async function loadBook(initial: Book): Promise<Book | null> {
  try {
    const saved = await get<string>("current", store);
    expanded = saved !== undefined;
    const raw = saved ?? localStorage.getItem(bookKey);
    if (raw === null) return initial;
    const book = JSON.parse(raw);
    return validBook(book) && sizeOf(book) <= maxBytes ? book : null;
  } catch {
    return null;
  }
}

// The UI and sync share the same write. Never advance the sync baseline
// past a local save that failed, or a reload could look like a fresh edit.
let lastWrite: { book: Book; commit: Promise<void> } | undefined;
export function saveBook(book: Book) {
  if (lastWrite?.book === book) return lastWrite.commit;
  const commit = writeBook(book).catch(() => {
    if (lastWrite?.book === book) lastWrite = undefined;
    throw Error(
      "Unable to save on this device. Export your cookbook and free up space before syncing.",
    );
  });
  lastWrite = { book, commit };
  return commit;
}

async function writeBook(book: Book) {
  const raw = JSON.stringify(book);
  const size = new TextEncoder().encode(raw).length;
  if (size > maxBytes) throw Error("The cookbook is full.");
  if (!expanded && size <= 800_000) {
    try {
      localStorage.setItem(bookKey, raw);
      return;
    } catch {
      /* A full localStorage area can still have IndexedDB space. */
    }
  }
  expanded = true;
  await set("current", raw, store);
  // A cached older build must stop and ask for recovery instead of syncing
  // the last small book as if the missing recipes had been deleted.
  try {
    localStorage.setItem(bookKey, JSON.stringify({ storage: "indexedDB" }));
  } catch {
    /* IndexedDB committed. */
  }
}

export async function snapshot(book: Book) {
  if (!validBook(book)) throw Error("Unable to back up this cookbook.");
  await set("recovery", JSON.stringify({ version: 1, book }), store);
}
export async function previousBook() {
  return (
    (await get<string>("recovery", store)) ?? localStorage.getItem(recoveryKey)
  );
}
export async function preserveDamaged() {
  const stored = await get<string>("current", store);
  const raw = stored ?? localStorage.getItem(bookKey);
  if (raw !== null) await set("damaged", raw, store);
}
