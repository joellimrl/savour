import { IngredientIcon } from "./IngredientIcon";
import { LinkImport, ImportReview, PostLink } from "./LinkImport";
import type { ImportedRecipe } from "./device";
import { useRef, useEffect, useState, type ReactNode } from "react";
import {
  X,
  Plus,
  Minus,
  ShoppingBasket,
  CalendarPlus,
  ChefHat,
  ArrowRight,
  ArrowLeft,
  Clock3,
} from "lucide-react";
import {
  categories,
  lines,
  parseRecipe,
  scale,
  localDay,
  type Meal,
  type Recipe,
  type Category,
} from "./model";

export function Dialog({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="panel-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="panel">
        <button className="round close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}
type Actions = {
  recipe: Recipe;
  initial: number;
  plan: (meal: Meal) => void;
  shop: (recipe: Recipe, n: number) => void;
  edit: () => void;
  remove: () => void;
};
export function Detail({
  recipe: r,
  initial,
  plan,
  shop,
  edit,
  remove,
}: Actions) {
  const [n, setN] = useState(initial),
    [step, setStep] = useState(-1),
    [mode, setMode] = useState("view");
  const ingredients = r.ingredients.map((i) => scale(i, n / r.servings));
  const last = step === r.steps.length - 1;
  const title = <h2 id="panel-title">{r.title}</h2>;
  if (step >= 0)
    return (
      <div className="pad cook">
        {title}
        <p>
          Step {step + 1} of {r.steps.length}
        </p>
        <progress value={step + 1} max={r.steps.length} />
        <p className="instruction">{r.steps[step]}</p>
        <div className="actions">
          <button className="secondary" onClick={() => setStep(step - 1)}>
            <ArrowLeft />
            {step ? "Back" : "Recipe"}
          </button>
          <button
            className="primary"
            onClick={() => setStep(last ? -1 : step + 1)}
          >
            {last ? "Finish cooking" : "Next step"}
            <ArrowRight />
          </button>
        </div>
        <details>
          <summary>Ingredients</summary>
          {ingredients.map((i, j) => (
            <p key={j} className="cook-ingredient">
              <IngredientIcon text={i} />
              {i}
            </p>
          ))}
        </details>
      </div>
    );
  if (mode === "plan")
    return (
      <form
        className="pad"
        onSubmit={(e) => {
          e.preventDefault();
          plan({
            day: String(new FormData(e.currentTarget).get("day")),
            portions: n,
            id: r.id,
          });
        }}
      >
        <h2 id="panel-title">Add to meal plan</h2>
        <p>
          {r.title} · {n} servings
        </p>
        <label>
          When are you cooking?
          <input
            type="date"
            name="day"
            defaultValue={localDay(new Date())}
            required
          />
        </label>
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => setMode("view")}
          >
            Cancel
          </button>
          <button className="primary">Save meal</button>
        </div>
      </form>
    );
  if (mode === "remove")
    return (
      <div className="pad">
        <h2 id="panel-title">Delete this recipe?</h2>
        <p>This removes {r.title} from your cookbook and meal plan.</p>
        <div className="actions">
          <button className="secondary" onClick={() => setMode("view")}>
            Cancel
          </button>
          <button className="primary" onClick={remove}>
            Confirm delete
          </button>
        </div>
      </div>
    );
  return (
    <>
      {r.image && <img src={r.image} className="cover" alt="" />}
      <div className="pad">
        {title}
        <div className="row portions">
          <span className="meta">
            <Clock3 />
            {r.minutes} min
          </span>
          <div className="row">
            <button
              aria-label="Decrease servings"
              disabled={n <= 1}
              onClick={() => setN(n - 1)}
            >
              <Minus />
            </button>{" "}
            {n} {n === 1 ? "serving" : "servings"}{" "}
            <button
              aria-label="Increase servings"
              disabled={n >= 100}
              onClick={() => setN(n + 1)}
            >
              <Plus />
            </button>
          </div>
        </div>
        <button className="primary full" onClick={() => setStep(0)}>
          <ChefHat />
          Start cooking
        </button>
        <div className="actions">
          <button className="secondary" onClick={() => setMode("plan")}>
            <CalendarPlus />
            Add to meal plan
          </button>
          <button className="secondary" onClick={() => shop(r, n)}>
            <ShoppingBasket />
            Add to shopping list
          </button>
        </div>
        <PostLink source={r.source} />
        <h3>Ingredients</h3>
        {ingredients.map((i, j) => (
          <label className="ingredient" key={j}>
            <input type="checkbox" />
            <IngredientIcon text={i} />
            <span>{i}</span>
          </label>
        ))}
        <h3>Method</h3>
        <ol>
          {r.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
        {!r.image && (
          <div className="actions">
            <button className="secondary" onClick={edit}>
              Edit recipe
            </button>
            <button className="danger" onClick={() => setMode("remove")}>
              Delete recipe
            </button>
          </div>
        )}
      </div>
    </>
  );
}
export function Editor({
  recipe: r,
  save,
}: {
  recipe: Recipe | null;
  save: (r: Recipe) => void;
}) {
  const [mode, setMode] = useState<"write" | "paste" | "link">("write"),
    [post, setPost] = useState<ImportedRecipe | null>(null),
    [text, setText] = useState(""),
    [error, setError] = useState("");
  const [draft, setDraft] = useState({
    title: r?.title ?? "",
    ingredients: r?.ingredients.join("\n") ?? "",
    steps: r?.steps.join("\n") ?? "",
  });
  function review(imported?: ImportedRecipe) {
    const parsed = imported ?? parseRecipe(text);
    setPost(imported ?? null);
    setDraft({
      title: parsed.title,
      ingredients: parsed.ingredients.join("\n"),
      steps: parsed.steps.join("\n"),
    });
    setMode("write");
    setError("");
  }
  return (
    <div className="pad">
      <h2 id="panel-title">{r ? "Edit recipe" : "Add recipe"}</h2>
      {!r && (
        <div className="actions modes">
          <button
            className="secondary"
            aria-pressed={mode === "write"}
            onClick={() => setMode("write")}
          >
            Write recipe
          </button>
          <button
            className="secondary"
            aria-pressed={mode === "paste"}
            onClick={() => setMode("paste")}
          >
            Paste text
          </button>
          <button
            className="secondary"
            aria-pressed={mode === "link"}
            onClick={() => setMode("link")}
          >
            Link
          </button>
        </div>
      )}
      {mode === "link" && <LinkImport review={review} />}
      {mode === "paste" ? (
        <>
          <label>
            Recipe text
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={9}
              placeholder={
                "Tomato toast\nIngredients\n1 slice of bread\n1 tomato\nSteps\nToast the bread.\nTop with sliced tomato."
              }
            />
          </label>
          <p>
            Start with the title. Use “Ingredients” and “Steps” headings, with
            one item per line.
          </p>
          <button
            className="primary full"
            onClick={() => review()}
            disabled={!text.trim()}
          >
            Review recipe
          </button>
        </>
      ) : null}
      <form
        key={post?.source ?? "manual"}
        hidden={mode !== "write"}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const ingredients = lines(draft.ingredients),
            steps = lines(draft.steps);
          if (!draft.title.trim() || !ingredients.length || !steps.length) {
            setError("Include a title, an ingredient and a step.");
            return;
          }
          if (
            [ingredients, steps].some(
              (list) =>
                list.length > 500 || list.some((line) => line.length > 4000),
            )
          ) {
            setError(
              "Use up to 500 lines per field and 4,000 characters per line.",
            );
            return;
          }
          const source = r?.source ?? post?.source;
          save({
            ...(source ? { source } : {}),
            title: draft.title.trim(),
            ingredients,
            steps,
            category: data.get("category") as Category,
            servings: Number(data.get("servings")),
            minutes: Number(data.get("minutes")),
            id: r?.id ?? "local-" + Date.now(),
          });
        }}
      >
        {post && <ImportReview post={post} />}
        <label>
          Recipe name
          <input
            required
            maxLength={100}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        <div className="fields">
          <label>
            Category
            <select name="category" defaultValue={r?.category ?? "Dinner"}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Minutes
            <input
              name="minutes"
              type="number"
              min="1"
              max="9999"
              required
              defaultValue={post ? "" : (r?.minutes ?? 20)}
            />
          </label>
          <label>
            Servings
            <input
              name="servings"
              type="number"
              min="1"
              max="100"
              required
              defaultValue={post ? "" : (r?.servings ?? 2)}
            />
          </label>
        </div>
        <label>
          Ingredients
          <textarea
            required
            rows={4}
            placeholder="One ingredient per line"
            value={draft.ingredients}
            onChange={(e) =>
              setDraft({ ...draft, ingredients: e.target.value })
            }
          />
        </label>
        <label>
          Steps
          <textarea
            required
            rows={4}
            placeholder="One step per line"
            value={draft.steps}
            onChange={(e) => setDraft({ ...draft, steps: e.target.value })}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary full">Save recipe</button>
      </form>
    </div>
  );
}
