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
  scale,
  categories,
  type Recipe,
  type RecipeText,
  type Book,
  type Meal,
} from "./model";
import { Sync, initialBook } from "./Sync";
import { InstallButton } from "./InstallButton";
import { FairPrice } from "./FairPrice";
import { IngredientIcon } from "./IngredientIcon";
import { samples } from "./recipes";
import { Editor, Detail, Dialog } from "./panels";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/fraunces/index.css";
import "./styles.css";

const key = "savour.book.v1";
const tabs = ["Recipes", "Meal plan", "Shopping list"] as const;
const navIcons = [BookOpen, CalendarDays, ShoppingBasket];
const filters = ["All recipes", "Favourites", ...categories];
const icons = [LayoutGrid, Heart, Coffee, Sun, Moon, CakeSlice];
function readBook(): Book {
  try {
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved);
  } catch {
    /* private storage may be unavailable */
  }
  return initialBook;
}
function Photo({ recipe: r }: { recipe: Recipe }) {
  return r.image ? (
    <img src={r.image} alt="" />
  ) : (
    <span className="placeholder">
      <CookingPot size={60} strokeWidth={1.3} />
    </span>
  );
}
function App() {
  const [market, setMarket] = useState(false);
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
  const [book, setBook] = useState(readBook);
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
    return r.english && englishIds.includes(r.id) ? { ...r, ...r.english } : r;
  }
  const [tab, setTab] = useState<(typeof tabs)[number]>("Recipes");
  const [filter, setFilter] = useState(filters[0]),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState("Recently added");
  const [detail, setDetail] = useState<{ r: Recipe; n: number } | null>(null),
    [editor, setEditor] = useState<Recipe | null | false>(false);
  const [notice, setNotice] = useState(""),
    [warning, setWarning] = useState(false);
  const timer = useRef(0);
  const recipes = [...book.recipes, ...samples];
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(book));
      setWarning(false);
    } catch {
      setWarning(true);
    }
  }, [book]);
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
    setBook({
      ...book,
      favourites: book.favourites.includes(id)
        ? book.favourites.filter((x) => x !== id)
        : [...book.favourites, id],
    });
  }
  function shop(r: Recipe, n: number) {
    setBook({
      ...book,
      groceries: combine(
        book.groceries,
        r.ingredients.map((i) => scale(i, n / r.servings)),
      ),
    });
    setDetail(null);
    notify("Ingredients added to shopping list");
  }
  function save(r: Recipe) {
    setBook({
      ...book,
      recipes: [r, ...book.recipes.filter((a) => a.id !== r.id)],
    });
    setEditor(false);
    go("Recipes");
    reset();
    notify("Recipe saved");
  }
  function saveEnglish(original: Recipe, english: RecipeText) {
    if (book.recipes.find((r) => r.id === original.id) !== original)
      return false;
    const revised = { ...original, english };
    setBook({
      ...book,
      recipes: book.recipes.map((r) => (r.id === original.id ? revised : r)),
    });
    setDetail((current) => current && { ...current, r: revised });
    chooseLanguage(original.id, true);
    notify("English saved alongside the original");
    return true;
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
  function plan(meal: Meal) {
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
  const done = groceries.filter((i) => i.done).length;
  return (
    <>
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
            <Sync book={book} apply={setBook} />
            <button className="primary add" onClick={() => setEditor(null)}>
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
                  placeholder="Search recipes or ingredients…"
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
            <div className={compact ? "compact-recipes" : "grid"}>
              {visible.map((r) => {
                const fav = book.favourites.includes(r.id);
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
                      <strong>{display(r).title}</strong>
                      <span className="meta">
                        <Clock3 />
                        {r.minutes} min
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
            <h1>Shopping list</h1>
            <form
              className="row entry"
              onSubmit={(e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const value = String(new FormData(f).get("item")).trim();
                if (value) {
                  setBook({ ...book, groceries: combine(groceries, [value]) });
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
      {market && (
        <Dialog close={() => setMarket(false)}>
          <FairPrice items={groceries} recipes={book.recipes} />
        </Dialog>
      )}
      {detail && (
        <Dialog close={() => setDetail(null)}>
          <Detail
            recipe={detail.r}
            english={englishIds.includes(detail.r.id)}
            chooseLanguage={(english) => chooseLanguage(detail.r.id, english)}
            saveEnglish={(translation) => saveEnglish(detail.r, translation)}
            initial={detail.n}
            plan={plan}
            shop={shop}
            edit={() => {
              setEditor(detail.r);
              setDetail(null);
            }}
            remove={() => remove(detail.r.id)}
          />
        </Dialog>
      )}
      {editor !== false && (
        <Dialog close={() => setEditor(false)}>
          <Editor recipe={editor} save={save} />
        </Dialog>
      )}
      {notice && (
        <div className="notice" role="status">
          <Check />
          {notice}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
