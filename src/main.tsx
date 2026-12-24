import { recipeTime } from "./importEstimates";
import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  CalendarDays,
  ShoppingBasket,
  Plus,
  Heart,
  Clock3,
  UsersRound,
  Search,
  X,
  LayoutGrid,
  List,
  Coffee,
  Sun,
  Moon,
  CakeSlice,
  ArrowDownWideNarrow,
  ChevronDown,
  Check,
  Trash2,
  CookingPot,
  ShoppingCart,
  ListPlus,
} from "lucide-react";
import {
  combine,
  localId,
  scale,
  categories,
  type Recipe,
  type RecipeText,
  type Book,
  type Meal,
} from "./model";
import { checkEnglish, guessScript, han } from "./bilingual";
import { Sync, initialBook } from "./Sync";
import { isPaired, PairingContext, type Pairing } from "./Pairing";
import { Backup } from "./Backup";
import { validBook, mergeEdit, sizeOf, maxBytes } from "./cookbook";
import { loadBook, saveBook } from "./storage";
import { InstallButton } from "./InstallButton";
import { FairPrice } from "./FairPrice";
import { IngredientIcon } from "./IngredientIcon";
import { samples } from "./recipes";
import { Editor, Detail, Dialog } from "./panels";
import {
  DraftContext,
  DraftShelf,
  editKey,
  englishKey,
  loadDrafts,
  DraftStore,
  useDrafts,
  type WorkInProgress,
} from "./drafts";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/fraunces/index.css";
import "./styles.css";
import "./review.css";
import "./drafts.css";

const tabs = ["Recipes", "Meal plan", "Shopping list"] as const;
const navIcons = [BookOpen, CalendarDays, ShoppingBasket];
const filters = ["All recipes", "Favourites", ...categories];
const icons = [LayoutGrid, Heart, Coffee, Sun, Moon, CakeSlice];
function Photo({ recipe: r }: { recipe: Recipe }) {
  return r.image || r.photo ? (
    <img src={r.image || r.photo} alt="" />
  ) : (
    <span className="placeholder">
      <CookingPot size={60} strokeWidth={1.3} />
    </span>
  );
}
function App() {
  const [stored, setStored] = useState<Book | null>();
  const [localDrafts, setLocalDrafts] = useState<DraftStore>();
  useEffect(() => {
    void loadBook(initialBook).then(setStored);
    void loadDrafts().then(setLocalDrafts);
  }, []);
  if (stored === undefined || !localDrafts)
    return (
      <main className="wrap pad" role="status">
        Opening cookbook…
      </main>
    );
  if (!stored)
    return (
      <main className="wrap pad">
        <h1>Cookbook unavailable</h1>
        <p role="alert">
          Check browser storage or restore a backup. Your existing data has been
          left untouched. Sync is paused.
        </p>
        <Backup book={null} restore={setStored} />
      </main>
    );
  return (
    <DraftContext value={localDrafts}>
      <Cookbook start={stored} />
    </DraftContext>
  );
}
function Cookbook({ start }: { start: Book }) {
  const drafts = useDrafts();
  const [pairing, setPairing] = useState<Pairing>("checking");
  const paired = isPaired(pairing);
  const [history, setHistory] = useState<string | null>(null);
  const [market, setMarket] = useState(false);
  const [clearing, setClearing] = useState<Book["groceries"]>();
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem("savour.layout") === "list";
    } catch {
      return false;
    }
  });
  function changeView() {
    setCompact(!compact);
    try {
      localStorage.setItem("savour.layout", compact ? "grid" : "list");
    } catch {
      /* session only */
    }
  }
  const [book, updateBook] = useState(start);
  const [saving, setSaving] = useState(false);
  const lastEdit = useRef(start);
  const [englishIds, setEnglishIds] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(localStorage.getItem("savour.english") ?? "[]");
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  });
  function chooseLanguage(id: string, english: boolean) {
    const next = englishIds.filter((v) => v !== id);
    if (english) next.push(id);
    setEnglishIds(next);
    try {
      localStorage.setItem("savour.english", JSON.stringify(next));
    } catch {
      /* session only */
    }
  }
  function display(r: Recipe): Recipe {
    return r.english && englishIds.includes(r.id) && checkEnglish(r, r.english)
      ? { ...r, ...r.english }
      : r;
  }
  const [tab, setTab] = useState<(typeof tabs)[number]>("Recipes");
  const [filter, setFilter] = useState(filters[0]),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState("Recently added");
  const [detail, setDetail] = useState<{
      r: Recipe;
      n: number;
      translate?: boolean;
    } | null>(null),
    [editor, setEditor] = useState<{
      r: Recipe | null;
      resume?: WorkInProgress;
    }>();
  const [notice, setNotice] = useState(""),
    [warning, setWarning] = useState(false);
  const timer = useRef(0);
  function openEditor(r: Recipe | null) {
    const saved = drafts.get(editKey(r));
    setEditor(
      saved?.kind === "recipe"
        ? { r: saved.original, resume: saved.form }
        : { r },
    );
  }
  const recipes = [...book.recipes, ...samples];
  function setBook(next: Book) {
    // Start the write in the action, before rendering or reporting a saved edit.
    lastEdit.current = next;
    setSaving(true);
    const commit = saveBook(next);
    updateBook(next);
    void commit
      .then(
        () => {
          if (lastEdit.current === next) setWarning(false);
        },
        () => {
          if (lastEdit.current === next) setWarning(true);
        },
      )
      .finally(() => {
        if (lastEdit.current === next) setSaving(false);
      });
    return commit;
  }
  useEffect(() => {
    function protect(event: BeforeUnloadEvent) {
      const { pending, errors } = drafts.snapshot();
      if (!saving && !warning && !pending.size && !errors.size) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [saving, warning, drafts]);
  function notify(message: string) {
    setNotice(message);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(""), 2300);
  }
  function reset() {
    setQuery("");
    setFilter(filters[0]);
    setSort("Recently added");
  }
  function go(t: typeof tab) {
    setTab(t);
    window.scrollTo(0, 0);
  }
  function toggle(id: string) {
    const next = {
      ...book,
      favourites: book.favourites.includes(id)
        ? book.favourites.filter((x) => x !== id)
        : [...book.favourites, id],
    };
    if (canAdd(next)) setBook(next);
  }
  function shop(r: Recipe, n: number) {
    const source = book.recipes.find((item) => item.id === r.id) ?? r;
    const groceries = combine(
      book.groceries,
      r.ingredients.map((i, j) =>
        scale(i, n / source.servings, source.ingredients[j]),
      ),
      book.recipes.filter((r) => r.english && checkEnglish(r, r.english)),
    );
    if (!canAdd({ ...book, groceries })) return;
    setBook({ ...book, groceries });
    setDetail(null);
    notify("Ingredients added to shopping list");
  }
  function save(draft: Recipe, copy = false) {
    const base = editor?.r;
    const r = copy
      ? { ...draft, id: localId() }
      : base
        ? mergeEdit(
            base,
            draft,
            book.recipes.find((x) => x.id === base.id),
          )
        : draft;
    if (!r)
      return "This recipe changed or was deleted while you were editing. Your draft is still here. Save a separate copy or reopen the latest version.";
    const recipes = [r, ...book.recipes.filter((a) => a.id !== r.id)];
    if (!validBook({ ...book, recipes }))
      return "Check the name, source and recipe fields before saving. Names can have up to 100 characters.";
    if (sizeOf({ ...book, recipes }) > maxBytes)
      return "This cookbook is over the sync limit. Export a backup or remove a photo first.";
    const commit = setBook({
      ...book,
      recipes,
    });
    if (!r.english || !editor?.r?.english) chooseLanguage(r.id, !!r.english);
    drafts.clearAfterSave(editKey(editor?.r ?? null), commit);
    setEditor(undefined);
    go("Recipes");
    reset();
    notify("Recipe saved");
    return "";
  }
  function saveEnglish(original: Recipe, english: RecipeText, copy = false) {
    const revised = copy
      ? { ...original, english, id: localId() }
      : mergeEdit(
          original,
          { ...original, english },
          book.recipes.find((r) => r.id === original.id),
        );
    if (!revised)
      return "This recipe changed or was deleted on another device. Save a separate copy to keep your English.";
    const recipes = copy
      ? [revised, ...book.recipes]
      : book.recipes.map((r) => (r.id === original.id ? revised : r));
    if (
      !validBook({ ...book, recipes }) ||
      sizeOf({ ...book, recipes }) > maxBytes
    )
      return "Over the sync limit. Free up space before saving English.";
    drafts.clearAfterSave(englishKey(original), setBook({ ...book, recipes }));
    setDetail((current) => current && { ...current, r: revised });
    chooseLanguage(revised.id, true);
    notify("English saved alongside the original");
    return "";
  }
  function remove(id: string) {
    chooseLanguage(id, false);
    setBook({
      ...book,
      recipes: book.recipes.filter((r) => r.id !== id),
      favourites: book.favourites.filter((i) => i !== id),
      meals: book.meals.filter((m) => m.id !== id),
    });
    setDetail(null);
    notify("Recipe deleted");
  }
  function canAdd(next: Book) {
    if (validBook(next) && sizeOf(next) <= maxBytes) return true;
    notify("Cookbook full. Free up space before adding more.");
    return false;
  }
  function plan(meal: Meal) {
    if (!canAdd({ ...book, meals: [...book.meals, meal] })) return;
    setBook({
      ...book,
      meals: [...book.meals, meal].sort((a, b) => a.day.localeCompare(b.day)),
    });
    setDetail(null);
    notify("Added to meal plan");
  }
  const visible = recipes.filter(
    (r) =>
      (filter === filters[0] ||
        r.category === filter ||
        (filter === filters[1] && book.favourites.includes(r.id))) &&
      [
        r.title,
        r.author,
        ...r.ingredients,
        r.english?.title,
        ...(r.english?.ingredients ?? []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (sort === "Quickest first") visible.sort((a, b) => a.minutes - b.minutes);
  if (sort === "Name (A–Z)")
    visible.sort((a, b) => display(a).title.localeCompare(display(b).title));
  const { groceries, meals } = book;
  const stale =
    detail &&
    JSON.stringify(recipes.find((r) => r.id === detail.r.id)) !==
      JSON.stringify(detail.r);
  const done = groceries.filter((i) => i.done).length;
  return (
    <PairingContext value={pairing}>
      <header>
        <div className="wrap bar">
          <button
            className="brand"
            onClick={() => {
              reset();
              go("Recipes");
            }}
          >
            <img src={import.meta.env.BASE_URL + "mark.svg"} alt="" />
            Savour
          </button>
          <nav aria-label="Main">
            {tabs.map((t, i) => {
              const Icon = navIcons[i];
              return (
                <button
                  key={t}
                  aria-current={tab === t ? "page" : undefined}
                  onClick={() => go(t)}
                >
                  <Icon />
                  {t}
                </button>
              );
            })}
          </nav>
          <div className="header-actions">
            <Sync
              book={book}
              apply={setBook}
              saving={saving}
              saveFailed={warning}
              history={history}
              setHistory={setHistory}
              onPair={setPairing}
              notify={notify}
            />
            <button className="primary add" onClick={() => openEditor(null)}>
              <Plus />
              Add recipe
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {warning && (
          <p role="alert">
            Device storage unavailable. New changes may be lost on reload.
          </p>
        )}
        {tab === "Recipes" ? (
          <>
            <div className="title">
              <div className="recipe-heading">
                <h1>My recipes</h1>
                <InstallButton />
              </div>
              <label className="search">
                <Search />
                <input
                  type="search"
                  aria-label="Search recipes"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Recipes, ingredients or authors…"
                />
                {query && (
                  <button
                    aria-label="Clear search"
                    onClick={() => setQuery("")}
                  >
                    <X />
                  </button>
                )}
              </label>
            </div>
            <div className="toolbar">
              <div className="chips">
                {filters.map((f, i) => {
                  const Icon = icons[i];
                  return (
                    <button
                      aria-pressed={filter === f}
                      key={f}
                      onClick={() => setFilter(f)}
                    >
                      <Icon />
                      {f}
                    </button>
                  );
                })}
              </div>
              <div className="view-options">
                <label className="sort">
                  <ArrowDownWideNarrow />
                  <span>{sort}</span>
                  <ChevronDown />
                  <select
                    aria-label="Sort recipes"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    {["Recently added", "Quickest first", "Name (A–Z)"].map(
                      (s) => (
                        <option key={s}>{s}</option>
                      ),
                    )}
                  </select>
                </label>
                <button
                  className="view-toggle"
                  onClick={changeView}
                  aria-label={compact ? "Grid view" : "List view"}
                  title={compact ? "Grid view" : "List view"}
                >
                  {compact ? <LayoutGrid /> : <List />}
                </button>
              </div>
            </div>
            <DraftShelf
              resume={(d) => {
                if (d.kind === "recipe") openEditor(d.original);
                else
                  setDetail({
                    r:
                      book.recipes.find((r) => r.id === d.original.id) ??
                      d.original,
                    n: d.original.servings,
                    translate: true,
                  });
              }}
            />
            <div className={compact ? "compact-recipes" : "grid"}>
              {visible.map((r) => {
                const fav = book.favourites.includes(r.id);
                const title = display(r).title;
                const other =
                  r.english && checkEnglish(r, r.english)
                    ? title === r.title
                      ? r.english.title
                      : r.title
                    : "";
                return (
                  <article key={r.id}>
                    <button
                      className="card"
                      onClick={() => setDetail({ r, n: r.servings })}
                    >
                      {!compact && (
                        <span className="photo">
                          <Photo recipe={r} />
                        </span>
                      )}
                      <span className="card-title">
                        <strong lang={han(title) ? guessScript(title) : "en"}>
                          {title}
                        </strong>
                        {other && other !== title && (
                          <span
                            lang={han(other) ? guessScript(other) : "en"}
                            className="other-title"
                          >
                            {other}
                          </span>
                        )}
                        {r.author && (
                          <span className="byline">
                            By <bdi>{r.author}</bdi>
                          </span>
                        )}
                      </span>
                      <span className="meta">
                        <Clock3 />
                        {recipeTime(r)}
                        <b />
                        <UsersRound />
                        {r.servings} {r.servings === 1 ? "serving" : "servings"}
                        <b />
                        {r.category}
                      </span>
                    </button>
                    <button
                      className="heart round"
                      aria-pressed={fav}
                      aria-label={
                        (fav ? "Unfavourite " : "Favourite ") + display(r).title
                      }
                      onClick={() => toggle(r.id)}
                    >
                      <Heart fill={fav ? "currentColor" : "none"} />
                    </button>
                  </article>
                );
              })}
            </div>
            {!visible.length && (
              <div className="empty">
                <Search />
                <h2>No matching recipes</h2>
                <p>
                  {filter === filters[1]
                    ? "Tap the heart on a recipe to save it here."
                    : "Try a different ingredient or category."}
                </p>
                <button className="secondary" onClick={reset}>
                  Show all recipes
                </button>
              </div>
            )}
          </>
        ) : tab === "Meal plan" ? (
          <section className="list">
            <h1>Meal plan</h1>
            {!meals.length && (
              <div className="empty">
                <CalendarDays />
                <h2>What’s for dinner?</h2>
                <p>
                  Open a recipe and choose “Add to meal plan” to pick a date.
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    reset();
                    go("Recipes");
                  }}
                >
                  Browse recipes
                </button>
              </div>
            )}
            {meals.map((m, i) => {
              const r = recipes.find((r) => r.id === m.id)!;
              return (
                <div key={i}>
                  {meals[i - 1]?.day !== m.day && (
                    <h3>
                      {new Date(m.day + "T12:00:00").toLocaleDateString(
                        "en-SG",
                        {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        },
                      )}
                    </h3>
                  )}
                  <div className="row meal">
                    <button onClick={() => setDetail({ r, n: m.portions })}>
                      <Photo recipe={r} />
                      <span>
                        {display(r).title}
                        <small>{m.portions} servings</small>
                      </span>
                    </button>
                    <button
                      aria-label="Add to shopping list"
                      title="Add to shopping list"
                      onClick={() => shop(display(r), m.portions)}
                    >
                      <ShoppingCart />
                    </button>
                    <button
                      aria-label="Remove meal"
                      onClick={() =>
                        setBook({
                          ...book,
                          meals: meals.filter((_, j) => i !== j),
                        })
                      }
                    >
                      <X />
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        ) : (
          <section className="list">
            <div className="row shopping-heading">
              <h1>Shopping list</h1>
              {groceries.length > 0 && (
                <button
                  className="danger"
                  onClick={() => setClearing(groceries)}
                >
                  <Trash2 aria-hidden="true" /> Clear all
                </button>
              )}
            </div>
            <form
              className="row entry"
              onSubmit={(e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const value = String(new FormData(f).get("item")).trim();
                if (value) {
                  const next = {
                    ...book,
                    groceries: combine(groceries, [value]),
                  };
                  if (!canAdd(next)) return;
                  setBook(next);
                  f.reset();
                }
              }}
            >
              <input
                aria-label="New item"
                placeholder="Add an item"
                name="item"
                maxLength={120}
                required
              />
              <button className="primary">
                <Plus />
                Add
              </button>
            </form>
            {groceries.length === 0 ? (
              <div className="empty">
                <ListPlus />
                <h2>Your list is empty</h2>
                <p>Add an item above or add ingredients from a recipe.</p>
                <button
                  className="primary"
                  onClick={() => {
                    reset();
                    go("Recipes");
                  }}
                >
                  Browse recipes
                </button>
              </div>
            ) : (
              <>
                {done < groceries.length && (
                  <button
                    className="secondary full shop-fairprice"
                    onClick={() => setMarket(true)}
                  >
                    <ShoppingCart />
                    Shop at FairPrice
                  </button>
                )}
                <div className="row summary">
                  <span>
                    {done} of {groceries.length} bought
                  </span>
                  {done > 0 && (
                    <button
                      onClick={() =>
                        setBook({
                          ...book,
                          groceries: groceries.filter((i) => !i.done),
                        })
                      }
                    >
                      Clear bought
                    </button>
                  )}
                </div>
                {groceries.map((item, i) => (
                  <div className="row item" key={i}>
                    <label>
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() =>
                          setBook({
                            ...book,
                            groceries: groceries.map((g, j) =>
                              i === j ? { ...g, done: !g.done } : g,
                            ),
                          })
                        }
                      />
                      <IngredientIcon text={item.text} />
                      <span>{item.text}</span>
                    </label>
                    <button
                      aria-label={"Remove " + item.text}
                      onClick={() =>
                        setBook({
                          ...book,
                          groceries: groceries.filter((_, j) => i !== j),
                        })
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
              </>
            )}
          </section>
        )}
      </main>
      {clearing && (
        <Dialog close={() => setClearing(undefined)}>
          <div className="pad">
            <h2 id="panel-title">Clear shopping list?</h2>
            {clearing !== groceries ? (
              <p role="alert">
                The list changed. Close this message and review the latest
                items.
              </p>
            ) : (
              <>
                <p>
                  This removes{" "}
                  {groceries.length === 1
                    ? "1 item"
                    : `all ${groceries.length} items`}
                  {paired ? " from all paired devices when they sync" : ""}.{" "}
                  Your recipes and meal plan stay the same.
                </p>
                <div className="actions">
                  <button
                    className="secondary"
                    onClick={() => setClearing(undefined)}
                  >
                    Cancel
                  </button>
                  <button
                    className="primary clear-list"
                    onClick={() => {
                      setClearing(undefined);
                      setBook({ ...book, groceries: [] });
                    }}
                  >
                    Clear all
                  </button>
                </div>
              </>
            )}
          </div>
        </Dialog>
      )}
      {market && (
        <Dialog close={() => setMarket(false)}>
          <FairPrice items={groceries} recipes={book.recipes} />
        </Dialog>
      )}
      {detail && (
        <Dialog close={() => setDetail(null)}>
          <Detail
            translate={detail.translate}
            stale={!!stale}
            recipe={detail.r}
            history={
              paired && !detail.r.image
                ? () => {
                    setHistory(detail.r.id);
                    setDetail(null);
                  }
                : undefined
            }
            english={englishIds.includes(detail.r.id)}
            chooseLanguage={(english) => chooseLanguage(detail.r.id, english)}
            saveEnglish={saveEnglish}
            initial={detail.n}
            plan={plan}
            shop={shop}
            edit={() => {
              openEditor(detail.r);
              setDetail(null);
            }}
            remove={() => remove(detail.r.id)}
          />
        </Dialog>
      )}
      {editor && (
        <Dialog close={() => setEditor(undefined)}>
          <Editor
            key={editor.resume ? "resume" : "new"}
            recipe={editor.r}
            recipes={book.recipes}
            save={save}
            resume={editor.resume}
            discard={() => setEditor(undefined)}
            openExisting={(recipe, clearLink) => {
              if (clearLink) void drafts.change("new");
              setEditor(undefined);
              setDetail({ r: recipe, n: recipe.servings });
            }}
          />
        </Dialog>
      )}
      {notice && (
        <div className="notice" role="status">
          <Check />
          {notice}
        </div>
      )}
    </PairingContext>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
