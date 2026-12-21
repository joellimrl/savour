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
import { differences, snapshot, validBook, sizeOf, maxBytes } from "./cookbook";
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
const describe = (b: Book) =>
  [
    b.recipes.length + " personal recipes",
    b.favourites.length + " favourites",
    b.meals.length + " meals",
    b.groceries.length + " items",
  ].join(" · ");
export function Sync({
  book,
  apply,
  history,
  setHistory,
  onPair,
  notify,
}: {
  book: Book;
  apply: (b: Book) => void;
  history: string | null;
  setHistory: (recipeId: string | null) => void;
  onPair: (paired: boolean) => void;
  notify: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [device, setDevice] = useState<Connection>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState<Snapshot>();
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
    replace: boolean | "restored" = false,
  ) {
    if (!validBook(data))
      throw Error("The cloud cookbook is invalid. Local data is unchanged.");
    const next = { ...c, revision, base: JSON.stringify(data) };
    const before = current.current;
    if (replace) {
      if (replace !== "restored") snapshot(before);
      current.current = data;
      apply(data);
    }
    await remember(next);
    startingBook.current = data;
    connect(next);
    setConflict(undefined);
  }
  async function push(c: Connection, revision: number, previous: Book) {
    const local = current.current;
    try {
      const result = await saveRemote(c, local, revision, previous);
      await accept(c, local, result.revision);
    } catch (e) {
      if (e instanceof SyncError && e.status === 409) {
        const updated = await readRemote(c);
        if (updated.data && validBook(updated.data)) {
          setConflict(updated);
          return;
        }
      }
      throw e;
    }
  }
  async function reconcile(c: Connection) {
    const remote = await readRemote(c);
    c = { ...c, translation: remote.translation === true };
    if (remote.data !== null && !validBook(remote.data))
      throw Error("The cloud cookbook is invalid. Local data is unchanged.");
    const local = JSON.stringify(current.current);
    if (remote.data) {
      const content = JSON.stringify(remote.data);
      if (local === content) return accept(c, current.current, remote.revision);
      if (local === c.base)
        return accept(c, remote.data, remote.revision, true);
      const startedWith = new Map(
        startingBook.current.recipes.map((r) => [r.id, r]),
      );
      const lostData = remote.data.recipes.some((r) => {
        const prev = startedWith.get(r.id);
        return (
          !prev ||
          (r.english && !prev.english) ||
          (r.photo && !prev.photo) ||
          (r.author && !prev.author)
        );
      });
      if (lostData || remote.revision !== c.revision || content !== c.base) {
        setConflict(remote);
        return;
      }
    }
    await push(c, remote.revision, remote.data ?? initialBook);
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
      snapshot(before);
      const result = await restoreVersion(c, id);
      if (current.current !== before || result.revision !== revision + 1)
        throw Error(
          "The cookbook changed. Sync again to review both versions.",
        );
      await accept(c, next, result.revision, "restored");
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
  const title = busy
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
                <button
                  className="secondary full"
                  onClick={() => setHistory("")}
                >
                  <History /> Recipe history
                </button>
                {conflict?.data ? (
                  <>
                    <h3>Two versions of your cookbook</h3>
                    <p>
                      Changed ·{" "}
                      {differences(book, conflict.data).slice(0, 8).join(", ")}
                    </p>
                    <p>
                      Choose which version to keep on all devices. This replaces
                      the other copy.
                    </p>
                    <p>
                      <strong>This device</strong>
                      <br />
                      {describe(book)}
                    </p>
                    <p>
                      <strong>Cloud</strong>
                      <br />
                      {describe(conflict.data)}
                    </p>
                    <div className="actions">
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() =>
                          run(() => {
                            snapshot(conflict.data!);
                            return push(
                              device,
                              conflict.revision,
                              conflict.data!,
                            );
                          })
                        }
                      >
                        Use this device
                      </button>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          run(() =>
                            accept(
                              device,
                              conflict.data!,
                              conflict.revision,
                              true,
                            ),
                          )
                        }
                      >
                        Use cloud version
                      </button>
                    </div>
                  </>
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
                      JSON.stringify(initialBook),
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
                <button disabled={!ready || busy} className="primary full">
                  Pair device
                </button>
                <p>
                  You can also keep using Savour on this device without pairing.
                </p>
              </form>
            )}
            {error && <p role="alert">{error}</p>}
            <AuthorSettings />
            <Backup book={book} restore={apply} busy={busy || !!conflict} />
          </div>
        </Dialog>
      )}
    </>
  );
}
