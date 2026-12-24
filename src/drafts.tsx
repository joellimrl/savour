import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createStore, entries, promisifyRequest } from "idb-keyval";
import { ChevronRight, FilePenLine } from "lucide-react";
import { validBook } from "./cookbook";
import { categories, localId, type Recipe, type RecipeText } from "./model";
import type { ImportedRecipe, Script } from "./device";
import type { ImportDraft } from "./importEstimates";

export type WorkInProgress = {
  mode: "write" | "paste" | "link";
  text: string;
  link: string;
  multiple?: ImportedRecipe;
  post: ImportDraft | null;
  author: string;
  rememberName: boolean;
  draft: { title: string; ingredients: string; steps: string };
  english: RecipeText;
  includeEnglish: boolean;
  auto: boolean;
  script?: Script;
  photo?: string;
  minutes: string;
  servings: string;
  pieces: string;
  category: string;
};

type RecipeDraft = {
  kind: "recipe";
  original: Recipe | null;
  form: WorkInProgress;
};
type EnglishDraft = {
  kind: "english";
  original: Recipe;
  english: RecipeText;
  script?: Script;
};
export type LocalDraft = RecipeDraft | EnglishDraft;
type Entry = { draft: LocalDraft; revision: string; savedAt: number };
const db = createStore("savour-drafts-v1", "drafts");
export const editKey = (recipe: Recipe | null) =>
  recipe ? "edit:" + recipe.id : "new";
export const englishKey = (recipe: Recipe) => "english:" + recipe.id;
const keyFor = (d: LocalDraft) =>
  d.kind === "recipe" ? editKey(d.original) : englishKey(d.original);

const strings = (value: unknown) =>
  Array.isArray(value) && value.every((x) => typeof x === "string");
const recipeText = (value: RecipeText) =>
  value &&
  typeof value.title === "string" &&
  strings(value.ingredients) &&
  strings(value.steps);
function validEntry(key: string, entry: Entry) {
  const d = entry?.draft;
  if (
    !d ||
    typeof entry.revision !== "string" ||
    !Number.isFinite(entry.savedAt)
  )
    return false;
  if (
    d.original !== null &&
    !validBook({
      recipes: [d.original],
      favourites: [],
      meals: [],
      groceries: [],
    })
  )
    return false;
  if (d.kind === "english")
    return (
      !!d.original && key === englishKey(d.original) && recipeText(d.english)
    );
  if (d.kind !== "recipe" || key !== editKey(d.original)) return false;
  const f = d.form;
  return (
    f &&
    f.draft &&
    ["write", "paste", "link"].includes(f.mode) &&
    categories.some((c) => c === f.category) &&
    recipeText(f.english) &&
    [
      f.draft.title,
      f.draft.ingredients,
      f.draft.steps,
      f.author,
      f.minutes,
      f.servings,
      f.pieces,
      f.text,
      f.link,
    ].every((s) => typeof s === "string") &&
    [f.rememberName, f.includeEnglish, f.auto].every(
      (x) => typeof x === "boolean",
    ) &&
    (f.photo === undefined ||
      /^data:image\/jpeg;base64,\/9j\//.test(f.photo)) &&
    (!f.post ||
      (recipeText(f.post) &&
        typeof f.post.source === "string" &&
        typeof f.post.caption === "string" &&
        (!f.post.unplaced || strings(f.post.unplaced)))) &&
    (!f.multiple ||
      (Array.isArray(f.multiple.choices) &&
        f.multiple.choices.every(recipeText)))
  );
}

// A reload can interrupt the IndexedDB delete after the book has committed.
// Keep only revision IDs in a synchronous receipt until cleanup succeeds.
const receiptKey = (key: string) => "savour.savedDraft." + key;
function receipt(key: string) {
  try {
    return localStorage.getItem(receiptKey(key));
  } catch {
    return null;
  }
}
export async function loadDrafts() {
  const saved = new Map<string, Entry>();
  let failed = false;
  try {
    for (const [key, entry] of await entries<string, Entry>(db)) {
      if (validEntry(key, entry)) saved.set(key, entry);
      else failed = true;
    }
  } catch {
    failed = true;
  }
  const drafts = new DraftStore(saved, failed);
  for (const [key, entry] of saved) {
    if (receipt(key)?.split(",").includes(entry.revision))
      await drafts.change(key);
  }
  return drafts;
}

// Only the draft shelf, status and update controls need to render on each
// keystroke. Keep the cookbook, sync baseline and draft snapshots separate.
export class DraftStore {
  private persisted: Map<string, Entry>;
  private latest: Map<string, Entry>;
  private writing = new Map<string, Set<string>>();
  private listeners = new Set<() => void>();
  private state: {
    items: Map<string, Entry>;
    pending: Set<string>;
    errors: Set<string>;
    failed: boolean;
  };

  constructor(saved: Map<string, Entry>, failed: boolean) {
    this.persisted = new Map(saved);
    this.latest = new Map(saved);
    this.state = {
      items: saved,
      failed,
      pending: new Set(),
      errors: new Set(),
    };
  }

  snapshot = () => this.state;
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => {
      this.listeners.delete(notify);
    };
  };
  private update(
    key: string,
    entry: Entry | undefined,
    status: "pending" | "saved" | "failed",
  ) {
    const { items, pending, errors } = this.state;
    const next = new Map(items);
    if (entry) next.set(key, entry);
    else if (status === "saved") next.delete(key);
    const waiting = new Set(pending);
    const failed = new Set(errors);
    if (status === "pending") waiting.add(key);
    else waiting.delete(key);
    if (status === "failed") failed.add(key);
    if (status === "saved") failed.delete(key);
    this.state = {
      ...this.state,
      items: next,
      pending: waiting,
      errors: failed,
    };
    this.listeners.forEach((notify) => notify());
  }
  get(key: string) {
    return this.latest.get(key)?.draft;
  }

  // Transactions run in order. Check the last committed revision inside
  // each write so a stale tab can neither overwrite nor delete another draft.
  async change(key: string, draft?: LocalDraft) {
    const entry = draft && { draft, revision: localId(), savedAt: Date.now() };
    const marker = entry ? null : receipt(key);
    if (entry) {
      const revisions = this.writing.get(key) ?? new Set<string>();
      this.writing.set(key, revisions.add(entry.revision));
    }
    if (entry) this.latest.set(key, entry);
    else this.latest.delete(key);
    this.update(key, entry, "pending");
    let committed = entry;
    try {
      await db("readwrite", (store) => {
        const request = store.get(key);
        const tx = store.transaction;
        request.onsuccess = () => {
          const stored = request.result as Entry | undefined;
          if (stored?.revision !== this.persisted.get(key)?.revision) {
            // When discarding our tab's work, keep the other tab's copy.
            if (!entry && (!stored || validEntry(key, stored)))
              committed = stored;
            else tx.abort();
            return;
          }
          try {
            if (entry) store.put(entry, key);
            else store.delete(key);
          } catch {
            tx.abort();
          }
        };
        return promisifyRequest(tx);
      });
      if (committed) this.persisted.set(key, committed);
      else this.persisted.delete(key);
      if (marker && marker === receipt(key)) {
        try {
          localStorage.removeItem(receiptKey(key));
        } catch {
          /* Only exact matches are considered on restart. */
        }
      }
      if (this.latest.get(key) === entry) {
        if (committed) this.latest.set(key, committed);
        this.update(key, committed, "saved");
      }
      return true;
    } catch {
      if (this.latest.get(key) === entry) {
        const recover = entry ?? this.state.items.get(key);
        if (recover) this.latest.set(key, recover);
        this.update(key, recover, "failed");
      }
      return false;
    } finally {
      if (entry) {
        const revisions = this.writing.get(key);
        revisions?.delete(entry.revision);
        if (!revisions?.size) this.writing.delete(key);
      }
    }
  }
  clearAfterSave(key: string, commit: Promise<void>) {
    const saved = this.latest.get(key);
    if (!saved) return;
    void commit.then(
      () => {
        if (this.latest.get(key) !== saved) return;
        const ids = new Set(this.writing.get(key));
        const last = this.persisted.get(key);
        if (last) ids.add(last.revision);
        try {
          localStorage.setItem(receiptKey(key), [...ids].join(","));
        } catch {
          /* IndexedDB still works if localStorage is full. */
        }
        void this.change(key);
      },
      () => {},
    ); // A failed cookbook write must leave recovery intact.
  }
}
export const DraftContext = createContext<DraftStore | null>(null);
export const useDrafts = () => useContext(DraftContext)!;
export function useDraftSnapshot() {
  const drafts = useDrafts();
  return useSyncExternalStore(drafts.subscribe, drafts.snapshot);
}

// Capture committed form values, including asynchronous English and photo
// updates, without saving a pristine editor or replaying an import on reload.
export function useAutosave(snapshot: () => LocalDraft | undefined) {
  const drafts = useDrafts();
  const last = useRef<{ text: string; slot?: string }>(undefined);
  useLayoutEffect(() => {
    const draft = snapshot();
    const text = JSON.stringify(draft ?? null);
    const previous = last.current;
    if (previous?.text === text) return;
    last.current = { text, slot: draft && keyFor(draft) };
    if (!previous) return;
    if (draft) void drafts.change(keyFor(draft), draft);
    else if (previous.slot) void drafts.change(previous.slot);
  });
}

export function DraftStatus({
  slot,
  resumed,
  discard,
}: {
  slot: string;
  resumed: boolean;
  discard: () => void;
}) {
  const drafts = useDrafts();
  const { items, errors, pending } = useDraftSnapshot();
  const [confirm, setConfirm] = useState(false);
  if (!items.has(slot)) return null;
  return (
    <div className="draft-status">
      {confirm ? (
        <>
          <span>Discard unsaved changes?</span>
          <button type="button" onClick={() => setConfirm(false)}>
            Keep editing
          </button>
          <button
            type="button"
            className="danger"
            disabled={pending.has(slot)}
            onClick={async () => {
              if (await drafts.change(slot)) discard();
              else setConfirm(false);
            }}
          >
            Discard
          </button>
        </>
      ) : (
        <>
          {errors.has(slot) ? (
            <span role="alert">
              Draft only in this tab. Check device storage and other open tabs
              before closing.
            </span>
          ) : (
            <span>
              {pending.has(slot)
                ? "Saving draft…"
                : resumed
                  ? "Draft resumed on this device"
                  : "Draft saved on this device"}
            </span>
          )}
          <button type="button" onClick={() => setConfirm(true)}>
            Discard draft
          </button>
        </>
      )}
    </div>
  );
}

export function DraftShelf({ resume }: { resume: (d: LocalDraft) => void }) {
  const { items, failed, errors } = useDraftSnapshot();
  if (!items.size && !failed && !errors.size) return null;
  return (
    <section className="draft-shelf" aria-label="Recipe drafts">
      {failed && (
        <p role="alert">
          Some local drafts could not be opened. Your cookbook is still
          available.
        </p>
      )}
      {errors.size > 0 && (
        <p role="alert">
          Draft changes couldn’t be saved on this device. Keep this tab open and
          check storage or other tabs.
        </p>
      )}
      {[...items]
        .sort((a, b) => b[1].savedAt - a[1].savedAt)
        .map(([key, { draft: d }]) => {
          const title =
            d.kind === "english"
              ? d.original.title
              : d.form.draft.title.trim() ||
                d.original?.title ||
                (d.form.link
                  ? "Post link"
                  : d.form.text.trim().split("\n")[0] || "Untitled recipe");
          return (
            <button key={key} onClick={() => resume(d)}>
              <FilePenLine aria-hidden="true" />
              <span>
                <small>
                  {d.kind === "english"
                    ? "English draft"
                    : d.original
                      ? "Recipe edit"
                      : "New recipe draft"}
                </small>
                <strong>{title}</strong>
              </span>
              Resume <ChevronRight aria-hidden="true" />
            </button>
          );
        })}
    </section>
  );
}
