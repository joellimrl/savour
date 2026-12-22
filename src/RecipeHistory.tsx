import { recipeTime } from "./importEstimates";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  readHistory,
  readVersion,
  SyncError,
  type RecipeEvent,
  type Connection,
} from "./device";
import type { Book, Recipe } from "./model";
import { validBook } from "./cookbook";
import "./history.css";

const actions = {
  created: ["Added", Plus],
  edited: ["Edited", Pencil],
  deleted: ["Deleted", Trash2],
  restored: ["Restored", RotateCcw],
  prior: ["Before first edit", History],
} as const;
const when = (time: number) =>
  new Date(time).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

function Credit({ event: e }: { event: RecipeEvent }) {
  return (
    <small>
      {e.action !== "prior" && (
        <>
          <bdi>{e.actor || e.device}</bdi>
          {e.actor && (
            <>
              {" "}
              · <bdi>{e.device}</bdi>
            </>
          )}{" "}
          ·{" "}
        </>
      )}
      {when(e.at)}
    </small>
  );
}

function SavedRecipe({ recipe }: { recipe: Recipe }) {
  const [english, setEnglish] = useState(false);
  const text = (english && recipe.english) || recipe;
  return (
    <section className="history-preview">
      {recipe.photo && <img src={recipe.photo} alt="Saved recipe" />}
      <h3>{text.title}</h3>
      <p>
        {recipe.author && (
          <>
            By <bdi>{recipe.author}</bdi> ·{" "}
          </>
        )}
        {recipeTime(recipe)} · {recipe.servings}{" "}
        {recipe.servings === 1 ? "serving" : "servings"} · {recipe.category}
        {recipe.yieldPieces && <> · {recipe.yieldPieces} pieces</>}
      </p>
      {recipe.english && (
        <div className="languages" role="group" aria-label="Saved language">
          <button aria-pressed={!english} onClick={() => setEnglish(false)}>
            Original
          </button>
          <button aria-pressed={english} onClick={() => setEnglish(true)}>
            English
          </button>
        </div>
      )}
      <h4>Ingredients</h4>
      <ul>
        {text.ingredients.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
      <h4>Steps</h4>
      <ol>
        {text.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {recipe.source && (
        <a
          className="post-link"
          href={recipe.source}
          target="_blank"
          rel="noopener noreferrer"
        >
          View original post
        </a>
      )}
    </section>
  );
}

export function RecipeHistory({
  device,
  book,
  initialId,
  problem,
  busy,
  restore,
  sync,
}: {
  device: Connection;
  book: Book;
  initialId: string;
  problem: string;
  busy: boolean;
  restore: (id: string, revision: number, recipe: Recipe) => void;
  sync: () => void;
}) {
  const [focus, setFocus] = useState(initialId);
  const [query, setQuery] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [events, setEvents] = useState<RecipeEvent[]>();
  const [selected, setSelected] = useState<RecipeEvent>();
  const [preview, setPreview] = useState<{
    recipe: Recipe;
    revision: number;
  }>();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirm) confirmation.current?.scrollIntoView({ block: "nearest" });
  }, [confirm]);

  useEffect(() => {
    const job = new AbortController();
    setError("");
    setConfirm(false);
    setPreview(undefined);
    heading.current?.focus();
    async function load() {
      if (selected) {
        const result = await readVersion(device, selected.id, job.signal);
        if (
          result.recipe?.id !== selected.recipeId ||
          !validBook({
            recipes: [result.recipe],
            groceries: [],
            meals: [],
            favourites: [],
          })
        )
          throw Error();
        if (!job.signal.aborted) setPreview(result);
      } else {
        const response = await readHistory(device, job.signal);
        if (!Array.isArray(response.events)) throw Error();
        if (!job.signal.aborted) setEvents(response.events);
      }
    }
    void load().catch((e) => {
      if (!job.signal.aborted)
        setError(
          e instanceof SyncError
            ? e.message
            : "Could not load recipe history. Check your connection.",
        );
    });
    return () => job.abort();
  }, [device.id, device.revision, selected, retry]);

  // Use the latest synced event for each recipe, even if the local book is stale.
  const latest = new Map<string, RecipeEvent>();
  for (const e of events || []) {
    if (!latest.has(e.recipeId)) latest.set(e.recipeId, e);
  }
  const matches = events?.filter(
    (e) =>
      (!focus || e.recipeId === focus) &&
      (!deleted || (e.action === "deleted" && latest.get(e.recipeId) === e)) &&
      [e.title, e.actor, e.device, ...e.fields]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const current = book.recipes.find((r) => r.id === selected?.recipeId);
  const same =
    preview && JSON.stringify(current) === JSON.stringify(preview.recipe);
  const stale = preview && preview.revision !== device.revision;
  const name =
    book.recipes.find((r) => r.id === focus)?.title ||
    events?.find((e) => e.recipeId === focus)?.title;
  return (
    <div className="pad recipe-history">
      <h2 id="panel-title" tabIndex={-1} ref={heading}>
        Recipe history
      </h2>
      {selected ? (
        <>
          <button
            className="history-back"
            disabled={busy}
            onClick={() => {
              setPreview(undefined);
              setSelected(undefined);
            }}
          >
            <ArrowLeft /> Back to activity
          </button>
          <div className="history-info">
            <strong>
              {actions[selected.action][0]}
              {selected.action === "deleted" && " · Last saved version"}
            </strong>
            <Credit event={selected} />
            {selected.fields.length > 0 && (
              <span>Changed {selected.fields.join(", ").toLowerCase()}</span>
            )}
          </div>
          {preview && (
            <>
              <SavedRecipe recipe={preview.recipe} />
              {problem || stale ? (
                <>
                  <p role="alert">
                    {problem ||
                      "A newer cookbook is available. Sync before restoring."}
                  </p>
                  <button
                    className="secondary full"
                    disabled={busy}
                    onClick={sync}
                  >
                    Sync now
                  </button>
                </>
              ) : same ? (
                <p>This version is already in your cookbook.</p>
              ) : confirm ? (
                <>
                  <p role="status">
                    {current
                      ? "Replace “" +
                        current.title +
                        "” with this version? The current recipe will remain in history."
                      : "Return this recipe to the cookbook? Previous meal plans and favourites won’t be added back."}{" "}
                    Other recipes stay unchanged.
                  </p>
                  <div className="actions" ref={confirmation}>
                    <button
                      className="secondary"
                      autoFocus
                      disabled={busy}
                      onClick={() => setConfirm(false)}
                    >
                      Cancel
                    </button>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        restore(selected.id, preview.revision, preview.recipe)
                      }
                    >
                      Confirm restore
                    </button>
                  </div>
                </>
              ) : (
                <button
                  className="primary full"
                  disabled={busy}
                  onClick={() => setConfirm(true)}
                >
                  <RotateCcw />
                  Restore this version
                </button>
              )}
            </>
          )}
        </>
      ) : (
        <>
          {focus ? (
            <>
              <button
                className="history-back"
                onClick={() => {
                  setFocus("");
                  setQuery("");
                  setDeleted(false);
                }}
              >
                <ArrowLeft /> All recipes
              </button>
              <h3>{name}</h3>
            </>
          ) : (
            <div className="languages" role="group" aria-label="History view">
              <button aria-pressed={!deleted} onClick={() => setDeleted(false)}>
                All activity
              </button>
              <button aria-pressed={deleted} onClick={() => setDeleted(true)}>
                Deleted
              </button>
            </div>
          )}
          <input
            type="search"
            aria-label="Search history"
            placeholder="Recipe, person or device"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <p className="history-note">
            {deleted
              ? "Deleted recipes stay available for up to 30 days."
              : "Synced changes from paired devices. Open a version to preview or restore it."}
          </p>
          {matches?.length === 0 && (
            <p>
              {query
                ? "No matching changes."
                : deleted
                  ? "No deleted recipes to restore."
                  : "No changes recorded yet. History starts with your next synced recipe change."}
            </p>
          )}
          {matches?.map((e) => {
            const [action, Icon] = actions[e.action];
            return (
              <button
                className="history-event"
                key={e.id}
                disabled={!e.available}
                onClick={() => {
                  setPreview(undefined);
                  setSelected(e);
                }}
              >
                <Icon aria-hidden="true" />
                <span>
                  <span className="history-action">
                    {action}
                    {e.fromRevision && " from revision " + e.fromRevision}
                  </span>
                  <strong>{e.title}</strong>
                  <Credit event={e} />
                  {e.fields.length > 0 && <small>{e.fields.join(" · ")}</small>}
                  {!e.available && <small>Preview expired</small>}
                </span>
                {e.available && <ChevronRight aria-hidden="true" />}
              </button>
            );
          })}
          {!!events?.length && (
            <small className="history-note">
              Up to 10 previous versions per recipe, subject to the shared
              history limit. Names are supplied by the editor.
            </small>
          )}
        </>
      )}
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button
            className="secondary full"
            onClick={() => setRetry((n) => n + 1)}
          >
            Try again
          </button>
        </>
      ) : (
        (!events || (selected && !preview)) && (
          <p role="status">Loading history…</p>
        )
      )}
    </div>
  );
}
