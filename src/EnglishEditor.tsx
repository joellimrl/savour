import { useEffect, useRef, useState } from "react";
import { Languages } from "lucide-react";
import { canTranslateHere, translateHere } from "./onDevice";
import {
  loadConnection,
  translateRows,
  SyncError,
  type Script,
} from "./device";
import {
  align,
  batches,
  checkEnglish,
  flatten,
  guessScript,
  han,
  markCounts,
  restoreCounts,
  unpack,
  type Draft,
} from "./bilingual";
import { issue } from "./quantities.js";
import { glossaryDraft } from "./glossary";
import type { Recipe, RecipeText } from "./model";

export function useEnglish(
  source: RecipeText,
  original?: Recipe | null,
  resume?: RecipeText,
) {
  const [draft, setDraft] = useState<Draft | undefined>(() =>
    resume
      ? { source, english: resume }
      : original?.english
        ? { source: original, english: original.english }
        : undefined,
  );
  const [access, setAccess] = useState<
    "checking" | "online" | "limited" | "unpaired" | "unreadable"
  >("checking");
  const online = access === "online";
  const [local, setLocal] = useState(false);
  const [manualScript, setScript] = useState<Script>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [showIssues, setShowIssues] = useState(false);
  const [auto, setAuto] = useState(true);
  const controller = useRef<AbortController | null>(null);
  const script = manualScript ?? guessScript(flatten(source).join(""));
  const raw = flatten(source);
  const english = align(source, draft);
  const values = flatten(english);
  const hasChinese = raw.some(han);
  const busy = !!status;
  const problems = raw.map(
    (line, i) =>
      issue(line, values[i]) ||
      (values[i].length > (i ? 4000 : 100) ? "Shorten this line." : ""),
  );
  useEffect(() => {
    let live = true;
    void loadConnection()
      .then((c) => {
        if (live)
          setAccess(!c ? "unpaired" : c.translation ? "online" : "limited");
      })
      .catch(() => {
        if (live) setAccess("unreadable");
      });
    return () => {
      live = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    let live = true;
    void canTranslateHere(script).then((ok) => {
      if (live) setLocal(ok);
    });
    return () => {
      live = false;
    };
  }, [script]);
  function change(index: number, text: string) {
    const changed = [...values];
    changed[index] = text;
    setDraft({ source, english: unpack(source, changed) });
    setError("");
  }
  function stop() {
    controller.current?.abort();
    controller.current = null;
    setStatus("");
  }
  async function translate(
    onDevice: boolean,
    input = source,
    existing = english,
    lang = script,
  ) {
    if (controller.current) return;
    const lines = flatten(input),
      next = flatten(existing);
    const missing = lines.filter((s, i) => han(s) && !next[i].trim());
    if (!missing.length) return;
    const job = new AbortController();
    controller.current = job;
    setStatus("Translating…");
    setError("");
    try {
      let rejected = false;
      const requests = new Map(
        missing.map((s) => [s, onDevice ? s : markCounts(s)]),
      );
      const groups = batches([...requests.values()]);
      for (const group of groups) {
        const result = onDevice
          ? await translateHere(group, lang, job.signal, setStatus)
          : await translateRows(group, lang, job.signal);
        job.signal.throwIfAborted();
        const pairs = new Map(group.map((s, i) => [s, result[i]]));
        lines.forEach((s, i) => {
          const sent = requests.get(s);
          if (next[i].trim() || !sent || !pairs.has(sent)) return;
          const value = pairs.get(sent)?.trim() ?? "";
          const en = sent === s ? value : restoreCounts(value);
          if (issue(s, en) || en.length > (i ? 4000 : 100)) {
            rejected = true;
            return;
          }
          next[i] = en;
        });
        setDraft({ source: input, english: unpack(input, next) });
      }
      if (rejected || !groups.length) {
        setShowIssues(true);
        setError(
          "Some lines need review. Check numbers and units, then fill the missing English.",
        );
      }
    } catch (e) {
      if (!job.signal.aborted)
        setError(
          e instanceof SyncError
            ? e.message
            : "Translation interrupted. Your draft is still here.",
        );
    } finally {
      if (controller.current === job) {
        controller.current = null;
        setStatus("");
      }
    }
  }
  function startImport(input: RecipeText) {
    stop();
    setDraft(undefined);
    setError("");
    setShowIssues(false);
    const script = manualScript ?? guessScript(flatten(input).join(""));
    if (!auto || !flatten(input).some(han)) return;
    if (online || local) void translate(!online, input, align(input), script);
    else setDraft({ source: input, english: glossaryDraft(input) });
  }
  function validate() {
    setShowIssues(true);
    return checkEnglish(source, english);
  }
  const guidance = {
    checking: "Checking translation access…",
    online: "Chinese recipe lines go to Azure via cookbook sync.",
    limited:
      "Online translation is off for this pairing. Open Cookbook sync → Update pairing to enable it.",
    unpaired:
      "For online translation, open the cloud icon and pair this browser in Cookbook sync.",
    unreadable:
      "Enable browser storage and check Cookbook sync for translation access.",
  }[access];
  const preference = (
    <div className="translation-choice">
      <label className="ingredient">
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => setAuto(e.target.checked)}
        />
        Translate Chinese during import
      </label>
      {auto && (online || local) && (
        <select
          aria-label="Import source language"
          value={manualScript ?? "auto"}
          onChange={(e) =>
            setScript(
              e.target.value === "auto"
                ? undefined
                : (e.target.value as Script),
            )
          }
        >
          <option value="auto">Detect Chinese script</option>
          <option value="zh-Hans">Simplified Chinese</option>
          <option value="zh-Hant">Traditional Chinese</option>
        </select>
      )}
      {auto && (
        <small>
          {online
            ? guidance
            : local
              ? "Uses this device. A language pack may download."
              : access === "checking"
                ? guidance
                : "Only common phrases can be filled offline. " + guidance}
        </small>
      )}
    </div>
  );
  const pending = raw.some((s, i) => han(s) && !values[i].trim());
  const missing = problems.filter(Boolean).length;
  const controls = (
    <div className="bilingual">
      <div className="bilingual-heading">
        <h3>English</h3>
        <select
          aria-label="Source language"
          value={manualScript ?? "auto"}
          disabled={busy}
          onChange={(e) =>
            setScript(
              e.target.value === "auto"
                ? undefined
                : (e.target.value as Script),
            )
          }
        >
          <option value="auto">
            Auto · {script === "zh-Hant" ? "Traditional" : "Simplified"}
          </option>
          <option value="zh-Hans">Simplified Chinese</option>
          <option value="zh-Hant">Traditional Chinese</option>
        </select>
      </div>
      {pending && !busy && (
        <div className="translation-options">
          {online && (
            <>
              <button
                type="button"
                className="secondary full"
                onClick={() => translate(false)}
              >
                <Languages />
                Translate with Azure
              </button>
              <small>
                Only missing Chinese lines go to Azure via cookbook sync.
              </small>
            </>
          )}
          {local && (
            <button
              type="button"
              className="secondary full"
              onClick={() => translate(true)}
            >
              Translate on device
            </button>
          )}
          {!local && !online && (
            <small>
              {guidance} You can also fill in missing English below.
            </small>
          )}
        </div>
      )}
      {busy && (
        <div className="row">
          <p role="status">{status}</p>
          <button type="button" className="secondary" onClick={stop}>
            Stop
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="review-count" aria-live="polite">
        {missing ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setShowIssues(true);
              document
                .getElementById("review-line-" + problems.findIndex(Boolean))
                ?.focus();
            }}
          >
            Review {missing} {missing === 1 ? "line" : "lines"}
          </button>
        ) : (
          "All lines filled"
        )}{" "}
        · Change quantities in the original.
      </div>
      {raw.map((s, i) => {
        if (!s) return null;
        const isIngredient = i > 0 && i <= source.ingredients.length;
        const name =
          i === 0
            ? "title"
            : isIngredient
              ? "ingredient " + i
              : "step " + (i - source.ingredients.length);
        const id = "review-line-" + i;
        const problem = (showIssues || values[i].trim()) && problems[i];
        return (
          <div key={i} className="translation-line">
            <label htmlFor={id}>
              <small>{name}</small>
              <span lang={han(s) ? script : "en"}>{s}</span>
            </label>
            <div>
              <textarea
                id={id}
                lang="en"
                aria-label={"English " + name}
                rows={i > source.ingredients.length ? 2 : 1}
                value={values[i]}
                readOnly={busy}
                maxLength={i ? 4000 : 100}
                aria-invalid={!!problem}
                aria-describedby={problem ? id + "-error" : undefined}
                onChange={(e) => change(i, e.target.value)}
              />
              {problem && (
                <small id={id + "-error"} className="line-error">
                  {problem}
                </small>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
  return {
    busy,
    english,
    validate,
    controls,
    preference,
    startImport,
    hasChinese,
    auto,
    stop,
    showIssues,
  };
}

// Recover a closed review only while its exact original is still in memory.
const reviews = new WeakMap<Recipe, RecipeText>();
export function EnglishEditor({
  recipe,
  save,
  cancel,
}: {
  recipe: Recipe;
  save: (english: RecipeText) => string;
  cancel: () => void;
}) {
  const source = {
    title: recipe.title,
    ingredients: recipe.ingredients,
    steps: recipe.steps,
  };
  const en = useEnglish(source, recipe, reviews.get(recipe));
  useEffect(() => {
    reviews.set(recipe, en.english);
  }, [recipe, en.english]);
  const [message, setMessage] = useState("");
  return (
    <form
      className="pad english-editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (en.busy) return;
        if (!en.validate()) {
          setMessage("Review the highlighted lines before saving.");
          return;
        }
        const error = save(en.english);
        if (error) {
          setMessage(error);
          return;
        }
        reviews.delete(recipe);
        cancel();
      }}
    >
      <h2 id="panel-title">
        {recipe.english ? "Edit English" : "Add English"}
      </h2>
      {en.controls}
      {message && <p role="alert">{message}</p>}
      <div className="actions">
        <button
          type="button"
          className="secondary"
          onClick={() => {
            reviews.delete(recipe);
            cancel();
          }}
        >
          Cancel
        </button>
        <button disabled={en.busy} className="primary">
          Save English
        </button>
      </div>
    </form>
  );
}
