import { IngredientIcon } from "./IngredientIcon";
import { defaultAuthor, rememberAuthor } from "./Author";
import { validAuthor } from "./cookbook";
import { useRecipePhoto } from "./RecipePhoto";
import { checkEnglish, han, guessScript } from "./bilingual";
import { EnglishEditor, useEnglish } from "./EnglishEditor";
import {
  LinkImport,
  ImportReview,
  PostLink,
  DuplicateNotice,
} from "./LinkImport";
import {
  DraftStatus,
  editKey,
  useAutosave,
  type WorkInProgress,
} from "./drafts";
import { duplicates } from "./duplicates";
import type { ImportedRecipe } from "./device";
import {
  estimateImport,
  recipeTime,
  type ImportDraft,
} from "./importEstimates";
import { useRef, useEffect, useState, type ReactNode } from "react";
import {
  X,
  Plus,
  Minus,
  ShoppingBasket,
  CalendarPlus,
  ChefHat,
  Languages,
  Pencil,
  ArrowRight,
  ArrowLeft,
  Clock3,
  History,
} from "lucide-react";
import {
  categories,
  lines,
  parseRecipe,
  scale,
  localDay,
  localId,
  type Meal,
  type Recipe,
  type RecipeText,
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
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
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
  translate?: boolean;
  history?: () => void;
  stale: boolean;
  recipe: Recipe;
  english: boolean;
  chooseLanguage: (english: boolean) => void;
  saveEnglish: (base: Recipe, text: RecipeText, copy?: boolean) => string;
  initial: number;
  plan: (meal: Meal) => void;
  shop: (recipe: Recipe, n: number) => void;
  edit: () => void;
  remove: () => void;
};
export function Detail({
  translate,
  history,
  stale,
  recipe: original,
  english,
  chooseLanguage,
  saveEnglish,
  initial,
  plan,
  shop,
  edit,
  remove,
}: Actions) {
  const [n, setN] = useState(initial),
    [step, setStep] = useState(-1),
    [mode, setMode] = useState(translate ? "translate" : "view");
  const usable = original.english && checkEnglish(original, original.english);
  const r =
    english && usable && original.english
      ? { ...original, ...original.english }
      : original;
  const languages = usable ? (
    <div className="languages" role="group" aria-label="Recipe language">
      <button aria-pressed={!english} onClick={() => chooseLanguage(false)}>
        Original
      </button>
      <button aria-pressed={english} onClick={() => chooseLanguage(true)}>
        English
      </button>
      {step < 0 && (
        <button
          aria-label="Edit English"
          title="Edit English"
          onClick={() => setMode("translate")}
        >
          <Pencil />
        </button>
      )}
    </div>
  ) : step < 0 &&
    !original.image &&
    /\p{Script=Han}/u.test(
      [original.title, ...original.ingredients, ...original.steps].join(""),
    ) ? (
    <button className="add-english" onClick={() => setMode("translate")}>
      <Languages />
      {original.english ? "Review English" : "Add English"}
    </button>
  ) : null;
  if (mode === "translate")
    return (
      <EnglishEditor
        recipe={original}
        save={saveEnglish}
        cancel={() => setMode("view")}
      />
    );
  if (stale)
    return (
      <div className="pad" role="alert">
        <h2 id="panel-title">Recipe updated</h2>
        <p>Close and reopen this recipe to use the latest version.</p>
      </div>
    );
  const ingredients = r.ingredients.map((i, j) =>
    scale(i, n / r.servings, original.ingredients[j]),
  );
  const unscaled =
    n !== r.servings &&
    ingredients.some((line, i) => line === r.ingredients[i]);
  const last = step === r.steps.length - 1;
  const title = (
    <h2 id="panel-title" lang={han(r.title) ? guessScript(r.title) : "en"}>
      {r.title}
    </h2>
  );
  if (step >= 0)
    return (
      <div className="pad cook">
        {title}
        {languages}
        <p>
          Step {step + 1} of {r.steps.length}
        </p>
        <progress value={step + 1} max={r.steps.length} />
        <p
          lang={han(r.steps[step]) ? guessScript(r.steps[step]) : "en"}
          className="instruction"
        >
          {r.steps[step]}
        </p>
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
          {unscaled && <p>Check amounts marked to taste or left unscaled.</p>}
          {ingredients.map((i, j) => (
            <p key={j} className="cook-ingredient">
              <IngredientIcon
                text={i}
                alternate={
                  english
                    ? original.ingredients[j]
                    : original.english?.ingredients[j]
                }
              />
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
      {(r.image || r.photo) && (
        <img src={r.image || r.photo} className="cover" alt="" />
      )}
      <div className="pad">
        {title}
        {r.author && (
          <p className="byline">
            By <bdi>{r.author}</bdi>
          </p>
        )}
        {languages}
        <div className="row portions">
          <span className="meta">
            <Clock3 />
            {recipeTime(r, "About ")}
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
        {r.yieldPieces && (
          <p>
            Makes {Number(((r.yieldPieces * n) / r.servings).toFixed(2))} pieces
            for {n} {n === 1 ? "serving" : "servings"}.
          </p>
        )}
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
        {unscaled && <p>Check amounts marked to taste or left unscaled.</p>}
        {ingredients.map((i, j) => (
          <label className="ingredient" key={j}>
            <input type="checkbox" />
            <IngredientIcon
              text={i}
              alternate={
                english
                  ? original.ingredients[j]
                  : original.english?.ingredients[j]
              }
            />
            <span lang={han(i) ? guessScript(i) : "en"}>{i}</span>
          </label>
        ))}
        <h3>Method</h3>
        <ol>
          {r.steps.map((s, i) => (
            <li key={i} lang={han(s) ? guessScript(s) : "en"}>
              {s}
            </li>
          ))}
        </ol>
        {history && (
          <button className="post-link" onClick={history}>
            <History /> Recipe history
          </button>
        )}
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
  recipes,
  openExisting,
  resume,
  discard,
  recipe: r,
  save,
}: {
  recipes: Recipe[];
  openExisting: (recipe: Recipe, clearLink: boolean) => void;
  resume?: WorkInProgress;
  discard: () => void;
  recipe: Recipe | null;
  save: (r: Recipe, copy?: boolean) => string;
}) {
  const [mode, setMode] = useState<WorkInProgress["mode"]>(
      resume?.mode ?? "write",
    ),
    [post, setPost] = useState<ImportDraft | null>(resume?.post ?? null),
    [text, setText] = useState(resume?.text ?? ""),
    [link, setLink] = useState(resume?.link ?? ""),
    [multiple, setMultiple] = useState(resume?.multiple),
    [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const [preferred] = useState(defaultAuthor);
  const [author, setAuthor] = useState(
    resume?.author ?? (r ? (r.author ?? "") : preferred),
  );
  const [rememberName, setRememberName] = useState(
    resume?.rememberName ?? !preferred,
  );
  const name = author.trim();
  const [draft, setDraft] = useState(
    resume?.draft ?? {
      title: r?.title ?? "",
      ingredients: r?.ingredients.join("\n") ?? "",
      steps: r?.steps.join("\n") ?? "",
    },
  );
  const sourceText = {
    title: draft.title.trim(),
    ingredients: lines(draft.ingredients),
    steps: lines(draft.steps),
  };
  const en = useEnglish(sourceText, r, resume?.english, resume);
  const photo = useRecipePhoto(resume ? resume.photo : r?.photo);
  const [includeEnglish, setIncludeEnglish] = useState(
    resume?.includeEnglish ?? !!r?.english,
  );
  const [reviewEnglish, setReviewEnglish] = useState(!!resume);
  const [importNumber, setImportNumber] = useState(0);
  const [acknowledged, setAcknowledged] = useState<string[]>([]);
  const matches = r
    ? []
    : duplicates(recipes, sourceText, post?.source).filter(
        (item) => !acknowledged.includes(item.id),
      );
  const pasted = mode === "paste" && text.trim() ? parseRecipe(text) : null;
  const pastedMatches = pasted ? duplicates(recipes, pasted) : [];
  const defaults = importNumber ? undefined : resume;
  const [changes, setChanges] = useState<{
    minutes?: string;
    servings?: string;
    pieces?: string;
    category?: string;
  }>({});
  const timeHint =
    post &&
    (changes.minutes ?? defaults?.minutes ?? String(post.minutes)) ===
      String(post.minutes) &&
    post.timeHint;
  const servingHint =
    post &&
    (changes.servings ?? defaults?.servings ?? String(post.servings)) ===
      String(post.servings) &&
    post.servingHint;
  const hasFields = !!(
    post ||
    draft.title ||
    draft.ingredients ||
    draft.steps ||
    (changes.minutes ?? defaults?.minutes ?? "20") !== "20" ||
    (changes.servings ?? defaults?.servings ?? "2") !== "2" ||
    (changes.category ?? defaults?.category ?? "Dinner") !== "Dinner"
  );
  const hasRecipe = hasFields || !!photo.photo;
  const [replacement, setReplacement] = useState<{
    imported?: ImportedRecipe;
    approved: string[];
  }>();
  useAutosave(() => {
    const data = new FormData(form.current!);
    const field = (key: string) => String(data.get(key) ?? "");
    if (!r && !hasRecipe && !text && !link && !multiple && author === preferred)
      return;
    return {
      kind: "recipe",
      original: r,
      form: {
        mode,
        text,
        link,
        multiple,
        auto: en.auto,
        script: en.manualScript,
        post,
        author,
        rememberName,
        draft,
        english: en.english,
        includeEnglish,
        photo: photo.photo,
        minutes: field("minutes"),
        servings: field("servings"),
        category: field("category"),
        pieces: field("pieces"),
      },
    };
  });
  function review(imported?: ImportedRecipe, approved: string[] = []) {
    if (hasFields) {
      setReplacement({ imported, approved });
      return;
    }
    applyImport(imported, approved);
  }
  function applyImport(
    imported: ImportedRecipe | undefined,
    approved: string[],
  ) {
    setReplacement(undefined);
    const parsed = imported ?? parseRecipe(text);
    setAcknowledged(approved);
    setMultiple(undefined);
    setLink("");
    setImportNumber((n) => n + 1);
    const input = {
      title: parsed.title,
      ingredients: parsed.ingredients,
      steps: parsed.steps,
    };
    setIncludeEnglish(
      en.auto && [...input.ingredients, ...input.steps, input.title].some(han),
    );
    en.startImport(input);
    if (importNumber || post || !photo.photo)
      photo.choose(imported?.thumbnail, true);
    setReviewEnglish(true);
    setChanges({});
    setPost(
      imported ? estimateImport({ ...imported, thumbnail: undefined }) : null,
    );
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
      <DraftStatus slot={editKey(r)} resumed={!!defaults} discard={discard} />
      {replacement ? (
        <div className="import-note">
          <strong>Replace this draft?</strong>
          <p>
            Importing will replace the recipe details and English edits in your
            current draft.
          </p>
          <div className="actions">
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setReplacement(undefined);
                setMode("write");
              }}
            >
              Keep editing
            </button>
            <button
              type="button"
              className="primary"
              onClick={() =>
                applyImport(replacement.imported, replacement.approved)
              }
            >
              Replace draft
            </button>
          </div>
        </div>
      ) : (
        <>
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
          {mode !== "write" && en.preference}
          {mode === "link" && (
            <LinkImport
              review={review}
              recipes={recipes}
              link={link}
              setLink={setLink}
              multiple={multiple}
              setMultiple={setMultiple}
              openExisting={(item) =>
                openExisting(item, !hasRecipe && !text && author === preferred)
              }
            />
          )}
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
                Start with the title. Use Ingredients / Steps or 食材 / 做法,
                with one item per line.
              </p>
              {pastedMatches.length ? (
                <DuplicateNotice
                  matches={pastedMatches}
                  openExisting={(item) => openExisting(item, false)}
                  label="Review anyway"
                  proceed={() =>
                    review(
                      undefined,
                      pastedMatches.map((r) => r.id),
                    )
                  }
                />
              ) : (
                <button
                  className="primary full"
                  onClick={() => review()}
                  disabled={!text.trim()}
                >
                  Review recipe
                </button>
              )}
            </>
          ) : null}
        </>
      )}
      <form
        ref={form}
        key={importNumber}
        hidden={mode !== "write"}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(
            e.currentTarget,
            (e.nativeEvent as SubmitEvent).submitter,
          );
          if (matches.length) {
            document.getElementById("duplicate-notice")?.focus();
            return;
          }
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
          if (en.busy || photo.busy) return;
          if (name && !validAuthor(name)) {
            setError(
              "Use a single line of up to 60 characters for the author.",
            );
            return;
          }
          if (includeEnglish && !en.validate()) {
            setReviewEnglish(true);
            setError(
              "Check the highlighted English lines, or choose to save only the original.",
            );
            return;
          }
          const english = includeEnglish ? en.english : undefined;
          const source = r?.source ?? post?.source;
          const pieces = Number(data.get("pieces"));
          const timing = r ?? post;
          const problem = save(
            {
              ...(name ? { author: name } : {}),
              ...(pieces ? { yieldPieces: pieces } : {}),
              ...(timing?.estimatedMinutes &&
              timing.minutes === Number(data.get("minutes"))
                ? { estimatedMinutes: true }
                : {}),
              ...(source ? { source } : {}),
              ...(english ? { english } : {}),
              ...(photo.photo ? { photo: photo.photo } : {}),
              title: draft.title.trim(),
              ingredients,
              steps,
              category: data.get("category") as Category,
              servings: Number(data.get("servings")),
              minutes: Number(data.get("minutes")),
              id: r?.id ?? localId(),
            },
            data.has("copy"),
          );
          if (!problem && !r && name && name !== preferred && rememberName)
            rememberAuthor(name);
          setError(problem);
        }}
      >
        {post && <ImportReview post={post} />}
        {photo.control}
        <label>
          Recipe name
          <input
            required
            maxLength={100}
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        <label>
          Author
          <input
            maxLength={60}
            placeholder="Optional"
            value={author}
            onChange={(event) => setAuthor(event.target.value)}
          />
        </label>
        {!r && name && name !== preferred && (
          <label className="ingredient remember-author">
            <input
              type="checkbox"
              checked={rememberName}
              onChange={(event) => setRememberName(event.target.checked)}
            />
            Use for new recipes on this device
          </label>
        )}
        <div className="fields">
          <label>
            Category
            <select
              name="category"
              onChange={(e) =>
                setChanges({ ...changes, category: e.target.value })
              }
              defaultValue={defaults?.category ?? r?.category ?? "Dinner"}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Minutes
            <input
              name="minutes"
              aria-describedby={timeHint ? "time-hint" : undefined}
              onChange={(e) =>
                setChanges({ ...changes, minutes: e.currentTarget.value })
              }
              type="number"
              min="1"
              max="9999"
              required
              defaultValue={
                defaults?.minutes ??
                (post ? (post.minutes ?? "") : (r?.minutes ?? 20))
              }
            />
          </label>
          <label>
            Servings
            <input
              name="servings"
              aria-describedby={servingHint ? "serving-hint" : undefined}
              onChange={(e) =>
                setChanges({ ...changes, servings: e.currentTarget.value })
              }
              type="number"
              min="1"
              max="100"
              required
              defaultValue={
                defaults?.servings ??
                (post ? (post.servings ?? "") : (r?.servings ?? 2))
              }
            />
          </label>
        </div>
        {(timeHint || servingHint) && (
          <div className="import-estimates">
            {timeHint && <span id="time-hint">{timeHint}</span>}
            {servingHint && <span id="serving-hint">{servingHint}</span>}
          </div>
        )}
        {(r?.yieldPieces || post?.portionYield || post?.yieldPieces) && (
          <label>
            Pieces per batch
            <input
              type="number"
              min="1"
              max="100"
              name="pieces"
              onChange={(e) =>
                setChanges({ ...changes, pieces: e.target.value })
              }
              defaultValue={
                defaults?.pieces ??
                r?.yieldPieces ??
                post?.yieldPieces ??
                post?.servings
              }
            />
          </label>
        )}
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
        {(en.hasChinese || r?.english || includeEnglish) && (
          <div className="english-section">
            <label className="ingredient">
              <input
                type="checkbox"
                checked={includeEnglish}
                disabled={en.busy}
                onChange={(e) => {
                  setIncludeEnglish(e.target.checked);
                  setReviewEnglish(true);
                  setError("");
                }}
              />
              Save English alongside the original
            </label>
            {!includeEnglish && r?.english && (
              <p role="alert">Saving will remove the English version.</p>
            )}
            {includeEnglish && (
              <details
                open={reviewEnglish}
                onToggle={(e) => setReviewEnglish(e.currentTarget.open)}
              >
                <summary>
                  Review English · {sourceText.ingredients.length} ingredients,{" "}
                  {sourceText.steps.length} steps
                </summary>
                {en.controls}
              </details>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {error.startsWith("This recipe changed") && (
          <button className="secondary full" name="copy">
            Save a separate copy
          </button>
        )}
        {mode === "write" && matches.length ? (
          <DuplicateNotice
            matches={matches}
            openExisting={(item) => openExisting(item, false)}
            label="Keep both"
            proceed={() =>
              setAcknowledged([...acknowledged, ...matches.map((r) => r.id)])
            }
          />
        ) : (
          <button disabled={en.busy || photo.busy} className="primary full">
            {en.busy ? "Translating…" : "Save recipe"}
          </button>
        )}
      </form>
    </div>
  );
}
