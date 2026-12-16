import { useEffect, useRef, useState } from "react";
import { canTranslateHere, translateHere } from "./onDevice";
import { Languages } from "lucide-react";
import { translateRecipe, SyncError } from "./device";
import { lines, type Recipe, type RecipeText } from "./model";

export function EnglishEditor({
  recipe,
  save,
  cancel,
}: {
  recipe: Recipe;
  save: (english: RecipeText) => boolean;
  cancel: () => void;
}) {
  const [title, setTitle] = useState(recipe.english?.title ?? "");
  const [ingredients, setIngredients] = useState(
    recipe.english?.ingredients.join("\n") ?? "",
  );
  const [steps, setSteps] = useState(recipe.english?.steps.join("\n") ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState(false);
  const [progress, setProgress] = useState("");
  useEffect(() => {
    if (!recipe.english) void canTranslateHere().then(setLocal);
  }, [recipe]);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function translate(device = false) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setProgress("Translating…");
    setError("");
    try {
      const result = device
        ? await translateHere(recipe, controller.signal, setProgress)
        : await translateRecipe(recipe, controller.signal);
      if (controller.signal.aborted) return;
      setTitle(result.title);
      setIngredients(result.ingredients.join("\n"));
      setSteps(result.steps.join("\n"));
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof SyncError
            ? e.message
            : "Translation interrupted. Your original is unchanged.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      pending.current = null;
    }
  }
  function submit() {
    const english = {
      title: title.trim(),
      ingredients: lines(ingredients),
      steps: lines(steps),
    };
    if (
      !english.title ||
      english.ingredients.length !== recipe.ingredients.length ||
      english.steps.length !== recipe.steps.length ||
      [...english.ingredients, ...english.steps].some((v) => v.length > 4000)
    ) {
      setError(
        "Use one English line for each original ingredient and step, up to 4,000 characters per line.",
      );
      return;
    }
    if (!save(english))
      setError(
        "This recipe changed on another device. Reopen it before saving English.",
      );
    else cancel();
  }
  return (
    <form
      className="pad english-editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) submit();
      }}
    >
      <h2 id="panel-title">
        {recipe.english ? "Edit English" : "Add English"}
      </h2>
      <p>
        Keep the original and save English alongside it. Check quantities, units
        and temperatures before saving.
      </p>
      <details className="original-text">
        <summary>Original · {recipe.title}</summary>
        <ul>
          {recipe.ingredients.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
        <ol>
          {recipe.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </details>
      {!recipe.english && (
        <div className="import-note">
          <p>
            Enter English below, or use Azure Translator’s free tier. Only
            Chinese lines from the title, ingredients and steps are sent to
            Azure when you tap the button.
          </p>
          <button
            type="button"
            className="secondary full"
            disabled={busy || Boolean(title || ingredients || steps)}
            onClick={() => translate()}
          >
            <Languages />
            Translate with Azure
          </button>
          {local && (
            <>
              <button
                type="button"
                className="secondary full"
                disabled={busy || Boolean(title || ingredients || steps)}
                onClick={() => translate(true)}
              >
                Translate on device
              </button>
              <p>
                On-device translation may download a language pack. Your recipe
                stays on this device during translation.
              </p>
            </>
          )}
          {busy && <p role="status">{progress}</p>}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <label>
        English title
        <input
          maxLength={100}
          required
          readOnly={busy}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        English ingredients <small>· {recipe.ingredients.length} lines</small>
        <textarea
          aria-label="English ingredients"
          rows={4}
          required
          readOnly={busy}
          value={ingredients}
          onChange={(e) => setIngredients(e.target.value)}
        />
      </label>
      <label>
        English steps <small>· {recipe.steps.length} lines</small>
        <textarea
          aria-label="English steps"
          rows={5}
          required
          readOnly={busy}
          value={steps}
          onChange={(e) => setSteps(e.target.value)}
        />
      </label>
      <div className="actions">
        <button className="secondary" type="button" onClick={cancel}>
          Cancel
        </button>
        <button className="primary" disabled={busy}>
          Save English
        </button>
      </div>
    </form>
  );
}
