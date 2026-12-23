import { useEffect, useState, useRef } from "react";
import {
  Cloud,
  CloudCheck,
  CloudOff,
  RefreshCw,
  CloudAlert,
  History,
} from "lucide-react";
import type { Book, Recipe } from "./model";
import { RecipeHistory } from "./RecipeHistory";
import { Dialog } from "./panels";
import { Backup } from "./Backup";
import { AuthorSettings } from "./Author";
import { AppUpdate } from "./AppUpdate";
import { validBook, sizeOf, maxBytes } from "./cookbook";
import { snapshot, saveBook } from "./storage";
import { mergeBooks, type Choices, type Conflict } from "./merge";
import { ConflictReview } from "./ConflictReview";
import {
  forget,
  loadConnection,
  pair,
  readRemote,
  restoreVersion,
  remember,
  saveRemote,
  SyncError,
  type Connection,
  type Snapshot,
} from "./device";

export const initialBook: Book = {
  recipes: [],
  favourites: ["ramen", "tacos", "cake"],
  meals: [],
  groceries: [],
};
type Review = { remote: Snapshot; local: Book; conflicts: Conflict[] };
function SetupKey() {
  return (
    <label>
      Setup key
      <input
        required
        type="password"
        name="key"
        placeholder="Paste your setup key"
        autoComplete="off"
        spellCheck={false}
      />
    </label>
  );
}

export function Sync({
  book,
  saving,
  hasDrafts,
  saveFailed,
  apply,
  history,
  setHistory,
  onPair,
  notify,
}: {
  book: Book;
  saving: boolean;
  hasDrafts: boolean;
  saveFailed: boolean;
  apply: (b: Book) => void;
  history: string | null;
  setHistory: (recipeId: string | null) => void;
  onPair: (paired: boolean) => void;
  notify: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [device, setDevice] = useState<Connection>();
  const [replaced, setReplaced] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState<Review>();
  const [ready, setReady] = useState(false);
  const current = useRef(book);
  // At startup a cached legacy editor may have stripped data before this version loaded.
  // Only infer intent for removals observed in this session. Otherwise ask the user.
  const startingBook = useRef(book);
  current.current = book;
  const active = useRef(false);
  const again = useRef(false);
  const deviceRef = useRef<Connection | undefined>(undefined);
  function connect(c?: Connection) {
    deviceRef.current = c;
    setDevice(c);
    onPair(!!c);
  }
  function fail(e: unknown) {
    setError(
      e instanceof SyncError
        ? e.message
        : e instanceof Error && e.constructor === Error
          ? e.message
          : "Could not connect. Check your network and browser storage. Your local changes are still here.",
    );
  }
  async function run(task: () => Promise<void>) {
    if (active.current) {
      again.current = true;
      return;
    }
    active.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      active.current = false;
      setBusy(false);
      if (again.current) {
        again.current = false;
        void refresh();
      }
    }
  }
  async function accept(
    c: Connection,
    data: Book,
    revision: number,
    before: Book,
    backedUp = false,
  ) {
    const next = { ...c, revision, base: JSON.stringify(data) };
    const replace = data !== before && JSON.stringify(before) !== next.base;
    if (replace) {
      if (!backedUp) await snapshot(before);
      if (current.current !== before) {
        again.current = true;
        return;
      }
      await saveBook(data);
      if (current.current !== before) {
        again.current = true;
        return;
      }
      current.current = data;
      apply(data);
    }
    await remember(next);
    startingBook.current = data;
    connect(next);
    setConflict(undefined);
  }

  async function reconcile(
    c: Connection,
    decision?: { review: Review; choices: Choices },
    retries = 2,
  ): Promise<void> {
    const remote = await readRemote(c);
    c = { ...c, translation: remote.translation === true };
    if (
      !Number.isSafeInteger(remote.revision) ||
      remote.revision < c.revision ||
      (remote.data === null
        ? remote.revision !== 0
        : !validBook(remote.data) || sizeOf(remote.data) > maxBytes)
    )
      throw Error("The cloud cookbook is invalid. Local data is unchanged.");
    const local = current.current;
    const localText = JSON.stringify(local);
    const previous = remote.data ?? initialBook;
    const cloudText = JSON.stringify(previous);
    let data = local;
    let mixed = false;
    if (remote.data) {
      if (localText === cloudText) {
        setConflict(undefined);
        if (
          c.base === cloudText &&
          deviceRef.current?.revision === remote.revision &&
          deviceRef.current?.translation === c.translation
        )
          return;
        return accept(c, local, remote.revision, local);
      }
      if (localText === c.base)
        return accept(c, previous, remote.revision, local);
      const base = JSON.parse(c.base);
      if (!validBook(base))
        throw Error(
          "Unable to compare the last synced cookbook. Export a backup before pairing again.",
        );
      const validDecision =
        decision &&
        decision.review.remote.revision === remote.revision &&
        decision.review.local === local;
      const choices = validDecision ? decision.choices : {};
      const merged = mergeBooks(
        base,
        local,
        previous,
        startingBook.current,
        choices,
      );
      if (merged.conflicts.some((item) => !choices[item.key])) {
        setConflict({ remote, local, conflicts: merged.conflicts });
        if (decision)
          setError("New changes arrived. Review the latest versions.");
        return;
      }
      if (cloudText !== c.base || merged.conflicts.length) data = merged.book;
      if (!validBook(data) || sizeOf(data) > maxBytes)
        throw Error(
          "Combined changes exceed the cookbook limit. Export a backup and free up space. Neither version was replaced.",
        );
      const combined = JSON.stringify(data);
      if (combined === cloudText)
        return accept(c, previous, remote.revision, local);
      mixed = combined !== localText;
    }
    await saveBook(local);
    if (mixed) await snapshot(local);
    if (current.current !== local) {
      again.current = true;
      return;
    }
    try {
      const result = await saveRemote(c, data, remote.revision, previous);
      if (result.revision !== remote.revision + 1)
        throw Error("Unexpected sync response. Sync again.");
      // A draft saved during a merged upload still needs the original common
      // base. Recompute against the committed server copy before adopting it.
      if (mixed && current.current !== local) {
        again.current = true;
        return;
      }
      await accept(c, data, result.revision, local, mixed);
      if (mixed) notify("Changes merged");
    } catch (e) {
      if (e instanceof SyncError && e.status === 409 && retries > 0)
        return reconcile(c, undefined, retries - 1);
      throw e;
    }
  }
  function refresh() {
    const c = deviceRef.current;
    if (c) void run(() => reconcile(c));
  }
  function restore(id: string, revision: number, recipe: Recipe) {
    const c = deviceRef.current;
    const before = current.current;
    if (
      !c ||
      active.current ||
      conflict ||
      c.revision !== revision ||
      JSON.stringify(before) !== c.base
    ) {
      setError("Sync the cookbook and reopen history before restoring.");
      return;
    }
    void run(async () => {
      const recipes = before.recipes.slice();
      const index = recipes.findIndex((r) => r.id === recipe.id);
      if (index < 0) recipes.unshift(recipe);
      else recipes[index] = recipe;
      const next = { ...before, recipes };
      if (!validBook(next) || sizeOf(next) > maxBytes)
        throw Error(
          "This version won't fit in the cookbook. Free up space first.",
        );
      // Reserve a local recovery copy before changing the server. Only the ID
      // is sent. The server selects the saved version and checks the revision.
      await snapshot(before);
      const result = await restoreVersion(c, id);
      if (current.current !== before || result.revision !== revision + 1)
        throw Error(
          "The cookbook changed. Sync again to review both versions.",
        );
      await accept(c, next, result.revision, before, true);
      setHistory(null);
      setOpen(false);
      notify("Recipe restored");
    });
  }
  useEffect(() => {
    let live = true;
    loadConnection()
      .then((c) => {
        if (!live) return;
        connect(c);
        setReady(true);
        if (c) refresh();
      })
      .catch(() => {
        if (live) {
          setReady(true);
          setError("Enable browser storage to use sync.");
        }
      });
    const resume = () => {
      if (!document.hidden) refresh();
    };
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      live = false;
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
  useEffect(() => {
    if (
      !deviceRef.current ||
      conflict ||
      JSON.stringify(book) === deviceRef.current.base
    )
      return;
    const timer = setTimeout(refresh, 700);
    return () => clearTimeout(timer);
  }, [book]);
  const pending = device && JSON.stringify(book) !== device.base;
  const needsSync = !!(pending || conflict || saveFailed || saving);
  const title = saving
    ? "Saving on device"
    : busy
      ? "Syncing"
      : error
        ? "Sync paused"
        : conflict
          ? "Review changes"
          : device
            ? pending
              ? "Changes pending"
              : "Synced"
            : "Connect a device";
  const Icon = busy
    ? RefreshCw
    : error
      ? CloudOff
      : conflict
        ? CloudAlert
        : device && !pending
          ? CloudCheck
          : Cloud;
  return (
    <>
      <button
        aria-label="Cookbook sync"
        className={"sync-button " + (error || conflict ? "attention" : "")}
        title={title}
        onClick={() => setOpen(true)}
      >
        <Icon />
      </button>
      {history !== null && device && (
        <Dialog
          close={() => {
            if (!busy) setHistory(null);
          }}
        >
          <RecipeHistory
            device={device}
            book={book}
            initialId={history}
            busy={busy}
            problem={
              error ||
              (conflict || pending
                ? "Sync your changes before restoring a recipe."
                : "")
            }
            restore={restore}
            sync={refresh}
          />
        </Dialog>
      )}
      {open && history === null && (
        <Dialog close={() => setOpen(false)}>
          <div className="pad sync-panel">
            <h2 id="panel-title">Cookbook sync</h2>
            {device ? (
              <>
                <p>
                  <strong>{device.name}</strong> · {title}
                </p>
                {device.translation ? (
                  <p className="translation-ready" role="status">
                    Online translation enabled
                    {replaced && (
                      <small>
                        Pairing updated. The owner can revoke the old connection
                        ending in {replaced} using /savour devices in Telegram.
                      </small>
                    )}
                  </p>
                ) : (
                  <div className="pairing-update">
                    <strong>Online translation unavailable</strong>
                    <p>
                      {needsSync
                        ? "Sync your changes before updating this pairing."
                        : "Older setup keys allow imports without translation."}
                    </p>
                    <details>
                      <summary>Update pairing</summary>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (busy || needsSync) return;
                          const key = String(
                            new FormData(e.currentTarget).get("key"),
                          ).trim();
                          void run(async () => {
                            const next = await pair(key, device.name, device);
                            connect(next);
                            setReplaced(device.id.slice(-6));
                            await reconcile(next);
                          });
                        }}
                      >
                        <p>
                          The cookbook owner can send <strong>/savour</strong>{" "}
                          to StreetBot in a private Telegram chat. Paste a fresh
                          key for this device within 15 minutes. Keep this
                          pairing until the new key is verified.
                        </p>
                        <SetupKey />
                        <button
                          disabled={busy || needsSync}
                          className="secondary full"
                        >
                          Enable online translation
                        </button>
                      </form>
                    </details>
                  </div>
                )}
                {error && <p role="alert">{error}</p>}
                <button
                  className="secondary full"
                  onClick={() => setHistory("")}
                >
                  <History /> Recipe history
                </button>
                {conflict ? (
                  conflict.local === book ? (
                    <ConflictReview
                      key={conflict.remote.revision}
                      items={conflict.conflicts}
                      busy={busy}
                      resolve={(choices) =>
                        void run(() =>
                          reconcile(device, { review: conflict, choices }),
                        )
                      }
                    />
                  ) : (
                    <button
                      className="primary full"
                      disabled={busy}
                      onClick={refresh}
                    >
                      Review latest changes
                    </button>
                  )
                ) : (
                  <>
                    <p>
                      Recipes, favourites, planned meals and shopping items sync
                      after changes and when you return to Savour.
                    </p>
                    <button
                      className="primary full"
                      disabled={busy}
                      onClick={refresh}
                    >
                      Sync now
                    </button>
                  </>
                )}
                <p>
                  Disconnecting keeps this local copy. Contact the cookbook
                  owner to revoke access.
                </p>
                <button
                  className="secondary full"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await forget();
                      connect();
                      setReplaced("");
                      setConflict(undefined);
                    })
                  }
                >
                  Disconnect device
                </button>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  void run(async () => {
                    const c = await pair(
                      String(form.get("key")).trim(),
                      String(form.get("name")).trim(),
                      { base: JSON.stringify(initialBook), revision: 0 },
                    );
                    connect(c);
                    await reconcile(c);
                  });
                }}
              >
                <p>
                  Enter the setup key from the cookbook owner within 15 minutes.
                  Each browser needs its own key.
                </p>
                <label>
                  Device name
                  <input
                    required
                    maxLength={60}
                    name="name"
                    defaultValue={
                      /Android/i.test(navigator.userAgent)
                        ? "Android phone"
                        : /iPhone/i.test(navigator.userAgent)
                          ? "iPhone"
                          : "My browser"
                    }
                  />
                </label>
                <SetupKey />
                <button disabled={!ready || busy} className="primary full">
                  Pair device
                </button>
                <p>
                  You can also keep using Savour on this device without pairing.
                </p>
              </form>
            )}
            {!device && error && <p role="alert">{error}</p>}
            <AuthorSettings />
            <Backup book={book} restore={apply} busy={busy || !!conflict} />
            <AppUpdate
              blocked={
                hasDrafts
                  ? "Save or discard your recipe draft before reloading."
                  : saveFailed
                    ? "Back up your cookbook and fix the save error before reloading."
                    : conflict
                      ? "Resolve cookbook changes before reloading."
                      : busy || saving
                        ? "Wait for saving and sync to finish."
                        : ""
              }
            />
          </div>
        </Dialog>
      )}
    </>
  );
}
